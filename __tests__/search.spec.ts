import { describe, expect, test } from "bun:test";
import { type CalendarEvent, getEventsByName } from "../models/event";

const now = new Date("2026-12-27T15:00:00Z");

const event = (summary: string, start: string, hours = 1): CalendarEvent => ({
  id: `${summary} ${start}`,
  uid: `${summary} ${start}`,
  summary,
  description: "",
  location: "",
  url: null,
  start: new Date(start),
  end: new Date(new Date(start).getTime() + hours * 3600_000 - 1),
  datetype: "date-time",
  transparency: "OPAQUE",
  isDeclined: false,
  dataSourceIds: [],
  seriesId: null,
  guests: [],
  isOrganizer: false,
  editableIn: null,
  version: null,
  response: null,
});

/** Each name's event and how many there are by it, like "Practice 2026-12-29 ×3" */
const found = (events: CalendarEvent[]) =>
  getEventsByName(events, now).map(
    ({ event, count }) =>
      `${event.summary} ${event.start.toJSON().slice(0, 10)} ×${count}`,
  );

describe("events found by a text", () => {
  test("are one per name, however it's written, with how many there are", () => {
    expect(
      found([
        event("Practice", "2026-11-03T18:00Z"),
        event("practice ", "2026-11-10T18:00Z"),
        event("Dentist", "2026-11-05T09:00Z"),
      ]),
    ).toEqual(["practice  2026-11-10 ×2", "Dentist 2026-11-05 ×1"]);
  });

  test("are each the next one there is by its name", () => {
    expect(
      found([
        event("Practice", "2027-01-05T18:00Z"),
        event("Practice", "2026-12-22T18:00Z"),
        event("Practice", "2026-12-29T18:00Z"),
      ]),
    ).toEqual(["Practice 2026-12-29 ×3"]);
  });

  test("are the one going on, which isn't over", () => {
    expect(
      found([
        event("Festival", "2026-12-26T10:00Z", 72),
        event("Festival", "2027-06-26T10:00Z", 72),
      ]),
    ).toEqual(["Festival 2026-12-26 ×2"]);
  });

  test("are the last one there was when there are none to come", () => {
    expect(
      found([
        event("Dentist", "2019-03-12T09:00Z"),
        event("Dentist", "2026-11-05T09:00Z"),
        event("Dentist", "2022-05-01T09:00Z"),
      ]),
    ).toEqual(["Dentist 2026-11-05 ×3"]);
  });

  test("have those to come first, the soonest at the top, then the latest of those that were", () => {
    expect(
      found([
        event("Moved in", "2016-08-01T10:00Z"),
        event("Gig", "2027-03-20T19:00Z"),
        event("Dentist", "2026-11-05T09:00Z"),
        event("Practice", "2026-12-29T18:00Z"),
      ]),
    ).toEqual([
      "Practice 2026-12-29 ×1",
      "Gig 2027-03-20 ×1",
      "Dentist 2026-11-05 ×1",
      "Moved in 2016-08-01 ×1",
    ]);
  });
});
