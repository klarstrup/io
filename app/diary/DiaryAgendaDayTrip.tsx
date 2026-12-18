import {
  faBus,
  faRoad,
  faSubway,
  faTrain,
  faTrainTram,
} from "@fortawesome/free-solid-svg-icons";
import { useRouter } from "next/navigation";
import { twMerge } from "tailwind-merge";
import type { GQTrip, GQTripLeg } from "../../graphql.generated/graphql";
import { useCurrentTime, useEvent } from "../../hooks";
import { cotemporality, encodeGeohash } from "../../utils";
import { DiaryAgendaDayEntry } from "./DiaryAgendaDayEntry";
import { LocationChangePlace } from "./DiaryAgendaDayLocationChange";
import { DiaryAgendaDayLocationChangeWeather } from "./DiaryAgendaDayLocationChangeWeather";
import {
  getJournalEntryPrincipalDate,
  getStationName,
  isSeparatedEnd,
  type TripPlaces,
} from "./diaryUtils";

/** The icon of a trip, by what it went with, if it was all the same kind */
export const getTripIcon = (legs: Pick<GQTripLeg, "mode">[]) =>
  legs.every(
    (leg) => leg.mode === "BUS" || leg.mode === "A_BUS" || leg.mode === "S_BUS",
  )
    ? faBus
    : legs.every(
          (leg) =>
            leg.mode === "S_TRAIN" || leg.mode === "LIGHT_RAIL_COPENHAGEN",
        )
      ? faTrainTram
      : legs.every((leg) => leg.mode === "METRO")
        ? faSubway
        : legs.every(
              (leg) =>
                leg.mode === "REGIONAL_TRAIN" ||
                leg.mode === "INTERCITY" ||
                leg.mode === "INTERCITY_LYN",
            )
          ? faTrain
          : faRoad;

export function DiaryAgendaDayTrip({
  className,
  trip,
  cotemporalityOfSurroundingEvent,
  isEntryWithSeparatedEnd,
  timeZone,
}: {
  className?: string;
  trip: GQTrip & TripPlaces;
  cotemporalityOfSurroundingEvent?: ReturnType<typeof cotemporality> | null;
  isEntryWithSeparatedEnd: boolean;
  timeZone: string;
}) {
  const now = useCurrentTime();
  const router = useRouter();
  const firstLeg = trip.legs[0];
  const lastLeg = trip.legs.at(-1);
  const isEndOfTrip = isSeparatedEnd(trip);
  const formatTime = (date: Date) =>
    date.toLocaleTimeString("en-DK", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone,
    });
  const tripCotemporality = cotemporality(trip, now);
  // Its start and end are apart, with what happens during it between them
  const isSplit = isEndOfTrip || isEntryWithSeparatedEnd;

  const handleOnClick = useEvent(() => {
    router.push(`/diary/entries/${trip.__typename}:${trip.id}`);
  });

  return (
    <DiaryAgendaDayEntry
      date={
        isSeparatedEnd(trip)
          ? getJournalEntryPrincipalDate(trip).end
          : getJournalEntryPrincipalDate(trip).start
      }
      userTimeZone={timeZone}
      entry={trip}
      cotemporality={tripCotemporality}
      cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEvent}
      className={twMerge("cursor-pointer", className)}
      isEntryWithSeparatedEnd={isEntryWithSeparatedEnd}
      onClick={handleOnClick}
    >
      {/* A change of location, as by the trip: its start, then where it
          goes after what happens during it, if anything. Where it starts is
          where it was already, unless that's not known */}
      {/* The bracket around what happens during it reaches across to it */}
      {isSplit ? (
        <span
          className={twMerge(
            "mr-1 ml-1.5 h-0 flex-1 self-center border-t-2",
            // On the corner's line, which starts at the middle going down,
            // or ends there coming up
            isEndOfTrip ? "-translate-y-px" : "translate-y-px",
            tripCotemporality === "past"
              ? "border-green-400"
              : tripCotemporality === "current"
                ? "border-[#EDAB00]"
                : "border-gray-500",
          )}
        />
      ) : null}
      <center
        className={twMerge(
          "flex w-full flex-wrap items-center justify-center gap-1 text-xs leading-none font-medium text-stone-600 [font-variant:small-caps]",
          isSplit && "w-auto",
        )}
        // Each leg on its own line, like "F · 08.12 Nørrebro → 08.18 Nørreport"
        title={trip.legs
          .map(
            (leg) =>
              `${leg.badgeText} · ${formatTime(leg.start)} ${getStationName(leg.from)} → ${formatTime(leg.end)} ${getStationName(leg.to)}`,
          )
          .join("\n")}
      >
        {!isEndOfTrip && !trip.fromLocation && firstLeg ? (
          <span>{getStationName(firstLeg.from)}</span>
        ) : null}
        {!isEndOfTrip
          ? trip.legs.map((leg, index) => (
              <span
                // eslint-disable-next-line @eslint-react/no-array-index-key
                key={index}
                className="flex min-h-3 min-w-3 items-center justify-center rounded-sm px-0.5 text-[0.555rem] leading-0 font-bold text-gray-500 [font-variant:normal]"
                style={{
                  color: leg.badgeTextColor,
                  backgroundColor: leg.badgeColor,
                }}
              >
                {leg.badgeText}
              </span>
            ))
          : null}
        {(isEndOfTrip || !isEntryWithSeparatedEnd) && lastLeg ? (
          <>
            {trip.toLocation ? (
              // Its link and naming, not the trip's
              <span
                className="contents"
                onClick={(e) => {
                  e.stopPropagation();
                }}
              >
                <LocationChangePlace
                  locationId={
                    trip.toLocation.id !== trip.toLocation.name
                      ? trip.toLocation.id
                      : null
                  }
                  location={trip.toLocation.name}
                  date={lastLeg.end}
                />
              </span>
            ) : (
              <span>📍 {getStationName(lastLeg.to)}</span>
            )}
            <DiaryAgendaDayLocationChangeWeather
              date={lastLeg.end}
              geohash={encodeGeohash(
                lastLeg.toLatitude,
                lastLeg.toLongitude,
                6,
              )}
              now={now}
            />
          </>
        ) : null}
      </center>
      {isSplit ? <span className="flex-1" /> : null}
    </DiaryAgendaDayEntry>
  );
}
