import { describe, expect, test } from "bun:test";
import { Unit } from "../models/exercises.types";
import type { ITodoSchedule } from "../models/user";
import { addDurationToDate } from "../models/workout";
import { computeNextSetFromWorkout } from "../models/workout.server";

const pullUp = 288;
const splitSquat = 474;
const deadHang = 1434;
const abWheel = 396;
const arnoldPress = 181;

const getNextSet = (
  exerciseId: number,
  sets: number[][] | null,
  exerciseProgram: Partial<ITodoSchedule["exerciseProgram"]> = {},
  dates: { workedOutAt?: Date; loggedAt?: Date } = {},
  schedule: Partial<Omit<ITodoSchedule, "exerciseProgram">> = {},
  recentLocationIds: string[] = [],
) => {
  const workedOutAt = dates.workedOutAt ?? new Date();
  return computeNextSetFromWorkout(
    sets && {
      workedOutAt,
      exercise: {
        id: "exercise",
        exerciseId,
        sets: sets.map((values, i) => ({
          id: String(i),
          createdAt: dates.loggedAt ?? workedOutAt,
          updatedAt: dates.loggedAt ?? workedOutAt,
          inputs: values.map((value) => ({ value })),
        })),
      },
    },
    {
      id: "schedule",
      name: "Schedule",
      enabled: true,
      frequency: { days: 7 },
      exerciseProgram: {
        exerciseId,
        increment: 1,
        workingSets: 3,
        workingReps: 5,
        deloadFactor: 0.75,
        baseWeight: 20,
        ...exerciseProgram,
      },
      ...schedule,
    },
    recentLocationIds,
  );
};

/** Split squats' inputs are weight and reps, and they're 3×6 */
const splitSquats = (...sets: [weight: number, reps: number][]) => {
  const { successful, nextWorkingSetInputs } = getNextSet(splitSquat, sets, {
    workingReps: 6,
  });
  return { successful, weight: nextWorkingSetInputs?.[0]?.value };
};

describe("next set", () => {
  test("adds the increment to a weight that reached the goal", () => {
    expect(splitSquats([25, 12], [35, 10], [45, 8], [45, 8], [45, 8])).toEqual({
      successful: true,
      weight: 46,
    });
  });

  test("adds it twice when twice the reps were done", () => {
    expect(splitSquats([45, 12], [45, 12], [45, 12])).toEqual({
      successful: true,
      weight: 47,
    });
  });

  test("ignores extra sets short of the goal", () => {
    expect(splitSquats([40, 10], [55, 2], [55, 8], [55, 8], [55, 8])).toEqual({
      successful: true,
      weight: 56,
    });
  });

  test("goes by a lighter weight that reached the goal after a failed one", () => {
    expect(splitSquats([40, 10], [60, 1], [50, 6], [50, 6], [50, 6])).toEqual({
      successful: true,
      weight: 51,
    });
  });

  test("deloads from the failed weight rather than from a warm-up", () => {
    expect(splitSquats([28, 12], [43, 10], [58, 2])).toEqual({
      successful: false,
      weight: 43.5,
    });
  });

  test("repeats a weight when there were too few sets", () => {
    expect(splitSquats([25, 12], [45, 8], [45, 8])).toEqual({
      successful: null,
      weight: 45,
    });
  });

  test("ignores sets without reps", () => {
    expect(splitSquats([45, 8], [45, 8], [45, 8], [60, NaN], [60, 0])).toEqual({
      successful: true,
      weight: 46,
    });
  });

  test("says how much it's up or down from the last one", () => {
    const change = (sets: [weight: number, reps: number][]) =>
      getNextSet(splitSquat, sets, { workingReps: 6 }).effortChange;

    expect(
      change([
        [45, 12],
        [45, 12],
        [45, 12],
      ]),
    ).toEqual({
      value: 2,
      unit: Unit.Kg,
    });
    expect(
      change([
        [28, 12],
        [43, 10],
        [58, 2],
      ]),
    ).toEqual({
      value: -14.5,
      unit: Unit.Kg,
    });
    expect(
      change([
        [25, 12],
        [45, 8],
        [45, 8],
      ]),
    ).toEqual({
      value: 0,
      unit: Unit.Kg,
    });
    expect(getNextSet(splitSquat, null).effortChange).toBeNull();
  });

  test("starts at the base weight when never done", () => {
    const nextSet = getNextSet(splitSquat, null);
    expect(nextSet.nextWorkingSetInputs?.[0]?.value).toBe(20);
    expect(nextSet.successful).toBeNull();
    expect(nextSet.lastWorkedOutAt).toBeNull();
  });

  test("counts no added weight as none", () => {
    const nextSet = getNextSet(pullUp, [[5], [5], [5]]);
    expect(nextSet.successful).toBe(true);
    expect(nextSet.nextWorkingSetInputs).toEqual([
      { value: 5, unit: Unit.Reps },
      { value: 1, unit: Unit.Kg },
    ]);
  });

  test.each([
    [[[60], [61], [61]], true, 65],
    [[[81], [82], [51]], false, 61.5],
    [[[93], [59], [69]], false, 69.75],
    [[[80], [81]], null, 81],
  ])(
    "times don't have to match to the second: %p",
    (sets, successful, goal) => {
      const nextSet = getNextSet(deadHang, sets, {
        increment: 5,
        workingReps: null,
      });
      expect(nextSet.successful).toBe(successful);
      expect(nextSet.nextWorkingSetInputs?.[0]?.value).toBe(goal);
    },
  );

  test("adds to the total of reps when there's no goal for sets", () => {
    const nextSet = getNextSet(abWheel, [[40], [30]], {
      increment: 5,
      workingSets: null,
      workingReps: null,
    });
    expect(nextSet.nextWorkingSetInputs?.[0]?.value).toBe(75);
  });

  test("is due by when it was done, not by when it was logged", () => {
    const now = Date.now();
    const workedOutAt = new Date(now - 4.5 * 24 * 60 * 60 * 1000);
    const { dueOn } = getNextSet(
      splitSquat,
      [[45, 8]],
      {},
      { workedOutAt, loggedAt: new Date(now) },
    );
    expect(+dueOn - now).toBeLessThan(3 * 24 * 60 * 60 * 1000);
  });

  test("is done where its schedule says, or where the due one was moved to", () => {
    const workedOutAt = new Date("2026-12-10T17:00:00Z");
    const at = (schedule: Partial<Omit<ITodoSchedule, "exerciseProgram">>) =>
      getNextSet(splitSquat, [[45, 8]], {}, { workedOutAt }, schedule)
        .locationId;

    expect(at({})).toBeNull();
    expect(at({ locationId: "gym" })).toBe("gym");
    expect(
      at({
        locationId: "gym",
        nextSetLocation: { locationId: "home", lastWorkedOutAt: workedOutAt },
      }),
    ).toBe("home");
    // Once it's been done, the next one is back where the schedule says
    expect(
      at({
        locationId: "gym",
        nextSetLocation: {
          locationId: "home",
          lastWorkedOutAt: new Date("2026-12-03T17:00:00Z"),
        },
      }),
    ).toBe("gym");
    // Never done before
    expect(
      getNextSet(
        splitSquat,
        null,
        {},
        {},
        {
          nextSetLocation: { locationId: "home", lastWorkedOutAt: null },
        },
      ).locationId,
    ).toBe("home");
  });

  test("is done where the exercise usually is, when its schedule doesn't say", () => {
    const workedOutAt = new Date("2026-12-10T17:00:00Z");
    const next = (
      schedule: Partial<Omit<ITodoSchedule, "exerciseProgram">>,
      recentLocationIds: string[],
    ) =>
      getNextSet(
        splitSquat,
        [[45, 8]],
        {},
        { workedOutAt },
        schedule,
        recentLocationIds,
      );

    // Most often lately, the latest first
    expect(next({}, ["gym", "home", "gym"]).locationId).toBe("gym");
    expect(next({}, ["gym", "home", "gym"]).usualLocationId).toBe("gym");
    // As often, the latest wins
    expect(next({}, ["home", "gym"]).locationId).toBe("home");
    expect(next({}, []).locationId).toBeNull();
    // Its schedule's or the due one's say first, though it's still guessed
    const scheduled = next({ locationId: "crag" }, ["gym", "gym"]);
    expect(scheduled.locationId).toBe("crag");
    expect(scheduled.usualLocationId).toBe("gym");
    const moved = next(
      {
        nextSetLocation: { locationId: "home", lastWorkedOutAt: workedOutAt },
      },
      ["gym"],
    );
    expect(moved.locationId).toBe("home");
    expect(moved.usualLocationId).toBe("gym");
  });

  test("is due after the fraction of a day in its frequency as well", () => {
    const due = (days: number) =>
      addDurationToDate(new Date("2026-01-01T12:00:00Z"), { days });
    expect(due(7)).toEqual(new Date("2026-01-08T12:00:00Z"));
    expect(due(3.5)).toEqual(new Date("2026-01-05T00:00:00Z"));
    expect(due(0.5)).toEqual(new Date("2026-01-02T00:00:00Z"));
  });

  test("rounds a dumbbell goal to the nearest real dumbbell", () => {
    const next = (weight: number, increment: number, reps = 5) =>
      getNextSet(
        arnoldPress,
        [
          [weight, reps],
          [weight, reps],
          [weight, reps],
        ],
        { increment, baseWeight: 5, deloadFactor: 0.9 },
      ).nextWorkingSetInputs?.[0]?.value;

    // They come in steps of 2.5
    expect(next(15, 2)).toBe(17.5);
    expect(next(17.5, 2)).toBe(20);
    expect(next(20, 2.5)).toBe(22.5);
    // Or of 2, when that's what was lifted
    expect(next(16, 2)).toBe(18);
    expect(next(14, 1)).toBe(16);
    // An increment too small to reach the next one still moves on to it
    expect(next(15, 1)).toBe(17.5);
    // As does a failed one's lighter weight
    expect(next(17.5, 2, 3)).toBe(15);
    expect(next(10, 2, 3)).toBe(7.5);
  });
});
