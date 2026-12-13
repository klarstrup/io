import { describe, expect, test } from "bun:test";
import type { GQSleep } from "../graphql.generated/graphql";
import {
  bedtimeToTime,
  defaultSleepSchedule,
  getEarliestDeparture,
  getIdealSleepsBetween,
  getMorningCommitments,
  getSleepPlanNote,
  getTypicalFallAsleepSeconds,
  isIdealSleep,
  parseSleepSchedule,
  timeToBedtime,
  withIdealSleeps,
} from "../models/idealSleep";

const timeZone = "Europe/Copenhagen";
const starts = (sleeps: { startedAt: Date }[]) =>
  sleeps.map((sleep) => sleep.startedAt.toISOString());

describe("getIdealSleepsBetween", () => {
  test("puts each night at its late bedtime, later still before the weekend", () => {
    const sleeps = getIdealSleepsBetween(
      {
        start: new Date("2026-12-14T05:00+01:00"),
        end: new Date("2026-12-21T05:00+01:00"),
      },
      timeZone,
      new Date("2026-12-14T12:00+01:00"),
    );

    expect(starts(sleeps)).toEqual([
      new Date("2026-12-15T01:00+01:00").toISOString(), // Monday
      new Date("2026-12-16T01:00+01:00").toISOString(), // Tuesday
      new Date("2026-12-17T01:00+01:00").toISOString(), // Wednesday
      new Date("2026-12-18T01:00+01:00").toISOString(), // Thursday
      new Date("2026-12-19T02:00+01:00").toISOString(), // Friday
      new Date("2026-12-20T02:00+01:00").toISOString(), // Saturday
      new Date("2026-12-21T01:00+01:00").toISOString(), // Sunday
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
    const sundayNight = new Date("2026-12-14T01:00+01:00").toISOString();
    const mondayNight = new Date("2026-12-15T01:00+01:00").toISOString();

    expect(
      starts(
        getIdealSleepsBetween(
          day,
          timeZone,
          new Date("2026-12-14T08:59+01:00"),
        ),
      ),
    ).toEqual([sundayNight, mondayNight]);
    expect(
      starts(
        getIdealSleepsBetween(
          day,
          timeZone,
          new Date("2026-12-14T09:00+01:00"),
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
      new Date("2026-12-15T01:00+01:00").toISOString(),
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

    // 8:00, less 35 minutes on the way and an hour getting ready
    expect(sleep?.startedAt).toEqual(new Date("2026-12-14T22:25+01:00"));
    expect(sleep?.endedAt).toEqual(new Date("2026-12-15T06:25+01:00"));
    expect(sleep?.plan).toEqual({
      __typename: "SleepPlan",
      summary: "Standup",
      start: new Date("2026-12-15T08:00+01:00"),
      travelSeconds: 35 * 60,
      getReadySeconds: 60 * 60,
    });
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

    expect(sleep?.startedAt).toEqual(new Date("2026-12-15T01:00+01:00"));
    expect(sleep?.plan).toBeUndefined();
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
    // As early either way: the one that's somewhere says more
    expect(
      getEarliestDeparture([
        at("Online standup", "2026-12-15T09:30+01:00", 0),
        {
          ...at("Working from home", "2026-12-15T09:30+01:00", 0),
          place: "Home",
        },
      ])?.summary,
    ).toBe("Working from home");
    expect(getEarliestDeparture([])).toBeUndefined();
  });
});

describe("the sleep schedule", () => {
  const night = {
    start: new Date("2026-12-14T05:00+01:00"),
    end: new Date("2026-12-15T05:00+01:00"),
  };
  const now = new Date("2026-12-14T12:00+01:00");

  test("sets the usual bedtime and how long the night is", () => {
    const [sleep] = getIdealSleepsBetween(night, timeZone, now, undefined, {
      ...defaultSleepSchedule,
      // Monday evening at half past midnight
      bedtimes: [1500, 24 * 60 + 30, 1500, 1500, 1500, 1560, 1560],
      sleepMinutes: 7 * 60,
    });

    expect(sleep?.startedAt).toEqual(new Date("2026-12-15T00:30+01:00"));
    expect(sleep?.endedAt).toEqual(new Date("2026-12-15T07:30+01:00"));
    expect(sleep?.totalSleepTime).toBe(7 * 60 * 60);
  });

  test("gives as long to get ready as it says", () => {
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
            travelSeconds: 0,
          },
        ],
      ]),
      { ...defaultSleepSchedule, getReadyMinutes: 20 },
    );

    expect(sleep?.endedAt).toEqual(new Date("2026-12-15T07:40+01:00"));
    expect(sleep?.plan?.getReadySeconds).toBe(20 * 60);
  });

  test("reads a bedtime before noon as after midnight", () => {
    expect(timeToBedtime("23:30")).toBe(23 * 60 + 30);
    expect(timeToBedtime("01:00")).toBe(25 * 60);
    expect(timeToBedtime("1:00")).toBeUndefined();
    expect(timeToBedtime("")).toBeUndefined();
    expect(bedtimeToTime(25 * 60)).toBe("01:00");
    expect(bedtimeToTime(23 * 60 + 30)).toBe("23:30");
  });

  test("reads the settings form", () => {
    const form = new FormData();
    for (const [weekday, time] of [
      "01:00",
      "01:00",
      "00:30",
      "01:00",
      "01:00",
      "02:00",
      "02:00",
    ].entries()) {
      form.set(`bedtime${weekday}`, time);
    }
    form.set("sleepHours", "7.5");
    form.set("getReadyMinutes", "30");

    expect(parseSleepSchedule(form)).toEqual({
      bedtimes: [1500, 1500, 1470, 1500, 1500, 1560, 1560],
      sleepMinutes: 450,
      getReadyMinutes: 30,
    });

    form.set("bedtime3", "");
    expect(() => parseSleepSchedule(form)).toThrow();
    form.set("bedtime3", "01:00");
    form.set("sleepHours", "0");
    expect(() => parseSleepSchedule(form)).toThrow();
  });
});

describe("getSleepPlanNote", () => {
  const plan = {
    summary: "Standup",
    start: new Date("2026-12-15T09:30+01:00"),
    getReadySeconds: 45 * 60,
  };

  test("says where to be by when, and how far from where", () => {
    expect(
      getSleepPlanNote(
        {
          ...plan,
          place: "Proprty.ai Office",
          origin: "Home",
          travelSeconds: 34 * 60,
        },
        timeZone,
      ),
    ).toBe("to be at Proprty.ai Office by 09.30, 34 min away from Home");
  });

  test("names the event, like remote work, when it's where the day starts", () => {
    expect(
      getSleepPlanNote(
        { ...plan, place: "Home", origin: "Home", travelSeconds: 0 },
        timeZone,
      ),
    ).toBe("for Standup at 09.30");
  });

  test("marks a guessed way there, from a place that isn't on the map", () => {
    expect(
      getSleepPlanNote(
        { ...plan, place: "Some Clinic", origin: null, travelSeconds: 30 * 60 },
        timeZone,
      ),
    ).toBe("to be at Some Clinic by 09.30, ~30 min away");
  });

  test("names the event when it isn't anywhere, like an online meeting", () => {
    expect(
      getSleepPlanNote(
        { ...plan, place: null, origin: null, travelSeconds: 0 },
        timeZone,
      ),
    ).toBe("for Standup at 09.30");
  });
});

describe("falling asleep", () => {
  const night = {
    start: new Date("2026-12-14T05:00+01:00"),
    end: new Date("2026-12-15T05:00+01:00"),
  };
  const now = new Date("2026-12-14T12:00+01:00");
  const fallAsleepSeconds = 27 * 60;

  test("goes to bed early enough to fall asleep and still sleep enough", () => {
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
      defaultSleepSchedule,
      fallAsleepSeconds,
    );

    // Up at 6:25, 8 hours asleep before that and 27 minutes falling asleep
    expect(sleep?.startedAt).toEqual(new Date("2026-12-14T21:58+01:00"));
    expect(sleep?.endedAt).toEqual(new Date("2026-12-15T06:25+01:00"));
    expect(sleep?.totalSleepTime).toBe(8 * 60 * 60);
  });

  test("wakes up later after the usual bedtime, having fallen asleep later", () => {
    const [sleep] = getIdealSleepsBetween(
      night,
      timeZone,
      now,
      undefined,
      defaultSleepSchedule,
      fallAsleepSeconds,
    );

    expect(sleep?.startedAt).toEqual(new Date("2026-12-15T01:00+01:00"));
    expect(sleep?.endedAt).toEqual(new Date("2026-12-15T09:27+01:00"));
  });

  test("usually takes as long as half the nights take", () => {
    expect(getTypicalFallAsleepSeconds([600, 1800, 1200, 3600, 900])).toBe(
      1200,
    );
    expect(getTypicalFallAsleepSeconds([600, 1200])).toBe(900);
    // Without any nights to go by
    expect(getTypicalFallAsleepSeconds([])).toBe(15 * 60);
  });
});
