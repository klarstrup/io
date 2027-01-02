import { TZDate } from "@date-fns/tz";
import { describe, expect, test } from "bun:test";
import { formatDay } from "../app/diary/diaryUtils";

// A Sunday afternoon
const now = new Date("2026-12-27T15:00:00+01:00");
const timeZone = "Europe/Copenhagen";

describe("a day written out", () => {
  test("is its weekday, date and month", () => {
    expect(
      formatDay(new Date("2027-01-01T12:00:00+01:00"), now, timeZone),
    ).toBe("Fri 1 Jan");
    expect(
      formatDay(new Date("2026-12-18T09:00:00+01:00"), now, timeZone),
    ).toBe("Fri 18 Dec");
  });

  test("has its year from half a year off, as nearer it can only be the one's", () => {
    expect(
      formatDay(new Date("2027-06-01T09:00:00+02:00"), now, timeZone),
    ).toBe("Tue 1 Jun");
    expect(
      formatDay(new Date("2027-08-02T09:00:00+02:00"), now, timeZone),
    ).toBe("Mon 2 Aug 2027");
    expect(
      formatDay(new Date("2025-06-02T09:00:00+02:00"), now, timeZone),
    ).toBe("Mon 2 Jun 2025");
  });

  test("is the day it is in the time zone, or else in the date's own", () => {
    const late = new Date("2027-01-01T23:30:00Z");
    expect(formatDay(late, now, "Europe/Copenhagen")).toBe("Sat 2 Jan");
    expect(formatDay(late, now, "America/New_York")).toBe("Fri 1 Jan");
    expect(formatDay(new TZDate(+late, "Europe/Copenhagen"), now)).toBe(
      "Sat 2 Jan",
    );
    expect(formatDay(new TZDate(+late, "America/New_York"), now)).toBe(
      "Fri 1 Jan",
    );
  });
});
