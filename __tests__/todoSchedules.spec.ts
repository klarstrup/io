import { describe, expect, test } from "bun:test";
import {
  formatFrequencyDays,
  getAdherencePercent,
  getTodoMatchKey,
  getTodoScheduleSuggestions,
} from "../models/todoSchedules";

describe("todo names match", () => {
  test.each([
    ["Pack monners", "pack monner"],
    ["Pack 2 Monners", "pack monner"],
    ["Pack 2 monner", "pack monner"],
    [" pack  monners! ", "pack monner"],
    ["Practice Dødnavn!", "practice dødnavn"],
    ["Vacuuming", "vacuum"],
    ["vacuumed", "vacuum"],
    ["Vacuums", "vacuum"],
    ["boxes", "box"],
    ["berries", "berry"],
    ["glass", "glass"],
  ])("%j by %j", (name, key) => {
    expect(getTodoMatchKey(name)).toBe(key);
  });

  test.each(["", "!!", "2", "apply for jobs:\n- [x] respond"])(
    "%j to nothing",
    (name) => {
      expect(getTodoMatchKey(name)).toBeNull();
    },
  );
});

/** Completed todos by that name, on those days of 2026 */
const completedOn = (summary: string, ...days: number[]) =>
  days.map((day) => ({
    summary,
    completed: new Date(Date.UTC(2026, 0, 1 + day, 12)),
  }));

describe("goals suggested from past todos", () => {
  const vacuums = completedOn("Vacuum", 0, 10, 20, 30, 40, 50, 60);
  const todos = [
    ...vacuums,
    ...completedOn("Pack 2 monners", 100, 102),
    ...completedOn("Pack monners", 109, 110, 111),
    ...completedOn("Pack 2 Monners", 112),
    ...completedOn("Pack 2 monner", 113, 114),
    ...completedOn("Pack monner", 115),
    ...completedOn("Bring camera", 1, 80),
    ...completedOn("2", 1, 2, 3),
  ];

  test("are done at least 3 times, the most done first", () => {
    expect(
      getTodoScheduleSuggestions(todos, []).map(({ name, count }) => [
        name,
        count,
      ]),
    ).toEqual([
      ["Pack monners", 9],
      ["Vacuum", 7],
    ]);
  });

  test("say when they were last done, and how often typically", () => {
    expect(getTodoScheduleSuggestions(vacuums, [])).toEqual([
      {
        name: "Vacuum",
        count: 7,
        frequencyDays: 10,
      },
    ]);
    // 2, 7 and 1 days apart, whatever order they come in
    expect(
      getTodoScheduleSuggestions(completedOn("Dust", 10, 0, 9, 2), [])[0]
        ?.frequencyDays,
    ).toBe(2);
  });

  test("are at least a day apart", () => {
    expect(
      getTodoScheduleSuggestions(completedOn("Dust", 1, 1, 1), [])[0]
        ?.frequencyDays,
    ).toBe(1);
  });

  test("aren't goals already", () => {
    expect(
      getTodoScheduleSuggestions(todos, ["vacuums"]).map(({ name }) => name),
    ).toEqual(["Pack monners"]);
  });
});

test("adherence is how often it's been done of how often it should be", () => {
  expect(
    getAdherencePercent(
      4,
      new Date("2026-11-01T12:00Z"),
      new Date("2026-12-01T12:00Z"),
      7,
    ),
  ).toBeCloseTo(93.33, 2);
});

describe("frequencies read", () => {
  test.each([
    [1, "every day"],
    [4, "every 4 days"],
    [7, "once a week"],
    [3.5, "twice a week"],
    [7 / 3, "3 times a week"],
    [14 / 3, "3 times every 2 weeks"],
    [4.667, "3 times every 2 weeks"],
    [5.3, "every 5.3 days"],
    [7 / 14, "14 times a week"],
    [7 / 1.25, "every 5.6 days"],
    [2, "every 2 days"],
    [14, "every 2 weeks"],
    [28, "every 4 weeks"],
    [365 / 4, "4 times a year"],
    [365 / 2, "twice a year"],
    [365, "once a year"],
    [700, "every 100 weeks"],
    [701, "every 701 days"],
    [800.5, "every 800.5 days"],
  ])("%j days as %j", (days, text) => {
    expect(formatFrequencyDays(days)).toBe(text);
  });
});
