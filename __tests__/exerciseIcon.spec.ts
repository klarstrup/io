import { describe, expect, test } from "bun:test";
import { exercisesById } from "../models/exercises";
import { getExerciseIcon } from "../models/workout";

const icon = (id: number) => getExerciseIcon(exercisesById.get(id)!);

describe("the icon an exercise goes by", () => {
  test("is a climber for climbing, whatever else it's tagged as", () => {
    // Bouldering is also calisthenics
    expect(icon(2001)).toBe("🧗‍♀️");
    expect(icon(2003)).toBe("🧗‍♀️");
  });

  test("is a lifter for what's done with a barbell", () => {
    expect(icon(2)).toBe("🏋️‍♀️");
    expect(icon(532)).toBe("🏋️‍♀️");
  });

  test("is one stretching for stretching, which has no tags", () => {
    expect(icon(564)).toBe("🧘‍♀️");
  });

  test("is none for one that's none of the kinds that have one", () => {
    // Barbell Side Bend, without tags
    expect(icon(6)).toBeUndefined();
  });
});
