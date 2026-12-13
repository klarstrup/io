import { describe, expect, test } from "bun:test";
import { findLocationAtAddress, toPoint } from "../models/location";
import { getForecastPlaces } from "../sources/tomorrow";
import { encodeGeohash } from "../utils";

const home = encodeGeohash(55.6761, 12.5683, 6); // Copenhagen
const place = (name: string, latitude: number, longitude: number) => ({
  name,
  knownAddresses: [`${name}vej 1`],
  point: toPoint({ latitude, longitude }),
});
const valby = place("Valby", 55.661, 12.515);
const odense = place("Odense", 55.3959, 10.3883);
const budapest = place("Budapest", 47.4979, 19.0402);
const roskilde = place("Roskilde", 55.6415, 12.0803);
const at = (location: string | null, start: string) => ({
  location,
  start: new Date(start),
  datetype: "date-time" as const,
});

describe("findLocationAtAddress", () => {
  test("finds the location an address is one of the known addresses of", () => {
    expect(
      findLocationAtAddress(
        [valby, odense],
        "Some Gym, Odensevej 1, 5000 Odense",
      ),
    ).toBe(odense);
    expect(
      findLocationAtAddress([valby, odense], "Elsewhere 2"),
    ).toBeUndefined();
  });
});

describe("getForecastPlaces", () => {
  test("gives the areas of upcoming events away from home, soonest first", () => {
    expect(
      getForecastPlaces(
        home,
        [
          at("Budapestvej 1", "2026-12-16T10:00Z"),
          at("Odensevej 1", "2026-12-15T10:00Z"),
        ],
        [budapest, odense],
      ),
    ).toEqual([
      {
        geohash: encodeGeohash(55.3959, 10.3883, 4),
        point: odense.point,
      },
      {
        geohash: encodeGeohash(47.4979, 19.0402, 4),
        point: budapest.point,
      },
    ]);
  });

  test("leaves out places in the same area as home", () => {
    expect(
      getForecastPlaces(home, [at("Valbyvej 1", "2026-12-15T10:00Z")], [valby]),
    ).toEqual([]);
  });

  test("asks once for each area", () => {
    expect(
      getForecastPlaces(
        home,
        [
          at("Odensevej 1", "2026-12-15T10:00Z"),
          at("Odensevej 1", "2026-12-16T10:00Z"),
        ],
        [odense],
      ),
    ).toHaveLength(1);
  });

  test("skips events without a place on the map, like the diary does", () => {
    expect(
      getForecastPlaces(
        home,
        [
          at(null, "2026-12-15T10:00Z"),
          at("Unknown street 9", "2026-12-15T10:00Z"),
          at("Odensevej 1", "2026-12-15T10:00Z"),
          // The diary shows no change of place for all-day events
          { ...at("Roskildevej 1", "2026-12-15T10:00Z"), datetype: "date" },
        ],
        [{ ...odense, point: null }, roskilde],
      ),
    ).toEqual([]);
  });

  test("asks for at most a few areas, to stay within the weather service's limits", () => {
    expect(
      getForecastPlaces(
        home,
        [
          at("Odensevej 1", "2026-12-15T10:00Z"),
          at("Budapestvej 1", "2026-12-16T10:00Z"),
          at("Roskildevej 1", "2026-12-17T10:00Z"),
        ],
        [odense, budapest, roskilde],
        2,
      ).map(({ point }) => point),
    ).toEqual([odense.point, budapest.point]);
  });
});
