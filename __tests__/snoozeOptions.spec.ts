import { TZDate } from "@date-fns/tz";
import { describe, expect, test } from "bun:test";
import { getSnoozeOptions } from "../app/diary/SnoozeButton";

const at = (day: number, hour: number) =>
  new TZDate(2026, 11, day, hour, 0, "Europe/Copenhagen");
const labels = (from: Date, now: Date) =>
  getSnoozeOptions(from, now).map(({ label }) => label);

describe("snooze options", () => {
  test("are later today, then days at the same time of day", () => {
    // Thursday morning
    const options = getSnoozeOptions(at(17, 10), at(17, 10));
    expect(options.map(({ label }) => label)).toEqual([
      "This afternoon (13:00)",
      "This evening (18:00)",
      "Tonight (21:00)",
      "Tomorrow (Fri 18 Dec)",
      "This weekend (Sat 19 Dec)",
      "Next week (Mon 21 Dec)",
      "In a week (Thu 24 Dec)",
      "In a month (Sun 17 Jan)",
    ]);
    expect(options.find(({ key }) => key === "tomorrow")?.until).toEqual(
      at(18, 10),
    );
  });

  test("are only the parts of the day still to come", () => {
    expect(labels(at(17, 19), at(17, 19)).slice(0, 2)).toEqual([
      "Tonight (21:00)",
      "Tomorrow (Fri 18 Dec)",
    ]);
  });

  test("are from when it's due, when that's later", () => {
    // Due Friday, looked at on Thursday
    expect(labels(at(18, 9), at(17, 10)).slice(0, 4)).toEqual([
      "Fri afternoon (13:00)",
      "Fri evening (18:00)",
      "Fri night (21:00)",
      "Next day (Sat 19 Dec)",
    ]);
  });

  test("are the diary's day's, after midnight", () => {
    // 2am Friday is still Thursday in the diary, so tomorrow is Friday's, at 2am Saturday
    const options = getSnoozeOptions(at(18, 2), at(18, 2));
    expect(options[0]).toMatchObject({
      label: "Tomorrow (Fri 18 Dec)",
      until: at(19, 2),
    });
    expect(options.find(({ key }) => key === "weekend")?.until).toEqual(
      at(20, 2),
    );
  });

  test("are named on the weekend", () => {
    expect(labels(at(19, 10), at(19, 10)).slice(3)).toEqual([
      "Tomorrow (Sun 20 Dec)",
      "Next week (Mon 21 Dec)",
      "Next weekend (Sat 26 Dec)",
      "In a month (Tue 19 Jan)",
    ]);
  });
});
