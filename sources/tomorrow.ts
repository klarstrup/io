import type { ScrapedAt } from "../lib";
import { findLocationAtAddress, type LocationData } from "../models/location";
import { encodeGeohash } from "../utils";

/** The forecast is fetched up to the end of this many days after today */
export const FORECAST_DAYS_AFTER_TODAY = 4;

/** Forecasts are for areas of a 4-character geohash, some 20 by 40 km */
export const FORECAST_GEOHASH_PRECISION = 4;

/**
 * The areas away from home that upcoming events are at, soonest first, by the
 * locations their addresses are known as and as far as those are on the map
 */
export function getForecastPlaces(
  homeGeohash: string,
  events: { location?: string | null; start: Date; datetype?: string }[],
  locations: Pick<LocationData, "knownAddresses" | "point">[],
  limit = 5,
) {
  const homeArea = homeGeohash.slice(0, FORECAST_GEOHASH_PRECISION);
  const places = new Map<string, NonNullable<LocationData["point"]>>();

  for (const event of [...events].sort((a, b) => +a.start - +b.start)) {
    if (places.size >= limit) break;
    // Like the diary, which only shows a change of place for timed events
    if (!event.location || event.datetype !== "date-time") continue;

    const point = findLocationAtAddress(locations, event.location)?.point;
    if (!point) continue;

    const [longitude, latitude] = point.coordinates;
    const geohash = encodeGeohash(
      latitude,
      longitude,
      FORECAST_GEOHASH_PRECISION,
    );
    if (geohash !== homeArea && !places.has(geohash)) {
      places.set(geohash, point);
    }
  }

  return Array.from(places, ([geohash, point]) => ({ geohash, point }));
}

export interface TomorrowIoMeta {
  _io_geohash: string;
  _io_point?: {
    type: "Point";
    coordinates: [longitude: number, latitude: number];
  };
}

export interface TomorrowResponseTimelineInterval {
  startTime: string;
  values: {
    cloudCover: number;
    humidity: number;
    precipitationIntensity: number;
    precipitationProbability: number;
    precipitationType: number;
    temperatureApparent: number;
    weatherCode: number;
    windGust: number;
    windSpeed: number;
    sunriseTime: string;
    sunsetTime: string;
  };
}

export interface TomorrowResponse {
  data: {
    timelines: {
      timestep: string;
      endTime: string;
      startTime: string;
      intervals: TomorrowResponseTimelineInterval[];
    }[];
  };
}
export interface MongoTomorrowInterval
  extends
    Omit<TomorrowResponseTimelineInterval, "startTime">,
    ScrapedAt,
    TomorrowIoMeta {
  startTime: Date;
}
