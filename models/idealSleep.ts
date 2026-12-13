import { TZDate } from "@date-fns/tz";
import { addDays, addSeconds, startOfDay } from "date-fns";
import type { GQSleep } from "../graphql.generated/graphql";
import { dateToString } from "../utils";

export const idealDailySleepInSeconds = 8 * 60 * 60;

/**
 * When the night's sleep should start, by the weekday of its evening (0 is
 * Sunday), as hours and minutes after the evening's midnight: half past
 * midnight before the work-from-home Wednesday and the weekend
 */
const bedtimes = [
  [23, 30],
  [23, 30],
  [24, 30],
  [23, 30],
  [23, 30],
  [24, 30],
  [24, 30],
] as const;

const idPrefix = "ideal-sleep-";

export const isIdealSleep = (sleep: Pick<GQSleep, "id">) =>
  sleep.id.startsWith(idPrefix);

/**
 * The nights that overlap the interval, except those already over, so that a
 * night's sleep goes away by itself in the morning
 */
export function getIdealSleepsBetween(
  interval: { start: Date; end: Date },
  timeZone: string,
  now = new Date(),
): GQSleep[] {
  const nights: GQSleep[] = [];
  // The night before the interval can still be going on at its start
  for (
    let evening = startOfDay(addDays(new TZDate(interval.start, timeZone), -1));
    evening < interval.end;
    evening = addDays(evening, 1)
  ) {
    const [hours, minutes] = bedtimes[evening.getDay()]!;
    const startedAt = new Date(
      new TZDate(
        evening.getFullYear(),
        evening.getMonth(),
        evening.getDate(),
        hours,
        minutes,
        timeZone,
      ).getTime(),
    );
    const endedAt = addSeconds(startedAt, idealDailySleepInSeconds);
    if (endedAt <= now) continue;
    if (endedAt <= interval.start || startedAt >= interval.end) continue;

    nights.push({
      __typename: "Sleep",
      id: idPrefix + dateToString(evening),
      startedAt,
      endedAt,
      totalSleepTime: idealDailySleepInSeconds,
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
) => [
  ...sleeps,
  ...getIdealSleepsBetween(interval, timeZone, now).filter(
    (idealSleep) =>
      !sleeps.some(
        (sleep) =>
          sleep.startedAt < idealSleep.endedAt &&
          sleep.endedAt > idealSleep.startedAt,
      ),
  ),
];
