import { TZDate } from "@date-fns/tz";
import { addDays, addSeconds, min, startOfDay, subSeconds } from "date-fns";
import type { GQSleep, GQSleepPlan } from "../graphql.generated/graphql";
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

/** A time of day as a bedtime, one before noon being after midnight */
export function timeToBedtime(time: string) {
  const match = /^(\d\d):(\d\d)$/.exec(time);
  if (!match) return undefined;

  const minutes = Number(match[1]) * 60 + Number(match[2]);
  if (minutes >= DAY_MINUTES || Number(match[2]) >= 60) return undefined;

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

/** The first thing on in the morning after a night, and how far away it is */
export interface MorningPlan {
  summary: string;
  start: Date;
  travelSeconds: number;
  /** Where it is, when it's somewhere */
  place?: string | null;
  /** Where the way there starts, when it's known */
  origin?: string | null;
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

/**
 * The plan that has to be set off for first, like a later one further away,
 * and of those as early the one that's somewhere, which says more
 */
export const getEarliestDeparture = (plans: MorningPlan[]) =>
  plans.reduce<MorningPlan | undefined>((earliest, plan) => {
    if (!earliest) return plan;

    const departure = +plan.start - plan.travelSeconds * 1000;
    const earliestDeparture = +earliest.start - earliest.travelSeconds * 1000;
    return departure < earliestDeparture ||
      (departure === earliestDeparture && plan.place && !earliest.place)
      ? plan
      : earliest;
  }, undefined);

/** What an ideal bedtime earlier than usual is for */
export function getSleepPlanNote(
  plan: Pick<
    GQSleepPlan,
    "summary" | "start" | "travelSeconds" | "place" | "origin"
  >,
  timeZone: string,
) {
  const time = plan.start.toLocaleTimeString("en-DK", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });
  // Nowhere, or where the day starts, like working from home
  if (!plan.place || plan.place === plan.origin) {
    return `for ${plan.summary} at ${time}`;
  }

  const minutes = Math.round(plan.travelSeconds / 60);
  return (
    `to be at ${plan.place} by ${time}` +
    (!plan.travelSeconds
      ? ""
      : plan.origin
        ? `, ${minutes} min away from ${plan.origin}`
        : // Not planned, but guessed
          `, ~${minutes} min away`)
  );
}

const idPrefix = "ideal-sleep-";

export const isIdealSleep = (sleep: Pick<GQSleep, "id">) =>
  sleep.id.startsWith(idPrefix);

/**
 * The nights that overlap the interval, except those already over, so that a
 * night's sleep goes away by itself in the morning. A night starts at the
 * usual bedtime, or earlier when the morning's plan, by the date of the
 * night's evening, needs getting up earlier.
 */
export function getIdealSleepsBetween(
  interval: { start: Date; end: Date },
  timeZone: string,
  now = new Date(),
  mornings = new Map<string, MorningPlan>(),
  { bedtimes, sleepMinutes, getReadyMinutes } = defaultSleepSchedule,
  fallAsleepSeconds = 0,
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
    const bedtime = bedtimes[evening.getDay()]!;
    const usualBedtime = new Date(
      new TZDate(
        evening.getFullYear(),
        evening.getMonth(),
        evening.getDate(),
        Math.floor(bedtime / 60),
        bedtime % 60,
        timeZone,
      ).getTime(),
    );
    const morning = mornings.get(dateToString(evening));
    const wakeUpBy =
      morning &&
      subSeconds(morning.start, morning.travelSeconds + getReadySeconds);
    const startedAt = wakeUpBy
      ? min([
          usualBedtime,
          subSeconds(wakeUpBy, sleepSeconds + fallAsleepSeconds),
        ])
      : usualBedtime;
    const endedAt = addSeconds(startedAt, fallAsleepSeconds + sleepSeconds);
    if (endedAt <= now) continue;
    if (endedAt <= interval.start || startedAt >= interval.end) continue;

    nights.push({
      __typename: "Sleep",
      id: idPrefix + dateToString(evening),
      startedAt,
      endedAt,
      totalSleepTime: sleepSeconds,
      // Why it's earlier than usual
      plan:
        morning && startedAt < usualBedtime
          ? { __typename: "SleepPlan", ...morning, getReadySeconds }
          : undefined,
    });
  }
  return nights;
}

/** The sleeps, and the ideal ones for the nights that no sleep is in for yet */
export const withIdealSleeps = (
  sleeps: GQSleep[],
  interval: { start: Date; end: Date },
  timeZone: string,
  now = new Date(),
  mornings?: Map<string, MorningPlan>,
  schedule?: SleepSchedule,
  fallAsleepSeconds?: number,
) => [
  ...sleeps,
  ...getIdealSleepsBetween(
    interval,
    timeZone,
    now,
    mornings,
    schedule,
    fallAsleepSeconds,
  ).filter(
    (idealSleep) =>
      !sleeps.some(
        (sleep) =>
          sleep.startedAt < idealSleep.endedAt &&
          sleep.endedAt > idealSleep.startedAt,
      ),
  ),
];
