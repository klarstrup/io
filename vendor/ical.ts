/* eslint-disable @typescript-eslint/no-redundant-type-constituents */
import { tzOffset } from "@date-fns/tz";
import { addMinutes } from "date-fns";
import { RRule } from "rrule";
import { v4 as uuid } from "uuid";
import { DEFAULT_TIMEZONE, isNonEmptyArray } from "../utils";
import zoneTable from "./windowsZones.json" with { type: "json" };

/** **************
 *  A tolerant, minimal icalendar parser
 *  (http://tools.ietf.org/html/rfc5545)
 *
 *  <peterbraden@peterbraden.co.uk>
 * ************* */

/**
 * Response objects
 */
export type CalendarResponse = Record<string, CalendarComponent>;

export type CalendarComponent = VTimeZone | VEvent | VCalendar | VTodo;

export type VTimeZone = TimeZoneProps & TimeZoneDictionary;

interface TimeZoneProps extends BaseComponent {
  type: "VTIMEZONE";
  tzid: string;
  tzurl: string;
}

type TimeZoneDictionary = Record<string, TimeZoneDef | undefined>;

/**
 * Example :
 * TRIGGER:-P15M
 * TRIGGER;RELATED=END:P5M
 * TRIGGER;VALUE=DATE-TIME:19980101T050000Z
 */
type Trigger = string;

/**
 * https://www.kanzaki.com/docs/ical/valarm.html
 */
export interface VAlarm extends BaseComponent {
  type: "VALARM";
  action: "AUDIO" | "DISPLAY" | "EMAIL" | "PROCEDURE";
  trigger: Trigger;
  description?: string;
  /**
   * https://www.kanzaki.com/docs/ical/repeat.html
   */
  repeat?: number;
  /**
   * Time between repeated alarms (if repeat is set)
   * DURATION:PT15M
   */
  duration?: unknown;
  /**
   * Everything except DISPLAY
   * https://www.kanzaki.com/docs/ical/attach.html
   */
  attach: unknown;
  /**
   * For action = email
   */
  summary?: string;

  /**
   * For action = email1
   */
  attendee?: Attendee;
}

export interface VEvent extends BaseComponent {
  type: "VEVENT";
  method: Method;
  dtstamp: DateWithTimeZone;
  uid: string;
  sequence: string;
  transparency: Transparency;
  class: Class;
  summary: string;
  start: DateWithTimeZone;
  datetype: DateType;
  end: DateWithTimeZone;
  location: string;
  description: string;
  url: string;
  completion: string;
  created: DateWithTimeZone;
  lastmodified: DateWithTimeZone;
  rrule?: RRule;
  attendee?: Attendee[] | Attendee;
  recurrences?: Record<string, Omit<VEvent, "recurrences">>;
  status?: VEventStatus;
  categories?: string[];

  // I am not entirely sure about these, leave them as any for now..
  organizer: Organizer;
  exdate?: DateWithTimeZone[];
  geo?: { lat: number; lon: number };
  recurrenceid?: Date;

  alarms?: VAlarm[];
}

export interface VTodo extends BaseComponent {
  uid: string;
  type: "VTODO";
  alarms?: VAlarm[];
  dtstamp: DateWithTimeZone;
  class?: Class;
  completed?: DateWithTimeZone | null;
  created?: DateWithTimeZone;
  description?: string;
  start?: DateWithTimeZone | null;
  geo?: { lat: number; lon: number };
  lastmodified?: DateWithTimeZone;
  organizer?: Organizer;
  percent?: number;
  recurrenceid?: Date;
  sequence?: string;
  recurrences?: Record<string, Omit<VTodo, "recurrences">>;
  status?: "NEEDS-ACTION" | "COMPLETED" | "IN-PROCESS" | "CANCELLED";
  summary?: string | null;
  url?: string;
  rrule?: RRule;
  due?: DateWithTimeZone | null;
  duration?: string; // dur-value
}

/**
 * Contains alls metadata of the Calendar
 */
export interface VCalendar extends BaseComponent {
  type: "VCALENDAR";
  prodid?: string;
  version?: string;
  calscale?: "GREGORIAN" | string;
  method?: Method;
  "WR-CALNAME"?: string;
  "WR-TIMEZONE"?: string;
}

export interface BaseComponent {
  params: unknown[];
}

export interface TimeZoneDef {
  type: "DAYLIGHT" | "STANDARD";
  params: unknown[];
  tzoffsetfrom: string;
  tzoffsetto: string;
  tzname: string;
  start: DateWithTimeZone;
  dateType: DateType;
  rrule: string;
  rdate: string | string[];
}

type Property<A> = PropertyWithArgs<A> | string;

interface PropertyWithArgs<A> {
  val: string;
  params: A & Record<string, unknown>;
}

export type Organizer = Property<{
  CN?: string;
}>;

export type Attendee = Property<{
  CUTYPE?: AttendeeCUType;
  ROLE?: AttendeeRole;
  PARTSTAT?: AttendeePartStat;
  RSVP?: boolean;
  CN?: string;
  "X-NUM-GUESTS"?: number;
}>;

export type AttendeeCUType =
  "INDIVIDUAL" | "UNKNOWN" | "GROUP" | "ROOM" | string;
export type AttendeeRole =
  "CHAIR" | "REQ-PARTICIPANT" | "NON-PARTICIPANT" | string;
export type AttendeePartStat =
  "NEEDS-ACTION" | "ACCEPTED" | "DECLINED" | "TENTATIVE" | "DELEGATED";

export type DateWithTimeZone = Date & { tz?: string };
export type DateType = "date-time" | "date";
export type Transparency = "TRANSPARENT" | "OPAQUE";
export type Class = "PUBLIC" | "PRIVATE" | "CONFIDENTIAL";
export type Method =
  | "PUBLISH"
  | "REQUEST"
  | "REPLY"
  | "ADD"
  | "CANCEL"
  | "REFRESH"
  | "COUNTER"
  | "DECLINECOUNTER";
export type VEventStatus = "TENTATIVE" | "CONFIRMED" | "CANCELLED";

// Unescape Text re RFC 4.3.11
const text = (t = "") =>
  !t.includes("\\") && !t.startsWith('"')
    ? t
    : t
        .replace(/\\,/g, ",")
        .replace(/\\;/g, ";")
        .replace(/\\[nN]/g, "\n")
        .replace(/\\\\/g, "\\")
        .replace(/^"(.*)"$/, "$1");

const parseValue = (value: string) => {
  if (value === "TRUE") return true;

  if (value === "FALSE") return false;

  const number = Number(value);
  if (!Number.isNaN(number)) return number;

  // Remove quotes if found
  value = value.replace(/^"(.*)"$/, "$1");

  return value;
};

const parseParameters = (p: string[]) => {
  const out: Record<string, string | number | boolean> = {};
  for (const element of p) {
    if (element.includes("=")) {
      const [head, ...tail] = element.split("=");

      out[head!] = parseValue(tail.join("="));
    }
  }

  return out;
};

const storeValueParameter =
  (name: string) =>
  <Component extends BaseComponent | CalendarResponse>(
    value: Property<unknown> | DateWithTimeZone,
    curr: Component,
  ) => {
    const current = curr[name as keyof typeof curr];

    if (Array.isArray(current)) {
      current.push(value);
      return curr;
    }

    curr[name] =
      typeof current === "undefined" ? value : ([current, value] as const);

    return curr;
  };

const storeParameter =
  (name: string) =>
  <Component extends BaseComponent | CalendarResponse>(
    value: string,
    parameters: string[],
    curr: Component,
    _stack?: Record<string, CalendarComponent>[],
    _line?: string,
  ) => {
    const data: Property<unknown> =
      isNonEmptyArray(parameters) &&
      !(
        parameters.length === 1 &&
        (parameters[0] === "CHARSET=utf-8" || parameters[0] === "VALUE=TEXT")
      )
        ? { params: parseParameters(parameters), val: text(value) }
        : text(value);

    return storeValueParameter(name)(data, curr);
  };

const addTZ = (dt: DateWithTimeZone, parameters: string[]) => {
  // Date already has a timezone property
  if (dt?.tz) return dt;

  const p = parseParameters(parameters);
  if (parameters && p && dt && typeof p.TZID !== "undefined") {
    dt.tz = getTimeZone(p.TZID.toString()) ?? undefined;
  }

  // Bake the timezone into the date instead of relying on the tz property
  if (dt.tz) {
    const tz = dt.tz;
    dt = addMinutes(dt, -tzOffset(tz, dt));
    dt.tz = tz;
  }

  return dt;
};

const getIanaTZFromMS = (msTZName: keyof typeof zoneTable) => {
  // Get hash entry
  let he = zoneTable[msTZName];
  // Handle comma separated list, if we still don't have a match
  if (!he && msTZName.includes(",")) {
    // Just use the first string in name list
    const firstLocationName = msTZName.split(",")[0]!;
    // Loop thru the zonetable entries, save all that match
    const temporaryLookup = Object.keys(zoneTable).find((tzEntry) =>
      tzEntry.includes(firstLocationName),
    ) as keyof typeof zoneTable | undefined;

    // If we found any
    if (temporaryLookup) he = zoneTable[temporaryLookup];
  }

  // If found return iana name, else null
  return he ? he.iana[0] : null;
};

const resolveTimeZone = (value: string): string | null => {
  const tz = value.replace(/^"(.*)"$/, "$1");

  // Outlook's custom time zones don't say which they are
  if (
    tz === "(no TZ description)" ||
    tz.startsWith("Customized Time Zone") ||
    tz.startsWith("tzone://Microsoft/")
  ) {
    return DEFAULT_TIMEZONE;
  }

  // Windows names, like "Romance Standard Time", and lists of places
  if (tz.includes(" ") || tz.includes(",")) {
    const iana = getIanaTZFromMS(tz as keyof typeof zoneTable);
    if (iana) return iana;
  }

  // Names like "(UTC+01:00) Somewhere" that the table doesn't have: the
  // offset, as an Etc/GMT zone, whose signs are the other way around. Not
  // as "+01:00", as rrule would take its colon for the end of the TZID
  if (tz.startsWith("(")) {
    if (tz.startsWith("(UTC)")) return "Etc/UTC";
    const offset = /^\(UTC([+-])(\d{2}):00\)/.exec(tz);
    return offset
      ? `Etc/GMT${offset[1] === "+" ? "-" : "+"}${Number(offset[2])}`
      : null;
  }

  return Number.isNaN(tzOffset(tz, new Date())) ? null : tz;
};

const timeZones = new Map<string, string | null>();

/**
 * The IANA time zone a TZID or X-WR-TIMEZONE names, or null if it's unknown.
 * Remembered, as finding out is slow and calendars name the same few zones
 * for every date
 */
const getTimeZone = (value: string) => {
  let tz = timeZones.get(value);
  if (tz === undefined) {
    tz = resolveTimeZone(value);
    timeZones.set(value, tz);
  }
  return tz;
};

/**
 * The moment a wall-clock time in a time zone is, in UTC when there's no
 * time zone
 */
const zonedTime = (
  [year, month, day, hours = 0, minutes = 0, seconds = 0]: number[],
  tz: string | null | undefined,
): DateWithTimeZone => {
  const wallClock = Date.UTC(year!, month, day, hours, minutes, seconds);
  let date: DateWithTimeZone = new Date(wallClock);
  if (tz) {
    // The offset at the guess, then at the result, in case a DST change is
    // between them
    const guess = wallClock - tzOffset(tz, date) * 60_000;
    date = new Date(wallClock - tzOffset(tz, new Date(guess)) * 60_000);
    date.tz = tz;
  }
  return date;
};

/**
 * A start plus an RFC 5545 DURATION, like P1DT2H30M: days and weeks in the
 * start's time zone's wall-clock time, so a day is a day across DST changes,
 * and hours, minutes and seconds as elapsed time
 */
const addDuration = (start: DateWithTimeZone, duration: string) => {
  const match =
    /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(
      duration.trim(),
    );
  if (!match) return new Date(start.getTime()) as DateWithTimeZone;

  const [, sign, weeks, days, hours, minutes, seconds] = match;
  const direction = sign === "-" ? -1 : 1;
  const tz = start.tz ?? "UTC";
  const wallClock = new Date(start.getTime() + tzOffset(tz, start) * 60_000);
  wallClock.setUTCDate(
    wallClock.getUTCDate() +
      direction * (Number(weeks ?? 0) * 7 + Number(days ?? 0)),
  );
  const end = zonedTime(
    [
      wallClock.getUTCFullYear(),
      wallClock.getUTCMonth(),
      wallClock.getUTCDate(),
      wallClock.getUTCHours(),
      wallClock.getUTCMinutes(),
      wallClock.getUTCSeconds(),
    ],
    start.tz,
  );
  return new Date(
    end.getTime() +
      direction *
        (Number(hours ?? 0) * 3_600_000 +
          Number(minutes ?? 0) * 60_000 +
          Number(seconds ?? 0) * 1000),
  ) as DateWithTimeZone;
};

/** A moment as its wall-clock time in a time zone, like 20260301T100000 */
const formatWallClock = (date: Date, tz: string) =>
  new Date(date.getTime() + tzOffset(tz, date) * 60_000)
    .toISOString()
    .replace(/[-:]/g, "")
    .slice(0, 15);

const isDateOnly = (value: string, parameters: string[]) =>
  (parameters?.includes("VALUE=DATE") &&
    !parameters.includes("VALUE=DATE-TIME")) ||
  /^\d{8}$/.test(value);

const typeParameter =
  (name: "datetype") =>
  (value: string, parameters: string[], curr: VEvent | VTimeZone) =>
    storeValueParameter(name)(
      isDateOnly(value, parameters) ? "date" : "date-time",
      curr,
    );
/**
 * The first VTIMEZONE added to each component, recorded as they're added. Date
 * properties look up the time zone of the components they're in, and searching
 * a calendar's contents for it made parsing a calendar with thousands of events
 * take seconds: every date searched every event before it.
 */
const firstTimeZones = new WeakMap<object, VTimeZone>();

const dateParameter =
  (
    name:
      | "completed"
      | "exdate"
      | "start"
      | "end"
      | "created"
      | "lastmodified"
      | "dtstamp"
      | "recurrenceid"
      | "due",
  ) =>
  <Component extends BaseComponent | CalendarResponse>(
    value: string,
    parameters: string[],
    curr: Component,
    stack?: Record<string, CalendarComponent>[],
    _line?: string,
  ) => {
    const calendar = stack?.find(
      ({ type }) => type && typeof type === "string" && type === "VCALENDAR",
    ) as VCalendar | undefined;

    const calendarTimeZone = calendar?.["WR-TIMEZONE"];

    // The regex from main gets confused by extra :
    const pi = parameters.indexOf("TZID=tzone");
    if (pi >= 0) {
      // Correct the parameters with the part on the value
      parameters[pi] = parameters[pi]! + ":" + value.split(":")[0]!;
      // Get the date from the field, other code uses the value parameter
      value = value.split(":")[1]!;
    }

    // Get the time zone from the stack
    const vTimezone = stack
      ?.map((item) => firstTimeZones.get(item))
      .find((timeZone) => timeZone !== undefined);

    // If the VTIMEZONE contains multiple TZIDs (against RFC), use last one
    const normalizedTzId =
      vTimezone && "tzid" in vTimezone
        ? Array.isArray(vTimezone.tzid)
          ? vTimezone.tzid.at(-1)
          : vTimezone.tzid
        : null;

    let newDate: string | DateWithTimeZone = text(value);

    // The calendar's time zone, for times that don't say theirs
    const calendarTz =
      (normalizedTzId && getTimeZone(normalizedTzId)) ||
      (calendarTimeZone && getTimeZone(calendarTimeZone)) ||
      null;

    // Process 'VALUE=DATE' and EXDATE
    if (isDateOnly(value, parameters)) {
      const comps = /^(\d{4})(\d{2})(\d{2}).*$/.exec(value);
      if (comps !== null) {
        // Midnight in the calendar's time zone, or else in the TZID's, which
        // addTZ applies, or else in UTC
        newDate = zonedTime(
          [Number(comps[1]), Number(comps[2]) - 1, Number(comps[3])],
          calendarTz,
        );

        return storeValueParameter(name)(addTZ(newDate, parameters), curr);
      }
    }

    // Typical RFC date-time format
    const comps = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/.exec(
      value,
    );
    if (comps !== null) {
      const numbers = comps
        .slice(1, 7)
        .map((n, i) => (i === 1 ? Number(n) - 1 : Number(n)));
      const tzId = parameters
        .find((parameter) => parameter.startsWith("TZID="))
        ?.slice("TZID=".length);

      if (comps[7] === "Z") {
        newDate = zonedTime(numbers, null);
        newDate.tz = "Etc/UTC";
      } else {
        // In its time zone, or else, as for floating times, in the
        // calendar's, or else in the default one
        newDate = zonedTime(
          numbers,
          (tzId && getTimeZone(tzId)) || calendarTz || DEFAULT_TIMEZONE,
        );
      }
    }

    // Store as string - worst case scenario
    return storeValueParameter(name)(
      addTZ(newDate as DateWithTimeZone, parameters),
      curr,
    );
  };

const geoParameter =
  (_name: "geo") =>
  (
    value: string,
    _parameters: string[],
    curr: VEvent,
    _stack?: CalendarComponent[],
    _line?: string,
  ) => {
    const parts = value.split(";");
    curr.geo = { lat: Number(parts[0]), lon: Number(parts[1]) };
    return curr;
  };

const categoriesParameter =
  (_name: "categories") =>
  (
    value: string,
    parameters: string[],
    curr: VEvent,
    _stack: CalendarComponent[],
    _line: string,
  ) => {
    storeParameter("categories")(value, parameters, curr);
    if (curr.categories === undefined) {
      curr.categories = value ? value.split(",").map((s) => s.trim()) : [];
    } else if (value) {
      curr.categories = curr.categories.concat(
        value.split(",").map((s) => s.trim()),
      );
    }

    return curr;
  };

// EXDATE is an entry that represents exceptions to a recurrence rule (ex: "repeat every day except on 7/4").
// The EXDATE entry itself can also contain a comma-separated list, so we make sure to parse each date out separately.
// There can also be more than one EXDATE entries in a calendar record.
// Since there can be multiple dates, we create an array of them.  The index into the array is the ISO string of the date itself, for ease of use.
// i.e. You can check if ((curr.exdate != undefined) && (curr.exdate[date iso string] != undefined)) to see if a date is an exception.
// NOTE: This specifically uses date only, and not time.  This is to avoid a few problems:
//    1. The ISO string with time wouldn't work for "floating dates" (dates without timezones).
//       ex: "20171225T060000" - this is supposed to mean 6 AM in whatever timezone you're currently in
//    2. Daylight savings time potentially affects the time you would need to look up
//    3. Some EXDATE entries in the wild seem to have times different from the recurrence rule, but are still excluded by calendar programs.  Not sure how or why.
//       These would fail any sort of sane time lookup, because the time literally doesn't match the event.  So we'll ignore time and just use date.
//       ex: DTSTART:20170814T140000Z
//             RRULE:FREQ=WEEKLY;WKST=SU;INTERVAL=2;BYDAY=MO,TU
//             EXDATE:20171219T060000
//       Even though "T060000" doesn't match or overlap "T1400000Z", it's still supposed to be excluded?  Odd. :(
// TODO: See if this causes any problems with events that recur multiple times a day.
const exdateParameter =
  (name: "exdate") =>
  (
    value: string,
    parameters: string[],
    curr: VEvent,
    stack?: Record<string, CalendarComponent>[],
    _line?: string,
  ) => {
    curr.exdate = curr.exdate || [];
    const dates = value ? value.split(",").map((s) => s.trim()) : [];
    for (const entry of dates) {
      const exdate = {};
      dateParameter(name)(entry, parameters, exdate, stack);

      const exdateDate = exdate[name] as DateWithTimeZone | undefined;
      if (exdateDate) {
        if (
          "toISOString" in exdateDate &&
          typeof exdateDate.toISOString === "function"
        ) {
          curr.exdate[exdateDate.toISOString().slice(0, 10)] = exdateDate;
        } else {
          throw new TypeError(
            "No toISOString function in exdate[name]" + String(exdateDate),
          );
        }
      }
    }

    return curr;
  };

const objectHandlers = {
  BEGIN(
    component: "VCALENDAR" | "VEVENT" | "VALARM" | "VTIMEZONE" | "VTODO",
    parameters: string[],
    curr: CalendarComponent,
    stack: CalendarComponent[],
    _line?: string,
  ) {
    stack.push(curr);

    return { type: component, params: parameters };
  },
  END(
    value: string,
    parameters: string[],
    curr: CalendarComponent | VAlarm,
    stack: (CalendarComponent | VAlarm)[],
    _line?: string,
  ) {
    // Original end function
    const originalEnd = (
      component: string,
      _parameters_: string[],
      curr: CalendarComponent | VAlarm,
      stack: (CalendarComponent | VAlarm)[],
      _line?: string,
    ) => {
      // Prevents the need to search the root of the tree for the VCALENDAR object
      if (component === "VCALENDAR") {
        // Scan all high level object in curr and drop all strings
        const highLevel = {};
        for (const key of Object.keys(curr)) {
          const object = curr[key as keyof typeof curr];
          if (typeof object === "string") {
            highLevel[key] = object;
            // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
            delete curr[key];
          }
        }

        if (
          "type" in highLevel &&
          highLevel.type &&
          typeof highLevel.type === "string"
        ) {
          curr[highLevel.type.toLowerCase()] = highLevel;
        }
        return curr;
      }
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
      curr = curr as VEvent;

      const parent = stack.pop()!;

      if (!curr.end && curr.start) {
        // RFC5545, 3.6.1
        curr.end =
          "duration" in curr && typeof curr.duration === "string"
            ? addDuration(curr.start, curr.duration)
            : curr.datetype === "date-time"
              ? new Date(curr.start.getTime())
              : addDuration(curr.start, "P1D");
      }

      if (curr.uid) {
        // If this is the first time we run into this UID, just save it.
        if (parent[curr.uid] === undefined) {
          parent[curr.uid] = curr;

          // RFC5545, 3.2
          if ("method" in parent && parent.method) {
            (parent[curr.uid] as typeof curr).method = (
              parent as VCalendar
            ).method!;
          }
        } else if (curr.recurrenceid === undefined) {
          // If we have multiple ical entries with the same UID, it's either going to be a
          // modification to a recurrence (RECURRENCE-ID), and/or a significant modification
          // to the entry (SEQUENCE).

          // TODO: Look into proper sequence logic.

          // If we have the same UID as an existing record, and it *isn't* a specific recurrence ID,
          // not quite sure what the correct behaviour should be.  For now, just take the new information
          // and merge it with the old record by overwriting only the fields that appear in the new record.
          for (const key of Object.keys(curr)) {
            (parent[curr.uid] as typeof curr)[key] =
              curr[key as keyof typeof curr];
          }
        }

        // If we have recurrence-id entries, list them as an array of recurrences keyed off of recurrence-id.
        // To use - as you're running through the dates of an rrule, you can try looking it up in the recurrences
        // array.  If it exists, then use the data from the calendar object in the recurrence instead of the parent
        // for that day.

        // NOTE:  Sometimes the RECURRENCE-ID record will show up *before* the record with the RRULE entry.  In that
        // case, what happens is that the RECURRENCE-ID record ends up becoming both the parent record and an entry
        // in the recurrences array, and then when we process the RRULE entry later it overwrites the appropriate
        // fields in the parent record.

        if (typeof curr.recurrenceid !== "undefined") {
          // TODO:  Is there ever a case where we have to worry about overwriting an existing entry here?

          // Create a copy of the current object to save in our recurrences array.  (We *could* just do par = curr,
          // except for the case that we get the RECURRENCE-ID record before the RRULE record.  In that case, we
          // would end up with a shared reference that would cause us to overwrite *both* records at the point
          // that we try and fix up the parent record.)
          const recurrenceObject = {};
          for (const key of Object.keys(curr)) {
            recurrenceObject[key] = curr[key as keyof typeof curr];
          }

          if (
            "recurrences" in recurrenceObject &&
            typeof recurrenceObject.recurrences !== "undefined"
          ) {
            delete recurrenceObject.recurrences;
          }

          // If we don't have an array to store recurrences in yet, create it.
          if ((parent[curr.uid] as typeof curr).recurrences === undefined) {
            (parent[curr.uid] as typeof curr).recurrences = {};
          }
          // Save off our cloned recurrence object into the array, keyed by date but not time.
          // We key by date only to avoid timezone and "floating time" problems (where the time isn't associated with a timezone).
          // TODO: See if this causes a problem with events that have multiple recurrences per day.
          if (
            curr.recurrenceid instanceof Date &&
            "recurrences" in parent[curr.uid]! &&
            typeof (parent[curr.uid] as typeof curr).recurrences === "object"
          ) {
            // @ts-expect-error - don't care
            (parent[curr.uid] as typeof curr).recurrences![
              curr.recurrenceid
                .toISOString()
                .slice(0, 10) as keyof (typeof curr)["recurrences"]
            ] = recurrenceObject;
          } else {
            // Removed issue 56
            throw new TypeError(
              "No toISOString function in curr.recurrenceid",
              // @ts-expect-error - don't care
              curr.recurrenceid,
            );
          }
        }

        // One more specific fix - in the case that an RRULE entry shows up after a RECURRENCE-ID entry,
        // let's make sure to clear the recurrenceid off the parent field.
        if (
          curr.uid !== "__proto__" &&
          typeof (parent[curr.uid] as typeof curr).rrule !== "undefined" &&
          "recurrenceid" in (parent[curr.uid] as typeof curr) &&
          typeof (parent[curr.uid] as typeof curr).recurrenceid !== "undefined"
        ) {
          delete (parent[curr.uid] as typeof curr).recurrenceid;
        }
      } else if (
        component === "VALARM" &&
        (parent.type === "VEVENT" || parent.type === "VTODO")
      ) {
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
        curr = curr as unknown as VAlarm;
        parent.alarms ??= [];
        parent.alarms.push(curr);
      } else {
        const id: string = uuid();
        parent[id] = curr as BaseComponent;

        // RFC5545, 3.2
        if ("method" in parent && parent.method)
          (parent[id] as VCalendar).method = (parent as VCalendar).method;
      }

      if (
        // VTIMEZONE isn't among the types curr has here
        (curr.type as string) === "VTIMEZONE" &&
        !firstTimeZones.has(parent)
      ) {
        firstTimeZones.set(parent, curr as unknown as VTimeZone);
      }

      return parent;
    };

    // Recurrence rules are only valid for VEVENT, VTODO, and VJOURNAL.
    // More specifically, we need to filter the VCALENDAR type because we might end up with a defined rrule
    // due to the subtypes.

    if (
      (value === "VEVENT" || value === "VTODO" || value === "VJOURNAL") &&
      "rrule" in curr
    ) {
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
      curr = curr as VEvent;
      let rule = curr.rrule as unknown as string;
      if (!rule.includes("DTSTART") && curr.start) {
        // The start's wall-clock time in its time zone, which rrule repeats:
        // in UTC, an all-day event in a time zone east of it starts the day
        // before, which its BYDAY and BYMONTHDAY don't say
        const tz = curr.start.tz || "UTC";
        rule += `;DTSTART;TZID=${tz}:${formatWallClock(curr.start, tz)}`;
        // UNTIL in UTC, as RFC 5545 has it with such a start, as wall-clock
        // time too, as that's what the repeats are compared with
        rule = rule.replace(
          /UNTIL=(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/,
          (_, ...parts: string[]) => {
            const [year, month, ...rest] = parts.slice(0, 6).map(Number);
            const until = new Date(Date.UTC(year!, month! - 1, ...rest));
            return `UNTIL=${formatWallClock(until, tz)}`;
          },
        );
      }
      curr.rrule = RRule.fromString(rule);
    }

    return originalEnd(value, parameters, curr, stack);
  },
  SUMMARY: storeParameter("summary"),
  DESCRIPTION: storeParameter("description"),
  URL: storeParameter("url"),
  UID: storeParameter("uid"),
  LOCATION: storeParameter("location"),
  DTSTART: (
    value: string,
    parameters: string[],
    curr: VEvent | VTimeZone,
    stack: Record<string, CalendarComponent>[],
    _line?: string,
  ) =>
    typeParameter("datetype")(
      value,
      parameters,
      dateParameter("start")(value, parameters, curr, stack),
    ),
  DTEND: dateParameter("end"),
  EXDATE: exdateParameter("exdate"),
  CLASS: storeParameter("class"), // Should there be a space in this property?
  TRANSP: storeParameter("transparency"),
  GEO: geoParameter("geo"),
  "PERCENT-COMPLETE": storeParameter("percent"),
  COMPLETED: dateParameter("completed"),
  CATEGORIES: categoriesParameter("categories"),
  DTSTAMP: dateParameter("dtstamp"),
  CREATED: dateParameter("created"),
  DUE: dateParameter("due"),
  "LAST-MODIFIED": dateParameter("lastmodified"),
  "RECURRENCE-ID": dateParameter("recurrenceid"),
  RRULE(
    value: string,
    _parameters: string[],
    curr: VEvent,
    _stack: CalendarComponent[],
    _line: string,
  ) {
    curr.rrule = value as unknown as RRule; // This is a string, but it will be converted to an RRule object later in the END handler
    return curr;
  },
} as const;

function handleObject(
  name: string,
  value: string,
  parameters: string[],
  ctx: CalendarResponse,
  stack: CalendarResponse[],
  line: string,
): CalendarResponse {
  if (name in objectHandlers) {
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const objectHandler = objectHandlers[name as keyof typeof objectHandlers];
    // @ts-expect-error - this is the rat king
    return objectHandler(value, parameters, ctx, stack, line);
  }

  // Handling custom properties
  if (/X-[\w-]+/.test(name) && stack.length > 0) {
    // Trimming the leading and perform storeParam
    return storeParameter(name.slice(2))(value, parameters, ctx);
  }

  return storeParameter(name.toLowerCase())(value, parameters, ctx);
}

function parseLines(
  lines: string[],
  limit: number,
  ctx: CalendarResponse = {},
  stack: CalendarResponse[] = [],
  lastIndex: number = 0,
): CalendarResponse {
  let limitCounter = 0;

  let i = lastIndex;
  for (let ii = lines.length; i < ii; i++) {
    let l = lines[i]!;
    // Unfold : RFC#3.1
    while (lines[i + 1] && /[ \t]/.test(lines[i + 1]![0]!)) {
      l += lines[i + 1]!.slice(1);
      i++;
    }

    // Remove any double quotes in any tzid statement// except around (utc+hh:mm
    if (l.includes("TZID=") && !l.includes('"(')) l = l.replace(/"/g, "");

    const exp = /^([\w\d-]+)((?:;[\w\d-]+=(?:(?:"[^"]*")|[^":;]+))*):(.*)$/;
    let kv: string[] | null = l.match(exp);

    // Invalid line - must have k&v
    if (kv === null) continue;

    kv = kv.slice(1);

    const value = kv[kv.length - 1]!;
    const name = kv[0]!;
    const parameters = kv[1] ? kv[1].split(";").slice(1) : [];

    ctx = handleObject(name, value, parameters, ctx, stack, l) || {};
    if (++limitCounter > limit) break;
  }

  if (i >= lines.length) {
    // Type and params are added to the list of items, get rid of them.
    delete ctx.type;
    delete ctx.params;
  }

  return ctx;
}

/**
 * Bump when a change to the parser changes what it gives for the same feed,
 * so the iCal scraper rewrites events it stored with an older one, which it
 * otherwise only does when their LAST-MODIFIED is new. 2: repeat rules in
 * wall-clock time
 */
export const ICAL_PARSER_VERSION = 2;

export function parseICS(string: string): CalendarResponse {
  const lines = string.split(/\r?\n/);

  return parseLines(lines, lines.length);
}
