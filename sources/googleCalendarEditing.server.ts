import { TZDate } from "@date-fns/tz";
import { waitUntil } from "@vercel/functions";
import { addDays, format } from "date-fns";
import { millisecondsInDay } from "date-fns/constants";
import { GraphQLError } from "graphql";
import { ObjectId } from "mongodb";
import { ensureGoogleAuth } from "../auth";
import { GQEventScope } from "../graphql.generated/graphql";
import type { CalendarEvent } from "../models/event";
import { getUserEvent } from "../models/event.server";
import type { IUser } from "../models/user";
import { Accounts } from "../models/user.server";
import { DEFAULT_TIMEZONE, omit, pick } from "../utils";
import { DataSource } from "./dataSource";
import {
  fetchGoogleCalendar,
  GoogleCalendarError,
  type GoogleCalendarEvent,
  GoogleCalendarEvents,
  type GoogleCalendarIoMeta,
  parseRecurrence,
  storeGoogleCalendarEvents,
  type StoredGoogleCalendarEvent,
  toICalTime,
} from "./googleCalendar.server";
import { syncGoogleCalendars } from "./googleCalendarSync.server";
import { fromWallClock, getRepeatStarts, toWallClock } from "./ical";
import { notifyUserDataChanged } from "./utils.server";

/** What's picked in a form, like 2026-12-16T09:00, or 2026-12-16 for all day */
interface EventTimes {
  start: string;
  /** The last day itself, for an all-day event */
  end: string;
  timeZone: string;
}

/** What to change of an event, or to make one of */
interface EventData extends Partial<EventTimes> {
  summary?: string;
  location?: string;
  description?: string;
  transparency?: string;
}

const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** The moment it's that date and time in a time zone */
const toZonedDate = (time: string, timeZone: string) => {
  const [year, month, ...rest] = time.split(/\D/).map(Number);
  const [day, hours = 0, minutes = 0] = rest;
  return new TZDate(year!, month! - 1, day!, hours, minutes, timeZone);
};

/** Null if they aren't times, or the end isn't after the start */
export const toGoogleCalendarTimes = ({ start, end, timeZone }: EventTimes) => {
  if (dayPattern.test(start) && dayPattern.test(end) && start <= end) {
    const dayAfter = addDays(toZonedDate(end, "UTC"), 1);
    return {
      // With null for what an event that had a time keeps otherwise
      start: { date: start, dateTime: null, timeZone: null },
      end: {
        date: format(dayAfter, "yyyy-MM-dd"),
        dateTime: null,
        timeZone: null,
      },
    };
  }
  if (timePattern.test(start) && timePattern.test(end) && start < end) {
    return {
      start: { date: null, dateTime: `${start}:00`, timeZone },
      end: { date: null, dateTime: `${end}:00`, timeZone },
    };
  }
  return null;
};

/**
 * A repeating event's times and recurrence, for all of it to move along with
 * one occurrence, or from that one on. Null if its rule can't say that.
 */
export function moveSeries(
  series: StoredGoogleCalendarEvent,
  occurrenceStart: Date,
  times: EventTimes | null,
  {
    isFollowing = false,
    cancelled = [],
  }: {
    isFollowing?: boolean;
    /** Occurrences that would be back if they're not left out here */
    cancelled?: Date[];
  } = {},
) {
  const isAllDay = Boolean(series.start!.date);
  if (times && isAllDay !== dayPattern.test(times.start)) return null;

  const timeZone = (!isAllDay && series.start!.timeZone) || series._io_timeZone;
  const toClock = (date: Date) => toWallClock(date, timeZone).getTime();
  const toPicked = (time: string) =>
    toClock(toZonedDate(time, isAllDay ? timeZone : times!.timeZone));
  const oldStart = toClock(occurrenceStart);
  const shift = times ? toPicked(times.start) - oldStart : 0;
  const length = times
    ? toPicked(times.end) -
      toPicked(times.start) +
      (isAllDay ? millisecondsInDay : 0)
    : // Stored a millisecond before it ends
      toClock(series._io_end!) + 1 - toClock(series._io_start!);
  const start = (isFollowing ? oldStart : toClock(series._io_start!)) + shift;

  const { rrule, exdate } = parseRecurrence(series);
  let rule = series.recurrence!.find((line) => line.startsWith("RRULE"))!;
  const toRuleTime = (clock: number) =>
    isAllDay
      ? toICalTime(new Date(clock)).slice(0, 8)
      : toICalTime(fromWallClock(new Date(clock), timeZone));
  if (shift && rrule?.options.until) {
    rule = rule.replace(
      /(?<=UNTIL=)\w+/,
      toRuleTime(rrule.options.until.getTime() + shift),
    );
  }
  if (isFollowing) {
    const first = { start: series._io_start!, end: series._io_start! };
    rule = rule.replace(/(?<=COUNT=)\d+/, (count) => {
      // Leaves out the first but not this one, so it's as many as before it
      const repeatStarts = getRepeatStarts(
        { ...first, rrule: rrule! },
        { ...first, end: occurrenceStart },
      );
      return `${Number(count) - repeatStarts.length}`;
    });
  }
  const isOtherDay =
    Math.floor(oldStart / millisecondsInDay) !==
    Math.floor((oldStart + shift) / millisecondsInDay);
  if (isOtherDay) {
    // Goes by the day it starts on without
    rule = rule.replace(/;BYDAY=[A-Z]{2}(?=;|$)/, "");
    if (/[:;]BY/.test(rule)) return null;
  }

  const toTime = (clock: number) => {
    const time = new Date(clock).toISOString();
    return isAllDay
      ? { date: time.slice(0, 10) }
      : { dateTime: time.slice(0, 19), timeZone };
  };
  return {
    start: toTime(start),
    end: toTime(start + length),
    recurrence: [
      rule,
      ...[...exdate, ...cancelled].map(
        (date) =>
          `EXDATE${isAllDay ? ";VALUE=DATE" : ""}:${toRuleTime(toClock(date) + shift)}`,
      ),
    ],
  };
}

/** What has a repeating event end before one of its occurrences */
export const endSeries = (
  series: StoredGoogleCalendarEvent,
  occurrenceStart: Date,
) => {
  const until = series.start!.date
    ? format(
        addDays(new TZDate(occurrenceStart, series._io_timeZone), -1),
        "yyyyMMdd",
      )
    : toICalTime(new Date(occurrenceStart.getTime() - 1000));
  return {
    ...pick(series, "start", "end"),
    recurrence: series.recurrence!.map((line) =>
      line.startsWith("RRULE")
        ? `${line.replace(/;(COUNT|UNTIL)=[^;]*/g, "")};UNTIL=${until}`
        : line,
    ),
  };
};

/** What the popup has something to say about, by these codes */
const eventChangedError = () =>
  new GraphQLError("It was changed in Google Calendar in the meantime", {
    extensions: { code: "EVENT_CHANGED" },
  });
const permissionError = () =>
  new GraphQLError("io isn't allowed to change your Google Calendar yet", {
    extensions: { code: "CALENDAR_PERMISSION_NEEDED" },
  });

export const canEditGoogleCalendars = async (userId: string) => {
  const account = await Accounts.findOne(
    {
      userId: new ObjectId(userId) as unknown as string,
      providerId: "google",
    },
    { projection: { scope: 1 } },
  );
  // Either by spaces, as Google has them, or by commas, as better-auth does
  return Boolean(
    account?.scope
      ?.split(/[\s,]+/)
      .includes("https://www.googleapis.com/auth/calendar.events"),
  );
};

/** Makes a change in one of the user's calendars in Google Calendar */
async function changeGoogleCalendar(
  user: IUser,
  dataSourceId: string,
  /** None to add one */
  eventId: string | null,
  change: NonNullable<Parameters<typeof fetchGoogleCalendar>[3]>,
  { isTellingGuests = false } = {},
) {
  const dataSource = user.dataSources?.find(({ id }) => id === dataSourceId);
  const calendarId =
    dataSource?.source === DataSource.GoogleCalendar &&
    dataSource.config.sync?.calendarId;
  if (!calendarId) throw new GraphQLError("Its calendar isn't synced anymore");
  const { token } = await (await ensureGoogleAuth(user.id)).getAccessToken();

  try {
    return await fetchGoogleCalendar<GoogleCalendarEvent>(
      token!,
      `calendars/${encodeURIComponent(calendarId)}/events${eventId ? `/${encodeURIComponent(eventId)}` : ""}`,
      {
        sendUpdates: isTellingGuests ? "all" : "none",
        // It'd go without its video call
        ...(!eventId && { conferenceDataVersion: "1" }),
      },
      change,
    );
  } catch (error) {
    if (!(error instanceof GoogleCalendarError)) throw error;
    if (error.status === 403 && /insufficient/i.test(error.message)) {
      throw permissionError();
    }
    // It isn't there anymore, or not as it was when it was last synced
    if ([404, 410, 412].includes(error.status)) {
      await Array.fromAsync(syncGoogleCalendars(user)).catch(console.error);
      throw eventChangedError();
    }
    throw error;
  }
}

/** Tells open pages about a change, and gets what else Google made of it */
const refreshAfterChange = (user: IUser) =>
  waitUntil(
    notifyUserDataChanged(user.id, "io")
      .then(() => Array.fromAsync(syncGoogleCalendars(user)))
      .catch((error: unknown) =>
        console.error("Failed to sync after a change:", error),
      ),
  );

const getIoMeta = (event: StoredGoogleCalendarEvent): GoogleCalendarIoMeta =>
  pick(
    event,
    "_io_userId",
    "_io_userDataSourceId",
    "_io_timeZone",
    "_io_isWritable",
  );

/** An event and the one it's an occurrence of, in each calendar they're in */
const getStoredEvents = (user: IUser, { id, seriesId }: CalendarEvent) =>
  GoogleCalendarEvents.find({
    _io_userId: user.id,
    id: { $in: seriesId ? [id, seriesId] : [id] },
  }).toArray();

/**
 * Stores a changed event in its calendar, and in the user's others that have it,
 * as Google may take a moment to change it there
 */
async function storeChange(
  event: GoogleCalendarEvent,
  dataSourceId: string,
  storedEvents: Awaited<ReturnType<typeof getStoredEvents>>,
) {
  const copies = storedEvents.filter(
    ({ id, _io_userDataSourceId }) =>
      id === event.id ||
      // It's only just become different from the rest
      (id === event.recurringEventId &&
        !storedEvents.some(
          (other) =>
            other.id === event.id &&
            other._io_userDataSourceId === _io_userDataSourceId,
        )),
  );
  for (const copy of copies) {
    await storeGoogleCalendarEvents(
      [
        copy._io_userDataSourceId === dataSourceId
          ? event
          : {
              ...omit(copy, "_id", "recurrence", "_io_repeatsUntil"),
              ...pick(
                event,
                "id",
                "recurrence",
                "recurringEventId",
                "originalStartTime",
                "summary",
                "location",
                "description",
                "start",
                "end",
              ),
            },
      ],
      getIoMeta(copy),
    );
  }
}

/** The event, if it can be changed and the user has seen it as it is now */
async function getEditableEvent(user: IUser, id: string, version: string) {
  const event = await getUserEvent(user, id);
  if (!event || (event.version && event.version !== version)) {
    throw eventChangedError();
  }
  const { editableIn } = event;
  if (!editableIn) throw new GraphQLError("This event can't be changed here");

  return {
    event,
    editableIn,
    storedEvents: await getStoredEvents(user, event),
  };
}

const toGoogleCalendarFields = (data: EventData) => ({
  ...pick(data, "summary", "location", "description"),
  ...(data.transparency && {
    transparency:
      data.transparency === "TRANSPARENT" ? "transparent" : "opaque",
  }),
});

const getTimes = (user: IUser, { start, end, timeZone }: EventData) =>
  start && end
    ? { start, end, timeZone: timeZone || user.timeZone || DEFAULT_TIMEZONE }
    : null;

const findEtag = (
  storedEvents: StoredGoogleCalendarEvent[],
  eventId: string,
  dataSourceId: string,
) =>
  storedEvents.find(
    ({ id, _io_userDataSourceId }) =>
      id === eventId && _io_userDataSourceId === dataSourceId,
  )?.etag;

/** The series to change for more than the one occurrence, if that's asked */
function getSeries(
  {
    event,
    editableIn,
    storedEvents,
  }: Awaited<ReturnType<typeof getEditableEvent>>,
  scope: GQEventScope | null | undefined,
) {
  if (!scope || scope === GQEventScope.One) return null;
  const findStored = (id: string | null) =>
    storedEvents.find(
      (stored) =>
        stored.id === id && stored._io_userDataSourceId === editableIn,
    );
  const series = findStored(event.seriesId);
  if (!series) throw new GraphQLError("The rest of them aren't in io");
  // By the rule, for one that was moved from there
  const occurrenceStart =
    findStored(event.id)?._io_originalStart ?? event.start;
  return {
    series,
    occurrenceStart,
    isFollowing:
      scope === GQEventScope.Following && occurrenceStart > series._io_start!,
  };
}

/** Makes an event in one of the user's calendars, and returns its id */
export async function createEvent(
  user: IUser,
  input: {
    dataSourceId: string;
    /** A rule as in iCal, like FREQ=WEEKLY;INTERVAL=2 */
    recurrence?: string | null;
    data: EventData;
  },
) {
  const { dataSourceId, recurrence, data } = input;
  const times = getTimes(user, data);
  const googleTimes = times && toGoogleCalendarTimes(times);
  if (!googleTimes) throw new GraphQLError("It has to end after it starts");

  const event = await changeGoogleCalendar(user, dataSourceId, null, {
    method: "POST",
    body: {
      ...toGoogleCalendarFields(data),
      ...googleTimes,
      ...(recurrence && { recurrence: [`RRULE:${recurrence}`] }),
    },
  });
  await storeGoogleCalendarEvents([event], {
    _io_userId: user.id,
    _io_userDataSourceId: dataSourceId,
    // Until the sync has the calendar's own
    _io_timeZone: times.timeZone,
    _io_isWritable: true,
  });
  refreshAfterChange(user);
  return event.id;
}

/** Changes an event, or which occurrences are asked of one that repeats */
export async function updateEvent(
  user: IUser,
  input: {
    id: string;
    /** The event's when it was changed */
    version: string;
    scope?: GQEventScope | null;
    isTellingGuests?: boolean | null;
    data: EventData;
  },
) {
  const { id, version, data } = input;
  const editable = await getEditableEvent(user, id, version);
  const { editableIn, storedEvents } = editable;

  const times = getTimes(user, data);
  const googleTimes = times && toGoogleCalendarTimes(times);
  if (times && !googleTimes)
    throw new GraphQLError("It has to end after it starts");

  const fields = toGoogleCalendarFields(data);
  const change = (
    eventId: string | null,
    change: Parameters<typeof changeGoogleCalendar>[3],
  ) =>
    changeGoogleCalendar(user, editableIn, eventId, change, {
      isTellingGuests: Boolean(input.isTellingGuests),
    });

  const target = getSeries(editable, input.scope);
  if (!target) {
    const changedEvent = await change(id, {
      method: "PATCH",
      body: { ...fields, ...googleTimes },
      // Only Google has that of an occurrence that's like the rest
      etag: findEtag(storedEvents, id, editableIn),
    });
    await storeChange(changedEvent, editableIn, storedEvents);
    refreshAfterChange(user);
    return getUserEvent(user, id);
  }

  const { series, occurrenceStart, isFollowing } = target;
  let newTimes: ReturnType<typeof moveSeries> | undefined;
  if (times || isFollowing) {
    const cancelled = await GoogleCalendarEvents.find({
      _io_userDataSourceId: editableIn,
      recurringEventId: series.id,
      status: "cancelled",
    }).toArray();
    newTimes = moveSeries(series, occurrenceStart, times, {
      isFollowing,
      cancelled: cancelled.map((event) => event._io_originalStart!),
    });
    if (!newTimes) {
      throw new GraphQLError("Only a single event can be moved like that");
    }
  }

  // Google can only end a series, for those after to go on in a new one
  const newSeries =
    isFollowing &&
    (await change(null, {
      method: "POST",
      body: {
        ...Object.fromEntries(
          Object.entries(series).filter(
            ([key]) => !/^(_.*|id|iCalUID|etag|sequence)$/.test(key),
          ),
        ),
        ...fields,
        ...newTimes,
      },
    }));
  try {
    const changedSeries = await change(series.id, {
      method: "PATCH",
      body: isFollowing
        ? endSeries(series, occurrenceStart)
        : { ...fields, ...newTimes },
      etag: series.etag,
    });
    await storeChange(changedSeries, editableIn, storedEvents);
  } catch (error) {
    if (newSeries) {
      await change(newSeries.id, { method: "DELETE" }).catch(console.error);
      refreshAfterChange(user);
    }
    throw error;
  }
  // For what it makes of the occurrences
  await Array.fromAsync(syncGoogleCalendars(user)).catch(console.error);
  refreshAfterChange(user);
  // Not there if it's at another time now, or in the new one
  return getUserEvent(user, id);
}

/** Deletes an event, or which occurrences are asked of one that repeats */
export async function deleteEvent(
  user: IUser,
  input: {
    id: string;
    version: string;
    scope?: GQEventScope | null;
    isTellingGuests?: boolean | null;
  },
) {
  const { id, version } = input;
  const editable = await getEditableEvent(user, id, version);
  const { event, editableIn, storedEvents } = editable;
  if (!event.isOrganizer) {
    throw new GraphQLError("Only who it's by can delete it");
  }

  const target = getSeries(editable, input.scope);
  if (target) {
    const { series, occurrenceStart, isFollowing } = target;
    const changedSeries = await changeGoogleCalendar(
      user,
      editableIn,
      series.id,
      {
        ...(isFollowing
          ? { method: "PATCH", body: endSeries(series, occurrenceStart) }
          : { method: "DELETE" }),
        etag: series.etag,
      },
      { isTellingGuests: Boolean(input.isTellingGuests) },
    );
    if (isFollowing) {
      await storeChange(changedSeries, editableIn, storedEvents);
    } else {
      await GoogleCalendarEvents.deleteMany({
        _io_userId: user.id,
        $or: [{ id: series.id }, { recurringEventId: series.id }],
      });
    }
    await Array.fromAsync(syncGoogleCalendars(user)).catch(console.error);
    refreshAfterChange(user);
    return;
  }

  await changeGoogleCalendar(
    user,
    editableIn,
    id,
    {
      method: "DELETE",
      etag: findEtag(storedEvents, id, editableIn),
    },
    { isTellingGuests: Boolean(input.isTellingGuests) },
  );

  // In the user's other calendars too, which Google may take a moment for
  for (const stored of storedEvents) {
    if (stored.id !== (event.seriesId ?? id)) continue;
    await storeGoogleCalendarEvents(
      [
        {
          id,
          status: "cancelled",
          ...(event.seriesId && {
            recurringEventId: stored.id,
            originalStartTime:
              storedEvents.find(
                (other) => other.id === id && other.originalStartTime,
              )?.originalStartTime ??
              (event.datetype === "date"
                ? {
                    date: format(
                      new TZDate(event.start, stored._io_timeZone),
                      "yyyy-MM-dd",
                    ),
                  }
                : { dateTime: event.start.toISOString() }),
          }),
        },
      ],
      getIoMeta(stored),
    );
  }
  refreshAfterChange(user);
}

/** Answers an invitation, in each of the user's calendars it's in */
export async function respondToEvent(
  user: IUser,
  input: { id: string; response: string; isSeries?: boolean | null },
) {
  const { id, response } = input;
  if (!["accepted", "tentative", "declined"].includes(response)) {
    throw new GraphQLError("That isn't an answer");
  }
  const event = await getUserEvent(user, id);
  if (!event) throw eventChangedError();
  if (!event.response) throw new GraphQLError("This can't be answered here");

  const storedEvents = await getStoredEvents(user, event);
  for (const stored of storedEvents) {
    const isChangedOccurrence = storedEvents.some(
      (other) =>
        other.id === id &&
        other._io_userDataSourceId === stored._io_userDataSourceId,
    );
    // The series has the answer to the occurrences that are like the rest
    if (stored.id !== id && !input.isSeries && isChangedOccurrence) continue;
    const self = stored.attendees?.find(({ self }) => self);
    if (!self || !stored._io_isWritable) continue;

    const answeredSelf = { ...self, responseStatus: response };
    const answeredEvent = await changeGoogleCalendar(
      user,
      stored._io_userDataSourceId,
      input.isSeries ? stored.id : id,
      {
        method: "PATCH",
        // Google leaves the other guests as they are then
        body: { attendeesOmitted: true, attendees: [answeredSelf] },
      },
      // Who it's by, that is
      { isTellingGuests: true },
    );
    await storeGoogleCalendarEvents(
      [
        {
          ...answeredEvent,
          attendees: stored.attendees?.map((attendee) =>
            attendee === self ? answeredSelf : attendee,
          ),
        },
      ],
      getIoMeta(stored),
    );
  }
  refreshAfterChange(user);

  // Not there when it's declined
  return getUserEvent(user, id);
}
