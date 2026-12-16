import { describe, expect, test } from "bun:test";
import {
  fromMarkdown,
  toHTML,
  toMarkdown,
} from "../app/diary/EventDescription";

describe("toMarkdown", () => {
  test("has the formatting of HTML", () => {
    expect(
      toMarkdown(
        '<p>Bring <b>card </b>&amp; <i>cash</i>, <u>not</u> <strong><em>both</em></strong></p><ul><li>One</li><li>Two</li></ul><a href="https://example.com/x?a=1&amp;b=2"><span>The map</span></a><br><a href="https://example.com/y">https://example.com/y</a>',
      ),
    ).toBe(
      `Bring **card** & *cash*, <u>not</u> ***both***
- One
- Two
[The map](https://example.com/x?a=1&b=2)
https://example.com/y`,
    );
  });

  test.each([
    ["Bring<ul><li>a</li><li>b</li></ul>c", "Bring\n- a\n- b\nc"],
    ["a<br><br><ol><li>b</li><li>c</li></ol>", "a\n\n1. b\n2. c"],
    ["<h1>Title</h1>a", "**Title**\na"],
    [
      '<a href="https://x.dk/a">https://x.dk/a</a><a href="https://x.dk/b">https://x.dk/b</a>',
      "[https://x.dk/a](https://x.dk/a)https://x.dk/b",
    ],
  ])("%s, and back", (html, markdown) => {
    expect(toMarkdown(html)).toBe(markdown);
    expect(toMarkdown(toHTML(markdown))).toBe(markdown);
  });

  test("leaves plain text as it is", () => {
    const text = "  1 < 2 & 3 > 2\n\n\n\n*https://example.com ";
    expect(toMarkdown(text)).toBe(text);
  });
});

describe("toHTML", () => {
  test.each([
    ["**a b** and *c*", "<b>a b</b> and <i>c</i>"],
    ["***a***", "<b><i>a</i></b>"],
    ["2 * 3 * 4, snake_case_name", "2 * 3 * 4, snake_case_name"],
    ["a\nb\n\nc", "a<br>b<br><br>c"],
    ["1. a\n2. b\nc", "<ol><li>a</li><li>b</li></ol>c"],
    ["1. a\n\n2. b", "1. a<br><br>2. b"],
    ["a\n- b\n- *c*\nd", "a<br><ul><li>b</li><li><i>c</i></li></ul>d"],
    [
      "**[a](https://x.dk/*b*?c&d)**",
      '<b><a href="https://x.dk/&#42;b&#42;?c&amp;d">a</a></b>',
    ],
    [
      "See https://x.dk/a_b. Or (https://x.dk)",
      'See <a href="https://x.dk/a_b">https://x.dk/a_b</a>. Or (<a href="https://x.dk">https://x.dk</a>)',
    ],
  ])("%s", (markdown, html) => {
    expect(toHTML(markdown)).toBe(html);
  });

  test("only has HTML of its own", () => {
    for (const html of [
      toHTML('<img src=x onerror="alert(1)"> [a](javascript:alert(1))'),
      toHTML('[a](https://x.dk/"onclick="alert(1)) https://x.dk/"onclick="b'),
      toHTML(
        toMarkdown('<a href="javascript:alert(1)">a</a><script>b</script>'),
      ),
      toHTML(toMarkdown("<b>a</b>&lt;img src=x onerror=alert(1)&gt;")),
    ]) {
      expect(
        html.replace(/<\/?(b|i|u|a|ul|li|br)>|<a href="https:[^"<>]*">/g, ""),
      ).not.toMatch(/[<>"]/);
    }
  });
});

describe("fromMarkdown", () => {
  test("plain text only becomes HTML when formatting is added", () => {
    const list = "Buy:\n- milk\n- *eggs*";
    expect(fromMarkdown(`${list}\nbread`, list)).toBe(`${list}\nbread`);
    expect(fromMarkdown(`${list}\n- bread`, list)).toBe(`${list}\n- bread`);
    expect(fromMarkdown("See https://x.dk & <me>", "")).toBe(
      "See https://x.dk & <me>",
    );
    expect(fromMarkdown(`${list} **now**`, list)).toContain("<b>now</b>");
  });

  test("HTML goes on as HTML", () => {
    const html = "a <b>b</b><br><ul><li>c</li></ul>";
    expect(fromMarkdown(toMarkdown(html), html)).toContain("<b>b</b>");
  });
});
