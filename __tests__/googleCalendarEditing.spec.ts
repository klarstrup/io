import { describe, expect, test } from "bun:test";
import { toGoogleCalendarTimes } from "../sources/googleCalendarEditing.server";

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
