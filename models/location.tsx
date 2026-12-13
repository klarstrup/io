export interface LocationData {
  userId: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
  name: string;
  isFavorite?: boolean | null;
  knownAddresses?: string[] | null;
  /** Where it is, as GeoJSON */
  point?: {
    type: "Point";
    coordinates: [longitude: number, latitude: number];
  } | null;
  boulderCircuits?:
    | {
        id: string;
        name: string;
        description?: string | null;
        hasZones?: boolean | null;
        // Internal estimate by io
        gradeEstimate?: number | null;
        // Stated corresponding grade
        gradeRange?: [number, number] | [number] | null;
        labelColor?: string | null;
        holdColor?: string | null;
        holdColorSecondary?: string | null;
        createdAt: Date;
        updatedAt: Date;
        deletedAt?: Date;
      }[]
    | null;
}

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export const toPoint = ({
  latitude,
  longitude,
}: Coordinates): NonNullable<LocationData["point"]> => ({
  type: "Point",
  coordinates: [longitude, latitude],
});

export const formatCoordinates = ({ latitude, longitude }: Coordinates) =>
  `${latitude}, ${longitude}`;

/**
 * Coordinates as written by formatCoordinates or copied from a map, null when
 * left empty and undefined when they aren't coordinates
 */
export function parseCoordinates(text: string): Coordinates | null | undefined {
  if (!text.trim()) return null;

  const match = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(text);
  if (!match) return undefined;

  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return undefined;

  return { latitude, longitude };
}
