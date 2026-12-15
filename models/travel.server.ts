import { TZDate } from "@date-fns/tz";
import { format, isWeekend } from "date-fns";
import { encodeGeohash } from "../utils";
import { proxyCollection } from "../utils.server";
import type { Coordinates } from "./location";

/** A journey planner, asked how long it takes to get somewhere by a time */
export interface TravelTimeProvider {
  name: string;
  getTravelSeconds(
    from: Coordinates,
    to: Coordinates,
    arriveBy: Date,
  ): Promise<number | null>;
}

export const googleRoutes = (apiKey: string): TravelTimeProvider => ({
  name: "google-routes",
  async getTravelSeconds(from, to, arriveBy) {
    const response = await fetch(
      new URL("https://routes.googleapis.com/directions/v2:computeRoutes"),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          // Only the duration, which keeps the request in the cheapest tier
          "X-Goog-FieldMask": "routes.duration",
        },
        body: JSON.stringify({
          origin: { location: { latLng: from } },
          destination: { location: { latLng: to } },
          travelMode: "TRANSIT",
          arrivalTime: arriveBy.toISOString(),
        }),
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!response.ok) {
      throw new Error(`Google Routes failed: ${response.status}`);
    }

    const { routes } = (await response.json()) as {
      routes?: { duration: string }[];
    };
    const duration = routes?.[0]?.duration;
    return duration ? parseInt(duration, 10) : null;
  },
});

/** The journey planner there's a key for, if any */
export function getTravelTimeProvider(): TravelTimeProvider | null {
  if (process.env.GOOGLE_MAPS_API_KEY) {
    return googleRoutes(process.env.GOOGLE_MAPS_API_KEY);
  }
  return null;
}

/**
 * Journeys take about as long at the same time of day, with the weekend's
 * timetables apart from the weekdays'
 */
export function travelSlot(arriveBy: Date, timeZone: string) {
  const local = new TZDate(arriveBy, timeZone);
  const halfHour = local.getMinutes() < 30 ? "00" : "30";
  return `${isWeekend(local) ? "weekend" : "weekday"} ${format(local, "HH")}:${halfHour}`;
}

interface TravelTime {
  provider: string;
  /** Where from and to, as 7-character geohashes, some 150 m across */
  from: string;
  to: string;
  slot: string;
  seconds: number | null;
  fetchedAt: Date;
}

const TravelTimes = proxyCollection<TravelTime>("travel_times");

/** The lookups still going on, so a journey asked about again meanwhile is looked up once */
const lookups = new Map<string, Promise<number | null>>();

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long a journey's time is trusted, and how long one that failed isn't retried */
const KEEP_MS = 30 * DAY_MS;
const RETRY_MS = DAY_MS;

/**
 * How long it takes to get from one place to another to arrive by a time,
 * asking the journey planner only for journeys it hasn't been asked about at
 * that time of day lately. Null when it's not known.
 */
export async function getTravelSeconds(
  from: Coordinates,
  to: Coordinates,
  arriveBy: Date,
  timeZone: string,
  provider = getTravelTimeProvider(),
): Promise<number | null> {
  if (!provider) return null;

  const key = {
    provider: provider.name,
    from: encodeGeohash(from.latitude, from.longitude, 7),
    to: encodeGeohash(to.latitude, to.longitude, 7),
    slot: travelSlot(arriveBy, timeZone),
  };
  // Already there
  if (key.from === key.to) return 0;

  const id = JSON.stringify(key);
  let lookup = lookups.get(id);
  if (!lookup) {
    lookup = (async () => {
      const now = Date.now();
      const known = await TravelTimes.findOne({
        ...key,
        $or: [
          {
            seconds: { $ne: null },
            fetchedAt: { $gte: new Date(now - KEEP_MS) },
          },
          { seconds: null, fetchedAt: { $gte: new Date(now - RETRY_MS) } },
        ],
      });
      if (known) return known.seconds;

      const seconds = await provider
        .getTravelSeconds(from, to, arriveBy)
        .catch((error: unknown) => {
          console.error("Failed to get travel time:", error);
          return null;
        });
      await TravelTimes.updateOne(
        key,
        { $set: { seconds, fetchedAt: new Date(now) } },
        { upsert: true },
      );

      return seconds;
    })().finally(() => lookups.delete(id));
    lookups.set(id, lookup);
  }

  return lookup;
}
