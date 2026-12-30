import { describe, expect, test } from "bun:test";
import { getEventEmoji } from "../models/event";

describe("the emoji an event goes by", () => {
  test.each([
    ["BS Cup 2027", "🏆"],
    ["Karate gradering", "🥋"],
    ["Fødselsdag hos mor", "🎂"],
    ["Julefrokost", "🎄"],
    ["Nytårsaften", "🎆"],
    ["Koncert i Pumpehuset", "🎸"],
    ["Roskilde Festival", "🎪"],
    ["Flight CPH–BCN", "✈️"],
    ["Tandlæge", "🦷"],
    ["Bryllup", "💍"],
    ["Bouldering med holdet", "🧗"],
  ])("%s is %s", (summary, emoji) => {
    expect(getEventEmoji(summary)).toBe(emoji);
  });

  test("is of what it is before how it's held", () => {
    expect(getEventEmoji("Karate cup")).toBe("🥋");
  });

  test("isn't of a word that's only part of another", () => {
    // "em" and "bar" are in these, championships and bars aren't
    expect(getEventEmoji("Hente pakke hos Emil")).toBeNull();
    expect(getEventEmoji("Barcelona")).toBeNull();
  });

  test("is none when its name says nothing of the kind", () => {
    expect(getEventEmoji("Hente pakke")).toBeNull();
    expect(getEventEmoji(null)).toBeNull();
  });
});
