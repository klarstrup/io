"use client";
import { useApolloClient, useQuery } from "@apollo/client/react";
import { TZDate } from "@date-fns/tz";
import { addDays, addHours, isWithinInterval } from "date-fns";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import * as weatherIconsByCode from "../../components/weather-icons/index";
import { graphql } from "../../graphql.generated/gql";
import { UserSourcesDocument } from "../../graphql.generated/graphql";
import type {
  DiaryWeatherQuery as DiaryWeatherData,
  DiaryWeatherQueryVariables,
} from "../../graphql.generated/graphql";
import { FORECAST_DAYS_AFTER_TODAY } from "../../sources/tomorrow";
import { decodeGeohash, getSunrise, getSunset } from "../../utils";

const DiaryWeatherQuery = graphql(`
  query DiaryWeather($at: Date!, $geohash: String) {
    user {
      id
      weather(at: $at, geohash: $geohash) {
        startTime
        weatherCode
        temperatureApparent
        precipitationIntensity
        precipitationProbability
      }
    }
  }
`);

const HOUR_MS = 60 * 60 * 1000;

/** Forecasts are watched, so refetching the active queries updates them. */
function useForecast(variables: DiaryWeatherQueryVariables) {
  const { data, previousData } = useQuery(DiaryWeatherQuery, { variables });
  return data ?? previousData;
}

/**
 * The weather that was doesn't change, so it's read from the cache, or fetched
 * once, instead of watched. Every cache write, such as each page of days loaded
 * while scrolling, goes through all watched queries, and there's one of these
 * per location change.
 */
function usePastWeather({ at, geohash }: DiaryWeatherQueryVariables) {
  const client = useApolloClient();
  const atTime = new Date(at).getTime();
  const variables = useMemo(
    () => ({ at: new Date(atTime), geohash }),
    [atTime, geohash],
  );
  const cached = useMemo(
    () => client.readQuery({ query: DiaryWeatherQuery, variables }),
    [client, variables],
  );
  // Also keeps showing the last weather while another time loads
  const [fetched, setFetched] = useState<DiaryWeatherData>();

  useEffect(() => {
    if (cached) return;
    let isCancelled = false;
    client
      .query({ query: DiaryWeatherQuery, variables })
      .then(({ data }) => {
        if (!isCancelled && data) setFetched(data);
      })
      .catch(() => {});
    return () => {
      isCancelled = true;
    };
  }, [cached, client, variables]);

  return cached ?? fetched;
}

function PastWeather(props: WeatherProps) {
  return <WeatherBadge {...props} data={usePastWeather(props.variables)} />;
}

function Forecast(props: WeatherProps) {
  return <WeatherBadge {...props} data={useForecast(props.variables)} />;
}

export function DiaryAgendaDayLocationChangeWeather({
  date,
  geohash,
  now,
}: {
  date: Date;
  geohash?: string;
  now: Date;
}) {
  // The weather is by the hour. Rounding also keeps entries that move with the
  // current time from asking again every minute.
  const at = new Date(Math.round(date.getTime() / HOUR_MS) * HOUR_MS);
  // Without a geohash the server uses the user's weather location, so this
  // doesn't have to wait for the session to load
  const variables = { at, geohash };

  if (at < now) {
    return <PastWeather date={date} geohash={geohash} variables={variables} />;
  }
  // Past the forecast there's no weather to ask for. The server looks up to
  // 3 hours around the time asked for.
  if (at > addHours(addDays(now, FORECAST_DAYS_AFTER_TODAY + 1), 3)) {
    return <span className="inline-flex items-center gap-1" />;
  }
  return <Forecast date={date} geohash={geohash} variables={variables} />;
}

interface WeatherProps {
  date: Date;
  geohash?: string;
  variables: DiaryWeatherQueryVariables;
}

function WeatherBadge({
  date,
  geohash,
  data,
}: WeatherProps & { data: DiaryWeatherData | null | undefined }) {
  const [weatherSource] =
    useQuery(UserSourcesDocument).data?.user?.weatherSources ?? [];
  const userGeohash = (
    weatherSource?.config as { geohash?: string } | null | undefined
  )?.geohash;

  const finalGeohash = geohash || userGeohash;
  const memoDate = date.toISOString();
  const weather = data?.user?.weather;
  const userLocation = finalGeohash ? decodeGeohash(finalGeohash) : null;

  const sunrise = getSunrise(
    userLocation?.latitude ?? 55.658693,
    userLocation?.longitude ?? 12.489322,
    date as TZDate,
  );
  const sunset = getSunset(
    userLocation?.latitude ?? 55.658693,
    userLocation?.longitude ?? 12.489322,
    date as TZDate,
  );

  const extendedWeatherCode =
    weather &&
    `${weather.weatherCode ?? 0}${Number(
      !isWithinInterval(date, { start: sunrise, end: sunset }),
    )}`;

  const dayWeatherCode =
    extendedWeatherCode && extendedWeatherCode.substring(0, 4) + "0";
  const weatherIcon =
    (extendedWeatherCode &&
      extendedWeatherCode in weatherIconsByCode &&
      weatherIconsByCode[
        extendedWeatherCode as keyof typeof weatherIconsByCode
      ]) ||
    (dayWeatherCode &&
      dayWeatherCode in weatherIconsByCode &&
      weatherIconsByCode[dayWeatherCode as keyof typeof weatherIconsByCode]);

  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      {weather ? (
        <>
          {weatherIcon ? (
            <Image
              src={weatherIcon}
              alt={prettyPrintWeatherCode(extendedWeatherCode)}
              title={
                prettyPrintWeatherCode(extendedWeatherCode) + " " + memoDate
              }
              width={20}
              height={20}
              className="-my-1 align-middle"
            />
          ) : (
            extendedWeatherCode
          )}{" "}
          <span>
            {Math.floor(weather.temperatureApparent ?? 0)}
            <span className="align-super text-[0.444rem] leading-0">℃</span>
          </span>
          {(weather.precipitationProbability ?? 0) > 0 &&
          (weather.precipitationIntensity ?? 0) >= 0.2 ? (
            <div className="flex items-center gap-px">
              <span className="align-middle">
                {weather.precipitationIntensity?.toFixed(2)}
              </span>
              <div className="flex flex-col items-baseline">
                <sup className="block text-[0.444rem]">mm</sup>
                <sub
                  className="text-[0.444rem]"
                  title="Precipitation Probability"
                >
                  {weather.precipitationProbability?.toFixed(0)}%
                </sub>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </span>
  );
}

const weatherCodes = {
  0: "Unknown",
  1000: "Clear",
  1001: "Cloudy",
  1100: "Mostly Clear",
  1101: "Partly Cloudy",
  1102: "Mostly Cloudy",
  2000: "Fog",
  2100: "Light Fog",
  3000: "Light Wind",
  3001: "Wind",
  3002: "Strong Wind",
  4000: "Drizzle",
  4001: "Rain",
  4200: "Light Rain",
  4201: "Heavy Rain",
  5000: "Snow",
  5001: "Flurries",
  5100: "Light Snow",
  5101: "Heavy Snow",
  6000: "Freezing Drizzle",
  6001: "Freezing Rain",
  6200: "Light Freezing Rain",
  6201: "Heavy Freezing Rain",
  7000: "Ice Pellets",
  7101: "Heavy Ice Pellets",
  7102: "Light Ice Pellets",
  8000: "Thunderstorm",
} as const;
const prettyPrintWeatherCode = (code: string) => {
  const truncatedCode = code.slice(0, 4);

  if (truncatedCode in weatherCodes) {
    return weatherCodes[truncatedCode as unknown as keyof typeof weatherCodes];
  }

  return "Unknown";
};
