import { type EventDetails, EventSource } from "../lib";
import { type DateRange, overlapsRange } from "../utils.server";
import { DataSource } from "./dataSource";
import { SongkickEvents } from "./songkick.server";
import type { UserDataSource } from "./utils";

export namespace Songkick {
  export interface Event {
    id: number;
    displayName: string;
    type: Type;
    uri: string;
    status: Status;
    popularity: number;
    start: End;
    performance: Performance[];
    ageRestriction: null | string;
    flaggedAsEnded?: boolean;
    venue: Venue;
    location: Location;
    end?: End;
    series?: Series;
  }

  export type End =
    | {
        date: `${string}-${string}-${string}`;
        time: null;
        datetime: null;
      }
    | {
        date: `${string}-${string}-${string}`;
        time: `${string}:${string}:${string}`;
        datetime: string;
      };

  export interface Location {
    city: string;
    lat: number;
    lng: number;
  }

  export interface Performance {
    id: number;
    displayName: string;
    billing: Billing;
    billingIndex: number;
    artist: MetroArea;
  }

  export interface MetroArea {
    id: number;
    displayName: string;
    uri: string;
    identifier?: Identifier[];
    country?: Series;
  }

  export interface Series {
    displayName: string;
  }

  export interface Identifier {
    mbid: string;
    href: string;
  }

  export enum Billing {
    Headline = "headline",
    Support = "support",
  }

  export enum Status {
    Ok = "ok",
  }

  export enum Type {
    Concert = "Concert",
    Festival = "Festival",
  }

  export interface Venue {
    id: number | null;
    displayName: string;
    uri: null | string;
    metroArea: MetroArea;
    lat: number | null;
    lng: number | null;
  }
}

/**
 * The gigs of the artists the owner has Songkick data sources for, each within
 * the dates set on its source, if any. With a range, only those in it.
 */
export async function getSongkickEvents(
  dataSources: UserDataSource[],
  range: DateRange = {},
): Promise<EventDetails[]> {
  const configs = dataSources.flatMap((dataSource) =>
    dataSource.source === DataSource.Songkick &&
    // Otherwise it's not set up yet
    Number.isInteger(dataSource.config.artistId)
      ? [dataSource.config]
      : [],
  );

  const events = await SongkickEvents.find(
    {
      "performance.artist.id": { $in: configs.map(({ artistId }) => artistId) },
      ...overlapsRange("startDate", "endDate", range),
    },
    {
      projection: {
        performance: 1,
        start: 1,
        end: 1,
        venue: 1,
        series: 1,
        id: 1,
        uri: 1,
      },
    },
  ).toArray();

  return configs.flatMap(({ artistId, startDate, endDate }) =>
    events
      .filter(({ performance }) =>
        performance.some(({ artist }) => artist.id === artistId),
      )
      .map(
        (event): EventDetails =>
          ({
            source: EventSource.Songkick,
            type: "performance",
            discipline: "metal",
            id: event.id,
            url: event.uri,
            eventName:
              event.series?.displayName?.replace(" - A Decade Of Noise", "") ??
              event.venue.displayName,
            location: event.venue.metroArea.displayName,
            venue:
              event.venue.displayName !== "Unknown venue"
                ? event.venue.displayName
                : null,
            team:
              event.performance.find(({ artist }) => artist.id === artistId)
                ?.displayName || null,
            start:
              event.id === 41027597
                ? new Date("2023-08-26T14:15:00.000Z")
                : event.id === 40830303
                  ? new Date("2023-05-11T17:30:00.000Z")
                  : new Date(event.start.datetime || event.start.date),
            end:
              event.id === 41027597
                ? new Date("2023-08-26T14:45:00.000Z")
                : event.id === 40830303
                  ? new Date("2023-05-11T18:00:00.000Z")
                  : new Date(
                      event.end?.datetime ||
                        event.end?.date ||
                        event.start.datetime ||
                        event.start.date,
                    ),
          }) as const,
      )
      .filter(
        // Any part of the gig within the dates
        ({ start, end }) =>
          (!startDate || end >= startDate) && (!endDate || start <= endDate),
      ),
  );
}
