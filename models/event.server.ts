import { addDays, endOfDay, type Interval, startOfDay } from "date-fns";
import type { MongoVEvent } from "../lib";
import {
  getReplacedFeedIds,
  getUserGoogleCalendarEventsBetween,
  GoogleCalendarEvents,
} from "../sources/googleCalendar.server";
import {
  getURLsFromString,
  getUserIcalEventsBetween,
  type IcalBetweenOptions,
  IcalEvents,
  isDeclinedByIo,
} from "../sources/ical.server";
import { pick } from "../utils";
import type { ProxyCollection } from "../utils.server";
import type { CalendarEvent } from "./event";
import type { IUser } from "./user";

/**
 * What's in the user's calendars in an interval, without the invitations
 * they've declined. An event that's in several calendars, as when an invite is
 * sent to more than one of them, is there once, as it was last changed.
 */
export async function getUserEventsBetween(
  user: IUser,
  interval: Interval<Date, Date>,
  options?: IcalBetweenOptions,
) {
  const [googleCalendarEvents, icalEvents] = await Promise.all([
    Array.fromAsync(
      getUserGoogleCalendarEventsBetween(user, interval, options),
    ),
    Array.fromAsync(
      getUserIcalEventsBetween(user, interval, options),
      (event): CalendarEvent => ({
        id: event.uid,
        uid: event.uid,
        summary: event.summary,
        description: event.description,
        location: event.location,
        // Some have an object with parameters
        url:
          typeof event.url === "string"
            ? event.url
            : (getURLsFromString(event.description ?? "")[0] ?? null),
        start: event.start,
        end: event.end,
        datetype: event.datetype,
        transparency: event.transparency,
        isDeclined: isDeclinedByIo(event),
        dataSourceIds: event._io_userDataSourceId
          ? [event._io_userDataSourceId]
          : [],
        seriesId: event.seriesUid,
        guests: [],
        isOrganizer: false,
        editableIn: null,
        version: null,
        response: null,
      }),
    ),
  ]);
  const replacedFeedIds = getReplacedFeedIds(user);
  const ownEmails = new Set(
    googleCalendarEvents.flatMap(({ guests }) =>
      guests.filter(({ isSelf }) => isSelf).map(({ email }) => email),
    ),
  );

  const events: CalendarEvent[] = [];
  for (const event of [
    ...googleCalendarEvents,
    ...icalEvents.filter(
      ({ dataSourceIds: [id] }) => !id || !replacedFeedIds.includes(id),
    ),
  ]) {
    if (event.isDeclined) continue;
    const sameEvent = events.find(
      ({ id, uid, start }) =>
        id === event.id ||
        (uid === event.uid && start.getTime() === event.start.getTime()),
    );
    if (sameEvent) {
      sameEvent.dataSourceIds = [
        ...sameEvent.dataSourceIds,
        ...event.dataSourceIds,
      ];
      // It's an invitation in the user's other calendars when it's their own in
      // one of them, which is then the one to change it in
      if (event.isOrganizer && !sameEvent.isOrganizer) {
        Object.assign(
          sameEvent,
          pick(event, "id", "isOrganizer", "editableIn", "version", "response"),
        );
      }
    } else {
      events.push({
        ...event,
        guests: event.guests.map((guest) => ({
          ...guest,
          isSelf: ownEmails.has(guest.email),
        })),
      });
    }
  }
  return events;
}

/** When an event with an id from getUserEventsBetween is, roughly */
async function getEventInterval(user: IUser, id: string) {
  const [googleCalendarEvent, icalEvent] = await Promise.all([
    GoogleCalendarEvents.findOne(
      { _io_userId: user.id, id, recurrence: { $exists: false } },
      { projection: { _io_start: 1, _io_end: 1 } },
    ),
    (IcalEvents as ProxyCollection<MongoVEvent>).findOne(
      { _io_userId: user.id, uid: id, type: "VEVENT" },
      { projection: { start: 1, end: 1 } },
    ),
  ]);
  const start = googleCalendarEvent?._io_start ?? icalEvent?.start;
  const end = googleCalendarEvent?._io_end ?? icalEvent?.end;
  if (start && end) return { start: startOfDay(start), end: endOfDay(end) };

  // A repeat of an event isn't stored by itself, but its id says when it is:
  // Google's end with its start, in UTC, or its date when it's all day
  const occurrence = /_(\d{4})(\d{2})(\d{2})(?:T\d{6}Z)?$/.exec(id);
  if (occurrence) {
    const [year, month, date] = occurrence.slice(1).map(Number);
    const day = new Date(Date.UTC(year!, month! - 1, date));
    // Any time zone's
    return { start: addDays(day, -1), end: addDays(day, 2) };
  }

  // While getUserIcalEventsBetween puts its start date in front of the event's
  // uid, in toLocaleDateString's format. Which number is which in that, e.g.
  // 11/22/2001?
  const exampleDate = new Date(2001, 10, 22).toLocaleDateString();
  const order = exampleDate.match(/\d+/g)!;
  const match = new RegExp(
    `^${exampleDate.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\d+/g, "(\\d+)")}-`,
  ).exec(id);
  if (!match) return null;

  const number = (example: string) => Number(match[order.indexOf(example) + 1]);
  const day = new Date(number("2001"), number("11") - 1, number("22"));
  if (Number.isNaN(day.getTime())) return null;
  return { start: startOfDay(day), end: endOfDay(day) };
}

export async function getUserEvent(user: IUser, id: string) {
  const interval = await getEventInterval(user, id);
  if (!interval) return null;
  const events = await getUserEventsBetween(user, interval);
  return events.find((event) => event.id === id) ?? null;
}
