import { TZDate, tzOffset } from "@date-fns/tz";
import {
  addDays,
  addMilliseconds,
  addMinutes,
  differenceInMilliseconds,
  type Interval,
} from "date-fns";
import { millisecondsInDay } from "date-fns/constants";
import { RRule, RRuleSet } from "rrule";
import type { CalendarResponse, VCalendar, VEvent } from "../vendor/ical";

export function extractIcalCalendarAndEvents(data: CalendarResponse) {
  let calendar: VCalendar | undefined;
  const events: VEvent[] = [];

  for (const component of Object.values(data)) {
    switch (component.type) {
      case "VCALENDAR":
        calendar = component;
        break;
      case "VEVENT":
        events.push(component);
        break;
    }
  }

  if (!calendar) throw new Error("No calendar found in iCal data");

  return { calendar, events };
}

type RepeatingEvent = Pick<VEvent, "start" | "end"> & {
  rrule: Pick<RRule, "origOptions">;
  exdate?: Date[];
};

/** A moment as its wall-clock time in a time zone, as if in UTC */
export const toWallClock = (date: Date, tz: string) =>
  addMinutes(date, tzOffset(tz, date));

/** The moment a wall-clock time in a time zone, as if in UTC, is */
export const fromWallClock = (wallClock: Date, tz: string) =>
  addMinutes(
    wallClock,
    -tzOffset(tz, addMinutes(wallClock, -tzOffset(tz, wallClock))),
  );

/**
 * When a repeating event's repeats start, for those that overlap the
 * interval, without its EXDATEs and its own start.
 *
 * The parser gives rrule the start's wall-clock time in the event's time
 * zone, so the repeats are found in wall-clock time, as if in UTC, and then
 * placed in the time zone, which keeps them at their time of day across DST
 * changes.
 */
export function getRepeatStarts(
  event: RepeatingEvent,
  interval: Interval<Date, Date>,
): Date[] {
  const { origOptions } = event.rrule;
  const tz = origOptions.tzid || "UTC";
  const duration = differenceInMilliseconds(event.end, event.start);

  if (
    origOptions.dtstart?.getTime() === event.start.getTime() &&
    tzOffset(tz, event.start) !== 0
  ) {
    return getLegacyRepeatStarts(event, interval);
  }

  const rruleSet = new RRuleSet();
  rruleSet.rrule(new RRule({ ...origOptions, tzid: "UTC" }));
  for (const exdate of Array.isArray(event.exdate) ? event.exdate : []) {
    rruleSet.exdate(toWallClock(exdate, tz));
  }
  rruleSet.exdate(toWallClock(event.start, tz));

  return rruleSet
    .between(
      toWallClock(addMilliseconds(interval.start, -duration), tz),
      toWallClock(interval.end, tz),
      true,
    )
    .map((wallClock) => fromWallClock(wallClock, tz));
}

/**
 * The last millisecond of an event's repeat that starts at a time. All-day
 * ones take as many days as the event, which aren't all 24 hours.
 */
export const getRepeatEnd = (
  event: Pick<VEvent, "start" | "end" | "datetype">,
  start: Date,
  timeZone: string,
) => {
  const duration = differenceInMilliseconds(event.end, event.start);
  if (event.datetype !== "date") return addMilliseconds(start, duration);

  const days = Math.max(1, Math.round(duration / millisecondsInDay));
  return new Date(addDays(new TZDate(start, timeZone), days).getTime() - 1);
};

/**
 * For rules stored before the parser gave rrule wall-clock times: theirs is
 * the start's moment, in UTC, and the parser shifted their BYDAY and
 * BYMONTHDAY by the day that can move. The iCal scraper rewrites them when
 * it next runs, see ICAL_PARSER_VERSION
 */
function getLegacyRepeatStarts(
  event: RepeatingEvent,
  interval: Interval<Date, Date>,
) {
  const dtstart = event.rrule.origOptions.dtstart || event.start;
  const tzid = event.rrule.origOptions.tzid!;
  const rruleSet = new RRuleSet();

  rruleSet.rrule(new RRule({ ...event.rrule.origOptions, tzid: "UTC" }));

  const ogOffset = tzOffset(tzid, dtstart);
  for (const date of Array.isArray(event.exdate) ? event.exdate : []) {
    rruleSet.exdate(addMinutes(date, tzOffset(tzid, date) - ogOffset));
  }

  // Avoid adding reccurences of the original event instance
  rruleSet.exdate(dtstart);

  const eventDurationMS = differenceInMilliseconds(event.end, event.start);
  return (
    rruleSet
      // Subtract the event duration from the start of the interval to ensure we include events that start before the interval but end within it
      .between(
        addMilliseconds(interval.start, -eventDurationMS),
        interval.end,
        true,
      )
      .map((date) => addMinutes(date, ogOffset - tzOffset(tzid, date)))
  );
}
