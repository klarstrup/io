import { decodeGeohash } from "../utils";
import { proxyCollection } from "../utils.server";
import type { MongoTomorrowInterval } from "./tomorrow";

export const TomorrowIntervals =
  proxyCollection<MongoTomorrowInterval>("tomorrow_intervals");

const SEARCH_WINDOW_MS = 3 * 60 * 60 * 1000;

/** Approximate distance in meters, good enough to rank nearby points */
const distanceBetween = (
  [longitudeA, latitudeA]: [number, number],
  [longitudeB, latitudeB]: [number, number],
) => {
  const toRadians = Math.PI / 180;
  const x =
    (longitudeB - longitudeA) *
    toRadians *
    Math.cos(((latitudeA + latitudeB) / 2) * toRadians);
  const y = (latitudeB - latitudeA) * toRadians;
  return Math.sqrt(x * x + y * y) * 6_371_000;
};

/**
 * The weather interval closest in time to `date` (within a few hours), and of
 * those the one fetched for the place closest to `geohash`.
 */
export async function getClosestTomorrowInterval(date: Date, geohash: string) {
  const { latitude, longitude } = decodeGeohash(geohash);
  const candidates = await TomorrowIntervals.find(
    {
      startTime: {
        $gte: new Date(date.getTime() - SEARCH_WINDOW_MS),
        $lte: new Date(date.getTime() + SEARCH_WINDOW_MS),
      },
    },
    {
      projection: {
        _id: 0,
        startTime: 1,
        values: 1,
        _io_point: 1,
        _io_geohash: 1,
      },
    },
  ).toArray();

  let closest: (typeof candidates)[number] | null = null;
  let closestTime = Infinity;
  let closestDistance = Infinity;
  for (const candidate of candidates) {
    const time = Math.abs(candidate.startTime.getTime() - date.getTime());
    // Older intervals only have the geohash
    const candidatePoint = candidate._io_point?.coordinates ?? [
      decodeGeohash(candidate._io_geohash).longitude,
      decodeGeohash(candidate._io_geohash).latitude,
    ];
    const distance = distanceBetween(candidatePoint, [longitude, latitude]);
    if (
      time < closestTime ||
      (time === closestTime && distance < closestDistance)
    ) {
      closest = candidate;
      closestTime = time;
      closestDistance = distance;
    }
  }

  return closest;
}
