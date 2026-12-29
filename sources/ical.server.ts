import type { TZDate } from "@date-fns/tz";
import { createHash } from "crypto";
import { areIntervalsOverlapping, type Interval } from "date-fns";
import type { FilterOperators } from "mongodb";
import type { MongoVEvent, MongoVTodo } from "../lib";
import type { IUser } from "../models/user";
import { omit } from "../utils";
import type { ProxyCollection } from "../utils.server";
import { proxyCollection } from "../utils.server";
import type { VEvent, VTodo } from "../vendor/ical";
import { getRepeatEnd, getRepeatStarts } from "./ical";
import { DataSource, type UserDataSource } from "./utils";

export const IcalEvents = proxyCollection<MongoVEvent | MongoVTodo>(
  "ical_events",
);

const meetingURLRegex =
  /^https:\/\/(teams\.microsoft\.com|meet\.google\.com)\//;
const googleRedirectURLRegex = /^https?:\/\/www\.google\.com\/url\?/;
const defunctURLRegex = /^https?:\/\/(hangouts|plus)\.google\.com(\/|$)/;
const getURLRank = (url: string) =>
  meetingURLRegex.test(url) ? 0 : googleRedirectURLRegex.test(url) ? 2 : 1;

/** The URLs in a text or HTML, the most relevant first */
export const getURLsFromString = (str: string) =>
  (str.match(/https?:\/\/[^\s"<>]+/g) ?? [])
    .filter((url) => !defunctURLRegex.test(url))
    .sort((a, b) => getURLRank(a) - getURLRank(b));

export const ioEmail = "toxicfilafel@gmail.com";

/** Invitations io has declined, which are left out of the diary */
export const isDeclinedByIo = (event: Pick<VEvent, "attendee">) =>
  (Array.isArray(event.attendee) ? event.attendee : [event.attendee]).some(
    (attendee): boolean =>
      typeof attendee == "object" &&
      attendee.params.CN === ioEmail &&
      attendee.params.PARTSTAT === "DECLINED",
  );

export interface IcalBetweenOptions {
  /**
   * Include entries that span the entire interval: events that start before
   * and end after it, and incomplete todos that were due before it.
   *
   * Pass `false` when paginating into a range adjacent to one that has already
   * been fetched: anything spanning the new range also crosses into the
   * already-fetched range, so it was returned by that earlier query.
   */
  includeSpanning?: boolean;
  /** Only what has this in its name, however it's capitalised */
  text?: string;
  /**
   * Only the events that don't repeat, and only in these parts of the
   * interval, which one lookup finds however far apart they are
   */
  unrepeatedIn?: Interval<Date, Date>[];
}

/** For the summary of what has a text in its name */
export const summaryMatching = (text: string) => ({
  $regex: text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  $options: "i",
});

export async function* getUserIcalEventsBetween(
  user: IUser,
  interval: Interval<Date, Date> | Interval<TZDate, TZDate>,
  { includeSpanning = true, text, unrepeatedIn }: IcalBetweenOptions = {},
) {
  // The latest first
  const parts = (unrepeatedIn ?? [interval]).toSorted(
    (a, b) => b.start.getTime() - a.start.getTime(),
  );
  // Sadly we can't select the date range from the database because of recurrence logic
  const dateConditions = parts.flatMap(({ start, end }, i) => [
    { start: { $gte: start, $lte: end } },
    { end: { $gte: start, $lte: end } },
    ...(includeSpanning
      ? [
          {
            // Those that span a part are only looked for back to the part
            // before it. What started earlier spans that one too and is
            // found there, so no event is read for more than one of them
            start: {
              $lte: start,
              ...(parts[i + 1] && { $gt: parts[i + 1]!.start }),
            },
            end: { $gte: end },
          },
        ]
      : []),
  ]) satisfies FilterOperators<Omit<VEvent, "recurrences">>[];

  const dataSourceByUrlHash = user.dataSources
    ?.filter((s) => s.source === DataSource.ICal)
    .reduce<
      Record<string, Extract<UserDataSource, { source: DataSource.ICal }>>
    >((acc, s) => {
      const hash = createHash("sha256")
        .update(s.config.url + user.id)
        .digest("hex");
      acc[hash] = s;
      return acc;
    }, {});

  for await (const event of (IcalEvents as ProxyCollection<MongoVEvent>).find(
    {
      _io_userId: user.id,
      type: "VEVENT",
      ...(text ? { summary: summaryMatching(text) } : undefined),
      // Each condition its own branch, for events and their recurrences
      // alike: MongoDB only uses indexes for an $or when every branch can,
      // and an $elemMatch with an $or inside can't, so it read every event
      $or: [
        ...dateConditions,
        ...(unrepeatedIn
          ? []
          : [
              ...dateConditions.map((condition) => ({
                recurrences: { $elemMatch: condition },
              })),
              {
                "rrule.options.dtstart": { $lte: interval.end },
                "rrule.options.until": { $gte: interval.start },
              },
              {
                "rrule.options.dtstart": { $lte: interval.end },
                "rrule.options.until": null,
              },
            ]),
      ],
    },
    {
      projection: {
        summary: 1,
        description: 1,
        transparency: 1,
        datetype: 1,
        type: 1,
        url: 1,
        recurrences: 1,
        rrule: 1,
        exdate: 1,
        start: 1,
        end: 1,
        uid: 1,
        location: 1,
        attendee: 1,
        _io_icalUrlHash: 1,
        _io_userDataSourceId: 1,
        _io_userId: 1,
        _io_scrapedAt: 1,
        _io_source: 1,
      },
    },
  )) {
    const dataSource = dataSourceByUrlHash?.[event._io_icalUrlHash!];

    if (dataSource?.config.url.includes("proprty.ai")) {
      // Company calendars often have no location set but they're nearly always at the office
      if (!event.location || event.location === "Big Ideas") {
        event.location = "Gammel Mønt 3, 1117 København, Denmark";
      }
    }

    // Only occurrences overlapping the dates the source is limited to, if any
    const sourceStartDate = dataSource?.config.startDate;
    const sourceEndDate = dataSource?.config.endDate;
    // What its repeats, and the event itself if it has any, are occurrences of
    const seriesUid =
      event.rrule || event.recurrences?.length ? event.uid : null;
    if (seriesUid && unrepeatedIn) continue;
    const eventWithoutId = { ...omit(event, "_id"), seriesUid };

    if (event.recurrences) {
      for (const recurrence of event.recurrences) {
        if (
          !recurrence.start ||
          (recurrence.start && "end" in recurrence
            ? areIntervalsOverlapping(recurrence, interval)
            : recurrence.start
              ? recurrence.start >= interval.start &&
                recurrence.start <= interval.end
              : false)
        ) {
          if (
            (sourceStartDate &&
              recurrence.end &&
              recurrence.end < sourceStartDate) ||
            (sourceEndDate && recurrence.start > sourceEndDate) ||
            // It's the same as the event itself, unless it replaces it
            (recurrence.start.toJSON() === event.start.toJSON() &&
              recurrence.recurrenceid?.toJSON() !== event.start.toJSON())
          ) {
            continue;
          }
          yield {
            ...recurrence,
            uid: `${recurrence.start.toLocaleDateString()}-${event.uid}`,
            seriesUid,
            _io_icalUrlHash: event._io_icalUrlHash,
            _io_userDataSourceId: event._io_userDataSourceId,
            _io_userId: event._io_userId,
            _io_scrapedAt: event._io_scrapedAt,
            _io_source: event._io_source,
          };
        }
      }
    }

    if (areIntervalsOverlapping(event, interval)) {
      if (sourceStartDate && event.end < sourceStartDate) continue;
      // Its repeats start later still
      if (sourceEndDate && event.start > sourceEndDate) continue;

      if (
        !event.exdate?.some(
          (exdate) => exdate.toJSON() === event.start.toJSON(),
        ) &&
        !event.recurrences?.some(
          (r) => r.recurrenceid?.toJSON() === event.start.toJSON(),
        )
      ) {
        yield eventWithoutId;
      }
    }
    if (event.rrule?.origOptions) {
      const rruleDates = getRepeatStarts(
        { ...event, rrule: event.rrule },
        interval,
      );

      const recurrenceIdDates = new Set(
        event.recurrences
          ?.map((r) => r.recurrenceid?.toLocaleDateString())
          .filter(Boolean),
      );
      if (rruleDates?.length) {
        for (const rruleDate of rruleDates) {
          // Skip if this date was overridden by a recurrence instance
          if (recurrenceIdDates.has(rruleDate.toLocaleDateString())) {
            continue;
          }
          const rruleDateEnd = getRepeatEnd(
            event,
            rruleDate,
            event.rrule.origOptions.tzid || "UTC",
          );
          // One on a day with fewer hours than the event's can be over already
          if (rruleDateEnd < interval.start) continue;
          if (sourceStartDate && rruleDateEnd < sourceStartDate) continue;
          if (sourceEndDate && rruleDate > sourceEndDate) continue;
          const rruleEventInstanceId = `${rruleDate.toLocaleDateString()}-${event.uid}`;

          if (rruleDate.toJSON() === event.start.toJSON()) continue;

          yield {
            ...eventWithoutId,
            uid: rruleEventInstanceId,
            start: rruleDate,
            end: rruleDateEnd,
          };
        }
      }
    }
  }
}

export async function* getUserIcalTodosBetween(
  user: IUser,
  interval?: Interval<Date, Date> | Interval<TZDate, TZDate> | null,
  { includeSpanning = true, text }: IcalBetweenOptions = {},
) {
  const { start, end } = interval || {};

  // Incomplete todos due before the interval are still open, so they span it
  const openDateRange = includeSpanning
    ? { $lte: end }
    : { $gte: start, $lte: end };

  // Sadly we can't select the date range from the database because of recurrence logic
  const dateSelector =
    start && end
      ? {
          $or: [
            { start: openDateRange, completed: { $exists: false } },
            { start: openDateRange, completed: null },
            { due: openDateRange, completed: { $exists: false } },
            { due: openDateRange, completed: null },
            { completed: { $gte: start, $lte: end } },
          ],
        }
      : ({
          $and: [
            { $or: [{ completed: { $exists: false } }, { completed: null }] },
          ],
        } satisfies FilterOperators<Omit<VTodo, "recurrences">>);

  for await (const todo of (IcalEvents as ProxyCollection<MongoVTodo>).find(
    {
      _io_userId: user.id,
      type: "VTODO",
      ...(text ? { summary: summaryMatching(text) } : undefined),
      ...dateSelector,
    },
    {
      projection: {
        uid: 1,
        due: 1,
        created: 1,
        start: 1,
        completed: 1,
        summary: 1,
        _io_todoScheduleId: 1,
        _io_locationId: 1,
      },
    },
  )) {
    yield omit({ ...todo, due: todo.due || todo.start }, "_id", "start");
  }
}
