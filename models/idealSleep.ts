import { TZDate } from "@date-fns/tz";
import {
  addDays,
  addSeconds,
  differenceInSeconds,
  min,
  startOfDay,
  subSeconds,
} from "date-fns";
import type { GQSleepPlan, GQSleep } from "../graphql.generated/graphql";
import { dateToString } from "../utils";

export interface SleepSchedule {
  /**
   * When the night's sleep should start when nothing the next morning needs
   * it earlier, by the weekday of its evening (0 is Sunday), in minutes after
   * the evening's midnight
   */
  bedtimes: number[];
  /** How long a night's sleep should be */
  sleepMinutes: number;
  /** Time to get up, washed, dressed and fed before setting off */
  getReadyMinutes: number;
}

/** As late as suits a night owl, and later still before the weekend */
export const defaultSleepSchedule: SleepSchedule = {
  bedtimes: [25, 25, 25, 25, 25, 26, 26].map((hours) => hours * 60),
  sleepMinutes: 8 * 60,
  getReadyMinutes: 60,
};

export const getSleepSchedule = (
  user?: { sleepSchedule?: SleepSchedule | null } | null,
): SleepSchedule => ({ ...defaultSleepSchedule, ...user?.sleepSchedule });

const DAY_MINUTES = 24 * 60;

/**
 * How long it usually takes to fall asleep, as long as half the nights take,
 * so a night of tossing and turning doesn't count for much
 */
export function getTypicalFallAsleepSeconds(latencies: number[]) {
  if (!latencies.length) return 15 * 60;

  const sorted = [...latencies].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  return sorted.length % 2
    ? sorted[Math.floor(middle)]!
    : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/** A bedtime as the time of day, as a time input shows it */
export const bedtimeToTime = (bedtime: number) =>
  [Math.floor(bedtime / 60) % 24, bedtime % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");

/** A time of day, as a time input gives it, in minutes after midnight */
export function timeToMinutes(time: string) {
  const match = /^(\d\d):(\d\d)$/.exec(time);
  if (!match) return undefined;

  const minutes = Number(match[1]) * 60 + Number(match[2]);
  if (minutes >= DAY_MINUTES || Number(match[2]) >= 60) return undefined;

  return minutes;
}

/** A time of day as a bedtime, one before noon being after midnight */
export function timeToBedtime(time: string) {
  const minutes = timeToMinutes(time);
  if (minutes === undefined) return undefined;

  return minutes < DAY_MINUTES / 2 ? minutes + DAY_MINUTES : minutes;
}

/** The schedule as sent from the settings form, which it throws at if it's off */
export function parseSleepSchedule(form: FormData): SleepSchedule {
  const bedtimes = Array.from({ length: 7 }, (_, weekday) => {
    const time = form.get(`bedtime${weekday}`);
    const bedtime = typeof time === "string" ? timeToBedtime(time) : undefined;
    if (bedtime === undefined) throw new Error(`Invalid bedtime ${weekday}`);
    return bedtime;
  });
  const sleepMinutes = Math.round(Number(form.get("sleepHours")) * 60);
  const getReadyMinutes = Math.round(Number(form.get("getReadyMinutes")));
  if (!(sleepMinutes > 0 && sleepMinutes < DAY_MINUTES)) {
    throw new Error("Invalid sleep length");
  }
  if (!(getReadyMinutes >= 0 && getReadyMinutes < DAY_MINUTES / 2)) {
    throw new Error("Invalid time to get ready");
  }

  return { bedtimes, sleepMinutes, getReadyMinutes };
}

/** What has to be set off for first in the morning after a night, and how far away it is */
export interface SleepPlan {
  summary: string;
  start: Date;
  travelSeconds: number;
  /** The location it's at, when it's at one */
  placeLocationId?: string | null;
  /** The address it's at, when that isn't a location's */
  address?: string | null;
  /**
   * The location the way there starts from: home, or where the night's slept.
   * None when there's no way there, or it couldn't be planned, like from
   * somewhere not on the map, and is guessed.
   */
  originLocationId?: string | null;
}

/** Later than this after the first thing, nothing is far enough away to matter */
const COMMITMENTS_WITHIN_SECONDS = 3 * 60 * 60;

/**
 * The events in the morning's interval with a time to be there by, leaving
 * out all-day events and those marked as free, from the first one until a
 * few hours after it, earliest first
 */
export function getMorningCommitments<
  E extends {
    start: Date;
    datetype?: string | null;
    transparency?: string | null;
  },
>(events: E[], morning: { start: Date; end: Date }) {
  const commitments = events
    .filter(
      (event) =>
        event.datetype === "date-time" &&
        event.transparency !== "TRANSPARENT" &&
        event.start >= morning.start &&
        event.start < morning.end,
    )
    .sort((a, b) => +a.start - +b.start);
  const first = commitments[0];
  if (!first) return [];

  const until = addSeconds(first.start, COMMITMENTS_WITHIN_SECONDS);
  return commitments.filter((event) => event.start <= until);
}

/** What an ideal bedtime earlier than usual is for */
export function getSleepPlanNote(
  plan: Pick<
    GQSleepPlan,
    | "summary"
    | "start"
    | "travelSeconds"
    | "placeLocationId"
    | "address"
    | "originLocationId"
  >,
  locations: { id: string; name: string }[],
  timeZone: string,
) {
  const time = plan.start.toLocaleTimeString("en-DK", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });
  const nameOf = (locationId?: string | null) =>
    locationId
      ? locations.find((location) => location.id === locationId)?.name
      : undefined;
  const place =
    nameOf(plan.placeLocationId) ?? plan.address?.split(/[,(\n]/)[0]!.trim();
  // Nowhere, or where the day starts, like working from home
  if (
    !place ||
    (plan.placeLocationId && plan.placeLocationId === plan.originLocationId)
  ) {
    return `for ${plan.summary} at ${time}`;
  }

  const minutes = Math.round(plan.travelSeconds / 60);
  const origin = nameOf(plan.originLocationId);
  return (
    `to be at ${place} by ${time}` +
    (!plan.travelSeconds
      ? ""
      : origin
        ? `, ${minutes} min away from ${origin}`
        : // Not planned, but guessed
          `, ~${minutes} min away`)
  );
}

/** Before the date of the evening an ideal sleep is the night after, in its id */
export const idealSleepIdPrefix = "ideal-sleep-";

export const isIdealSleep = (sleep: Pick<GQSleep, "id">) =>
  sleep.id.startsWith(idealSleepIdPrefix);

/** The time some minutes after the midnight starting an evening's date, like 2026-12-14 */
export function timeAfterEvening(
  evening: string,
  minutes: number,
  timeZone: string,
) {
  const [year, month, date] = evening.split("-").map(Number);
  return new Date(
    new TZDate(
      year!,
      month! - 1,
      date!,
      Math.floor(minutes / 60),
      minutes % 60,
      timeZone,
    ).getTime(),
  );
}

/**
 * A night as edited by hand: when it starts or ends instead of the ideal
 * times, and where it's slept when not at home
 */
export interface SleepPlanEdit {
  startedAt?: Date | null;
  endedAt?: Date | null;
  locationId?: string | null;
  /** Where it's slept when that's an address that isn't a location */
  address?: string | null;
}

/**
 * The nights that overlap the interval, except those already over, so that a
 * night's sleep goes away by itself in the morning. A night starts at the
 * usual bedtime, or earlier when the morning's plan, by the date of
 * the night's evening, needs getting up earlier. An end edited by hand is
 * got up for instead of the plan, and a start edited by hand is kept.
 */
export function getIdealSleepsBetween(
  interval: { start: Date; end: Date },
  timeZone: string,
  now = new Date(),
  sleepPlans = new Map<string, SleepPlan>(),
  { bedtimes, sleepMinutes, getReadyMinutes } = defaultSleepSchedule,
  fallAsleepSeconds = 0,
  /** Nights edited by hand, by the date of their evening */
  sleepPlanEdits = new Map<string, SleepPlanEdit>(),
): GQSleep[] {
  const sleepSeconds = sleepMinutes * 60;
  const getReadySeconds = getReadyMinutes * 60;
  const nights: GQSleep[] = [];
  // The night before the interval can still be going on at its start
  for (
    let evening = startOfDay(addDays(new TZDate(interval.start, timeZone), -1));
    evening < interval.end;
    evening = addDays(evening, 1)
  ) {
    const eveningDate = dateToString(evening);
    const usualBedtime = timeAfterEvening(
      eveningDate,
      bedtimes[evening.getDay()]!,
      timeZone,
    );
    const plan = sleepPlans.get(eveningDate);
    const bedtimeToWakeUpBy = (wakeUpBy?: Date) =>
      wakeUpBy
        ? min([
            usualBedtime,
            subSeconds(wakeUpBy, sleepSeconds + fallAsleepSeconds),
          ])
        : usualBedtime;
    const idealStartedAt = bedtimeToWakeUpBy(
      plan && subSeconds(plan.start, plan.travelSeconds + getReadySeconds),
    );
    const idealEndedAt = addSeconds(
      idealStartedAt,
      fallAsleepSeconds + sleepSeconds,
    );
    const edit = sleepPlanEdits.get(eveningDate);
    const startedAt =
      edit?.startedAt ??
      (edit?.endedAt ? bedtimeToWakeUpBy(edit.endedAt) : idealStartedAt);
    const endedAt =
      edit?.endedAt ?? addSeconds(startedAt, fallAsleepSeconds + sleepSeconds);
    if (endedAt <= now) continue;
    if (endedAt <= interval.start || startedAt >= interval.end) continue;

    nights.push({
      __typename: "Sleep",
      id: idealSleepIdPrefix + eveningDate,
      startedAt,
      endedAt,
      totalSleepTime: Math.max(
        0,
        differenceInSeconds(endedAt, startedAt) - fallAsleepSeconds,
      ),
      idealStartedAt: edit?.startedAt ? idealStartedAt : undefined,
      idealEndedAt: edit?.endedAt ? idealEndedAt : undefined,
      locationId: edit?.locationId,
      address: edit?.address,
      // Why it's earlier than usual
      plan:
        !edit?.startedAt &&
        !edit?.endedAt &&
        plan &&
        idealStartedAt < usualBedtime
          ? { __typename: "SleepPlan", ...plan, getReadySeconds }
          : undefined,
    });
  }
  return nights;
}
