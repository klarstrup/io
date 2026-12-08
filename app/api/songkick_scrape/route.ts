import { TZDate } from "@date-fns/tz";
import type { NextRequest } from "next/server";
import { authUser } from "../../../auth";
import { Songkick } from "../../../sources/songkick";
import { SongkickEvents } from "../../../sources/songkick.server";
import { DataSource } from "../../../sources/utils";
import { wrapSources } from "../../../sources/utils.server";
import { fetchJson, jsonStreamResponse } from "../scraper-utils";

export const maxDuration = 45;

const fetchSongKick = async <T>(input: string | URL, init?: RequestInit) => {
  const url = new URL(input, "https://api.songkick.com/api/3.0/");
  url.searchParams.set("apikey", process.env.SONGKICK_APIKEY!);

  return fetchJson<T>(url, init);
};

const getFutureEvents = (artistId: number) =>
  fetchSongKick<{
    resultsPage: {
      status: string;
      results: { event: Songkick.Event[] };
      perPage: number;
      page: number;
      totalEntries: number;
    };
  }>(`artists/${artistId}/calendar.json`).then(({ resultsPage }) =>
    resultsPage.totalEntries ? resultsPage.results.event : [],
  );

const getPastEvents = (artistId: number) =>
  fetchSongKick<{
    resultsPage: {
      status: string;
      results: { event: Songkick.Event[] };
      perPage: number;
      page: number;
      totalEntries: number;
    };
  }>(`artists/${artistId}/gigography.json`).then(({ resultsPage }) =>
    resultsPage.totalEntries ? resultsPage.results.event : [],
  );

const dateStringToDate = (dateString: `${string}-${string}-${string}`) => {
  const [year, month, day] = dateString
    .split("-")
    .map((part) => parseInt(part, 10));

  return new TZDate(year!, month! - 1, day!, "Etc/UTC");
};

export const GET = (request: NextRequest) =>
  jsonStreamResponse(async function* () {
    if (!process.env.SONGKICK_APIKEY) {
      console.error("Missing SONGKICK_APIKEY");

      return new Response("Server misconfigured", { status: 500 });
    }

    const user = await authUser();
    if (!user) return new Response("Unauthorized", { status: 401 });

    yield* wrapSources(
      user,
      DataSource.Songkick,
      async function* (
        { config: { artistId }, id: userDataSourceId },
        setUpdated,
      ) {
        setUpdated(false);

        if (!Number.isInteger(artistId)) {
          throw new Error("No artist ID set for this Songkick data source");
        }

        const events = (
          await Promise.all([
            getPastEvents(artistId),
            getFutureEvents(artistId),
          ])
        ).flat();
        // An artist with no gigs at all has nothing to write, and MongoDB
        // refuses an empty bulk write
        if (!events.length) {
          yield "No events";
          return;
        }

        yield SongkickEvents.bulkWrite(
          events.map((event) => ({
            updateOne: {
              filter: { id: event.id },
              update: {
                $set: {
                  ...event,
                  startDate: event.start.datetime
                    ? new TZDate(event.start.datetime, "Etc/UTC")
                    : dateStringToDate(event.start.date),
                  endDate:
                    event.end &&
                    (event.end.datetime
                      ? new TZDate(event.end.datetime, "Etc/UTC")
                      : dateStringToDate(event.end.date)),
                  _io_userDataSourceId: userDataSourceId,
                },
              },
              upsert: true,
            },
          })),
        );
      },
      request.nextUrl.searchParams,
    );
  });
