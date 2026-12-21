import { describe, expect, test } from "bun:test";
import { getLocationFromJournalEntry } from "../app/diary/diaryUtils";
import type { GQLocation, GQMeal } from "../graphql.generated/graphql";

describe("where a meal is, for the diary's location changes", () => {
  const canteen = {
    id: "canteen",
    name: "Canteen",
    knownAddresses: ["Kantinevej 1"],
  } as GQLocation;
  const meal = {
    __typename: "Meal",
    id: "lunch",
    datetime: new Date("2026-12-21T11:30+01:00"),
    foodEntries: [],
  } satisfies GQMeal;

  test("where it's served, as a location when it's one of its addresses", () => {
    expect(
      getLocationFromJournalEntry([canteen], {
        ...meal,
        location: "Kantinevej 1, 1553 København",
      }),
    ).toBe(canteen);
    expect(
      getLocationFromJournalEntry([canteen], {
        ...meal,
        location: "Madvej 2",
      }),
    ).toEqual({ id: "Madvej 2", name: "Madvej 2" });
  });

  test("nowhere when it doesn't say", () => {
    expect(getLocationFromJournalEntry([canteen], meal)).toBeNull();
  });
});
