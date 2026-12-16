import { TZDate } from "@date-fns/tz";
import { waitUntil } from "@vercel/functions";
import { addDays, format } from "date-fns";
import { GraphQLError } from "graphql";
import { ObjectId } from "mongodb";
import { ensureGoogleAuth } from "../auth";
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
  storeGoogleCalendarEvents,
  type StoredGoogleCalendarEvent,
} from "./googleCalendar.server";
import { syncGoogleCalendars } from "./googleCalendarSync.server";
import { notifyUserDataChanged } from "./utils.server";

/** What's picked in a form, like 2026-12-16T09:00, or 2026-12-16 for all day */
interface EventTimes {
  start: string;
  /** The last day itself, for an all-day event */
  end: string;
  timeZone: string;
}

/** What to change of an event */
interface EventData extends Partial<EventTimes> {
  summary?: string;
  location?: string;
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
  eventId: string,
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
      `calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      { sendUpdates: isTellingGuests ? "all" : "none" },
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
  ...pick(data, "summary", "location"),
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

/** Changes an event, or the one occurrence of one that repeats */
export async function updateEvent(
  user: IUser,
  input: {
    id: string;
    /** The event's when it was changed */
    version: string;
    isTellingGuests?: boolean | null;
    data: EventData;
  },
) {
  const { id, version, data } = input;
  const { editableIn, storedEvents } = await getEditableEvent(
    user,
    id,
    version,
  );

  const times = getTimes(user, data);
  const googleTimes = times && toGoogleCalendarTimes(times);
  if (times && !googleTimes)
    throw new GraphQLError("It has to end after it starts");

  const changedEvent = await changeGoogleCalendar(
    user,
    editableIn,
    id,
    {
      method: "PATCH",
      body: { ...toGoogleCalendarFields(data), ...googleTimes },
      // Only Google has that of an occurrence that's like the rest
      etag: findEtag(storedEvents, id, editableIn),
    },
    { isTellingGuests: Boolean(input.isTellingGuests) },
  );
  await storeChange(changedEvent, editableIn, storedEvents);
  refreshAfterChange(user);

  return getUserEvent(user, id);
}

/** Deletes an event, or the one occurrence of one that repeats */
export async function deleteEvent(
  user: IUser,
  input: {
    id: string;
    version: string;
    isTellingGuests?: boolean | null;
  },
) {
  const { id, version } = input;
  const { event, editableIn, storedEvents } = await getEditableEvent(
    user,
    id,
    version,
  );
  if (!event.isOrganizer) {
    throw new GraphQLError("Only who it's by can delete it");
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
