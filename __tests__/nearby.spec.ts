import { describe, expect, test } from "bun:test";
import {
  findLocationHere,
  isNearby,
  sortNearbyFirst,
  sortTodosNearbyFirst,
  type UserPosition,
} from "../models/nearby";

const METERS_PER_DEGREE = 111_195;
/** A place so many meters north of the position */
const place = (id: string, meters: number, mostRecentVisit?: string) => ({
  id,
  latitude: 55 + meters / METERS_PER_DEGREE,
  longitude: 12,
  mostRecentVisit: mostRecentVisit ? new Date(mostRecentVisit) : null,
});
const position = (accuracy = 20): UserPosition => ({
  latitude: 55,
  longitude: 12,
  accuracy,
});
const unplaced = { id: "unplaced", latitude: null, longitude: null };
const ids = (locations: { id: string }[]) => locations.map(({ id }) => id);

describe("findLocationHere", () => {
  test("is the nearest location", () => {
    expect(
      findLocationHere([place("far", 200), unplaced, place("near", 10)], {
        ...position(),
      })?.id,
    ).toBe("near");
  });

  test("is none when they're all too far away", () => {
    expect(findLocationHere([place("a", 300)], position())).toBeUndefined();
  });

  test("is none without a position, or only a rough one", () => {
    expect(findLocationHere([place("a", 0)], null)).toBeUndefined();
    expect(findLocationHere([place("a", 0)], position(5000))).toBeUndefined();
  });

  test("is the latest visited one of those it can't tell apart", () => {
    const locations = [
      place("nearest", 0, "2026-01-01"),
      place("neighbour", 40, "2026-12-01"),
      place("later, but further", 150, "2026-12-10"),
      place("never visited", 5),
    ];
    expect(findLocationHere(locations, position())?.id).toBe("neighbour");
    expect(findLocationHere(locations, position(160))?.id).toBe(
      "later, but further",
    );
  });
});

describe("sortNearbyFirst", () => {
  const locations = [
    place("away 1", 9000),
    unplaced,
    place("nearby 2", 900),
    place("away 2", 3000),
    place("nearby 1", 100),
  ];

  test("puts those nearby first, the nearest first, and keeps the others' order", () => {
    expect(ids(sortNearbyFirst(locations, position()))).toEqual([
      "nearby 1",
      "nearby 2",
      "away 1",
      "unplaced",
      "away 2",
    ]);
  });

  test("keeps the order without a position", () => {
    expect(ids(sortNearbyFirst(locations, null))).toEqual(ids(locations));
  });
});

test("isNearby", () => {
  expect(isNearby(place("a", 900), position())).toBe(true);
  expect(isNearby(place("a", 1100), position())).toBe(false);
  expect(isNearby(place("a", 0), position(5000))).toBe(false);
  expect(isNearby(unplaced, position())).toBe(false);
  expect(isNearby(place("a", 0), null)).toBe(false);
});

describe("sortTodosNearbyFirst", () => {
  const todos = [
    { id: "far", locationId: "far" },
    { id: "anywhere 1" },
    { id: "nearby", locationId: "nearby" },
    { id: "not on the map", locationId: "unplaced" },
    { id: "here", locationId: "here" },
    { id: "anywhere 2", locationId: null },
  ];
  const locations = [
    place("here", 10),
    place("nearby", 800),
    place("far", 5000),
    unplaced,
  ];

  test("puts those for anywhere between those nearby and those further away", () => {
    expect(ids(sortTodosNearbyFirst(todos, locations, position()))).toEqual([
      "here",
      "nearby",
      "anywhere 1",
      "not on the map",
      "anywhere 2",
      "far",
    ]);
  });

  test("keeps the order without a position, or with only a rough one", () => {
    for (const unknown of [null, position(5000)]) {
      expect(ids(sortTodosNearbyFirst(todos, locations, unknown))).toEqual(
        ids(todos),
      );
    }
  });
});
