import { describe, expect, test } from "bun:test";
import type { GQSleep } from "../graphql.generated/graphql";
import {
  getEarliestDeparture,
  getIdealSleepsBetween,
  getMorningCommitments,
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

describe("the next morning", () => {
  const night = {
    start: new Date("2026-12-14T05:00+01:00"),
    end: new Date("2026-12-15T05:00+01:00"),
  };
  const now = new Date("2026-12-14T12:00+01:00");

  test("moves bedtime earlier to get ready and get to the first thing in time", () => {
    const [sleep] = getIdealSleepsBetween(
      night,
      timeZone,
      now,
      new Map([
        [
          "2026-12-14",
          {
            summary: "Standup",
            start: new Date("2026-12-15T08:00+01:00"),
            travelSeconds: 35 * 60,
          },
        ],
      ]),
    );

    // 8:00, less 35 minutes on the way and 45 getting ready
    expect(sleep?.startedAt).toEqual(new Date("2026-12-14T22:40+01:00"));
    expect(sleep?.endedAt).toEqual(new Date("2026-12-15T06:40+01:00"));
    expect(sleep?.note).toBe("Up at 06:40 for Standup at 08:00, 35 min away");
  });

  test("keeps the usual bedtime when the morning starts late", () => {
    const [sleep] = getIdealSleepsBetween(
      night,
      timeZone,
      now,
      new Map([
        [
          "2026-12-14",
          {
            summary: "Lunch",
            start: new Date("2026-12-15T12:00+01:00"),
            travelSeconds: 0,
          },
        ],
      ]),
    );

    expect(sleep?.startedAt).toEqual(new Date("2026-12-14T23:30+01:00"));
    expect(sleep?.note).toBeUndefined();
  });

  test("the morning's commitments are the timed events marked busy, from the first until 3 hours after", () => {
    const event = (summary: string, start: string, more = {}) => ({
      summary,
      start: new Date(start),
      datetype: "date-time" as const,
      transparency: "OPAQUE",
      ...more,
    });
    const morning = {
      start: new Date("2026-12-15T05:00+01:00"),
      end: new Date("2026-12-16T05:00+01:00"),
    };

    expect(
      getMorningCommitments(
        [
          event("Lunch", "2026-12-15T12:30+01:00"),
          event("Late last night", "2026-12-15T01:00+01:00"),
          event("Holiday", "2026-12-15T00:00+01:00", { datetype: "date" }),
          event("Maybe", "2026-12-15T07:00+01:00", {
            transparency: "TRANSPARENT",
          }),
          event("At the office", "2026-12-15T09:00+01:00"),
          event("Standup", "2026-12-15T09:00+01:00"),
          event("Review", "2026-12-15T11:30+01:00"),
        ],
        morning,
      ).map(({ summary }) => summary),
    ).toEqual(["At the office", "Standup", "Review"]);
    expect(getMorningCommitments<{ start: Date }>([], morning)).toEqual([]);
  });

  test("plans for the commitment that has to be left for first", () => {
    const at = (summary: string, start: string, travelSeconds: number) => ({
      summary,
      start: new Date(start),
      travelSeconds,
    });

    // The same time online and at the office: off to the office
    expect(
      getEarliestDeparture([
        at("Online standup", "2026-12-15T09:30+01:00", 0),
        at("At the office", "2026-12-15T09:30+01:00", 34 * 60),
      ])?.summary,
    ).toBe("At the office");
    // An early call at home is still the first thing
    expect(
      getEarliestDeparture([
        at("Early call", "2026-12-15T08:00+01:00", 0),
        at("At the office", "2026-12-15T09:30+01:00", 34 * 60),
      ])?.summary,
    ).toBe("Early call");
    expect(getEarliestDeparture([])).toBeUndefined();
  });
});
