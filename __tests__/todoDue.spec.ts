import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TodoDue } from "../app/diary/DiaryAgendaDayTodo";

const timeZone = "Europe/Copenhagen";
// A Sunday afternoon
const now = new Date("2026-12-27T15:00:00+01:00");

const render = (due: string) =>
  renderToStaticMarkup(
    createElement(TodoDue, { due: new Date(due), now, timeZone }),
  );
const text = (due: string) => render(due).replace(/<[^>]+>/g, "");

describe("when a todo in a list is due", () => {
  test("is a word for the days around today", () => {
    expect(text("2026-12-27T20:00:00+01:00")).toBe("Today");
    expect(text("2026-12-28T09:00:00+01:00")).toBe("Tomorrow");
    expect(text("2026-12-26T09:00:00+01:00")).toBe("Yesterday");
  });

  test("is the weekday for the rest of the week to come", () => {
    expect(text("2026-12-29T09:00:00+01:00")).toBe("Tuesday");
    expect(text("2027-01-02T09:00:00+01:00")).toBe("Saturday");
  });

  test("is a date with its weekday from a week away, as a weekday alone could be either week's", () => {
    expect(text("2027-01-03T09:00:00+01:00")).toBe("Sun 3 Jan");
    expect(text("2026-12-18T09:00:00+01:00")).toBe("Fri 18 Dec");
  });

  test("has the year only when it's more than half a year away", () => {
    expect(text("2027-06-01T09:00:00+02:00")).toBe("Tue 1 Jun");
    expect(text("2027-08-02T09:00:00+02:00")).toBe("Mon 2 Aug 2027");
    expect(text("2025-06-02T09:00:00+02:00")).toBe("Mon 2 Jun 2025");
  });

  test("goes by the diary's days, which last until five in the morning", () => {
    expect(text("2026-12-28T02:00:00+01:00")).toBe("Today");
    expect(text("2026-12-27T04:00:00+01:00")).toBe("Yesterday");
  });

  test("is red once its day is over, and only then", () => {
    expect(render("2026-12-26T09:00:00+01:00")).toContain("text-red-600");
    expect(render("2026-12-27T09:00:00+01:00")).not.toContain("text-red-600");
    expect(render("2026-12-29T09:00:00+01:00")).not.toContain("text-red-600");
  });

  test("isn't red for the day one was done, which is no later than it should be", () => {
    const done = renderToStaticMarkup(
      createElement(TodoDue, {
        due: new Date("2026-12-20T09:00:00+01:00"),
        now,
        timeZone,
        isDone: true,
      }),
    );
    expect(done).toContain("Sun 20 Dec");
    expect(done).not.toContain("text-red-600");
  });
});
