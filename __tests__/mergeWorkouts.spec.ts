import { expect, test } from "bun:test";
import { ObjectId } from "mongodb";
import { mergeWorkoutsOfExercise } from "../models/workout.server";

const bouldering = 2001;
const green = 1;

test("merged climbs keep the grades of their gym's circuits", () => {
  const date = new Date("2026-01-01");
  const gym = {
    _id: new ObjectId(),
    name: "Gym",
    boulderCircuits: [
      {
        id: "a",
        name: "Green",
        holdColor: "green",
        gradeEstimate: 6,
        createdAt: date,
        updatedAt: date,
      },
    ],
  };
  const workout = {
    _id: new ObjectId(),
    id: "workout",
    userId: "user",
    createdAt: date,
    updatedAt: date,
    workedOutAt: date,
    locationId: String(gym._id),
    exercises: [
      {
        id: "exercise",
        exerciseId: bouldering,
        // Ungraded ones have been logged in all of these ways
        sets: [5, 0, NaN, null, ""].map((grade, i) => ({
          id: String(i),
          inputs: [{ value: grade as number }, { value: green }, { value: 0 }],
        })),
      },
    ],
  };

  const { exercises } = mergeWorkoutsOfExercise([workout], "user", [gym]);

  expect(exercises[0]!.sets.map(({ inputs }) => inputs[0]!.value)).toEqual([
    6, 6, 6, 6, 5,
  ]);
});
