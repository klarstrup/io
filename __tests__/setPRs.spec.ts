import { describe, expect, test } from "bun:test";
import { ObjectId } from "mongodb";
import { SendType, Unit } from "../models/exercises.types";
import { getSetPRs } from "../models/workout.server";

const bulgarianSplitSquat = 474;
const pullUp = 288;
const running = 518;
const deadHang = 1434;
const drumming = 592;
const bouldering = 2001;

/** Every set's PR, given workouts' sets' values by date */
const getPRs = (
  exerciseId: number,
  workouts: Record<string, (number | [number, Unit] | undefined)[][]>,
) => {
  const workoutsWithSets = Object.entries(workouts).map(([date, sets]) => ({
    workedOutAt: new Date(date),
    exercises: [
      {
        id: date,
        exerciseId,
        sets: sets.map((values, i) => ({
          id: String(i),
          inputs: values.map((value) =>
            Array.isArray(value)
              ? { value: value[0], unit: value[1] }
              : { value: value! },
          ),
        })),
      },
    ],
  }));
  const setPRs = getSetPRs(exerciseId, workoutsWithSets, []);

  return workoutsWithSets.map(({ exercises }) =>
    exercises[0]!.sets.map((set) => {
      const { allTimePR, oneYearPR, threeMonthPR } = setPRs.get(set)!;
      return allTimePR
        ? "all-time"
        : oneYearPR
          ? "year"
          : threeMonthPR
            ? "3 months"
            : null;
    }),
  );
};

describe("set PRs", () => {
  test("go by how long ago a set was last as good", () => {
    expect(
      getPRs(bulgarianSplitSquat, {
        "2024-01-01": [[60, 5]],
        "2025-06-01": [[50, 5]],
        "2025-12-01": [[50, 5]],
        "2026-01-01": [[50, 5]],
        "2026-02-01": [[60, 5]],
        "2026-03-01": [[60, 6]],
      }),
    ).toEqual([
      ["all-time"],
      ["year"],
      ["3 months"],
      [null],
      ["year"],
      ["all-time"],
    ]);
  });

  test("take more weight or more reps, but not one for the other", () => {
    expect(
      getPRs(bulgarianSplitSquat, {
        "2026-01-01": [
          [50, 8],
          [60, 5],
          [50, 8],
          [55, 5],
          [55, 6],
        ],
      }),
    ).toEqual([["all-time", "all-time", null, null, "all-time"]]);
  });

  test("don't depend on the order of the workouts", () => {
    expect(
      getPRs(bulgarianSplitSquat, {
        "2026-01-02": [[50, 5]],
        "2026-01-01": [[60, 5]],
      }),
    ).toEqual([[null], ["all-time"]]);
  });

  test("aren't kept by sets that weren't filled in", () => {
    expect(
      getPRs(bulgarianSplitSquat, {
        "2026-01-01": [[60, NaN]],
        "2026-01-02": [[50, 5]],
      }),
    ).toEqual([["all-time"], ["all-time"]]);
  });

  test("count no added weight as none", () => {
    expect(
      getPRs(pullUp, {
        "2026-01-01": [[5]],
        "2026-01-02": [[5, 0]],
        "2026-01-03": [[5, 1]],
      }),
    ).toEqual([["all-time"], [null], ["all-time"]]);
  });

  test("are for less time when running and more when hanging", () => {
    const times = (exerciseId: number) => {
      const set = (time: number) =>
        exerciseId === running ? [time, 5] : [time];
      return getPRs(exerciseId, {
        "2026-01-01": [set(60)],
        "2026-01-02": [set(70)],
        "2026-01-03": [set(50)],
      });
    };
    expect(times(deadHang)).toEqual([["all-time"], ["all-time"], [null]]);
    expect(times(drumming)).toEqual([["all-time"], ["all-time"], [null]]);
    expect(times(running)).toEqual([["all-time"], [null], ["all-time"]]);
  });

  test("are for going faster or further, for what has a distance", () => {
    expect(
      getPRs(running, {
        "2026-01-01": [[30, 5]],
        // Shorter, and no faster
        "2026-01-02": [[25, 4]],
        // Slower, but longer
        "2026-01-03": [[70, 10]],
        // Faster, but shorter
        "2026-01-04": [[10, 2]],
        // Shorter at the same pace
        "2026-01-05": [[49, 7]],
      }),
    ).toEqual([["all-time"], [null], ["all-time"], ["all-time"], [null]]);
  });

  test("disregard pace and heart rate", () => {
    expect(
      getPRs(running, {
        "2026-01-01": [[30, 5]],
        "2026-01-02": [[30, 5, 6, 140]],
        "2026-01-03": [[30, 5, 5, 180]],
      }),
    ).toEqual([["all-time"], [null], [null]]);
  });

  test("compare sets logged in different units", () => {
    expect(
      getPRs(drumming, {
        "2026-01-01": [[[45, Unit.Min]]],
        "2026-01-02": [[[0.75, Unit.Hr]]],
        "2026-01-03": [[[1.5, Unit.Hr]]],
        "2026-01-04": [[[60, Unit.Min]]],
      }),
    ).toEqual([["all-time"], [null], ["all-time"], [null]]);
    expect(
      getPRs(bulgarianSplitSquat, {
        "2026-01-01": [[[60, Unit.Kg], 5]],
        "2026-01-02": [[[120, Unit.LB], 5]],
      }),
    ).toEqual([["all-time"], [null]]);
  });

  test("don't go by which option was chosen", () => {
    expect(
      getPRs(drumming, { "2026-01-01": [[60, 0]], "2026-01-02": [[60, 3]] }),
    ).toEqual([["all-time"], [null]]);
  });

  test("are for harder climbs and flashes when climbing", () => {
    const { Flash, Top, Zone, Attempt, Repeat } = SendType;
    expect(
      getPRs(bouldering, {
        "2026-01-01": [[7, 9, Attempt]],
        "2026-01-02": [
          [6, 0, Top],
          [6, 9, Repeat],
          [6, 0, Flash],
        ],
        "2026-01-03": [
          [6.5, 0, Zone],
          [6.5, 0, Top],
          [6.33, 0, Flash],
          [6.17, 9, Flash],
        ],
        // Ungraded or failed isn't a PR, however long it's been
        "2027-06-01": [
          [NaN, 9, Flash],
          [7, 9, Attempt],
          [6, 0, Flash],
        ],
      }),
    ).toEqual([
      [null],
      ["all-time", null, "all-time"],
      [null, "all-time", "all-time", null],
      [null, null, "year"],
    ]);
  });

  test("go by the grades of the gym's circuits for climbs without one", () => {
    const [green, yellow] = [1, 2];
    const circuit = { name: "", createdAt: new Date(), updatedAt: new Date() };
    const gym = {
      _id: new ObjectId(),
      boulderCircuits: [
        { ...circuit, id: "a", holdColor: "green", gradeEstimate: 6 },
        { ...circuit, id: "b", holdColor: "yellow", gradeEstimate: 5 },
        { ...circuit, id: "c", gradeEstimate: 7 },
      ],
    };
    const sets = [
      { inputs: [NaN, yellow, SendType.Flash] },
      { inputs: [NaN, green, SendType.Flash] },
      { inputs: [5.5, green, SendType.Flash] },
      { inputs: [NaN, NaN, SendType.Flash], meta: { boulderCircuitId: "c" } },
    ].map(({ inputs, ...set }, i) => ({
      ...set,
      id: String(i),
      inputs: inputs.map((value) => ({ value })),
    }));
    const workedOutAt = new Date("2026-01-01");
    const exercises = [{ id: "", exerciseId: bouldering, sets }];
    const getAllTimePRs = (locationId: string) => {
      const setPRs = getSetPRs(
        bouldering,
        [{ workedOutAt, exercises, locationId }],
        [gym],
      );
      return sets.map((set) => setPRs.get(set)!.allTimePR);
    };

    expect(getAllTimePRs(String(gym._id))).toEqual([true, true, false, true]);
    expect(getAllTimePRs("elsewhere")).toEqual([false, false, true, false]);
  });
});
