import { describe, expect, test } from "bun:test";
import { getLocationFromJournalEntry } from "../app/diary/diaryUtils";
import type { GQLocation, GQSleep } from "../graphql.generated/graphql";
import {
  bedtimeToTime,
  defaultSleepSchedule,
  getGoalSleepsBetween,
  getSleepAdherence,
  getMorningCommitments,
  getSleepPlanNote,
  getTypicalFallAsleepSeconds,
  isGoalSleep,
  moveGoalSleep,
  parseSleepSchedule,
  timeAfterEvening,
  timeToBedtime,
  timeToMinutes,
} from "../models/goalSleep";

const timeZone = "Europe/Copenhagen";
const starts = (sleeps: { startedAt: Date }[]) =>
  sleeps.map((sleep) => sleep.startedAt.toISOString());

describe("getGoalSleepsBetween", () => {
  test("puts each night at its late bedtime, later still before the weekend", () => {
    const sleeps = getGoalSleepsBetween(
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
      expect(isGoalSleep(sleep)).toBe(true);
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
        getGoalSleepsBetween(day, timeZone, new Date("2026-12-14T08:59+01:00")),
      ),
    ).toEqual([sundayNight, mondayNight]);
    expect(
      starts(
        getGoalSleepsBetween(day, timeZone, new Date("2026-12-14T09:00+01:00")),
      ),
    ).toEqual([mondayNight]);
  });
});

describe("the next morning", () => {
  const night = {
    start: new Date("2026-12-14T05:00+01:00"),
    end: new Date("2026-12-15T05:00+01:00"),
  };
  const now = new Date("2026-12-14T12:00+01:00");

  test("moves bedtime earlier to get ready and get to the first thing in time", () => {
    const [sleep] = getGoalSleepsBetween(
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
    const [sleep] = getGoalSleepsBetween(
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
});

describe("the sleep schedule", () => {
  const night = {
    start: new Date("2026-12-14T05:00+01:00"),
    end: new Date("2026-12-15T05:00+01:00"),
  };
  const now = new Date("2026-12-14T12:00+01:00");

  test("sets the usual bedtime and how long the night is", () => {
    const [sleep] = getGoalSleepsBetween(night, timeZone, now, undefined, {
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
    const [sleep] = getGoalSleepsBetween(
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
  const locations = [
    { id: "home", name: "Home" },
    { id: "office", name: "Proprty.ai Office" },
  ];

  test("says where to be by when, and how far from where", () => {
    expect(
      getSleepPlanNote(
        {
          ...plan,
          placeLocationId: "office",
          originLocationId: "home",
          travelSeconds: 34 * 60,
        },
        locations,
        timeZone,
      ),
    ).toBe("to be at Proprty.ai Office by 09.30, 34 min away from Home");
  });

  test("names the event, like remote work, when it's where the day starts", () => {
    expect(
      getSleepPlanNote(
        {
          ...plan,
          placeLocationId: "home",
          originLocationId: "home",
          travelSeconds: 0,
        },
        locations,
        timeZone,
      ),
    ).toBe("for Standup at 09.30");
  });

  test("marks a guessed way there, to an address that isn't a location", () => {
    expect(
      getSleepPlanNote(
        {
          ...plan,
          address: "Some Clinic, Klinikvej 1, 2100 København",
          travelSeconds: 30 * 60,
        },
        locations,
        timeZone,
      ),
    ).toBe("to be at Some Clinic by 09.30, ~30 min away");
  });

  test("names the event when it isn't anywhere, like an online meeting", () => {
    expect(
      getSleepPlanNote({ ...plan, travelSeconds: 0 }, locations, timeZone),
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
    const [sleep] = getGoalSleepsBetween(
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

    // Up at 6:25, 8 hours asleep before that and 27 minutes falling asleep,
    // which is the 25 minutes nearest
    expect(sleep?.startedAt).toEqual(new Date("2026-12-14T22:00+01:00"));
    expect(sleep?.endedAt).toEqual(new Date("2026-12-15T06:25+01:00"));
    expect(sleep?.totalSleepTime).toBe(8 * 60 * 60);
  });

  test("wakes up later after the usual bedtime, having fallen asleep later", () => {
    const [sleep] = getGoalSleepsBetween(
      night,
      timeZone,
      now,
      undefined,
      defaultSleepSchedule,
      fallAsleepSeconds,
    );

    expect(sleep?.startedAt).toEqual(new Date("2026-12-15T01:00+01:00"));
    expect(sleep?.endedAt).toEqual(new Date("2026-12-15T09:25+01:00"));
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

describe("a night edited by hand", () => {
  const night = {
    start: new Date("2026-12-14T05:00+01:00"),
    end: new Date("2026-12-15T05:00+01:00"),
  };
  const now = new Date("2026-12-14T12:00+01:00");
  // Up at 7:00 for it, so to bed at 22:40, falling asleep for 20 minutes
  const standup = new Map([
    [
      "2026-12-14",
      {
        summary: "Standup",
        start: new Date("2026-12-15T08:00+01:00"),
        travelSeconds: 0,
      },
    ],
  ]);
  const edited = (times: { startedAt?: string; endedAt?: string }) =>
    getGoalSleepsBetween(
      night,
      timeZone,
      now,
      standup,
      defaultSleepSchedule,
      20 * 60,
      new Map([
        [
          "2026-12-14",
          {
            startedAt: times.startedAt ? new Date(times.startedAt) : undefined,
            endedAt: times.endedAt ? new Date(times.endedAt) : undefined,
          },
        ],
      ]),
    )[0];

  test("starts when it was edited to, whatever the morning", () => {
    const sleep = edited({ startedAt: "2026-12-14T23:00+01:00" });

    expect(sleep?.startedAt).toEqual(new Date("2026-12-14T23:00+01:00"));
    // Having fallen asleep and slept
    expect(sleep?.endedAt).toEqual(new Date("2026-12-15T07:20+01:00"));
    // Still, for working out the night when it's moved again
    expect(sleep?.plan?.summary).toBe("Standup");
    expect(sleep?.idealStartedAt).toEqual(new Date("2026-12-14T22:40+01:00"));
    expect(sleep?.idealEndedAt).toBeUndefined();
  });

  test("ends when it was edited to, going to bed for that instead of the morning", () => {
    const sleep = edited({ endedAt: "2026-12-15T09:00+01:00" });

    expect(sleep?.startedAt).toEqual(new Date("2026-12-15T00:40+01:00"));
    expect(sleep?.endedAt).toEqual(new Date("2026-12-15T09:00+01:00"));
    expect(sleep?.plan?.summary).toBe("Standup");
    expect(sleep?.idealStartedAt).toBeUndefined();
    expect(sleep?.idealEndedAt).toEqual(new Date("2026-12-15T07:00+01:00"));
  });

  test("a later wake-up doesn't make bedtime later than usual", () => {
    const sleep = edited({ endedAt: "2026-12-15T11:00+01:00" });

    expect(sleep?.startedAt).toEqual(new Date("2026-12-15T01:00+01:00"));
    expect(sleep?.endedAt).toEqual(new Date("2026-12-15T11:00+01:00"));
  });

  test("edited at both ends, it's as long as that leaves", () => {
    const sleep = edited({
      startedAt: "2026-12-14T23:30+01:00",
      endedAt: "2026-12-15T07:00+01:00",
    });

    expect(sleep?.startedAt).toEqual(new Date("2026-12-14T23:30+01:00"));
    expect(sleep?.endedAt).toEqual(new Date("2026-12-15T07:00+01:00"));
    // 7½ hours in bed, 20 minutes of it falling asleep
    expect(sleep?.totalSleepTime).toBe(7 * 60 * 60 + 10 * 60);
  });

  test("slept elsewhere, it says where, and still what for", () => {
    const [sleep] = getGoalSleepsBetween(
      night,
      timeZone,
      now,
      standup,
      defaultSleepSchedule,
      20 * 60,
      new Map([["2026-12-14", { locationId: "mums", address: "Mumvej 2" }]]),
    );

    expect(sleep?.locationId).toBe("mums");
    expect(sleep?.address).toBe("Mumvej 2");
    expect(sleep?.startedAt).toEqual(new Date("2026-12-14T22:40+01:00"));
    expect(sleep?.plan?.summary).toBe("Standup");
    expect(sleep?.idealStartedAt).toBeUndefined();
  });

  test("the others are left as they were", () => {
    const [sleep] = getGoalSleepsBetween(
      night,
      timeZone,
      now,
      undefined,
      defaultSleepSchedule,
      0,
      new Map([
        ["2026-12-13", { startedAt: new Date("2026-12-13T23:00+01:00") }],
      ]),
    );

    expect(sleep?.startedAt).toEqual(new Date("2026-12-15T01:00+01:00"));
    expect(sleep?.idealStartedAt).toBeUndefined();
    expect(sleep?.totalSleepTime).toBe(8 * 60 * 60);
  });

  test("a time is after its evening", () => {
    expect(timeAfterEvening("2026-12-14", 25 * 60, timeZone)).toEqual(
      new Date("2026-12-15T01:00+01:00"),
    );
    expect(timeAfterEvening("2026-12-14", 23 * 60, timeZone)).toEqual(
      new Date("2026-12-14T23:00+01:00"),
    );
    expect(timeToMinutes("07:30")).toBe(7 * 60 + 30);
    expect(timeToMinutes("7:30")).toBeUndefined();
  });
});

describe("where a goal night is slept, for the diary's location changes", () => {
  const locations = [
    { id: "home", name: "Home" },
    { id: "mums", name: "Mum's" },
  ] as GQLocation[];
  const [sleep] = getGoalSleepsBetween(
    {
      start: new Date("2026-12-14T05:00+01:00"),
      end: new Date("2026-12-15T05:00+01:00"),
    },
    timeZone,
    new Date("2026-12-14T12:00+01:00"),
  );

  test("at home, unless said otherwise", () => {
    expect(getLocationFromJournalEntry(locations, sleep!)).toMatchObject({
      name: "Home",
    });
  });

  test("where it's said to be", () => {
    expect(
      getLocationFromJournalEntry(locations, { ...sleep!, locationId: "mums" }),
    ).toMatchObject({ name: "Mum's" });
  });

  test("at an address, as a location when it's one of its addresses", () => {
    expect(
      getLocationFromJournalEntry(
        [
          { id: "cabin", name: "Cabin", knownAddresses: ["Skoven 9"] },
        ] as GQLocation[],
        { ...sleep!, address: "Skoven 9, 3000 Helsingør" },
      ),
    ).toMatchObject({ name: "Cabin" });
    expect(
      getLocationFromJournalEntry(locations, {
        ...sleep!,
        address: "Hotel Nord, Strandvej 1",
      }),
    ).toEqual({
      id: "Hotel Nord, Strandvej 1",
      name: "Hotel Nord, Strandvej 1",
    });
  });
});

describe("on the five minutes, however long falling asleep or getting there takes", () => {
  const night = {
    start: new Date("2026-12-14T05:00+01:00"),
    end: new Date("2026-12-15T05:00+01:00"),
  };
  const now = new Date("2026-12-14T12:00+01:00");
  const fallAsleepSeconds = 14 * 60 + 23;

  test("wakes up on the five minutes", () => {
    const [sleep] = getGoalSleepsBetween(
      night,
      timeZone,
      now,
      undefined,
      defaultSleepSchedule,
      fallAsleepSeconds,
    );

    expect(sleep?.startedAt).toEqual(new Date("2026-12-15T01:00+01:00"));
    expect(sleep?.endedAt).toEqual(new Date("2026-12-15T09:15+01:00"));
    expect(sleep?.totalSleepTime).toBe(8 * 60 * 60);
  });

  test("goes to bed on the five minutes before, to be in time", () => {
    const [sleep] = getGoalSleepsBetween(
      night,
      timeZone,
      now,
      new Map([
        [
          "2026-12-14",
          {
            summary: "Standup",
            start: new Date("2026-12-15T08:00+01:00"),
            travelSeconds: 35 * 60 + 20,
          },
        ],
      ]),
      defaultSleepSchedule,
      fallAsleepSeconds,
    );

    // Up by 6:24:40, 8 hours and 15 minutes after 22:09:40
    expect(sleep?.startedAt).toEqual(new Date("2026-12-14T22:05+01:00"));
    expect(sleep?.endedAt).toEqual(new Date("2026-12-15T06:20+01:00"));
  });

  test("moving either end keeps the other on the five minutes", () => {
    const [bedtimeMoved] = getGoalSleepsBetween(
      night,
      timeZone,
      now,
      undefined,
      defaultSleepSchedule,
      fallAsleepSeconds,
      new Map([
        ["2026-12-14", { startedAt: new Date("2026-12-14T23:30+01:00") }],
      ]),
    );
    const [wakeUpMoved] = getGoalSleepsBetween(
      night,
      timeZone,
      now,
      undefined,
      defaultSleepSchedule,
      fallAsleepSeconds,
      new Map([
        ["2026-12-14", { endedAt: new Date("2026-12-15T07:00+01:00") }],
      ]),
    );

    expect(bedtimeMoved?.endedAt).toEqual(new Date("2026-12-15T07:45+01:00"));
    expect(bedtimeMoved?.idealStartedAt).toEqual(
      new Date("2026-12-15T01:00+01:00"),
    );
    expect(wakeUpMoved?.startedAt).toEqual(new Date("2026-12-14T22:45+01:00"));
    expect(wakeUpMoved?.idealEndedAt).toEqual(
      new Date("2026-12-15T09:15+01:00"),
    );
  });
});

describe("moved on the client, as it'll be once it's saved", () => {
  const night = {
    start: new Date("2026-12-14T05:00+01:00"),
    end: new Date("2026-12-15T05:00+01:00"),
  };
  const now = new Date("2026-12-14T12:00+01:00");
  const schedule = { ...defaultSleepSchedule, sleepMinutes: 7 * 60 + 30 };
  const fallAsleepSeconds = 14 * 60 + 23;
  const standup = new Map([
    [
      "2026-12-14",
      {
        summary: "Standup",
        start: new Date("2026-12-15T08:00+01:00"),
        travelSeconds: 35 * 60 + 20,
      },
    ],
  ]);
  const saved = (edit?: { startedAt?: Date; endedAt?: Date }) =>
    getGoalSleepsBetween(
      night,
      timeZone,
      now,
      standup,
      schedule,
      fallAsleepSeconds,
      edit && new Map([["2026-12-14", edit]]),
    )[0]!;
  const times = (sleep: GQSleep) => ({
    startedAt: sleep.startedAt,
    endedAt: sleep.endedAt,
    totalSleepTime: sleep.totalSleepTime,
    idealStartedAt: sleep.idealStartedAt ?? undefined,
    idealEndedAt: sleep.idealEndedAt ?? undefined,
  });
  const bedtime = new Date("2026-12-14T23:30+01:00");
  const wakeUp = new Date("2026-12-15T07:15+01:00");

  test.each([
    ["the bedtime", {}, { startedAt: bedtime }],
    ["the wake-up", {}, { endedAt: wakeUp }],
    [
      "the bedtime of a moved wake-up",
      { endedAt: wakeUp },
      { startedAt: bedtime },
    ],
    [
      "the wake-up of a moved bedtime",
      { startedAt: bedtime },
      { endedAt: wakeUp },
    ],
    [
      "a moved bedtime again",
      { startedAt: bedtime },
      { startedAt: new Date("2026-12-15T00:15+01:00") },
    ],
  ])("moving %s", (_, before, move) => {
    expect(
      times({
        ...saved(before),
        ...moveGoalSleep(saved(before), move, timeZone, schedule),
      }),
    ).toEqual(times(saved({ ...before, ...move })));
  });

  test("back to the ideal times", () => {
    const moved = saved({ startedAt: bedtime, endedAt: wakeUp });

    expect(
      times({
        ...moved,
        ...moveGoalSleep(
          moved,
          { startedAt: null, endedAt: null },
          timeZone,
          schedule,
        ),
      }),
    ).toEqual(times(saved()));
  });

  test("by the same evening's bedtime as the server, which is in another time zone", () => {
    const serverTimeZone = process.env.TZ;
    // Friday 5 June, whose bedtime is later than Thursday's
    const friday = () =>
      getGoalSleepsBetween(
        {
          start: new Date("2026-06-05T05:00+02:00"),
          end: new Date("2026-06-06T05:00+02:00"),
        },
        timeZone,
        new Date("2026-06-05T12:00+02:00"),
      )[0]!;
    try {
      process.env.TZ = "Etc/UTC";
      const sleep = friday();
      expect(sleep.startedAt).toEqual(new Date("2026-06-06T02:00+02:00"));

      process.env.TZ = timeZone;
      expect(friday()).toEqual(sleep);
      expect(
        moveGoalSleep(
          sleep,
          { startedAt: new Date("2026-06-05T23:30+02:00") },
          timeZone,
          defaultSleepSchedule,
        ).idealStartedAt,
      ).toEqual(sleep.startedAt);
    } finally {
      if (serverTimeZone === undefined) delete process.env.TZ;
      else process.env.TZ = serverTimeZone;
    }
  });
});

describe("getSleepAdherence", () => {
  const now = new Date("2026-12-15T12:00+01:00");
  // Goes to bed at 01:00, or 02:00 on Fridays and Saturdays, for 8 hours
  const night = (startedAt: string, endedAt: string, hours: number) => ({
    startedAt: new Date(startedAt),
    endedAt: new Date(endedAt),
    totalSleepTime: hours * 60 * 60,
  });
  const adherence = getSleepAdherence(
    [
      // The night after Monday 14 December, half an hour late and up on time
      night("2026-12-15T01:30+01:00", "2026-12-15T09:15+01:00", 6),
      // After Monday 7 December, but begun before midnight
      night("2026-12-07T23:30+01:00", "2026-12-08T07:15+01:00", 8),
      // After Friday 11 December
      night("2026-12-12T02:00+01:00", "2026-12-12T10:45+01:00", 8),
      // After Monday 12 October, in summer time, over a month ago
      night("2026-10-13T03:00+02:00", "2026-10-13T11:15+02:00", 4),
    ],
    "Europe/Copenhagen",
    defaultSleepSchedule,
    15 * 60,
    now,
  );
  const of = (weekday: number | null) =>
    adherence.find((row) => row.weekday === weekday)!;

  test("is of every night, then of each evening from Monday", () => {
    expect(adherence.map(({ weekday }) => weekday)).toEqual([
      null,
      1,
      2,
      3,
      4,
      5,
      6,
      0,
    ]);
  });

  test("goes by the bedtime of the evening a night is after", () => {
    // 30 minutes late and 90 early, and then 2 hours late as well
    expect(of(1).month?.bedtimeMinutes).toBe(-30);
    expect(of(1).quarter?.bedtimeMinutes).toBe(30);
    expect(of(5).month?.bedtimeMinutes).toBe(0);
  });

  test("has how much later than the goal it's been got up", () => {
    expect(of(1).month?.wakeUpMinutes).toBe(-60);
    expect(of(5).month?.wakeUpMinutes).toBe(30);
  });

  test("has how much of the sleep there should have been there was", () => {
    expect(of(1).month?.sleepPercent).toBe(87.5);
    expect(of(1).quarter?.sleepPercent).toBe(75);
    expect(of(null).quarter?.sleepPercent).toBe(81.25);
  });

  test("has nothing for evenings without nights", () => {
    expect(of(2)).toEqual({ weekday: 2, month: null, quarter: null });
  });
});
