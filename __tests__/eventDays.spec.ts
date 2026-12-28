import { describe, expect, test } from "bun:test";
import { getEventDays } from "../models/event";

const timeZone = "Europe/Copenhagen";
const days = (
  start: string,
  end: string,
  datetype: "date" | "date-time" = "date-time",
) =>
  getEventDays(
    { start: new Date(start), end: new Date(end), datetype },
    timeZone,
  );

describe("getEventDays", () => {
  test("an all-day event is on its date, not the day before or after", () => {
    expect(days("2025-12-29T00:00Z", "2025-12-30T00:00Z", "date")).toEqual({
      first: "2025-12-29",
      last: "2025-12-29",
    });
  });

  test("an all-day event from midnight where the user is, is on its date too", () => {
    expect(days("2025-12-28T23:00Z", "2025-12-29T23:00Z", "date")).toEqual({
      first: "2025-12-29",
      last: "2025-12-29",
    });
  });

  test("an all-day event of several days is from its first to its last", () => {
    expect(days("2025-07-01T00:00Z", "2025-07-05T00:00Z", "date")).toEqual({
      first: "2025-07-01",
      last: "2025-07-04",
    });
  });

  test("an evening's event is on its day", () => {
    expect(days("2025-12-29T19:00+01:00", "2025-12-29T21:00+01:00")).toEqual({
      first: "2025-12-29",
      last: "2025-12-29",
    });
  });

  test("a night's small hours are the day before's, as in the diary", () => {
    expect(days("2025-12-30T02:00+01:00", "2025-12-30T04:00+01:00")).toEqual({
      first: "2025-12-29",
      last: "2025-12-29",
    });
  });

  test("one that goes on past the morning is only on the day it starts", () => {
    expect(days("2025-12-29T22:00+01:00", "2025-12-30T06:00+01:00")).toEqual({
      first: "2025-12-29",
      last: "2025-12-29",
    });
  });

  test("one that lasts longer than a day is on each of its days", () => {
    expect(days("2025-07-04T18:00+02:00", "2025-07-06T12:00+02:00")).toEqual({
      first: "2025-07-04",
      last: "2025-07-06",
    });
  });
});
