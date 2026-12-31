import { describe, expect, test } from "bun:test";
import { estimateGradeFromSends } from "../models/workout";

// Ten problems tried at each grade elsewhere, fewer sent the harder they get
const reference = (
  [
    [5.67, 10],
    [6, 9],
    [6.33, 7],
    [6.67, 3],
    [7, 1],
    [7.33, 0],
  ] as const
).flatMap(([grade, sent]) =>
  Array.from({ length: 10 }, (_, i) => ({ grade, sent: i < sent })),
);

describe("estimateGradeFromSends", () => {
  test("puts a circuit where its share of sends is the usual", () => {
    const { estimate, range } = estimateGradeFromSends(reference, 3, 8)!;
    expect(estimate).toBe(6.67);
    expect(range[0]).toBeLessThan(6.67);
    expect(range[0]).toBeGreaterThanOrEqual(6.17);
    expect(range[1]).toBeGreaterThan(6.67);
    expect(range[1]).toBeLessThanOrEqual(7.17);
  });

  test("only says how hard a circuit can be when all of it was sent", () => {
    const { estimate, range } = estimateGradeFromSends(reference, 6, 6)!;
    expect(estimate).toBeNull();
    expect(range[0]).toBeNull();
    expect(range[1]).toBeGreaterThanOrEqual(5.67);
    expect(range[1]).toBeLessThanOrEqual(6.33);
  });

  test("only says how easy a circuit can be when none of it was sent", () => {
    const { estimate, range } = estimateGradeFromSends(reference, 0, 2)!;
    expect(estimate).toBeNull();
    expect(range[1]).toBeNull();
    expect(range[0]).toBeGreaterThanOrEqual(6.33);
    expect(range[0]).toBeLessThanOrEqual(6.83);
  });

  test("narrows as more problems are tried", () => {
    const few = estimateGradeFromSends(reference, 3, 8)!.range;
    const many = estimateGradeFromSends(reference, 30, 80)!.range;
    expect(many[1]! - many[0]!).toBeLessThan(few[1]! - few[0]!);
  });

  test("says nothing without sends and failures elsewhere to go by", () => {
    expect(estimateGradeFromSends(reference.slice(0, 20), 3, 8)).toBeNull();
    expect(
      estimateGradeFromSends(
        reference.filter(({ sent }) => sent),
        3,
        8,
      ),
    ).toBeNull();
  });
});
