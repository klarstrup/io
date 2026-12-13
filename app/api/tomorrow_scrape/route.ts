import { TZDate } from "@date-fns/tz";
import { addDays, endOfDay, startOfDay, subSeconds } from "date-fns";
import type { NextRequest } from "next/server";
import { authUser } from "../../../auth";
import { Locations } from "../../../models/location.server";
import { getUserIcalEventsBetween } from "../../../sources/ical.server";
import {
  FORECAST_DAYS_AFTER_TODAY,
  FORECAST_GEOHASH_PRECISION,
  getForecastPlaces,
  type TomorrowResponse,
} from "../../../sources/tomorrow";
import { TomorrowIntervals } from "../../../sources/tomorrow.server";
import { DataSource } from "../../../sources/utils";
import { wrapSources } from "../../../sources/utils.server";
import {
  arrayFromAsyncIterable,
  decodeGeohash,
  DEFAULT_TIMEZONE,
} from "../../../utils";
import { fetchJson, jsonStreamResponse } from "../scraper-utils";

export const maxDuration = 45;

const getForecastEnd = () =>
  subSeconds(
    endOfDay(addDays(TZDate.tz(DEFAULT_TIMEZONE), FORECAST_DAYS_AFTER_TODAY)),
    1,
  );

async function fetchTomorrowTimelineIntervals({
  geohash,
}: {
  geohash: string | null;
}) {
  if (!process.env.TOMORROW_API_KEY) {
    throw new Error("Missing TOMORROW_API_KEY");
  }
  const tomorrowUrl = new URL("https://api.tomorrow.io/v4/timelines");

  // Dump precision to 4 characters(+/- 20-40km(lat-lng)), it's the fucking weather.
  const location = geohash && decodeGeohash(geohash.slice(0, 4));
  tomorrowUrl.searchParams.set(
    "location",
    location
      ? `${location.latitude},${location.longitude}`
      : `55.658693,12.489322`,
  );
  tomorrowUrl.searchParams.set(
    "startTime",
    subSeconds(startOfDay(TZDate.tz(DEFAULT_TIMEZONE)), 1).toISOString(),
  );
  tomorrowUrl.searchParams.set("endTime", getForecastEnd().toISOString());
  tomorrowUrl.searchParams.set("timezone", DEFAULT_TIMEZONE);
  tomorrowUrl.searchParams.set(
    "fields",
    "temperatureApparent,humidity,windSpeed,windDirection,windGust,precipitationIntensity,precipitationProbability,precipitationType,cloudCover,weatherCode",
  );
  tomorrowUrl.searchParams.set("timesteps", "1h");
  tomorrowUrl.searchParams.set("units", "metric");
  tomorrowUrl.searchParams.set("apikey", process.env.TOMORROW_API_KEY);

  const tomorrowResponse = await fetchJson<TomorrowResponse>(tomorrowUrl);

  return tomorrowResponse.data?.timelines[0]?.intervals ?? [];
}

async function saveIntervals(
  geohash: string,
  coordinates: [longitude: number, latitude: number],
) {
  const intervals = await fetchTomorrowTimelineIntervals({ geohash });
  // MongoDB refuses to write nothing
  if (!intervals.length) return null;

  return TomorrowIntervals.bulkWrite(
    intervals.map((interval) => ({
      updateOne: {
        filter: {
          _io_geohash: geohash,
          startTime: new Date(interval.startTime),
        },
        update: {
          $set: {
            ...interval,
            startTime: new Date(interval.startTime),
            _io_geohash: geohash,
            _io_point: { type: "Point", coordinates },
          },
          $setOnInsert: { _io_scrapedAt: new Date() },
        },
        upsert: true,
      },
    })),
  );
}

export const GET = (request: NextRequest) =>
  jsonStreamResponse(async function* () {
    const user = await authUser();
    if (!user) return new Response("Unauthorized", { status: 401 });

    await TomorrowIntervals.createIndexes([
      { key: { _io_geohash: 1, startTime: 1 } },
      { key: { _io_point: "2dsphere" } },
      // For looking up the weather at a time, see getClosestTomorrowInterval
      { key: { startTime: 1 } },
    ]);

    yield* wrapSources(
      user,
      DataSource.Tomorrow,
      async function* ({ config: { geohash } }, setUpdated) {
        setUpdated(false);

        const point = decodeGeohash(geohash);
        yield saveIntervals(geohash.slice(0, FORECAST_GEOHASH_PRECISION), [
          point.longitude,
          point.latitude,
        ]);

        // The weather where upcoming events are, when that's away from home
        const [events, locations] = await Promise.all([
          arrayFromAsyncIterable(
            getUserIcalEventsBetween(user, {
              start: new Date(),
              end: getForecastEnd(),
            }),
          ),
          Locations.find(
            {
              userId: user.id,
              deletedAt: { $exists: false },
              point: { $ne: null },
            },
            { projection: { knownAddresses: 1, point: 1 } },
          ).toArray(),
        ]);
        for (const place of getForecastPlaces(geohash, events, locations)) {
          yield saveIntervals(place.geohash, place.point.coordinates);
        }
      },
      request.nextUrl.searchParams,
    );
  });
