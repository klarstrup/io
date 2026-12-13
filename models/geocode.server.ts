import type { Coordinates, LocationData } from "./location";

export interface GeocodeHit extends Coordinates {
  /** What was found, as OpenStreetMap names it */
  label: string;
  /** How precise it is, 30 being a building and 26 a street */
  placeRank: number;
}

/** OpenStreetMap allows at most one request a second */
const NOMINATIM_INTERVAL_MS = 1000;
let nextNominatimRequestAt = 0;

/** The best match OpenStreetMap has for a free-form address or place name */
export async function searchNominatim(
  query: string,
): Promise<GeocodeHit | null> {
  const wait = nextNominatimRequestAt - Date.now();
  nextNominatimRequestAt =
    Math.max(nextNominatimRequestAt, Date.now()) + NOMINATIM_INTERVAL_MS;
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("q", query);

  const response = await fetch(url, {
    // OpenStreetMap asks that applications identify themselves
    headers: { "User-Agent": "io-diary-location-lookup/1.0" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`OpenStreetMap lookup failed: ${response.status}`);
  }

  const [best] = (await response.json()) as {
    lat: string;
    lon: string;
    display_name: string;
    place_rank: number;
  }[];
  if (!best) return null;

  return {
    latitude: Number(best.lat),
    longitude: Number(best.lon),
    label: best.display_name,
    placeRank: best.place_rank,
  };
}

/** A town or a postcode is too rough for where an address is */
const STREET_PLACE_RANK = 26;

/**
 * Where a location is, from its known addresses or else its name. Addresses
 * from calendar events often start with the name of the place, which
 * OpenStreetMap may not know, so it's tried without that too.
 */
export async function geocodeLocation(
  location: Pick<LocationData, "name" | "knownAddresses">,
  search: (query: string) => Promise<GeocodeHit | null> = searchNominatim,
): Promise<(GeocodeHit & { query: string }) | null> {
  for (const address of location.knownAddresses ?? []) {
    const parts = address.split(",").map((part) => part.trim());
    const queries = [parts.join(", ")];
    if (parts.length > 2) queries.push(parts.slice(1).join(", "));

    for (const query of queries) {
      const hit = await search(query);
      if (hit && hit.placeRank >= STREET_PLACE_RANK) return { ...hit, query };
    }
  }

  const query = location.name.trim();
  const hit = query ? await search(query) : null;
  return hit && { ...hit, query };
}
