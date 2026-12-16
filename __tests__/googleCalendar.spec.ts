import { describe, expect, test } from "bun:test";
import { DataSource } from "../sources/dataSource";
import {
  getOccurrencesBetween,
  getReplacedFeedIds,
  type GoogleCalendarEvent,
  toStoredEvent,
} from "../sources/googleCalendar.server";
import type { UserDataSource } from "../sources/utils";
import { pick } from "../utils";

const event = (fields: Partial<GoogleCalendarEvent>): GoogleCalendarEvent => ({
  id: "event-1",
  iCalUID: "event-1@google.com",
  status: "confirmed",
  summary: "Test",
  start: {
    dateTime: "2026-03-02T10:00:00+01:00",
    timeZone: "Europe/Copenhagen",
  },
  end: { dateTime: "2026-03-02T11:00:00+01:00", timeZone: "Europe/Copenhagen" },
  ...fields,
});

const ioMeta = {
  _io_userId: "user",
  _io_userDataSourceId: "source",
  _io_timeZone: "Europe/Copenhagen",
  _io_isWritable: true,
};

/** What the diary gets of them, in 2026 unless they're looked for elsewhere */
const occurrencesOf = (
  events: GoogleCalendarEvent[],
  interval = { start: new Date("2026-01-01"), end: new Date("2026-12-31") },
) => {
  const storedEvents = events.map((event) => toStoredEvent(event, ioMeta));
  return [
    ...getOccurrencesBetween(
      storedEvents,
      storedEvents.filter((event) => event.recurringEventId),
      interval,
    ),
  ];
};

/** As wall-clock time in Copenhagen, like 2026-03-01 10:00 */
const copenhagen = (date: Date) =>
  date.toLocaleString("sv", { timeZone: "Europe/Copenhagen" }).slice(0, 16);

const startsOf = (...events: GoogleCalendarEvent[]) =>
  occurrencesOf(events).map(({ start }) => copenhagen(start));

describe("getOccurrencesBetween", () => {
  test("an event with a time ends just before its end", () => {
    expect(occurrencesOf([event({ location: "Home" })])).toMatchObject([
      {
        id: "event-1",
        uid: "event-1@google.com",
        summary: "Test",
        location: "Home",
        datetype: "date-time",
        transparency: "OPAQUE",
        start: new Date("2026-03-02T09:00:00Z"),
        end: new Date("2026-03-02T09:59:59.999Z"),
      },
    ]);
  });

  test("an all-day event is from midnight in the calendar's time zone", () => {
    expect(
      occurrencesOf([
        event({ start: { date: "2026-07-01" }, end: { date: "2026-07-03" } }),
      ]),
    ).toMatchObject([
      {
        datetype: "date",
        start: new Date("2026-06-30T22:00:00Z"),
        end: new Date("2026-07-02T21:59:59.999Z"),
      },
    ]);
  });

  test("an all-day event that ends when it starts takes the day", () => {
    expect(
      occurrencesOf([
        event({ start: { date: "2026-07-01" }, end: { date: "2026-07-01" } }),
      ])[0]?.end,
    ).toEqual(new Date("2026-07-01T21:59:59.999Z"));
  });

  test("repeats keep their time of day when the clocks change", () => {
    expect(
      startsOf(event({ recurrence: ["RRULE:FREQ=WEEKLY;COUNT=6"] })),
    ).toEqual([
      "2026-03-02 10:00",
      "2026-03-09 10:00",
      "2026-03-16 10:00",
      "2026-03-23 10:00",
      "2026-03-30 10:00",
      "2026-04-06 10:00",
    ]);
  });

  test("a repeat has its own id and length, long after the event", () => {
    expect(
      occurrencesOf([event({ recurrence: ["RRULE:FREQ=WEEKLY"] })], {
        start: new Date("2027-03-01T09:30:00Z"),
        end: new Date("2027-03-02"),
      }),
    ).toMatchObject([
      {
        id: "event-1_20270301T090000Z",
        uid: "event-1@google.com",
        start: new Date("2027-03-01T09:00:00Z"),
        end: new Date("2027-03-01T09:59:59.999Z"),
      },
    ]);
  });

  test("an all-day repeat ends with its day when the clocks change", () => {
    expect(
      occurrencesOf([
        event({
          start: { date: "2026-02-01" },
          end: { date: "2026-02-02" },
          recurrence: ["RRULE:FREQ=WEEKLY"],
        }),
      ])
        .filter(({ id }) => /_(20260329|20261025)$/.test(id))
        .map(({ end }) => end),
    ).toEqual([
      new Date("2026-03-29T21:59:59.999Z"),
      new Date("2026-10-25T22:59:59.999Z"),
    ]);
  });

  test.each(["20260330", "20260330T235959Z"])(
    "an all-day event repeats on its own weekday, until %s",
    (until) => {
      expect(
        startsOf(
          event({
            start: { date: "2026-03-03" },
            end: { date: "2026-03-04" },
            recurrence: [`RRULE:FREQ=WEEKLY;BYDAY=TU;UNTIL=${until}`],
          }),
        ),
      ).toEqual([
        "2026-03-03 00:00",
        "2026-03-10 00:00",
        "2026-03-17 00:00",
        "2026-03-24 00:00",
      ]);
    },
  );

  test("cancelled occurrences, and those its rules leave out, are gone", () => {
    const cancelled = (originalStart: string): GoogleCalendarEvent => ({
      id: `event-1_${originalStart}`,
      status: "cancelled",
      recurringEventId: "event-1",
      originalStartTime: { dateTime: originalStart },
    });
    expect(
      startsOf(
        event({
          recurrence: [
            "EXDATE;TZID=Europe/Copenhagen:20260309T100000",
            "RRULE:FREQ=WEEKLY;COUNT=5",
          ],
        }),
        cancelled("2026-03-02T10:00:00+01:00"),
        cancelled("2026-03-30T10:00:00+02:00"),
      ),
    ).toEqual(["2026-03-16 10:00", "2026-03-23 10:00"]);
  });

  test("a changed occurrence takes the place of the one it was", () => {
    expect(
      occurrencesOf([
        event({ recurrence: ["RRULE:FREQ=WEEKLY;COUNT=3"] }),
        event({
          id: "event-1_20260309T090000Z",
          recurringEventId: "event-1",
          originalStartTime: { dateTime: "2026-03-09T10:00:00+01:00" },
          summary: "Moved",
          start: { dateTime: "2026-03-10T12:00:00+01:00" },
          end: { dateTime: "2026-03-10T13:00:00+01:00" },
        }),
      ])
        .map(({ summary, start }) => `${copenhagen(start)} ${summary}`)
        .sort(),
    ).toEqual([
      "2026-03-02 10:00 Test",
      "2026-03-10 12:00 Moved",
      "2026-03-16 10:00 Test",
    ]);
  });

  test("a cancelled occurrence stays in another calendar with the event", () => {
    const repeating = event({ recurrence: ["RRULE:FREQ=WEEKLY;COUNT=2"] });
    const cancelled: GoogleCalendarEvent = {
      id: "event-1_20260309T090000Z",
      status: "cancelled",
      recurringEventId: "event-1",
      originalStartTime: { dateTime: "2026-03-09T10:00:00+01:00" },
    };
    const occurrences = [
      ...getOccurrencesBetween(
        [
          toStoredEvent(repeating, ioMeta),
          toStoredEvent(repeating, {
            ...ioMeta,
            _io_userDataSourceId: "other",
          }),
        ],
        [toStoredEvent(cancelled, ioMeta)],
        { start: new Date("2026-03-09"), end: new Date("2026-03-10") },
      ),
    ];
    expect(occurrences.map((event) => event.dataSourceIds)).toEqual([
      ["other"],
    ]);
  });

  test("occurrences have the ids Google has for them", () => {
    const idsOf = (fields: Partial<GoogleCalendarEvent>) =>
      occurrencesOf([
        event({ recurrence: ["RRULE:FREQ=WEEKLY;COUNT=2"], ...fields }),
      ]).map(({ id }) => id);
    expect(idsOf({})).toEqual([
      "event-1_20260302T090000Z",
      "event-1_20260309T090000Z",
    ]);
    // Their date in the calendar, which in UTC is the day before
    expect(
      idsOf({ start: { date: "2026-07-01" }, end: { date: "2026-07-02" } }),
    ).toEqual(["event-1_20260701", "event-1_20260708"]);
    // Split off by changing "this and following events"
    expect(idsOf({ id: "event-1_R20260302T090000" })).toEqual([
      "event-1_20260302T090000Z",
      "event-1_20260309T090000Z",
    ]);
  });

  test("an invitation to only some occurrences doesn't need the event", () => {
    expect(
      startsOf(
        event({
          id: "event-1_20260309T090000Z",
          recurringEventId: "event-1",
          originalStartTime: { dateTime: "2026-03-02T10:00:00+01:00" },
        }),
      ),
    ).toEqual(["2026-03-02 10:00"]);
  });

  test("it's declined when io or the calendar it's in did", () => {
    const isDeclined = (
      ...attendees: NonNullable<GoogleCalendarEvent["attendees"]>
    ) => occurrencesOf([event({ attendees })])[0]!.isDeclined;
    const io = "toxicfilafel@gmail.com";
    const someone = "someone@example.com";
    expect(isDeclined({ email: io, responseStatus: "declined" })).toBe(true);
    expect(
      isDeclined({ self: true, email: someone, responseStatus: "declined" }),
    ).toBe(true);
    expect(
      isDeclined(
        { self: true, email: io, responseStatus: "needsAction" },
        { email: someone, responseStatus: "declined" },
      ),
    ).toBe(false);
    expect(isDeclined()).toBe(false);
  });

  test("it can be changed by whom it's of, and answered by whom it isn't", () => {
    const editing = (fields: Partial<GoogleCalendarEvent>, isWritable = true) =>
      pick(
        [
          ...getOccurrencesBetween(
            [
              toStoredEvent(event({ etag: '"1"', ...fields }), {
                ...ioMeta,
                _io_isWritable: isWritable,
              }),
            ],
            [],
            { start: new Date("2026-03-01"), end: new Date("2026-03-04") },
          ),
        ][0]!,
        "editableIn",
        "version",
        "response",
      );
    const ours = { editableIn: "source", version: '"1"', response: null };
    const neither = { editableIn: null, version: null, response: null };
    const organizer = { self: true };
    const attendees = [
      { email: "me@example.com", self: true, responseStatus: "tentative" },
      { email: "you@example.com", responseStatus: "accepted" },
    ];

    expect(editing({})).toEqual(ours);
    expect(editing({ organizer, attendees })).toEqual(ours);
    expect(editing({ organizer, eventType: "birthday" })).toEqual(neither);
    expect(editing({ organizer }, false)).toEqual(neither);
    // Google leaves out that it isn't
    expect(editing({ organizer: {} })).toEqual(neither);
    expect(editing({ organizer: {}, attendees })).toEqual({
      ...neither,
      response: "tentative",
    });
    expect(
      editing({ organizer: {}, attendees, guestsCanModify: true }),
    ).toEqual({ ...ours, response: "tentative" });
    expect(editing({ organizer: {}, attendees }, false)).toEqual(neither);
  });

  test("the video call is its link, unless it's on a service that's gone", () => {
    const url = (fields: Partial<GoogleCalendarEvent>) =>
      occurrencesOf([event(fields)])[0]!.url;
    expect(url({ hangoutLink: "https://meet.google.com/abc" })).toBe(
      "https://meet.google.com/abc",
    );
    expect(
      url({
        conferenceData: {
          entryPoints: [
            { entryPointType: "phone", uri: "tel:+4512345678" },
            { entryPointType: "video", uri: "https://example.zoom.us/j/1" },
          ],
        },
      }),
    ).toBe("https://example.zoom.us/j/1");
    expect(
      url({ hangoutLink: "https://plus.google.com/hangouts/_/abc" }),
    ).toBeNull();
    expect(url({ description: "See https://example.com" })).toBe(
      "https://example.com",
    );
    expect(url({})).toBeNull();
  });
});

describe("toStoredEvent", () => {
  const repeatsUntil = (fields: Partial<GoogleCalendarEvent>) =>
    toStoredEvent(event(fields), ioMeta)._io_repeatsUntil;

  test("a series has when it's over, at most a day or so late", () => {
    for (const recurrence of [
      ["RRULE:FREQ=WEEKLY;UNTIL=20260323T090000Z"],
      ["RRULE:FREQ=WEEKLY;COUNT=4"],
      ["EXDATE:20260309T090000Z", "RRULE:FREQ=WEEKLY;COUNT=4"],
    ]) {
      const until = repeatsUntil({ recurrence })!;
      expect(until >= new Date("2026-03-23T10:00:00Z")).toBe(true);
      expect(until < new Date("2026-03-25T00:00:00Z")).toBe(true);
    }
  });

  test("an all-day series is over when its last repeat is", () => {
    const until = repeatsUntil({
      start: { date: "2026-03-02" },
      end: { date: "2026-03-05" },
      recurrence: ["RRULE:FREQ=WEEKLY;UNTIL=20260309"],
    })!;
    expect(until >= new Date("2026-03-11T23:00:00Z")).toBe(true);
    expect(until < new Date("2026-03-14T00:00:00Z")).toBe(true);
  });

  test("a series cut off before its first repeat still has that", () => {
    const until = repeatsUntil({
      recurrence: ["RRULE:FREQ=WEEKLY;UNTIL=20260101T000000Z"],
    })!;
    expect(until >= new Date("2026-03-02T10:00:00Z")).toBe(true);
  });

  test("an endless series, or a single event, has no such thing", () => {
    expect(repeatsUntil({ recurrence: ["RRULE:FREQ=WEEKLY"] })).toBeUndefined();
    expect(repeatsUntil({})).toBeUndefined();
  });

  test("a changed or cancelled occurrence has when it would have been", () => {
    const occurrence = {
      id: "event-1_20260309T090000Z",
      recurringEventId: "event-1",
      originalStartTime: { dateTime: "2026-03-09T10:00:00+01:00" },
    };
    const originalStart = new Date("2026-03-09T09:00:00Z");
    expect(toStoredEvent(event(occurrence), ioMeta)).toMatchObject({
      _io_originalStart: originalStart,
    });
    expect(
      toStoredEvent({ ...occurrence, status: "cancelled" }, ioMeta),
    ).toMatchObject({ _io_originalStart: originalStart });
  });
});

describe("getReplacedFeedIds", () => {
  const feed = (id: string, url: string) =>
    ({ id, source: DataSource.ICal, config: { url } }) as UserDataSource;
  const feeds = [
    feed(
      "same",
      "https://calendar.google.com/calendar/ical/someone%40example.com/private-123/basic.ics",
    ),
    feed(
      "another",
      "https://calendar.google.com/calendar/ical/work%40example.com/private-123/basic.ics",
    ),
    feed("elsewhere", "https://example.com/calendar.ics"),
    feed("new", ""),
  ];
  const googleCalendar = (isSynced: boolean, paused = false) =>
    ({
      id: "google",
      source: DataSource.GoogleCalendar,
      paused,
      config: {
        calendarId: "someone@example.com",
        sync: isSynced
          ? { calendarId: "someone@example.com", token: "token", version: 1 }
          : null,
      },
    }) as UserDataSource;

  test("is the calendar's own feed, once it has synced", () => {
    const replacedBy = (dataSource: UserDataSource) =>
      getReplacedFeedIds({ dataSources: [...feeds, dataSource] });
    expect(replacedBy(googleCalendar(true))).toEqual(["same"]);
    expect(replacedBy(googleCalendar(false))).toEqual([]);
    expect(replacedBy(googleCalendar(true, true))).toEqual([]);
  });
});
