import { describe, expect, it } from "bun:test";
import { RRule } from "rrule";
import { getRepeatEnd, getRepeatStarts } from "../sources/ical";
import { parseICS, type VEvent } from "../vendor/ical";

const timeZone = (tzid: string) => [
  "BEGIN:VTIMEZONE",
  `TZID:${tzid}`,
  "BEGIN:STANDARD",
  "DTSTART:16010101T030000",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0100",
  "END:STANDARD",
  "END:VTIMEZONE",
];

const calendar = (...lines: string[][]) =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", ...lines.flat(), "END:VCALENDAR", ""].join(
    "\r\n",
  );

const event = (...lines: string[]) => [
  "BEGIN:VEVENT",
  "UID:event-1",
  "DTSTAMP:20260101T000000Z",
  "SUMMARY:Test",
  ...lines,
  "END:VEVENT",
];

const iso = (date: Date | undefined) =>
  date && new Date(date.getTime()).toISOString();

const parseEvent = (ics: string) => {
  const found = Object.values(parseICS(ics)).find(
    (component) => component.type === "VEVENT",
  );
  if (!found) throw new Error("No VEVENT parsed");
  return found;
};

/** As wall-clock time in Copenhagen, like 2026-03-01 10:00 */
const copenhagen = (date: Date) =>
  date.toLocaleString("sv", { timeZone: "Europe/Copenhagen" }).slice(0, 16);

/** The repeats of an event in Copenhagen in 2026, as sources/ical.server.ts finds them */
const repeatsOf = (...lines: string[]) => {
  const vEvent = parseEvent(
    calendar(timeZone("Europe/Copenhagen"), event(...lines)),
  );
  if (!vEvent.rrule) throw new Error("No RRULE parsed");
  return getRepeatStarts(
    {
      ...vEvent,
      rrule: vEvent.rrule,
      // As the iCal scraper stores them
      exdate: vEvent.exdate && Object.values(vEvent.exdate),
    },
    { start: new Date("2026-01-01"), end: new Date("2026-12-31") },
  ).map(copenhagen);
};

describe("parseICS", () => {
  it("places an all-day Outlook event, whose time zone has a Windows name, at midnight in that zone", () => {
    const vEvent = parseEvent(
      calendar(
        timeZone("Romance Standard Time"),
        event(
          "DTSTART;VALUE=DATE:20260928",
          "DTEND;VALUE=DATE:20260929",
          "RRULE:FREQ=YEARLY;UNTIL=20270927T220000Z;INTERVAL=1;BYMONTHDAY=28;BYMONTH=9",
        ),
      ),
    );

    expect(iso(vEvent.start)).toBe("2026-09-27T22:00:00.000Z");
    expect(vEvent.start.tz).toBe("Europe/Paris");
    expect(iso(vEvent.end)).toBe("2026-09-28T22:00:00.000Z");
    // UNTIL is the last repeat's start, as Outlook writes "ends after 2 times"
    expect(
      getRepeatStarts(
        { ...vEvent, rrule: vEvent.rrule! },
        { start: new Date("2026-01-01"), end: new Date("2028-12-31") },
      ).map(iso),
    ).toEqual(["2027-09-27T22:00:00.000Z"]);
  });

  it("reads a time with a Windows time zone name in that zone", () => {
    const vEvent = parseEvent(
      calendar(
        timeZone("Romance Standard Time"),
        event("DTSTART;TZID=Romance Standard Time:20260301T100000"),
      ),
    );

    expect(iso(vEvent.start)).toBe("2026-03-01T09:00:00.000Z");
    expect(vEvent.start.tz).toBe("Europe/Paris");
  });

  it("reads a time without a time zone in the calendar's first time zone", () => {
    const vEvent = parseEvent(
      calendar(
        timeZone("Europe/Copenhagen"),
        timeZone("America/New_York"),
        event("DTSTART:20260301T100000"),
      ),
    );

    expect(iso(vEvent.start)).toBe("2026-03-01T09:00:00.000Z");
    expect(vEvent.start.tz).toBe("Europe/Copenhagen");
  });

  it("reads a time without a time zone in the X-WR-TIMEZONE when there's no VTIMEZONE", () => {
    const vEvent = parseEvent(
      calendar(
        ["X-WR-TIMEZONE:America/New_York"],
        event("DTSTART:20260301T100000"),
      ),
    );

    expect(iso(vEvent.start)).toBe("2026-03-01T15:00:00.000Z");
  });

  it("reads a time with an unknown TZID in the calendar's time zone", () => {
    const vEvent = parseEvent(
      calendar(
        ["X-WR-TIMEZONE:America/New_York"],
        event("DTSTART;TZID=Made Up Time:20260301T100000"),
      ),
    );

    expect(iso(vEvent.start)).toBe("2026-03-01T15:00:00.000Z");
  });

  it("reads a time with an unlisted (UTC+01:00) time zone name at that offset", () => {
    const vEvent = parseEvent(
      calendar(
        timeZone("(UTC+01:00) Somewhere"),
        event('DTSTART;TZID="(UTC+01:00) Somewhere":20260301T100000'),
      ),
    );

    expect(iso(vEvent.start)).toBe("2026-03-01T09:00:00.000Z");
  });

  it("places an all-day event at midnight in the calendar's time zone", () => {
    const vEvent = parseEvent(
      calendar(
        timeZone("Europe/Copenhagen"),
        event("DTSTART;VALUE=DATE:20260301"),
      ),
    );

    expect(iso(vEvent.start)).toBe("2026-02-28T23:00:00.000Z");
    expect(vEvent.start.tz).toBe("Europe/Copenhagen");
  });

  it("gives an all-day event a valid date when its time zone is unknown", () => {
    const vEvent = parseEvent(
      calendar(
        timeZone("Made Up Standard Time"),
        event("DTSTART;VALUE=DATE:20260301"),
      ),
    );

    expect(iso(vEvent.start)).toBe("2026-03-01T00:00:00.000Z");
  });

  it("ends an all-day event without DTEND at the next midnight, on the day DST starts too", () => {
    const vEvent = parseEvent(
      calendar(
        timeZone("Europe/Copenhagen"),
        event("DTSTART;VALUE=DATE:20260329"),
      ),
    );

    expect(iso(vEvent.end)).toBe("2026-03-29T22:00:00.000Z");
  });

  it("ends an event after every part of its DURATION", () => {
    const endOf = (duration: string) =>
      iso(
        parseEvent(
          calendar(
            timeZone("Europe/Copenhagen"),
            event(
              "DTSTART;TZID=Europe/Copenhagen:20260301T100000",
              `DURATION:${duration}`,
            ),
          ),
        ).end,
      );

    expect(endOf("PT1H30M")).toBe("2026-03-01T10:30:00.000Z");
    expect(endOf("P1DT2H")).toBe("2026-03-02T11:00:00.000Z");
    expect(endOf("P1W")).toBe("2026-03-08T09:00:00.000Z");
  });
});

describe("getRepeatStarts", () => {
  it("repeats a monthly all-day event on the 1st in every month", () => {
    expect(
      repeatsOf(
        "DTSTART;VALUE=DATE:20260101",
        "DTEND;VALUE=DATE:20260102",
        "RRULE:FREQ=MONTHLY;BYMONTHDAY=1;COUNT=5",
      ),
    ).toEqual([
      "2026-02-01 00:00",
      "2026-03-01 00:00",
      "2026-04-01 00:00",
      "2026-05-01 00:00",
    ]);
  });

  it("repeats on every day of the month the rule lists", () => {
    expect(
      repeatsOf(
        "DTSTART;TZID=Europe/Copenhagen:20260101T100000",
        "RRULE:FREQ=MONTHLY;BYMONTHDAY=1,15;COUNT=4",
      ),
    ).toEqual(["2026-01-15 10:00", "2026-02-01 10:00", "2026-02-15 10:00"]);
  });

  it("repeats on the last day of every month", () => {
    expect(
      repeatsOf(
        "DTSTART;TZID=Europe/Copenhagen:20260131T100000",
        "RRULE:FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=4",
      ),
    ).toEqual(["2026-02-28 10:00", "2026-03-31 10:00", "2026-04-30 10:00"]);
  });

  it("repeats an all-day event on the weekday of the month the rule says", () => {
    expect(
      repeatsOf(
        "DTSTART;VALUE=DATE:20260130",
        "DTEND;VALUE=DATE:20260131",
        "RRULE:FREQ=MONTHLY;BYDAY=-1FR;COUNT=3",
      ),
    ).toEqual(["2026-02-27 00:00", "2026-03-27 00:00"]);
    expect(
      repeatsOf(
        "DTSTART;VALUE=DATE:20260209",
        "DTEND;VALUE=DATE:20260210",
        "RRULE:FREQ=MONTHLY;BYDAY=2MO;COUNT=3",
      ),
    ).toEqual(["2026-03-09 00:00", "2026-04-13 00:00"]);
  });

  it("repeats a yearly all-day event on the day its BYMONTH and BYMONTHDAY say", () => {
    expect(
      repeatsOf(
        "DTSTART;VALUE=DATE:20251001",
        "DTEND;VALUE=DATE:20251002",
        "RRULE:FREQ=YEARLY;BYMONTHDAY=1;BYMONTH=10",
      ),
    ).toEqual(["2026-10-01 00:00"]);
  });

  it("keeps repeats at their time of day across DST changes", () => {
    expect(
      repeatsOf(
        "DTSTART;TZID=Europe/Copenhagen:20260316T100000",
        "RRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=4",
      ),
    ).toEqual(["2026-03-23 10:00", "2026-03-30 10:00", "2026-04-06 10:00"]);
  });

  it("keeps an INTERVAL that comes before FREQ", () => {
    expect(
      repeatsOf(
        "DTSTART;TZID=Europe/Copenhagen:20260105T100000",
        "RRULE:INTERVAL=2;FREQ=WEEKLY;COUNT=3",
      ),
    ).toEqual(["2026-01-19 10:00", "2026-02-02 10:00"]);
  });

  it("repeats until UNTIL, which is in UTC, including a repeat at it", () => {
    expect(
      repeatsOf(
        "DTSTART;TZID=Europe/Copenhagen:20260105T003000",
        "RRULE:FREQ=WEEKLY;UNTIL=20260118T233000Z",
      ),
    ).toEqual(["2026-01-12 00:30", "2026-01-19 00:30"]);
  });

  it("leaves out EXDATEs", () => {
    expect(
      repeatsOf(
        "DTSTART;TZID=Europe/Copenhagen:20260105T100000",
        "RRULE:FREQ=WEEKLY;COUNT=4",
        "EXDATE;TZID=Europe/Copenhagen:20260112T100000",
      ),
    ).toEqual(["2026-01-19 10:00", "2026-01-26 10:00"]);
  });

  it("repeats rules stored by the parser before version 2 as before", () => {
    // Its DTSTART was the start's moment in UTC, under the event's TZID
    const start = Object.assign(new Date("2026-01-05T09:00:00Z"), {
      tz: "Europe/Copenhagen",
    });
    const legacyEvent: Pick<VEvent, "start" | "end"> & { rrule: RRule } = {
      start,
      end: start,
      rrule: RRule.fromString(
        "FREQ=WEEKLY;BYDAY=MO;COUNT=3;DTSTART;TZID=Europe/Copenhagen:20260105T090000",
      ),
    };

    expect(
      getRepeatStarts(legacyEvent, {
        start: new Date("2026-01-01"),
        end: new Date("2026-12-31"),
      }).map(copenhagen),
    ).toEqual(["2026-01-12 10:00", "2026-01-19 10:00"]);
  });
});

describe("getRepeatEnd", () => {
  it("ends an all-day repeat with its day when the clocks change", () => {
    const allDay = {
      datetype: "date" as const,
      start: new Date("2026-02-28T23:00:00Z"),
      end: new Date("2026-03-01T22:59:59.999Z"),
    };
    const endOf = (start: string) =>
      iso(getRepeatEnd(allDay, new Date(start), "Europe/Copenhagen"));
    expect(endOf("2026-03-07T23:00:00Z")).toBe("2026-03-08T22:59:59.999Z");
    expect(endOf("2026-03-28T23:00:00Z")).toBe("2026-03-29T21:59:59.999Z");
    expect(endOf("2026-10-24T22:00:00Z")).toBe("2026-10-25T22:59:59.999Z");
  });

  it("gives a repeat with a time the event's length", () => {
    expect(
      iso(
        getRepeatEnd(
          {
            datetype: "date-time",
            start: new Date("2026-03-21T22:00:00Z"),
            end: new Date("2026-03-22T05:59:59.999Z"),
          },
          new Date("2026-03-28T22:00:00Z"),
          "Europe/Copenhagen",
        ),
      ),
    ).toBe("2026-03-29T05:59:59.999Z");
  });
});
