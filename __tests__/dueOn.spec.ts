import { describe, expect, test } from "bun:test";
import { getDueOn } from "../models/workout";

const weekly = { days: 7 };
const now = new Date("2026-12-02T10:00Z");

describe("when something is due", () => {
  test("a week after it was last done", () => {
    expect(
      getDueOn({
        lastDoneAt: new Date("2026-12-01T10:00Z"),
        frequency: weekly,
        now,
      }),
    ).toEqual(new Date("2026-12-08T10:00Z"));
  });

  test("now when it was never done", () => {
    expect(getDueOn({ lastDoneAt: null, frequency: weekly, now })).toEqual(now);
  });

  test("now when it's overdue", () => {
    expect(
      getDueOn({
        lastDoneAt: new Date("2026-11-01T10:00Z"),
        frequency: weekly,
        now,
      }),
    ).toEqual(now);
  });

  test("when it's snoozed to, if that's later", () => {
    const snoozedUntil = new Date("2026-12-20T10:00Z");
    expect(
      getDueOn({
        lastDoneAt: new Date("2026-12-01T10:00Z"),
        frequency: weekly,
        snoozedUntil,
        now,
      }),
    ).toEqual(snoozedUntil);
  });

  test("not when it's snoozed to, if it was done after that", () => {
    expect(
      getDueOn({
        lastDoneAt: new Date("2026-12-10T10:00Z"),
        frequency: weekly,
        snoozedUntil: new Date("2026-12-05T10:00Z"),
        now: new Date("2026-12-11T10:00Z"),
      }),
    ).toEqual(new Date("2026-12-17T10:00Z"));
  });

  test("never before now, even when it's snoozed into the past", () => {
    expect(
      getDueOn({
        lastDoneAt: new Date("2026-11-01T10:00Z"),
        frequency: weekly,
        snoozedUntil: new Date("2026-12-02T09:00Z"),
        now,
      }),
    ).toEqual(now);
  });
});
