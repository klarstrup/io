import { TZDate } from "@date-fns/tz";
import {
  addDays,
  addSeconds,
  format,
  min,
  startOfDay,
  subSeconds,
} from "date-fns";
import type { GQSleep } from "../graphql.generated/graphql";
import { dateToString } from "../utils";

export const idealDailySleepInSeconds = 8 * 60 * 60;

/**
 * When the night's sleep should start when nothing the next morning needs it
 * earlier, by the weekday of its evening (0 is Sunday), as hours and minutes
 * after the evening's midnight: as late as suits a night owl, and later still
 * before the weekend
 */
const bedtimes = [
  [25, 0],
  [25, 0],
  [25, 0],
  [25, 0],
  [25, 0],
  [26, 0],
  [26, 0],
] as const;

/** Time to get up, washed, dressed and fed before setting off */
const getReadySeconds = 45 * 60;

/** The first thing on in the morning after a night, and how far away it is */
export interface MorningPlan {
  summary: string;
  start: Date;
  travelSeconds: number;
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

/** The plan that has to be set off for first, like a later one further away */
export const getEarliestDeparture = (plans: MorningPlan[]) =>
  plans.reduce<MorningPlan | undefined>(
    (earliest, plan) =>
      !earliest ||
      +plan.start - plan.travelSeconds * 1000 <
        +earliest.start - earliest.travelSeconds * 1000
        ? plan
        : earliest,
    undefined,
  );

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
): GQSleep[] {
  const nights: GQSleep[] = [];
  // The night before the interval can still be going on at its start
  for (
    let evening = startOfDay(addDays(new TZDate(interval.start, timeZone), -1));
    evening < interval.end;
    evening = addDays(evening, 1)
  ) {
    const [hours, minutes] = bedtimes[evening.getDay()]!;
    const usualBedtime = new Date(
      new TZDate(
        evening.getFullYear(),
        evening.getMonth(),
        evening.getDate(),
        hours,
        minutes,
        timeZone,
      ).getTime(),
    );
    const morning = mornings.get(dateToString(evening));
    const wakeUpBy =
      morning &&
      subSeconds(morning.start, morning.travelSeconds + getReadySeconds);
    const startedAt = wakeUpBy
      ? min([usualBedtime, subSeconds(wakeUpBy, idealDailySleepInSeconds)])
      : usualBedtime;
    const endedAt = addSeconds(startedAt, idealDailySleepInSeconds);
    if (endedAt <= now) continue;
    if (endedAt <= interval.start || startedAt >= interval.end) continue;

    nights.push({
      __typename: "Sleep",
      id: idPrefix + dateToString(evening),
      startedAt,
      endedAt,
      totalSleepTime: idealDailySleepInSeconds,
      note:
        morning && startedAt < usualBedtime
          ? `Up at ${formatTime(endedAt, timeZone)} for ${morning.summary} at ${formatTime(morning.start, timeZone)}` +
            (morning.travelSeconds
              ? `, ${Math.round(morning.travelSeconds / 60)} min away`
              : "")
          : undefined,
    });
  }
  return nights;
}

const formatTime = (date: Date, timeZone: string) =>
  format(new TZDate(date, timeZone), "HH:mm");

/** The sleeps, and the ideal ones for the nights that no sleep is in for yet */
export const withIdealSleeps = (
  sleeps: GQSleep[],
  interval: { start: Date; end: Date },
  timeZone: string,
  now = new Date(),
  mornings?: Map<string, MorningPlan>,
) => [
  ...sleeps,
  ...getIdealSleepsBetween(interval, timeZone, now, mornings).filter(
    (idealSleep) =>
      !sleeps.some(
        (sleep) =>
          sleep.startedAt < idealSleep.endedAt &&
          sleep.endedAt > idealSleep.startedAt,
      ),
  ),
];
