import { describe, expect, test } from "bun:test";
import { getJournalEntryPrincipalDate } from "../app/diary/diaryUtils";
import type { GQTodo } from "../graphql.generated/graphql";

// The diary's NOW, which ticks once a minute
const now = new Date("2026-12-30T12:00:00+01:00");

/** One made at NOW, which is due a little after it, and then ticked off */
const doneTodo = (completed: string) =>
  ({
    __typename: "Todo",
    id: "todo-1",
    summary: "Water the plants",
    due: new Date("2026-12-30T12:01:09+01:00"),
    completed: new Date(completed),
  }) as unknown as GQTodo;

describe("where a done todo is among a day's entries", () => {
  test("is before NOW when it was ticked off since NOW last ticked", () => {
    const { start, end } = getJournalEntryPrincipalDate(
      doneTodo("2026-12-30T12:00:39+01:00"),
      now,
    );

    expect(start < now).toBe(true);
    expect(end < now).toBe(true);
  });

  test("is when it was done otherwise", () => {
    const completed = "2026-12-30T11:40:00+01:00";

    expect(getJournalEntryPrincipalDate(doneTodo(completed), now)).toEqual({
      start: new Date(completed),
      end: new Date(completed),
    });
  });
});
