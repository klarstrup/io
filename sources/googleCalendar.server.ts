import { TZDate } from "@date-fns/tz";
import {
  addDays,
  addMilliseconds,
  areIntervalsOverlapping,
  differenceInMilliseconds,
  format,
  type Interval,
  max,
  subDays,
  subMilliseconds,
} from "date-fns";
import { millisecondsInDay } from "date-fns/constants";
import type { CalendarEvent } from "../models/event";
import type { IUser } from "../models/user";
import { proxyCollection } from "../utils.server";
import { parseICS } from "../vendor/ical";
import { DataSource } from "./dataSource";
import { getRepeatEnd, getRepeatStarts } from "./ical";
import {
  getURLsFromString,
  type IcalBetweenOptions,
  ioEmail,
  summaryMatching,
} from "./ical.server";

/** All-day events have a date, the rest a time */
interface GoogleCalendarTime {
  date?: string;
  dateTime?: string;
  timeZone?: string;
}

/**
 * An event in Google Calendar's API, as far as it's used here, see
 * https://developers.google.com/workspace/calendar/api/v3/reference/events.
 * Cancelled ones only have an id, and which occurrence of which event they
 * were, if any.
 */
export interface GoogleCalendarEvent {
  id: string;
  /** Changes whenever the event does */
  etag?: string;
  status: "confirmed" | "tentative" | "cancelled";
  iCalUID?: string;
  eventType?: string;
  summary?: string;
  description?: string;
  location?: string;
  start?: GoogleCalendarTime;
  end?: GoogleCalendarTime;
  transparency?: "opaque" | "transparent";
  created?: string;
  updated?: string;
  /** RRULE and EXDATE lines, as in iCal */
  recurrence?: string[];
  /** For an occurrence changed or cancelled, the event it's of */
  recurringEventId?: string;
  originalStartTime?: GoogleCalendarTime;
  /** Self is whose calendar it's in */
  organizer?: { self?: boolean };
  guestsCanModify?: boolean;
  /** Self is whose calendar it's in */
  attendees?: {
    self?: boolean;
    email?: string;
    displayName?: string;
    responseStatus?: string;
    /** A meeting room or the like */
    resource?: boolean;
  }[];
  hangoutLink?: string;
  conferenceData?: {
    entryPoints?: { entryPointType?: string; uri?: string }[];
  };
}

/** An event as Google has it, with what's needed to find it by date */
export interface StoredGoogleCalendarEvent extends GoogleCalendarEvent {
  _io_userId: string;
  _io_userDataSourceId: string;
  /** The calendar's, which all-day events are in */
  _io_timeZone: string;
  /** Whether the user can change what's in the calendar */
  _io_isWritable: boolean;
  /** None for cancelled occurrences */
  _io_start?: Date;
  /** Its last millisecond, where Google's end is the first after it */
  _io_end?: Date;
  /** For a repeating event that stops, when it's sure to have */
  _io_repeatsUntil?: Date;
  /** For an occurrence changed or cancelled, when it would have been */
  _io_originalStart?: Date;
}

export const GoogleCalendarEvents = proxyCollection<StoredGoogleCalendarEvent>(
  "google_calendar_events",
);

export type GoogleCalendarIoMeta = Pick<
  StoredGoogleCalendarEvent,
  "_io_userId" | "_io_userDataSourceId" | "_io_timeZone" | "_io_isWritable"
>;

interface GoogleCalendarEventsPage {
  items: GoogleCalendarEvent[];
  timeZone: string;
  accessRole: string;
  nextPageToken?: string;
  nextSyncToken?: string;
}

export class GoogleCalendarError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(`Google Calendar answered ${status}: ${message}`);
  }
}

export async function fetchGoogleCalendar<T>(
  accessToken: string,
  path: string,
  params: Record<string, string>,
  change?: {
    method: "POST" | "PATCH" | "DELETE";
    body?: object;
    /** For it to fail with status 412 if it's been changed since */
    etag?: string;
  },
) {
  const response = await fetch(
    `https://www.googleapis.com/calendar/v3/${path}?${new URLSearchParams(params)}`,
    {
      method: change?.method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(change?.body && { "Content-Type": "application/json" }),
        ...(change?.etag && { "If-Match": change.etag }),
      },
      body: change?.body && JSON.stringify(change.body),
    },
  );
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    throw new GoogleCalendarError(
      response.status,
      body?.error?.message ?? response.statusText,
    );
  }
  // Nothing's left of what's deleted
  return (response.status === 204 ? null : await response.json()) as T;
}

/**
 * Every event in a calendar, or those changed since a sync token was given
 * out, with the occurrences of repeating ones that were changed or cancelled
 * as their own. Throws a GoogleCalendarError with status 410 when the sync
 * token is too old to say what changed since.
 */
export async function listGoogleCalendarEvents(
  accessToken: string,
  calendarId: string,
  syncToken?: string,
) {
  const events: GoogleCalendarEvent[] = [];
  let pageToken: string | undefined;
  for (;;) {
    const page = await fetchGoogleCalendar<GoogleCalendarEventsPage>(
      accessToken,
      `calendars/${encodeURIComponent(calendarId)}/events`,
      {
        maxResults: "2500",
        ...(syncToken && { syncToken }),
        ...(pageToken && { pageToken }),
      },
    );
    events.push(...page.items);
    pageToken = page.nextPageToken;
    if (!pageToken) {
      return {
        events,
        timeZone: page.timeZone,
        isWritable: ["writer", "owner"].includes(page.accessRole),
        syncToken: page.nextSyncToken,
      };
    }
  }
}

/** The calendar a Google iCal feed's URL is of, null for other URLs */
const getFeedCalendarId = (url: string) => {
  const id =
    /^https:\/\/(?:calendar|www)\.google\.com\/calendar\/ical\/([^/]+)\//.exec(
      url,
    )?.[1];
  return id ? decodeURIComponent(id) : null;
};

/**
 * The user's iCal feeds of calendars that are synced with Google Calendar's API
 * too, which is more up to date
 */
export const getReplacedFeedIds = (user: Pick<IUser, "dataSources">) => {
  const dataSources = user.dataSources ?? [];
  const syncedCalendarIds = new Set(
    dataSources.map((dataSource) =>
      dataSource.source === DataSource.GoogleCalendar && !dataSource.paused
        ? dataSource.config.sync?.calendarId
        : undefined,
    ),
  );
  return dataSources
    .filter(
      (dataSource) =>
        dataSource.source === DataSource.ICal &&
        syncedCalendarIds.has(
          getFeedCalendarId(dataSource.config.url) ?? "not Google's",
        ),
    )
    .map((dataSource) => dataSource.id);
};

/** The moment it is, for a date midnight in the calendar's time zone */
const toDate = (time: GoogleCalendarTime, calendarTimeZone: string) => {
  if (time.dateTime) return new Date(time.dateTime);
  const [year, month, day] = time.date!.split("-").map(Number);
  return new Date(
    new TZDate(year!, month! - 1, day!, calendarTimeZone).getTime(),
  );
};

export function toStoredEvent(
  event: GoogleCalendarEvent,
  ioMeta: GoogleCalendarIoMeta,
): StoredGoogleCalendarEvent {
  const storedEvent: StoredGoogleCalendarEvent = {
    ...event,
    ...ioMeta,
    ...(event.originalStartTime && {
      _io_originalStart: toDate(event.originalStartTime, ioMeta._io_timeZone),
    }),
  };
  if (!event.start || !event.end) return storedEvent;

  const start = toDate(event.start, ioMeta._io_timeZone);
  let end = toDate(event.end, ioMeta._io_timeZone);
  // Some old all-day events end on the day they're on, rather than the next
  if (event.end.date && end <= start) {
    end = addDays(new TZDate(start, ioMeta._io_timeZone), 1);
  }
  storedEvent._io_start = start;
  storedEvent._io_end = new Date(
    max([subMilliseconds(end, 1), start]).getTime(),
  );

  if (event.recurrence) {
    const { rrule } = parseRecurrence(storedEvent);
    const lastStart = rrule?.options.count
      ? rrule.all().at(-1)
      : rrule?.options.until;
    if (lastStart) {
      storedEvent._io_repeatsUntil = addMilliseconds(
        max([lastStart, start]),
        // A day more, as the rule's times are in no particular time zone
        differenceInMilliseconds(end, start) + millisecondsInDay,
      );
    }
  }
  return storedEvent;
}

/** Stores events as Google has them, or removes those that it doesn't anymore */
export const storeGoogleCalendarEvents = (
  events: GoogleCalendarEvent[],
  ioMeta: GoogleCalendarIoMeta,
) => {
  const { _io_userDataSourceId } = ioMeta;
  return GoogleCalendarEvents.bulkWrite(
    events.map((event) =>
      // A cancelled occurrence is kept, as its event still says it is
      event.status === "cancelled" && !event.recurringEventId
        ? {
            deleteMany: {
              filter: {
                _io_userDataSourceId,
                $or: [{ id: event.id }, { recurringEventId: event.id }],
              },
            },
          }
        : {
            replaceOne: {
              filter: { _io_userDataSourceId, id: event.id },
              replacement: toStoredEvent(event, ioMeta),
              upsert: true,
            },
          },
    ),
  );
};

function toCalendarEvent(event: StoredGoogleCalendarEvent): CalendarEvent {
  const videoCall =
    event.conferenceData?.entryPoints?.find(
      ({ entryPointType }) => entryPointType === "video",
    )?.uri ?? event.hangoutLink;
  const isOrganizer =
    event._io_isWritable && (!event.organizer || Boolean(event.organizer.self));
  // Not birthdays, working locations and such, which are made elsewhere
  const isEditable =
    event._io_isWritable &&
    (event.eventType ?? "default") === "default" &&
    (isOrganizer || Boolean(event.guestsCanModify));

  return {
    id: event.id,
    uid: event.iCalUID!,
    summary: event.summary ?? "",
    description: event.description ?? "",
    location: event.location ?? "",
    // Each without those of services that are gone
    url:
      getURLsFromString(videoCall ?? "")[0] ??
      getURLsFromString(event.description ?? "")[0] ??
      null,
    start: event._io_start!,
    end: event._io_end!,
    datetype: event.start!.date ? "date" : "date-time",
    transparency:
      event.transparency === "transparent" ? "TRANSPARENT" : "OPAQUE",
    created: event.created ? new Date(event.created) : undefined,
    // By the calendar it's in, or by io in a calendar shared with others
    isDeclined: Boolean(
      event.attendees?.some(
        ({ self, email, responseStatus }) =>
          responseStatus === "declined" && (self || email === ioEmail),
      ),
    ),
    dataSourceIds: [event._io_userDataSourceId],
    seriesId: event.recurringEventId ?? null,
    guests: (event.attendees ?? [])
      .filter(({ resource }) => !resource)
      .map(({ displayName, email = "", responseStatus, self }) => ({
        __typename: "EventGuest",
        email,
        name: displayName ?? email,
        response: responseStatus ?? "needsAction",
        isSelf: Boolean(self),
      })),
    isOrganizer,
    editableIn: isEditable ? event._io_userDataSourceId : null,
    version: isEditable ? (event.etag ?? null) : null,
    response:
      event._io_isWritable && !isOrganizer
        ? (event.attendees?.find(({ self }) => self)?.responseStatus ?? null)
        : null,
  };
}

/**
 * A repeating event's rule, and the dates it leaves out. Google has them as
 * iCal lines, so the iCal parser reads them.
 */
export function parseRecurrence(event: StoredGoogleCalendarEvent) {
  const timeZone = event.start!.timeZone ?? event._io_timeZone;
  const vEvent = Object.values(
    parseICS(
      [
        "BEGIN:VCALENDAR",
        `X-WR-TIMEZONE:${event._io_timeZone}`,
        "BEGIN:VEVENT",
        "UID:event",
        event.start!.date
          ? `DTSTART;VALUE=DATE:${event.start!.date.replaceAll("-", "")}`
          : `DTSTART;TZID=${timeZone}:${format(new TZDate(event._io_start!, timeZone), "yyyyMMdd'T'HHmmss")}`,
        ...event.recurrence!.map((line) =>
          // Google only goes by the date an all-day event repeats until
          event.start!.date
            ? line.replace(/(UNTIL=\d{8})T\d{6}Z?/, "$1")
            : line,
        ),
        "END:VEVENT",
        "END:VCALENDAR",
        "",
      ].join("\r\n"),
    ),
  ).find((component) => component.type === "VEVENT");

  return {
    rrule: vEvent?.rrule,
    exdate: Object.values(vEvent?.exdate ?? {}),
  };
}

/** Like 20261216T090000Z */
export const toICalTime = (date: Date) =>
  date.toISOString().replace(/[-:]|\.\d+/g, "");

/**
 * The id Google has for a repeating event's occurrence: the event's and when
 * it starts, or would have if it wasn't moved. An event split off from another
 * by changing "this and following events" has that one's in them.
 */
const getOccurrenceId = (event: StoredGoogleCalendarEvent, start: Date) =>
  `${event.id.replace(/_R\d{8}(T\d{6})?$/, "")}_${
    event.start!.date
      ? format(new TZDate(start, event._io_timeZone), "yyyyMMdd")
      : toICalTime(start)
  }`;

/** An occurrence that was changed or cancelled, so its event doesn't have it */
type ReplacedOccurrence = Pick<
  StoredGoogleCalendarEvent,
  | "recurringEventId"
  | "originalStartTime"
  | "_io_userDataSourceId"
  | "_io_timeZone"
>;

/** What's in the interval of some stored events and their occurrences */
export function* getOccurrencesBetween(
  events: StoredGoogleCalendarEvent[],
  replacedOccurrences: ReplacedOccurrence[],
  interval: Interval<Date, Date>,
): Generator<CalendarEvent> {
  for (const storedEvent of events) {
    if (storedEvent.status === "cancelled") continue;

    const event = toCalendarEvent(storedEvent);
    if (!storedEvent.recurrence) {
      if (areIntervalsOverlapping(event, interval)) yield event;
      continue;
    }

    const { rrule, exdate } = parseRecurrence(storedEvent);
    for (const occurrence of replacedOccurrences) {
      if (
        occurrence.recurringEventId === storedEvent.id &&
        occurrence._io_userDataSourceId === storedEvent._io_userDataSourceId &&
        occurrence.originalStartTime
      ) {
        exdate.push(
          toDate(occurrence.originalStartTime, occurrence._io_timeZone),
        );
      }
    }
    for (const start of [
      // Which getRepeatStarts leaves out
      ...(exdate.some((date) => date.getTime() === event.start.getTime())
        ? []
        : [event.start]),
      ...(rrule ? getRepeatStarts({ ...event, rrule, exdate }, interval) : []),
    ]) {
      const occurrence = {
        ...event,
        id: getOccurrenceId(storedEvent, start),
        seriesId: storedEvent.id,
        start,
        end: getRepeatEnd(event, start, storedEvent._io_timeZone),
      };
      if (areIntervalsOverlapping(occurrence, interval)) yield occurrence;
    }
  }
}

/** Those changed last first, as an event can differ between calendars */
export async function* getUserGoogleCalendarEventsBetween(
  user: IUser,
  interval: Interval<Date, Date>,
  { includeSpanning = true, text, unrepeatedIn }: IcalBetweenOptions = {},
) {
  // The latest first
  const parts = (unrepeatedIn ?? [interval]).toSorted(
    (a, b) => b.start.getTime() - a.start.getTime(),
  );
  const [events, replacedOccurrences] = await Promise.all([
    GoogleCalendarEvents.find(
      {
        _io_userId: user.id,
        ...(text ? { summary: summaryMatching(text) } : undefined),
        // The iCal feed doesn't have these, which are the contacts'
        eventType: { $ne: "birthday" },
        $or: [
          ...parts.flatMap(({ start, end }, i) => [
            { _io_start: { $gte: start, $lte: end } },
            { _io_end: { $gte: start, $lte: end } },
            ...(includeSpanning
              ? [
                  {
                    // Those that span a part are only looked for back to the
                    // part before it. What started earlier spans that one too
                    // and is found there, so no event is read for more than
                    // one of them
                    _io_start: {
                      $lte: start,
                      ...(parts[i + 1] && { $gt: parts[i + 1]!.start }),
                    },
                    _io_end: { $gte: end },
                  },
                ]
              : []),
          ]),
          // The repeating ones, few enough to find their repeats here. By type
          // rather than $exists, for the index to only have to look at those
          ...(unrepeatedIn
            ? []
            : [
                {
                  recurrence: { $type: "string" as const },
                  _io_start: { $lte: interval.end },
                  // Nor those that don't stop, which don't have it
                  _io_repeatsUntil: { $not: { $lt: interval.start } },
                },
              ]),
        ],
      },
      { sort: { updated: -1 } },
    ).toArray(),
    // Of any of the user's repeating events, to not wait for those above
    unrepeatedIn
      ? []
      : GoogleCalendarEvents.find(
          {
            _io_userId: user.id,
            recurringEventId: { $type: "string" },
            $nor: [
              // Their events are far shorter, so they'd be over by the interval
              { _io_originalStart: { $lt: subDays(interval.start, 31) } },
              { _io_originalStart: { $gt: interval.end } },
            ],
          },
          {
            projection: {
              _id: 0,
              recurringEventId: 1,
              originalStartTime: 1,
              _io_userDataSourceId: 1,
              _io_timeZone: 1,
            },
          },
        ).toArray(),
  ]);

  yield* getOccurrencesBetween(
    unrepeatedIn
      ? events.filter(
          ({ recurrence, recurringEventId }) =>
            !recurrence && !recurringEventId,
        )
      : events,
    replacedOccurrences,
    interval,
  );
}
