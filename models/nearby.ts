import { compareDesc } from "date-fns";
import { getMetersBetween } from "../app/diary/diaryUtils";

/** Where the user's device is, to within `accuracy` meters */
export interface UserPosition {
  latitude: number;
  longitude: number;
  accuracy: number;
}

interface PlacedLocation {
  latitude?: number | null;
  longitude?: number | null;
  mostRecentVisit?: Date | null;
}

/** How near a location is the one the user's at */
const HERE_METERS = 250;
/** How near one is close enough to stop by */
const NEARBY_METERS = 1000;

/** How far away a location is, Infinity if that's not known well enough */
const getMetersTo = (
  { latitude, longitude }: PlacedLocation,
  position: UserPosition | null,
  maxAccuracy = NEARBY_METERS,
) =>
  position &&
  position.accuracy <= maxAccuracy &&
  latitude != null &&
  longitude != null
    ? getMetersBetween({ latitude, longitude }, position)
    : Infinity;

export const isNearby = (
  location: PlacedLocation,
  position: UserPosition | null,
) => getMetersTo(location, position) <= NEARBY_METERS;

/**
 * The location the user's at. Of those too close to each other to tell which,
 * it's the one worked out at the latest.
 */
export function findLocationHere<L extends PlacedLocation>(
  locations: L[],
  position: UserPosition | null,
) {
  const meters = locations.map((location) =>
    getMetersTo(location, position, HERE_METERS),
  );
  const nearest = Math.min(...meters);
  if (!position || nearest > HERE_METERS) return undefined;

  // However good the position is, a building isn't a point
  const margin = Math.max(position.accuracy, 50);
  return locations
    .filter((_, i) => meters[i]! <= Math.min(nearest + margin, HERE_METERS))
    .sort((a, b) =>
      compareDesc(a.mostRecentVisit ?? 0, b.mostRecentVisit ?? 0),
    )[0];
}

/** The locations nearby first, the nearest first, and the others as they were */
export const sortNearbyFirst = <L extends PlacedLocation>(
  locations: L[],
  position: UserPosition | null,
) => [
  ...locations
    .filter((location) => isNearby(location, position))
    .sort((a, b) => getMetersTo(a, position) - getMetersTo(b, position)),
  ...locations.filter((location) => !isNearby(location, position)),
];

/**
 * The todos done nearby first, the nearest first, then those that can be done
 * anywhere, as they were, and then those done further away
 */
export function sortTodosNearbyFirst<T extends { locationId?: string | null }>(
  todos: T[],
  locations: (PlacedLocation & { id: string })[],
  position: UserPosition | null,
) {
  const metersById = new Map(
    locations.map((location) => [location.id, getMetersTo(location, position)]),
  );
  const getMeters = ({ locationId }: T) => {
    const meters = metersById.get(locationId ?? "") ?? Infinity;
    return meters === Infinity ? NEARBY_METERS : meters;
  };
  return [...todos].sort((a, b) => getMeters(a) - getMeters(b));
}
