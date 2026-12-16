import { describe, expect, test } from "bun:test";
import { toStoredEvent } from "../sources/googleCalendar.server";
import {
  endSeries,
  moveSeries,
  toGoogleCalendarTimes,
} from "../sources/googleCalendarEditing.server";

const timeZone = "Europe/Copenhagen";

describe("toGoogleCalendarTimes", () => {
  test("a time goes in the time zone it was picked in", () => {
    expect(
      toGoogleCalendarTimes({
        start: "2026-12-16T09:00",
        end: "2026-12-16T10:30",
        timeZone,
      }),
    ).toEqual({
      // Clears what it had when it took the whole day
      start: { date: null, dateTime: "2026-12-16T09:00:00", timeZone },
      end: { date: null, dateTime: "2026-12-16T10:30:00", timeZone },
    });
  });

  test("a day ends with the one after, in Google", () => {
    expect(
      toGoogleCalendarTimes({
        start: "2026-12-30",
        end: "2026-12-31",
        timeZone,
      }),
    ).toEqual({
      start: { date: "2026-12-30", dateTime: null, timeZone: null },
      end: { date: "2027-01-01", dateTime: null, timeZone: null },
    });
  });

  test.each([
    ["2026-12-16T09:00", "2026-12-16T09:00"],
    ["2026-12-16T09:00", "2026-12-15T10:00"],
    ["2026-12-16", "2026-12-15"],
    ["2026-12-16", "2026-12-16T10:00"],
    ["2026-12-16T09:00", ""],
    ["tomorrow", "later"],
  ])("from %s to %s isn't a time", (start, end) => {
    expect(toGoogleCalendarTimes({ start, end, timeZone })).toBeNull();
  });

  test("a single day is", () => {
    expect(
      toGoogleCalendarTimes({
        start: "2026-12-16",
        end: "2026-12-16",
        timeZone,
      }),
    ).not.toBeNull();
  });
});

const toSeries = (start: string, end: string, recurrence: string[]) =>
  toStoredEvent(
    {
      id: "event-1",
      status: "confirmed",
      start:
        start.length > 10 ? { dateTime: start, timeZone } : { date: start },
      end: end.length > 10 ? { dateTime: end, timeZone } : { date: end },
      recurrence,
    },
    {
      _io_userId: "user",
      _io_userDataSourceId: "source",
      _io_timeZone: timeZone,
      _io_isWritable: true,
    },
  );

describe("moveSeries", () => {
  const weekly = (...recurrence: string[]) =>
    toSeries(
      "2026-12-02T10:00:00+01:00",
      "2026-12-02T11:00:00+01:00",
      recurrence,
    );
  const third = new Date("2026-12-16T09:00:00Z");
  const to = (day: string, start = "12:00", end = "13:00") => ({
    start: `${day}T${start}`,
    end: `${day}T${end}`,
    timeZone,
  });

  test("moves all of it as far as the one", () => {
    expect(
      moveSeries(
        weekly(
          "RRULE:FREQ=WEEKLY;WKST=MO;UNTIL=20270131T225959Z;BYDAY=WE",
          "EXDATE;TZID=Europe/Copenhagen:20261209T100000",
        ),
        third,
        to("2026-12-17", "12:00", "14:00"),
        { cancelled: [new Date("2026-12-23T09:00:00Z")] },
      ),
    ).toEqual({
      start: { dateTime: "2026-12-03T12:00:00", timeZone },
      end: { dateTime: "2026-12-03T14:00:00", timeZone },
      recurrence: [
        "RRULE:FREQ=WEEKLY;WKST=MO;UNTIL=20270202T005959Z",
        "EXDATE:20261210T110000Z",
        "EXDATE:20261224T110000Z",
      ],
    });
  });

  test("or goes on from the one, for as many as were left", () => {
    expect(
      moveSeries(weekly("RRULE:FREQ=WEEKLY;COUNT=10;BYDAY=WE"), third, null, {
        isFollowing: true,
      }),
    ).toEqual({
      start: { dateTime: "2026-12-16T10:00:00", timeZone },
      end: { dateTime: "2026-12-16T11:00:00", timeZone },
      recurrence: ["RRULE:FREQ=WEEKLY;COUNT=8;BYDAY=WE"],
    });
  });

  test("keeps to its time of day across DST", () => {
    expect(
      moveSeries(
        toSeries("2026-07-01T10:00:00+02:00", "2026-07-01T11:00:00+02:00", [
          "RRULE:FREQ=WEEKLY",
        ]),
        third,
        to("2026-12-16"),
      ),
    ).toMatchObject({ start: { dateTime: "2026-07-01T12:00:00", timeZone } });
  });

  test("an all-day one moves by days", () => {
    expect(
      moveSeries(
        toSeries("2026-12-02", "2026-12-03", [
          "RRULE:FREQ=WEEKLY;UNTIL=20270106",
          "EXDATE;VALUE=DATE:20261209",
        ]),
        new Date("2026-12-15T23:00:00Z"),
        { start: "2026-12-17", end: "2026-12-18", timeZone },
      ),
    ).toEqual({
      start: { date: "2026-12-03" },
      end: { date: "2026-12-05" },
      recurrence: [
        "RRULE:FREQ=WEEKLY;UNTIL=20270107",
        "EXDATE;VALUE=DATE:20261210",
      ],
    });
  });

  test.each([
    "RRULE:FREQ=MONTHLY;BYDAY=3WE",
    "RRULE:FREQ=MONTHLY;BYMONTHDAY=16",
    "RRULE:FREQ=WEEKLY;BYDAY=MO,WE",
  ])("%s can't move to another day, but to another time", (rule) => {
    expect(moveSeries(weekly(rule), third, to("2026-12-17"))).toBeNull();
    expect(
      moveSeries(weekly(rule), third, to("2026-12-16"))?.recurrence,
    ).toEqual([rule]);
  });

  test("doesn't become all-day", () => {
    const day = { start: "2026-12-16", end: "2026-12-16", timeZone };
    expect(moveSeries(weekly("RRULE:FREQ=WEEKLY"), third, day)).toBeNull();
  });
});

test("endSeries ends it right before, or the day before for all-day ones", () => {
  expect(
    endSeries(
      toSeries("2026-12-02T10:00:00+01:00", "2026-12-02T11:00:00+01:00", [
        "RRULE:FREQ=WEEKLY;UNTIL=20270131T225959Z;BYDAY=WE",
      ]),
      new Date("2026-12-16T09:00:00Z"),
    ).recurrence,
  ).toEqual(["RRULE:FREQ=WEEKLY;BYDAY=WE;UNTIL=20261216T085959Z"]);
  expect(
    endSeries(
      toSeries("2026-12-02", "2026-12-03", ["RRULE:FREQ=WEEKLY;COUNT=3"]),
      new Date("2026-12-15T23:00:00Z"),
    ).recurrence,
  ).toEqual(["RRULE:FREQ=WEEKLY;UNTIL=20261215"]);
});
