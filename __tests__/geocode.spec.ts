import { afterEach, describe, expect, spyOn, test } from "bun:test";
import {
  geocodeLocation,
  type GeocodeHit,
  searchNominatim,
} from "../models/geocode.server";
import { formatCoordinates, parseCoordinates } from "../models/location";

describe("parseCoordinates", () => {
  test("reads latitude and longitude as copied from a map", () => {
    expect(parseCoordinates("55.675628, 12.569578")).toEqual({
      latitude: 55.675628,
      longitude: 12.569578,
    });
    expect(parseCoordinates(" 47.4979,19.0402 ")).toEqual({
      latitude: 47.4979,
      longitude: 19.0402,
    });
  });

  test("is null when left empty, so the coordinates can be cleared", () => {
    expect(parseCoordinates("")).toBeNull();
    expect(parseCoordinates("   ")).toBeNull();
  });

  test("is undefined for anything that isn't a place on Earth", () => {
    expect(parseCoordinates("Valby")).toBeUndefined();
    expect(parseCoordinates("55.67")).toBeUndefined();
    expect(parseCoordinates("95, 12")).toBeUndefined();
    expect(parseCoordinates("55, 190")).toBeUndefined();
  });

  test("reads back what formatCoordinates writes", () => {
    const point = { latitude: 55.675628, longitude: 12.569578 };
    expect(parseCoordinates(formatCoordinates(point))).toEqual(point);
  });
});

const hit = (placeRank: number): GeocodeHit => ({
  latitude: 55.66,
  longitude: 12.51,
  label: `rank ${placeRank}`,
  placeRank,
});

function fakeSearch(results: Record<string, GeocodeHit>) {
  const queries: string[] = [];
  const search = (query: string) => {
    queries.push(query);
    return Promise.resolve(results[query] ?? null);
  };
  return { search, queries };
}

describe("geocodeLocation", () => {
  test("looks up the known addresses before the name", async () => {
    const { search, queries } = fakeSearch({
      "Pakkerivej 4, 2500 Valby, Denmark": hit(30),
      "Boulders Valby": hit(30),
    });

    const result = await geocodeLocation(
      {
        name: "Boulders Valby",
        knownAddresses: ["Pakkerivej 4, 2500 Valby, Denmark"],
      },
      search,
    );

    expect(result?.query).toBe("Pakkerivej 4, 2500 Valby, Denmark");
    expect(queries).toEqual(["Pakkerivej 4, 2500 Valby, Denmark"]);
  });

  test("leaves out a business name in front of the street", async () => {
    const { search, queries } = fakeSearch({
      "Pakkerivej 4, 2500 Valby, Denmark": hit(30),
    });

    const result = await geocodeLocation(
      {
        name: "Boulders Valby",
        knownAddresses: ["Boulders, Pakkerivej 4, 2500 Valby, Denmark"],
      },
      search,
    );

    expect(result?.query).toBe("Pakkerivej 4, 2500 Valby, Denmark");
    expect(queries).toEqual([
      "Boulders, Pakkerivej 4, 2500 Valby, Denmark",
      "Pakkerivej 4, 2500 Valby, Denmark",
    ]);
  });

  test("doesn't settle for a whole town when looking up an address", async () => {
    const { search } = fakeSearch({
      "Nowhere 1, 2500 Valby, Denmark": hit(16),
      "2500 Valby, Denmark": hit(21),
      "Boulders Valby": hit(30),
    });

    const result = await geocodeLocation(
      {
        name: "Boulders Valby",
        knownAddresses: ["Nowhere 1, 2500 Valby, Denmark"],
      },
      search,
    );

    expect(result?.query).toBe("Boulders Valby");
  });

  test("takes whatever the name finds, which may be a town", async () => {
    const { search } = fakeSearch({ Roskilde: hit(16) });

    const result = await geocodeLocation(
      { name: "Roskilde", knownAddresses: [] },
      search,
    );

    expect(result).toMatchObject({ query: "Roskilde", label: "rank 16" });
  });

  test("is null when nothing is found", async () => {
    const { search } = fakeSearch({});

    expect(
      await geocodeLocation(
        { name: "Playground", knownAddresses: null },
        search,
      ),
    ).toBeNull();
  });
});

describe("searchNominatim", () => {
  const fetchSpy = spyOn(globalThis, "fetch");
  afterEach(() => fetchSpy.mockReset());

  test("asks OpenStreetMap for the best match and reads its coordinates", async () => {
    fetchSpy.mockResolvedValue(
      Response.json([
        {
          lat: "55.6756280",
          lon: "12.5695780",
          place_rank: 30,
          display_name: "1, Rådhuspladsen, København",
        },
      ]),
    );

    expect(await searchNominatim("Rådhuspladsen 1, København")).toEqual({
      latitude: 55.675628,
      longitude: 12.569578,
      label: "1, Rådhuspladsen, København",
      placeRank: 30,
    });
    const url = fetchSpy.mock.calls[0]![0] as URL;
    expect(url.origin).toBe("https://nominatim.openstreetmap.org");
    expect(url.searchParams.get("q")).toBe("Rådhuspladsen 1, København");
    expect(url.searchParams.get("limit")).toBe("1");
  });

  test("is null when OpenStreetMap finds nothing", async () => {
    fetchSpy.mockResolvedValue(Response.json([]));

    expect(await searchNominatim("Playground")).toBeNull();
  });
});
