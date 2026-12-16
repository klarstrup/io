import { addHours, addMinutes } from "date-fns";
import {
  type DistanceRaceScore,
  type EventDetails,
  type EventEntry,
  EventSource,
  SCORING_SOURCE,
  SCORING_SYSTEM,
  type Score,
} from "../lib";
import { percentile } from "../utils";
import { type DateRange, overlapsRange } from "../utils.server";
import {
  SportstimingEvents,
  SportstimingFavorites,
} from "./sportstiming.server";

export namespace SportsTiming {
  export interface Event {
    EventId: number;
    Name: string;
    Date: string;
    RawDate: Date;
    IsLiveResults: boolean;
    IsEntryOpen: boolean;
    IsEntryOpeningLater: boolean;
    EntryOpeningLaterText: null;
    EventType: number;
    EventTypeIcon: string;
    RegStatus: number;
    Priority: number;
    SecondaryButtonTitle: null;
    SecondaryButtonLink: null;
    EventTypeName: string;
    LinkEvent: string;
    LinkEventMain: null;
    LinkResults: string;
    LinkNewWindow: null;
    Location: null | string;
    LocationRegion: null;
    CustomText: null;
    HasResults: boolean;
    DcuRegion: null;
    IsSkoleOL: boolean;
    RegFlags: number;
    RegFlags2: number;
    EntryEndDate: Date;
  }

  export interface FavoriteUpdate {
    Id: number;
    Type: number;
    Position: number | null;
    FinishStatus: number;
    IsActive: boolean;
    StartTime: Date | null;
    LastSplitDistance: number;
    LastSplitName: LastSplitName;
    LastSplitTimeSeconds: number | null;
    MeterPerSeconds: number;
    KMPerHour: number;
    NextSplitDistance: number;
    NextSplitName: NextSplitName;
    NextSplitArrivalTime: string;
    TotalDistance: number;
    ArrivalTimeOfDay: string;
    Name: string;
    MarkerText: string;
    RaceNumber: null | string;
    LastSplitTimeOfDay: null | Date;
    GpsLatitude: null;
    GpsLongitude: null;
    MapCourseId: number;
    DistanceName: string;
  }
  export interface MongoFavoriteUpdate extends FavoriteUpdate {
    _io_TotalDistance: number;
    _io_NumberOfParticipants: number;
    _io_EventId: number;
  }

  export enum LastSplitName {
    IkkeStartet = "Ikke startet",
    Mål = "Mål",
  }

  export enum NextSplitName {
    Dnf = "DNF",
    Empty = "",
  }
}

export async function getSportsTimingEventResults(
  eventId: number,
  ioId: number,
): Promise<EventDetails> {
  const event = await SportstimingEvents.findOne({ EventId: eventId });
  if (!event) throw new Error("???");

  const ioResult = await SportstimingFavorites.findOne({ Id: ioId });
  const rank = ioResult?.Position;
  const noParticipants = ioResult?._io_NumberOfParticipants || NaN;

  const distance = ioResult?._io_TotalDistance || NaN;
  const duration = ioResult?.LastSplitTimeSeconds || NaN;

  const scores: Score[] = [];
  if (rank) {
    scores.push({
      system: SCORING_SYSTEM.DISTANCE_RACE,
      source: SCORING_SOURCE.OFFICIAL,
      rank: rank || NaN,
      percentile: percentile(rank, noParticipants),
      duration,
      distance,
    } satisfies DistanceRaceScore);
  }

  return {
    source: EventSource.Sportstiming,
    type: "competition",
    discipline: "running",
    id: eventId,
    ioId,
    url: `https://www.sportstiming.dk/event/${eventId}/results/${ioId}`,
    eventName: event.Name.replace("Copenhagen Urban", "")
      .replace("Copenhagen Beach", "")
      .replace("Refshaleøen", "")
      .replace("Strandparken", ""),
    venue:
      event.Location?.replace("Copenhagen Beach", "Amager Strandpark")
        .replace("Copenhagen Urban", "Refshaleøen")
        .replace("Refshaleøen, København", "Refshaleøen")
        .replace("København S", "Amager Strandpark") ||
      (event.Name.includes("Strandparken") && "Amager Strandpark") ||
      null,
    team:
      eventId === 11107
        ? "L"
        : eventId === 8962
          ? "Tjek"
          : eventId === 8940
            ? "E & L & S"
            : eventId === 7913
              ? "S"
              : eventId === 5805
                ? "E & L & C & J"
                : eventId === 5647
                  ? "E & J"
                  : eventId === 4923
                    ? "Tjek"
                    : eventId === 12920
                      ? "S"
                      : null,
    rounds: [
      {
        id: eventId,
        noParticipants,
        category:
          (ioResult?.DistanceName.replace("Strandparken 2018", "Open Race")
            .replace("Refshaleøen ", "")
            .replace("Strandparken ", "") || "") + " (M)",
        scores,
      },
    ],
    start: ioResult?.StartTime
      ? new Date(ioResult.StartTime)
      : addMinutes(addHours(new Date(event.RawDate), 8), 30),
    end: ioResult?.StartTime
      ? new Date(ioResult.StartTime.valueOf() + duration * 1000)
      : addHours(new Date(event.RawDate), 16),
  } as const;
}

/** The races someone by the name is in, those in the range if there is one */
export async function getSportsTimingEventEntries(
  ioName: string,
  range: DateRange = {},
): Promise<EventEntry[]> {
  const results = await SportstimingFavorites.find(
    {
      Name: new RegExp(ioName, "i"),
    },
    { projection: { Name: 1, _io_EventId: 1, Id: 1 } },
  ).toArray();

  const events = await SportstimingEvents.find({
    EventId: { $in: results.map(({ _io_EventId }) => _io_EventId) },
    ...overlapsRange("RawDate", "RawDate", range),
  }).toArray();

  return results.flatMap((result) =>
    events
      .filter((event) => event.EventId === result._io_EventId)
      .map((event) => ({
        source: EventSource.Sportstiming,
        type: "competition",
        discipline: "running",
        id: result._io_EventId,
        eventName: event.Name.replace("Copenhagen Urban", "")
          .replace("Copenhagen Beach", "")
          .replace("Refshaleøen", "")
          .replace("Strandparken", "")
          .replace("  ", " "),
        venue:
          event.Location?.replace("Copenhagen Beach", "Amager Strandpark")
            .replace("Copenhagen Urban", "Refshaleøen")
            .replace("Refshaleøen, København", "Refshaleøen")
            .replace("København S", "Amager Strandpark") ||
          (event.Name.includes("Strandparken") && "Amager Strandpark") ||
          null,
        ioId: result.Id,
        start: addMinutes(addHours(new Date(event.RawDate), 8), 30),
        end: addHours(new Date(event.RawDate), 16),
      })),
  );
}
