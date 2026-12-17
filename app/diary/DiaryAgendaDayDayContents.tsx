"use client";
import { useApolloClient } from "@apollo/client/react";
import { TZDate } from "@date-fns/tz";
import {
  faBoxesPacking,
  faExternalLink,
} from "@fortawesome/free-solid-svg-icons";
import {
  differenceInDays,
  isBefore,
  isEqual,
  isSameDay,
  roundToNearestMinutes,
  type Interval,
} from "date-fns";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useMemo, type ReactElement } from "react";
import { browser } from "react-dom";
import { twMerge } from "tailwind-merge";
import { FontAwesomeIcon } from "../../components/FontAwesomeIcon";
import type {
  GQEvent,
  GQLocation,
  GQUser,
  GQWorkout,
} from "../../graphql.generated/graphql";
import type { LocationData } from "../../models/location";
import { WorkoutSource } from "../../models/workout";
import {
  cotemporality,
  dateToString,
  DEFAULT_TIMEZONE,
  emptyArray,
  isBeforeOrEqual,
  isSameDayButItRespectsDayStartHour,
  startOfDayButItRespectsDayStartHour,
} from "../../utils";
import { DiaryAgendaDayCreateExpander } from "./DiaryAgendaDayCreateExpander";
import { DiaryAgendaDayCreateEvent } from "./DiaryAgendaDayCreateEvent";
import { DiaryAgendaDayCreateTodo } from "./DiaryAgendaDayCreateTodo";
import { DiaryAgendaDayGoalSet } from "./DiaryAgendaDayGoalSet";
import { DiaryAgendaDayGoalTodo } from "./DiaryAgendaDayGoalTodo";
import { DiaryAgendaDayEntry } from "./DiaryAgendaDayEntry";
import { DiaryAgendaDayEvent } from "./DiaryAgendaDayEvent";
import { DiaryAgendaDayLocationChange } from "./DiaryAgendaDayLocationChange";
import { DiaryAgendaDayMeal } from "./DiaryAgendaDayMeal";
import { DiaryAgendaDayNow } from "./DiaryAgendaDayNow";
import DiaryAgendaDaySleep from "./DiaryAgendaDaySleep";
import { DiaryAgendaDayTodo } from "./DiaryAgendaDayTodo";
import { DiaryAgendaDayTrip } from "./DiaryAgendaDayTrip";
import { DiaryAgendaDayWorkout } from "./DiaryAgendaDayWorkout";
import {
  doEntriesOverlapExactly,
  getDateTimeFormat,
  getJournalEntryPrincipalDate,
  getLocationFromJournalEntry,
  isEntryThatCanHaveSeparatedEnd,
  isEventEntireDay,
  isSeparatedEnd,
  omitSeparatedEnd,
  type JournalEntry,
  type LocationChange,
} from "./diaryUtils";
import gloryMaskPng from "./glory-mask.png";
import gloryPng from "./glory.png";

const emptyArrayFallback = (...args: JournalEntry[][]): JournalEntry[] => {
  for (const arg of args) if (arg.length) return arg;

  return emptyArray;
};

export function DiaryAgendaDayDayContents({
  now,
  date,
  dayRange,
  userTimeZone,
  dayLocations,
  dayJournalEntries,
  isLoading,
}: {
  now: Date;
  date?: `${number}-${number}-${number}`;
  dayRange: { start: Date; end: Date };
  userTimeZone?: GQUser["timeZone"];
  dayLocations: GQLocation[];
  dayJournalEntries: JournalEntry[];
  isSelectedDay?: boolean;
  /** Nothing's been fetched yet, so the day may not be as empty as it looks */
  isLoading?: boolean;
}) {
  use(browser());
  const router = useRouter();
  const client = useApolloClient();
  const timeZone = userTimeZone || DEFAULT_TIMEZONE;

  const dayJournalItems = useMemo(() => {
    const dayJournalEntryElements: ReactElement[] = [];

    let i = 0;
    const entryIdsWhereTheEndWasSkippedSoItShouldNoLongerCountAsSurrounding: string[] =
      [];

    let ownWorkouts = dayJournalEntries
      .filter((jE): jE is GQWorkout => jE.__typename === "Workout")
      .filter((w) => w.source === WorkoutSource.Self);
    if (!ownWorkouts.length) ownWorkouts = emptyArray;

    for (const journalEntry of dayJournalEntries) {
      const entryId =
        (isSeparatedEnd(journalEntry) ? "end-of-" : "") +
        (journalEntry.__typename !== "LocationChange" &&
        journalEntry.__typename !== "NowDivider" &&
        journalEntry.__typename !== "DateChange"
          ? client.cache.identify(journalEntry)!
          : journalEntry.id);
      const principalDate = getJournalEntryPrincipalDate(journalEntry);

      const precedingJournalEntry = dayJournalEntries[i - 1];
      const followingJournalEntry = dayJournalEntries[i + 1];

      const isFirstOfDay =
        precedingJournalEntry?.__typename === "DateChange" ||
        !precedingJournalEntry;
      const isLastOfDay =
        followingJournalEntry?.__typename === "DateChange" ||
        !followingJournalEntry;
      let roundednessClassName = "";
      if (isFirstOfDay) roundednessClassName += " rounded-t-xl";
      if (isLastOfDay) roundednessClassName += " rounded-b-xl";

      const previousEntries = dayJournalEntries
        .slice(0, i)
        .filter((je) => isEntryThatCanHaveSeparatedEnd(je));
      const followingEndOfEntries = dayJournalEntries
        .slice(i + 1)
        .filter((je) => isSeparatedEnd(je));

      let entriesThatSurroundsEntry = emptyArrayFallback(
        previousEntries
          .filter(
            (prevJE) =>
              (prevJE.__typename === "Event" && date
                ? prevJE.datetype !== "date" &&
                  !isEventEntireDay(prevJE, dayRange)
                : true) &&
              !entryIdsWhereTheEndWasSkippedSoItShouldNoLongerCountAsSurrounding.includes(
                prevJE.id,
              ),
          )
          .filter((prevJE) =>
            followingEndOfEntries.some((endOfJE) => prevJE.id === endOfJE.id),
          )
          .reverse(),
        previousEntries
          .filter((je) =>
            je.__typename === "Event" && date
              ? je.datetype !== "date" && !isEventEntireDay(je, dayRange)
              : true,
          )
          .filter((je) => je.id !== journalEntry.id)
          .filter((je) => {
            const jePrincipalDate = getJournalEntryPrincipalDate(je);
            return (
              isBeforeOrEqual(jePrincipalDate.start, principalDate.start) &&
              isBefore(principalDate.end, jePrincipalDate.end)
            );
          })
          .reverse(), // Following end of event that doesn't have a surrounding start of event, which can happen if the event started on a previous day or if the start of the event was skipped because it was exactly at the same time as the end of the previous event
        followingEndOfEntries
          // followingEndOfEvent that has started(before today in this case) but doesn't have a surrounding start of event, which can happen if the event started on a previous day or if the start of the event was skipped because it was exactly at the same time as the end of the previous event)
          .filter((endOfJE) => {
            const endPrincipalDate = getJournalEntryPrincipalDate(
              omitSeparatedEnd(endOfJE),
            );
            return isBefore(endPrincipalDate.start, principalDate.start);
          }),
      );

      if (
        isSeparatedEnd(journalEntry) &&
        entriesThatSurroundsEntry?.length &&
        entriesThatSurroundsEntry.every((entryThatSurroundsEntry) =>
          doEntriesOverlapExactly(
            omitSeparatedEnd(journalEntry),
            entryThatSurroundsEntry,
          ),
        )
      ) {
        entriesThatSurroundsEntry = [];
      }

      const surroundingPrincipalDate = entriesThatSurroundsEntry?.length
        ? entriesThatSurroundsEntry.reduce(
            (acc: Interval<Date, Date> | null, je) => {
              const jePrincipalDate = getJournalEntryPrincipalDate(
                omitSeparatedEnd(je),
              );
              if (!acc) return jePrincipalDate;

              return {
                start:
                  jePrincipalDate.start <= acc.start
                    ? jePrincipalDate.start
                    : acc.start,
                end:
                  acc.end <= jePrincipalDate.end
                    ? jePrincipalDate.end
                    : acc.end,
              };
            },
            null,
          )
        : null;
      const cotemporalityOfSurroundingEntry = surroundingPrincipalDate
        ? cotemporality(surroundingPrincipalDate, now)
        : null;

      if (journalEntry.__typename === "NowDivider") {
        dayJournalEntryElements.push(
          <DiaryAgendaDayNow
            key={entryId}
            date={date}
            className={roundednessClassName}
            timeZone={timeZone}
            now={journalEntry.start}
            nextEntryDate={
              (followingJournalEntry &&
                getJournalEntryPrincipalDate(followingJournalEntry).start) ||
              null
            }
            cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEntry}
            // The innermost comes first
            surroundingLocationId={
              entriesThatSurroundsEntry
                .map((je) => getLocationFromJournalEntry(dayLocations, je))
                .find(Boolean)?.id
            }
          />,
        );
      } else if (journalEntry.__typename === "Sleep") {
        const sleep = journalEntry;

        dayJournalEntryElements.push(
          <DiaryAgendaDaySleep
            key={entryId}
            sleep={sleep}
            className={roundednessClassName}
            userTimeZone={timeZone}
            principalDate={principalDate}
            cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEntry}
            hasSeparatedEnd={!isSeparatedEnd(sleep)}
            isFirstOfDay={isFirstOfDay}
            isLastOfDay={isLastOfDay}
            dayLocationChanges={dayJournalEntries.filter(
              (entry): entry is LocationChange =>
                entry.__typename === "LocationChange",
            )}
          />,
        );
      } else if (journalEntry.__typename === "Event") {
        const event = journalEntry;

        if (isSeparatedEnd(event)) {
          dayJournalEntryElements.push(
            <DiaryAgendaDayEvent
              key={entryId}
              className={roundednessClassName}
              date={date}
              dayRange={dayRange}
              userTimeZone={timeZone}
              event={event}
              cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEntry}
              isEntryWithSeparatedEnd={false}
            />,
          );
        } else {
          const precedingEndOfEvent =
            precedingJournalEntry &&
            precedingJournalEntry.__typename === "Event" &&
            isSeparatedEnd(precedingJournalEntry)
              ? precedingJournalEntry
              : null;

          const entryHasSeparateEnd = dayJournalEntries
            .slice(i + 1)
            .some(
              (je): je is GQEvent => isSeparatedEnd(je) && je.id === event.id,
            );

          const startDay = startOfDayButItRespectsDayStartHour(event.start);
          const endDay = startOfDayButItRespectsDayStartHour(event.end);
          const days = differenceInDays(endDay, startDay) + 1;
          const dayNo = date && differenceInDays(dayRange.start, startDay);
          const isLastDay = dayNo === days;

          // If the preceding journal entry is the end of an event and it ends exactly when the current event starts, then we can treat them as a single continuous event instead of two separate events for the purpose of drawing the little bracket
          const isEntryEnd =
            Boolean(
              entryHasSeparateEnd &&
              precedingEndOfEvent &&
              roundToNearestMinutes(precedingEndOfEvent.end).getTime() ===
                event.start.getTime(),
            ) ||
            (dayNo !== undefined &&
              dayNo > 1 &&
              days > 1 &&
              isLastDay &&
              !entryHasSeparateEnd);

          if (precedingEndOfEvent && isEntryEnd) {
            entryIdsWhereTheEndWasSkippedSoItShouldNoLongerCountAsSurrounding.push(
              precedingEndOfEvent.id,
            );
          }

          dayJournalEntryElements.push(
            <DiaryAgendaDayEvent
              key={entryId}
              className={roundednessClassName}
              date={date}
              dayRange={dayRange}
              userTimeZone={timeZone}
              event={event}
              isEntryWithSeparatedEnd={
                (followingEndOfEntries.some(
                  (endOfEntry) => endOfEntry.id === event.id,
                ) &&
                  (date
                    ? isEqual(
                        dayRange.start,
                        startOfDayButItRespectsDayStartHour(event.start),
                      )
                    : true)) ||
                (date &&
                  !isSameDayButItRespectsDayStartHour(event.start, event.end) &&
                  isEqual(
                    dayRange.start,
                    startOfDayButItRespectsDayStartHour(event.start),
                  ))
              }
              cotemporalityOfSurroundingEvent={
                cotemporalityOfSurroundingEntry ||
                (dayNo !== undefined &&
                dayNo > 1 &&
                days > 1 &&
                entryHasSeparateEnd
                  ? cotemporality(event, now)
                  : null)
              }
            />,
          );
        }
      } else if (journalEntry.__typename === "Todo") {
        const todo = journalEntry;
        dayJournalEntryElements.push(
          <DiaryAgendaDayTodo
            todo={todo}
            key={entryId}
            className={roundednessClassName}
            cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEntry}
            timeZone={timeZone}
          />,
        );
      } else if (journalEntry.__typename === "GoalTodo") {
        dayJournalEntryElements.push(
          <DiaryAgendaDayGoalTodo
            key={entryId}
            className={roundednessClassName}
            dayRange={dayRange}
            goalTodo={journalEntry}
            cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEntry}
            timeZone={timeZone}
          />,
        );
      } else if ("exerciseSchedule" in journalEntry) {
        const goalSet = journalEntry;

        dayJournalEntryElements.push(
          <DiaryAgendaDayGoalSet
            key={entryId}
            className={roundednessClassName}
            dayRange={dayRange}
            goalSet={goalSet}
            cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEntry}
            exerciseInfo={goalSet.exerciseSchedule.exerciseInfo}
            workouts={ownWorkouts}
            locations={dayLocations}
            timeZone={timeZone}
          />,
        );
      } else if (journalEntry.__typename === "Workout") {
        const workout = journalEntry;

        const workoutDateStr = dateToString(
          startOfDayButItRespectsDayStartHour(principalDate.start),
        );

        dayJournalEntryElements.push(
          <DiaryAgendaDayWorkout
            key={entryId}
            className={roundednessClassName}
            location={
              dayLocations.find(
                (loc) => loc.id === workout.locationId,
              ) as LocationData
            }
            workout={workout}
            workoutDateStr={workoutDateStr}
            cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEntry}
            timeZone={timeZone}
          />,
        );
      } else if (journalEntry.__typename === "LocationChange") {
        dayJournalEntryElements.push(
          <DiaryAgendaDayLocationChange
            key={entryId}
            className={roundednessClassName}
            locationChange={journalEntry}
            cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEntry}
            timeZone={timeZone}
            now={now}
          />,
        );
      } else if (journalEntry.__typename === "Trip") {
        const trip = journalEntry;
        const isEndOfTrip = isSeparatedEnd(trip);

        // Meals with a location are never shown during a trip, see below, so
        // they don't come between its start and end
        const isShownDuringTrip = (je: JournalEntry) =>
          !(je.__typename === "Meal" && je.location && date);
        const precedingShownEntry = dayJournalEntries
          .slice(0, i)
          .findLast(isShownDuringTrip);
        const followingShownEntry = dayJournalEntries
          .slice(i + 1)
          .find(isShownDuringTrip);

        const followingEntryIsEndOfTrip =
          followingShownEntry &&
          followingShownEntry.__typename === "Trip" &&
          isSeparatedEnd(followingShownEntry) &&
          followingShownEntry.id === trip.id;

        if (
          isEndOfTrip &&
          precedingShownEntry?.__typename === "Trip" &&
          precedingShownEntry.id === trip.id
        ) {
          // Skip rendering the separated end of the trip as it will be represented by the preceding entry
        } else {
          dayJournalEntryElements.push(
            <DiaryAgendaDayTrip
              key={entryId}
              trip={trip}
              className={roundednessClassName}
              cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEntry}
              isEntryWithSeparatedEnd={
                !followingEntryIsEndOfTrip && !isEndOfTrip
              }
              timeZone={timeZone}
            />,
          );
        }
      } else if (journalEntry.__typename === "Meal") {
        const meal = journalEntry;

        // skip if surrounding event has a location that is different from that of the meal
        if (
          meal.location && date
            ? entriesThatSurroundsEntry?.length &&
              entriesThatSurroundsEntry.every(
                (entryThatSurroundsEntry) =>
                  "location" in entryThatSurroundsEntry &&
                  entryThatSurroundsEntry.location &&
                  entryThatSurroundsEntry.location === meal.location,
              )
            : true
        ) {
          dayJournalEntryElements.push(
            <DiaryAgendaDayMeal
              key={entryId}
              meal={meal}
              cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEntry}
              timeZone={timeZone}
              className={roundednessClassName}
            />,
          );
        }
      } else if (journalEntry.__typename === "Delivery") {
        const delivery = journalEntry;

        dayJournalEntryElements.push(
          <DiaryAgendaDayEntry
            key={entryId}
            date={getJournalEntryPrincipalDate(delivery).start}
            userTimeZone={timeZone}
            entry={delivery}
            icon={faBoxesPacking}
            cotemporality={cotemporality(
              { start: delivery.timestamp, end: delivery.timestamp },
              now,
            )}
            cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEntry}
            className={"pr-0.5 pl-0.5 text-xs " + roundednessClassName}
            iconClassName="w-10 text-[0.666rem]"
          >
            <span className="flex items-stretch leading-snug">
              <div className="flex items-baseline gap-1 py-0.5">
                <span>{delivery.status}</span>
                {delivery.from ? (
                  <span className="text-[0.666rem] opacity-50">
                    from {delivery.from}
                  </span>
                ) : null}
                {delivery.url ? (
                  <a
                    href={delivery.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[0.666rem] text-[#edab00] hover:text-[#edab00]/80"
                  >
                    <FontAwesomeIcon icon={faExternalLink} />
                  </a>
                ) : null}{" "}
              </div>
            </span>
          </DiaryAgendaDayEntry>,
        );
      } else if (journalEntry.__typename === "Achievement") {
        const achievement = journalEntry;

        dayJournalEntryElements.push(
          <DiaryAgendaDayEntry
            key={entryId}
            date={getJournalEntryPrincipalDate(achievement).start}
            userTimeZone={timeZone}
            entry={achievement}
            iconTxt={
              <Image
                src={achievement.gameIcon}
                alt={achievement.gameName}
                width={48}
                height={48}
                style={{ width: 24, height: 24 }}
                className="rounded-sm"
              />
            }
            cotemporality={cotemporality(
              { start: achievement.unlockedAt, end: achievement.unlockedAt },
              now,
            )}
            cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEntry}
            onClick={() => {
              router.push(
                `/diary/entries/${achievement.__typename}:${achievement.id}`,
              );
            }}
            contentClassName="flex items-center gap-2 leading-none"
            className={roundednessClassName}
          >
            <div
              style={{
                flexShrink: 0,
                display: "inline-flex",
                position: "relative",
              }}
            >
              <div
                style={{
                  width: "32px",
                  height: "32px",
                  flexShrink: 0,
                  contain: "size",
                  aspectRatio: "1 / 1",
                  maxWidth: "100%",
                  maxHeight: "100%",
                  display: "inline-block",
                  position: "relative",
                }}
              >
                {typeof achievement.globalPercentage === "number" &&
                achievement.globalPercentage <= 10 ? (
                  <div
                    style={{
                      position: "absolute",
                      maskImage: `url(${gloryPng.src})`,
                      maskSize: "100% auto",
                      maskRepeat: "repeat",
                      inset: "-40%",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        position: "absolute",
                        maskSize: "100% auto",
                        maskRepeat: "repeat",
                        inset: "-40%",
                        overflow: "hidden",

                        animationName: "aeY3xSNbegI-",
                        animationDuration: "18s",
                        animationTimingFunction: "linear",
                        animationIterationCount: "infinite",
                        animationDirection: "reverse",
                        animationPlayState: "running",
                        maskImage: `url(${gloryMaskPng.src})`,
                      }}
                    >
                      <div
                        style={{
                          mixBlendMode: "overlay",
                          animationName: "aeY3xSNbegI-",
                          animationDuration: "6s",
                          animationTimingFunction: "linear",
                          animationIterationCount: "infinite",
                          animationPlayState: "running",
                          position: "absolute",
                          inset: "-10px",

                          background:
                            "repeating-conic-gradient(rgba(255, 217, 0, 0.176) 0%, rgba(255, 184, 78, 0) 6%, rgba(255, 217, 0, 0.176) 10%, rgb(255, 184, 78) 26%, rgba(255, 217, 0, 0.176) 35%, rgb(255, 184, 78) 40%, rgba(255, 217, 0, 0.176) 60%, rgb(255, 184, 78) 82%, rgba(255, 217, 0, 0.176) 100%)",
                          overflow: "hidden",
                        }}
                      ></div>
                    </div>
                  </div>
                ) : null}
                <div
                  style={{
                    // ::after
                    content: "",
                    width: "100%",
                    height: "100%",
                    display: "block",
                    position: "absolute",
                    top: "0px",
                    left: "0px",
                    boxShadow:
                      typeof achievement.globalPercentage === "number" &&
                      achievement.globalPercentage <= 10
                        ? "rgba(0, 0, 0, 0.5) 0px 0px 12px"
                        : undefined,
                    background:
                      "linear-gradient(90deg, rgb(59, 65, 74) 0%, rgb(44, 49, 56) 95%)",
                    borderRadius: "2px",
                  }}
                />
                <Image
                  loading="lazy"
                  alt={achievement.name}
                  src={achievement.icon}
                  width={64}
                  height={64}
                  style={{
                    boxShadow:
                      typeof achievement.globalPercentage === "number" &&
                      achievement.globalPercentage <= 10
                        ? "rgba(255, 184, 78, 0.6) 0px 0px 2px 1px, rgba(255, 184, 78, 0.4) 0px 0px 16px 1px"
                        : undefined,
                    // asd
                    verticalAlign: "top",
                    width: "100%",
                    minWidth: "100%",
                    maxWidth: "100%",
                    height: "100%",
                    minHeight: "100%",
                    maxHeight: "100%",
                    position: "relative",
                    transition: "transform 0.1s ease-in-out",
                    borderRadius: "2px",
                  }}
                />
              </div>
            </div>
            <div>
              <span>{achievement.name}</span>{" "}
              {achievement.description ? (
                <span className="text-[0.666rem] text-stone-500">
                  {achievement.description}
                </span>
              ) : null}{" "}
              {achievement.url ? (
                <a
                  href={achievement.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[0.666rem] text-[#edab00] hover:text-[#edab00]/80"
                  onClick={(e) => {
                    e.stopPropagation(); // Prevent the click from propagating to the parent div and triggering the onClick handler
                  }}
                >
                  <FontAwesomeIcon icon={faExternalLink} />
                </a>
              ) : null}
            </div>
          </DiaryAgendaDayEntry>,
        );
      } else if (journalEntry.__typename === "DateChange") {
        const dayName = dateToString(
          startOfDayButItRespectsDayStartHour(journalEntry.date),
        );

        dayJournalEntryElements.push(
          <DiaryAgendaDayEntry
            key={entryId}
            date={journalEntry.date}
            userTimeZone={timeZone}
            entry={journalEntry}
            cotemporality={cotemporality(journalEntry, now)}
            cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEntry}
            className={twMerge(
              "bg-white/0 backdrop-blur-none",
              roundednessClassName,
            )}
            contentClassName="flex w-full items-center justify-center pl-2 gap-1 text-lg leading-none font-medium text-stone-600 [font-variant:small-caps]"
          >
            <div
              className={
                "relative z-5 mx-auto mt-1 -mb-px flex w-full max-w-lg items-center gap-1 pr-2 leading-normal transition-colors xl:max-w-none"
              }
              style={{
                textShadow:
                  "0 0 1px rgba(255,255,255,0.5),0 0 2px rgba(255,255,255,0.5),0 0 3px rgba(255,255,255,0.5),0 0 4px rgba(255,255,255,0.5),0 0 5px rgba(255,255,255,0.5),0 0 6px rgba(255,255,255,0.5)",
              }}
            >
              <Link
                prefetch={false}
                href="/calendar"
                className={
                  "w-8 text-right font-mono text-xs tracking-[-1px] text-gray-900/70 tabular-nums"
                }
              >
                {getDateTimeFormat("da-DK", {
                  month: "numeric",
                  day: "numeric",
                  timeZone,
                }).format(new TZDate(dayName, timeZone))}
              </Link>
              <Link
                prefetch={false}
                href={`/diary/${dayName}`}
                className="font-bold"
              >
                {isSameDay(journalEntry.date, now)
                  ? "Today"
                  : getDateTimeFormat("en-DK", {
                      weekday: "long",
                      timeZone,
                    }).format(new TZDate(dayName, timeZone))}
              </Link>
              {dateToString(now) === dayName ? null : (
                <DiaryAgendaDayCreateExpander
                  inactiveButtonClassName={
                    journalEntry.date < now ? "bg-green-200" : "bg-yellow-200"
                  }
                >
                  <DiaryAgendaDayCreateTodo date={journalEntry.date} />
                  {journalEntry.date < now ? (
                    <>
                      <Link
                        prefetch={false}
                        href={`/diary/${dayName}/workout`}
                        className={
                          "cursor-pointer rounded-md bg-[#ff0] px-1 py-0.5 pr-1.5 text-sm font-semibold shadow-md shadow-black/30"
                        }
                      >
                        <span className="text-xs opacity-25">➕</span> Workout
                      </Link>
                    </>
                  ) : null}
                  <DiaryAgendaDayCreateEvent
                    start={new Date(`${dayName}T12:00`)}
                  />
                </DiaryAgendaDayCreateExpander>
              )}
            </div>
          </DiaryAgendaDayEntry>,
        );
      } else {
        journalEntry satisfies never;
      }

      i++;
    }

    return dayJournalEntryElements;
  }, [
    client.cache,
    date,
    dayJournalEntries,
    dayLocations,
    dayRange,
    now,
    router,
    timeZone,
  ]);

  return dayJournalItems.length ? (
    dayJournalItems
  ) : isLoading ? null : (
    <div className={"pl-10 text-gray-400/50 italic"}>
      {dayRange.end < now ? "Nothing logged" : "Nothing planned"}
    </div>
  );
}
