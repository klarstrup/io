import { describe, expect, test } from "bun:test";
import type { GQSleep } from "../graphql.generated/graphql";
import {
  getIdealSleepsBetween,
  isIdealSleep,
  withIdealSleeps,
} from "../models/idealSleep";

const timeZone = "Europe/Copenhagen";
const starts = (sleeps: { startedAt: Date }[]) =>
  sleeps.map((sleep) => sleep.startedAt.toISOString());

describe("getIdealSleepsBetween", () => {
  test("puts each night at its bedtime, later before Wednesday and the weekend", () => {
    const sleeps = getIdealSleepsBetween(
      {
        start: new Date("2026-12-14T05:00+01:00"),
        end: new Date("2026-12-21T05:00+01:00"),
      },
      timeZone,
      new Date("2026-12-14T12:00+01:00"),
    );

    expect(starts(sleeps)).toEqual([
      new Date("2026-12-14T23:30+01:00").toISOString(), // Monday
      new Date("2026-12-16T00:30+01:00").toISOString(), // Tuesday
      new Date("2026-12-16T23:30+01:00").toISOString(), // Wednesday
      new Date("2026-12-17T23:30+01:00").toISOString(), // Thursday
      new Date("2026-12-19T00:30+01:00").toISOString(), // Friday
      new Date("2026-12-20T00:30+01:00").toISOString(), // Saturday
      new Date("2026-12-20T23:30+01:00").toISOString(), // Sunday
    ]);
    for (const sleep of sleeps) {
      expect(+sleep.endedAt - +sleep.startedAt).toBe(8 * 60 * 60 * 1000);
      expect(sleep).toMatchObject({
        __typename: "Sleep",
        totalSleepTime: 8 * 60 * 60,
      });
      expect(isIdealSleep(sleep)).toBe(true);
    }
  });

  test("keeps last night's until it ends in the morning", () => {
    const day = {
      start: new Date("2026-12-14T05:00+01:00"),
      end: new Date("2026-12-15T05:00+01:00"),
    };
    const sundayNight = new Date("2026-12-13T23:30+01:00").toISOString();
    const mondayNight = new Date("2026-12-14T23:30+01:00").toISOString();

    expect(
      starts(
        getIdealSleepsBetween(
          day,
          timeZone,
          new Date("2026-12-14T07:29+01:00"),
        ),
      ),
    ).toEqual([sundayNight, mondayNight]);
    expect(
      starts(
        getIdealSleepsBetween(
          day,
          timeZone,
          new Date("2026-12-14T07:30+01:00"),
        ),
      ),
    ).toEqual([mondayNight]);
  });
});

describe("withIdealSleeps", () => {
  test("leaves out the ideal night once a real sleep that night is in", () => {
    const realSleep: GQSleep = {
      __typename: "Sleep",
      id: "123",
      deviceId: "device",
      startedAt: new Date("2026-12-13T23:50+01:00"),
      endedAt: new Date("2026-12-14T06:40+01:00"),
      totalSleepTime: 6 * 60 * 60,
    };

    const sleeps = withIdealSleeps(
      [realSleep],
      {
        start: new Date("2026-12-14T05:00+01:00"),
        end: new Date("2026-12-15T05:00+01:00"),
      },
      timeZone,
      new Date("2026-12-14T06:50+01:00"),
    );

    expect(sleeps[0]).toBe(realSleep);
    expect(starts(sleeps.slice(1))).toEqual([
      new Date("2026-12-14T23:30+01:00").toISOString(),
    ]);
    expect(isIdealSleep(realSleep)).toBe(false);
  });
});
