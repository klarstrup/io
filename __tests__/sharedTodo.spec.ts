import { describe, expect, test } from "bun:test";
import { getSharedTodoSummary } from "../app/diary/DiaryAgendaDayCreateTodo";

describe("the todo for something shared to the app", () => {
  test("is a page's link by its name, which Android has in the text", () => {
    expect(
      getSharedTodoSummary({
        title: "Routes to try",
        text: "https://example.com/routes",
        url: null,
      }),
    ).toBe("[Routes to try](https://example.com/routes)");
  });

  test("is a page's link by its name, which ChromeOS has by itself", () => {
    expect(
      getSharedTodoSummary({
        title: "Routes to try",
        text: "",
        url: "https://example.com/routes",
      }),
    ).toBe("[Routes to try](https://example.com/routes)");
  });

  test("is just the link when that's all another app shares", () => {
    expect(
      getSharedTodoSummary({
        title: null,
        text: "https://example.com/routes",
        url: null,
      }),
    ).toBe("https://example.com/routes");
    expect(
      getSharedTodoSummary({
        title: "https://example.com/routes",
        text: null,
        url: null,
      }),
    ).toBe("https://example.com/routes");
  });

  test("has the words picked out on a page below its link", () => {
    expect(
      getSharedTodoSummary({
        title: "Routes to try",
        text: '"the red one in the cave"\n https://example.com/routes#:~:text=the%20red%20one',
        url: null,
      }),
    ).toBe(
      '[Routes to try](https://example.com/routes#:~:text=the%20red%20one)\n"the red one in the cave"',
    );
  });

  test("is the words themselves when there's no link", () => {
    expect(
      getSharedTodoSummary({ title: null, text: "Buy chalk", url: null }),
    ).toBe("Buy chalk");
    expect(
      getSharedTodoSummary({ title: "Shopping", text: "Buy chalk", url: null }),
    ).toBe("Shopping\nBuy chalk");
  });

  test("keeps a name or a link from ending its link early", () => {
    expect(
      getSharedTodoSummary({
        title: "Io [moon]",
        text: "https://example.com/wiki/Io_(moon)",
        url: null,
      }),
    ).toBe("[Io \\[moon\\]](<https://example.com/wiki/Io_(moon)>)");
  });

  test("is nothing when nothing was shared", () => {
    expect(getSharedTodoSummary({ title: null, text: null, url: null })).toBe(
      "",
    );
  });
});
