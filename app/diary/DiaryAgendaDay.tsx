"use client";
import type { ErrorPolicy } from "@apollo/client";
import { useDndMonitor } from "@dnd-kit/core";
import { useApolloClient, useQuery } from "@apollo/client/react";
import {
  addDays,
  addHours,
  compareAsc,
  eachDayOfInterval,
  endOfDay,
  isAfter,
  isBefore,
  isEqual,
  max,
  min,
  startOfDay,
  subDays,
  subHours,
  isWithinInterval,
} from "date-fns";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { noop } from "../../actions";
import { CouldntLoad } from "../../components/CouldntLoad";
import { FieldSetY } from "../../components/FieldSet";
import { graphql } from "../../graphql.generated/gql";
import type {
  GQLocation,
  UserJournalEntriesQuery,
} from "../../graphql.generated/graphql";
import {
  NowContext,
  useNow,
  useVisibilityAwarePollInterval,
} from "../../hooks";
import { useEdgeLoader } from "../../hooks/useEdgeLoader";
import { useIdle } from "../../hooks/useIdle";
import useInterval from "../../hooks/useInterval";
import { useIsSSR } from "../../hooks/useIsSSR";
import { useIsomorphicLayoutEffect } from "../../hooks/useIsomorphicLayoutEffect";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useMemoWithPrevious } from "../../hooks/useMemoWithPrevious";
import { useSession } from "../../lib/auth-client";
import {
  cotemporality,
  dateMidpoint,
  dateToString,
  dayStartHour,
  DEFAULT_TIMEZONE,
  emptyArray,
  endOfDayButItRespectsDayStartHour,
  inTimeZone,
  roundToNearestDay,
  startOfDayButItRespectsDayStartHour,
  stringToDate,
} from "../../utils";
import { DiaryAgendaDayDay } from "./DiaryAgendaDayDay";
import { DiaryPoller } from "./DiaryPoller";
import { BACKLOG_ID, TodoSortableContext } from "./TodoDroppable";
import {
  getJournalEntryPrincipalDate,
  getGoalOrTodoLocationId,
  getLocationFromJournalEntry,
  getMetersBetween,
  getStationName,
  isEntryThatCanHaveSeparatedEnd,
  isEventEntireDay,
  omitSeparatedEnd,
  isSeparatedEnd,
  type TripPlaces,
  isVisuallyIdenticalEvent,
  FILTERED_DAYS,
  getDaysAroundToday,
  INITIAL_DAYS_AFTER,
  INITIAL_DAYS_BEFORE,
  LocationChange,
  REFRESH_DIARY_EVENT,
  type JournalEntry,
  type JournalEntryType,
  type WithSeparatedEnd,
} from "./diaryUtils";

// Days before the shown ones that are placed and located too, without being
// shown, from what an earlier visit left of them in the cache and what goes on
// from them into the shown days. The first shown day then begins where they
// end, as it does once they've loaded, instead of naming the place it begins
// at and dropping it when they do.
const DAYS_PLACED_BEFORE = 14;
// The most days asked for at a time while they keep having nothing
const LAST_FILTERED_DAYS = FILTERED_DAYS * 32;

/**
 * An error in one field of one entry, such as a date stored wrong, otherwise
 * makes Apollo throw the whole response away, so the days it's of stay as they
 * were cached, however often they're refreshed
 */
export const journalEntriesErrorPolicy = "all" satisfies ErrorPolicy;

type Cursor = string | null | undefined;
/** The later of two date cursors. Unset if `cursor` is, a missing `limit` doesn't limit. */
const laterCursor = (cursor: Cursor, limit: Cursor) =>
  cursor && limit && stringToDate(limit) > stringToDate(cursor)
    ? limit
    : cursor;
/** The earlier of two date cursors. Unset if `cursor` is, a missing `limit` doesn't limit. */
const earlierCursor = (cursor: Cursor, limit: Cursor) =>
  cursor && limit && stringToDate(limit) < stringToDate(cursor)
    ? limit
    : cursor;

export const UserLocationsDocument = graphql(`
  query UserLocationsDocument {
    user {
      id
      # For the popups
      timeZone
      canEditCalendars
      locations {
        id
        createdAt
        updatedAt
        name
        userId
        knownAddresses
        latitude
        longitude
        mostRecentVisit
        nightCount
        boulderCircuits {
          id
          holdColor
          gradeEstimate
          gradeRange
          name
          labelColor
          hasZones
          description
          createdAt
          updatedAt
        }
      }
    }
  }
`);

export const UserJournalEntriesDocument = graphql(`
  query UserJournalEntries(
    $after: String
    $before: String
    $on: String
    $type: String
    $types: [String!]
    $includeSpanning: Boolean
  ) {
    user {
      id
      journalEntries(
        after: $after
        before: $before
        on: $on
        type: $type
        types: $types
        includeSpanning: $includeSpanning
      ) {
        __typename
        pageInfo {
          hasNextPage
          hasPreviousPage
          startCursor
          endCursor
        }
        nodes {
          __typename
          ... on Delivery {
            id
            timestamp
            status
            from
            url
          }
          ... on Achievement {
            id
            name
            gameName
            description
            icon
            gameIcon
            unlockedAt
            globalPercentage
            url
          }
          ... on Meal {
            id
            datetime
            url
            location
            foodEntries {
              id
              datetime
              food {
                id
                description
              }
            }
          }
          ... on Sleep {
            id
            startedAt
            endedAt
            totalSleepTime
            deviceId
            idealStartedAt
            idealEndedAt
            locationId
            address
            plan {
              summary
              start
              travelSeconds
              getReadySeconds
              placeLocationId
              address
              originLocationId
            }
          }
          ... on GoalTodo {
            id
            lastDoneAt
            dueOn
            todoSchedule {
              id
              name
              enabled
              frequency {
                years
                months
                weeks
                days
                hours
                minutes
                seconds
              }
              snoozedUntil
              locationId
            }
          }
          ... on GoalSet {
            id
            lastWorkedOutAt
            dueOn
            exerciseId
            successful
            nextWorkingSets
            nextWorkingSetInputs {
              unit
              value
              assistType
            }
            effortChange {
              unit
              value
            }
            locationId
            usualLocationId
            exerciseSchedule {
              id
              exerciseId
              exerciseInfo {
                id
                aliases
                name
                isHidden
                inputs {
                  type
                  options {
                    value
                  }
                }
                tags {
                  name
                  type
                }
              }
              enabled
              frequency {
                years
                months
                weeks
                days
                hours
                minutes
                seconds
              }
              increment
              workingSets
              workingReps
              deloadFactor
              baseWeight
              snoozedUntil
              locationId
            }
          }
          ... on Todo {
            id
            created
            summary
            due
            completed
            todoScheduleId
            locationId
          }
          ... on Trip {
            id
            start
            end
            legs {
              start
              end
              from
              to
              fromLatitude
              fromLongitude
              toLatitude
              toLongitude
              mode
              badgeColor
              badgeTextColor
              badgeText
            }
          }
          ... on Event {
            id
            created
            summary
            start
            end
            datetype
            location
            url
            transparency
            # All that the popup has of them, for it to open from the cache
            description
            dataSourceIds
            seriesId
            guests {
              name
              response
              isSelf
            }
            isOrganizer
            version
            response
          }
          ... on Workout {
            id
            createdAt
            updatedAt
            workedOutAt
            materializedAt
            locationId
            source
            exercises {
              id
              exerciseId
              displayName
              comment
              setPRs {
                allTimePR
                oneYearPR
                threeMonthPR
              }
              exerciseInfo {
                id
                aliases
                name
                isHidden
                inputs {
                  type
                  options {
                    value
                  }
                }
                tags {
                  name
                  type
                }
              }
              sets {
                id
                comment
                createdAt
                updatedAt
                inputs {
                  unit
                  value
                  assistType
                }
                meta {
                  key
                  value
                }
              }
            }
          }
        }
      }
    }
  }
`);

type DayRange = { name: string; start: Date; end: Date };
type Location = ReturnType<typeof getLocationFromJournalEntry>;

const isSameList = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((item, i) => item === b[i]);

const sortDayJournalEntries = (
  entries: readonly JournalEntry[],
  now: Date,
  dayRange: DayRange,
  isFiltered: boolean,
) =>
  entries
    // A meal that's served somewhere is only for when something's on there. It's
    // left out here, for nothing after this to have to know about it. Not among
    // meals alone, which nothing is on with.
    .filter((entry) => {
      if (entry.__typename !== "Meal" || !entry.location || isFiltered) {
        return true;
      }

      const during = entries.filter(
        (other) =>
          isEntryThatCanHaveSeparatedEnd(other) &&
          !(
            other.__typename === "Event" &&
            (other.datetype === "date" || isEventEntireDay(other, dayRange))
          ) &&
          isWithinInterval(
            entry.datetime,
            getJournalEntryPrincipalDate(omitSeparatedEnd(other)),
          ),
      );
      return (
        during.length > 0 &&
        during.every(
          (other) => "location" in other && other.location === entry.location,
        )
      );
    })
    .sort((a, b) => a.id.localeCompare(b.id)) // Sort by ID to ensure consistent order for entries with the same start time
    .sort((a, b) => {
      const aText =
        "summary" in a
          ? a.summary
          : "exerciseSchedule" in a &&
            "exerciseInfo" in a.exerciseSchedule &&
            a.exerciseSchedule.exerciseInfo.name;
      const bText =
        "summary" in b
          ? b.summary
          : "exerciseSchedule" in b &&
            "exerciseInfo" in b.exerciseSchedule &&
            b.exerciseSchedule.exerciseInfo.name;
      if (aText && bText) {
        return aText.localeCompare(bText);
      }
      return 0;
    })
    // Sort by typename to ensure consistent order for entries with the same start time
    // Overdue todos all are at the same time, the longest overdue first
    .sort(
      (a, b) =>
        a.__typename.localeCompare(b.__typename) ||
        (a.__typename === "Todo" && b.__typename === "Todo"
          ? compareAsc(a.due ?? 0, b.due ?? 0)
          : 0),
    )
    // Goals and todos at the same place together, so it doesn't change back and forth
    .sort((a, b) =>
      (getGoalOrTodoLocationId(a) ?? "").localeCompare(
        getGoalOrTodoLocationId(b) ?? "",
      ),
    )
    .sort((a, b) =>
      a.__typename == "Meal" && b.__typename !== "Meal"
        ? -1
        : b.__typename == "Meal" && a.__typename !== "Meal"
          ? 1
          : compareAsc(
              getJournalEntryPrincipalDate(b, now).end,
              getJournalEntryPrincipalDate(a, now).end,
            ),
    )
    .sort((a, b) => {
      const aAllDay = a.__typename === "Event" && a.datetype === "date";
      const bAllDay = b.__typename === "Event" && b.datetype === "date";
      if (aAllDay && !bAllDay) return -1;
      if (!aAllDay && bAllDay) return 1;

      return compareAsc(
        getJournalEntryPrincipalDate(a, now).start,
        getJournalEntryPrincipalDate(b, now).start,
      );
    })
    // If the previous entry is the same event and we aren't in the middle of it, we skip the end entry
    .filter(
      (entry, i, entries) =>
        !(
          entry.__typename === "Event" &&
          isSeparatedEnd(entry) &&
          entries[i - 1]?.id === entry.id &&
          cotemporality(entry, now) !== "current"
        ),
    )
    // If the previous entry is a fully coincident event, we skip the end entry
    .filter((entry, i, entries) => {
      const previousEntry = entries[i - 1];
      if (
        entry.__typename === "Event" &&
        previousEntry?.__typename === "Event"
      ) {
        if (
          isSeparatedEnd(entry) &&
          isEqual(entry.start, previousEntry.start) &&
          isEqual(entry.end, previousEntry.end)
        ) {
          return false;
        }
      }
      return true;
    });

/** Inserts LocationChange entries for one day, continuing from the days before it */
const insertLocationChanges = (
  dayRange: DayRange,
  dayJournalEntries: JournalEntry[],
  previousDayLastEntry: JournalEntry | undefined,
  lastLocationBeforeDay: Location,
  userLocations: GQLocation[],
) => {
  let lastLocation = lastLocationBeforeDay;
  const dayJournalEntriesIncludingLocationChanges: JournalEntry[] = [];

  for (let i = 0; i < dayJournalEntries.length; i++) {
    const entry = dayJournalEntries[i]!;
    // A trip is the change of location itself, from where it was before to
    // where it is next, if that's a saved location near enough the station to
    // have walked, and otherwise from and to the stations
    if (entry.__typename === "Trip") {
      const firstLeg = entry.legs[0];
      const lastLeg = entry.legs.at(-1);
      const isNearStation = (
        location: Location,
        latitude: number,
        longitude: number,
      ) => {
        if (!location) return false;
        const saved = userLocations.find(({ id }) => id === location.id);
        // Only an address, which could be anywhere, like in another city
        // reached some other way after the trip. Saving it finds where it is.
        if (saved?.latitude == null || saved.longitude == null) return false;
        return (
          getMetersBetween(
            { latitude: saved.latitude, longitude: saved.longitude },
            { latitude, longitude },
          ) <= 2000
        );
      };
      let nextLocation: Location = null;
      for (const nextEntry of dayJournalEntries.slice(i + 1)) {
        if (nextEntry.__typename === "Trip") {
          if (nextEntry.id === entry.id) continue;
          // Gone on from the station it got to
          break;
        }
        if (
          isSeparatedEnd(nextEntry) ||
          (nextEntry.__typename === "Event" &&
            isEventEntireDay(nextEntry, dayRange))
        ) {
          continue;
        }
        nextLocation = getLocationFromJournalEntry(userLocations, nextEntry);
        if (nextLocation) break;
      }
      const trip: typeof entry & TripPlaces = {
        ...entry,
        fromLocation:
          firstLeg &&
          isNearStation(
            lastLocation,
            firstLeg.fromLatitude,
            firstLeg.fromLongitude,
          )
            ? lastLocation
            : null,
        toLocation:
          lastLeg &&
          isNearStation(nextLocation, lastLeg.toLatitude, lastLeg.toLongitude)
            ? nextLocation
            : null,
      };
      dayJournalEntriesIncludingLocationChanges.push(trip);
      if (lastLeg) {
        lastLocation = trip.toLocation ?? {
          id: getStationName(lastLeg.to),
          name: getStationName(lastLeg.to),
        };
      }
      continue;
    }
    let previousEntry = dayJournalEntries[i - 1];
    if (
      previousEntry &&
      previousEntry.__typename === "Event" &&
      (previousEntry.datetype === "date" ||
        isEventEntireDay(previousEntry, dayRange))
    ) {
      previousEntry = undefined;
    }
    if (!previousEntry) {
      // If there is no previous entry, we look for the last entry of the previous day, as that might be an entry that indicates the location at the start of the day
      previousEntry = previousDayLastEntry;
    }

    const location = getLocationFromJournalEntry(userLocations, entry);
    const previousLocation = previousEntry
      ? getLocationFromJournalEntry(userLocations, previousEntry)
      : null;

    if (
      location &&
      !(entry.__typename === "Event" && isEventEntireDay(entry, dayRange)) &&
      (!previousLocation || previousLocation.name !== location.name) &&
      (!lastLocation || lastLocation.name !== location.name)
    ) {
      const previousEntryIsEnd = previousEntry && isSeparatedEnd(previousEntry);
      const entryIsEnd = isSeparatedEnd(entry);

      const entryPricipalDate = getJournalEntryPrincipalDate(entry);
      const previousEntryPrincipalDate = previousEntry
        ? getJournalEntryPrincipalDate(previousEntry)
        : null;
      const targetDateFrom =
        (previousEntry &&
          previousEntryPrincipalDate &&
          min(
            [
              previousEntryIsEnd ||
              entryPricipalDate.start > previousEntryPrincipalDate.end
                ? previousEntryPrincipalDate.end
                : previousEntryPrincipalDate.start,
              entryPricipalDate.start,
            ].filter(Boolean),
          )) ||
        dayRange.start;
      const targetDateTo =
        (entryIsEnd ? entryPricipalDate?.end : entryPricipalDate?.start) ||
        dayRange.end;
      const targetDate = dateMidpoint(targetDateFrom, targetDateTo);

      if (!entryIsEnd) {
        const locationChangeEntry = {
          __typename: "LocationChange",
          id: `location-change-${location.id}-${entry.id}`,
          locationId: location.id !== location.name ? location.id : null,
          location: location.name,
          start: targetDate,
          end: max([targetDateTo, targetDate]),
        } satisfies LocationChange;

        // if the previous entry has the same start time as the current entry and no location change associated, this location should be considered the same as the previous one
        // and be inserted before the previous entry in the list
        // Goals and todos are where they say, though, even when it's nowhere in particular
        if (
          previousEntry &&
          previousEntryPrincipalDate &&
          !previousEntryIsEnd &&
          previousEntry.__typename !== "LocationChange" &&
          getGoalOrTodoLocationId(previousEntry) === undefined &&
          isEqual(previousEntryPrincipalDate.start, entryPricipalDate.start)
        ) {
          dayJournalEntriesIncludingLocationChanges.splice(
            dayJournalEntriesIncludingLocationChanges.length - 1,
            0,
            locationChangeEntry,
          );
        } else {
          dayJournalEntriesIncludingLocationChanges.push(locationChangeEntry);
        }

        lastLocation = location;
      }
    }

    dayJournalEntriesIncludingLocationChanges.push(entry);
  }

  return { entries: dayJournalEntriesIncludingLocationChanges, lastLocation };
};

type JournalEntryNode = NonNullable<
  UserJournalEntriesQuery["user"]
>["journalEntries"]["nodes"][number];
type Placement = { calName: string; entry: JournalEntry };
type FetchingInterval = { start: Date; end: Date };
type EntryPlacements = {
  placements: Placement[];
  /** Set when the placements depend on the current time */
  now?: Date;
  /** Set when the placements depend on where the fetching interval starts or ends */
  fetchingInterval?: FetchingInterval;
};
type Placements = {
  timeZone: string;
  byEntry: Map<JournalEntry, EntryPlacements>;
};

const isSameInterval = (a: FetchingInterval, b: FetchingInterval) =>
  a.start.getTime() === b.start.getTime() &&
  a.end.getTime() === b.end.getTime();

/** Whether the fetching interval doesn't clamp the days an event is placed on */
const isEventWithinInterval = (
  event: { start: Date; end: Date },
  interval: FetchingInterval,
) =>
  interval.start.getTime() <=
    event.start.getTime() - dayStartHour * 60 * 60 * 1000 &&
  interval.end.getTime() >= event.end.getTime();

/**
 * The earliest and latest time placeJournalEntry can put an entry at, or null
 * when that depends on the current time
 */
const getPlacementBounds = (
  entry: JournalEntryNode,
): [number, number] | null => {
  switch (entry.__typename) {
    case "GoalSet":
    case "GoalTodo":
      return null;
    case "Todo":
      return entry.completed
        ? [entry.completed.getTime(), entry.completed.getTime()]
        : null;
    case "Sleep":
      return [entry.startedAt.getTime(), entry.endedAt.getTime()];
    case "Event":
    case "Trip":
      return [entry.start.getTime(), entry.end.getTime()];
    case "Workout":
      return [
        entry.workedOutAt.getTime(),
        entry.workedOutAt.getTime() + dayStartHour * 60 * 60 * 1000,
      ];
    case "Meal":
      return [entry.datetime.getTime(), entry.datetime.getTime()];
    case "Delivery":
      return [entry.timestamp.getTime(), entry.timestamp.getTime()];
    case "Achievement":
      return [entry.unlockedAt.getTime(), entry.unlockedAt.getTime()];
  }
};

// Enough to cover the day start hour and any time zone offset
const PLACEMENT_MARGIN = 2 * 24 * 60 * 60 * 1000;

/** Whether an entry can be shown on one of the days in the fetching interval */
const canBePlacedIn = (entry: JournalEntryNode, interval: FetchingInterval) => {
  const bounds = getPlacementBounds(entry);
  return (
    !bounds ||
    (bounds[1] >= interval.start.getTime() - PLACEMENT_MARGIN &&
      bounds[0] <= interval.end.getTime() + PLACEMENT_MARGIN)
  );
};

/** The days an entry is shown on, before duplicates across entries are merged */
const placeJournalEntry = (
  entry: JournalEntryNode,
  separatedEnd: WithSeparatedEnd<JournalEntry>,
  {
    now,
    timeZone,
    fetchingInterval,
    dayRangesByName,
  }: {
    now: Date;
    timeZone: string;
    fetchingInterval: FetchingInterval;
    dayRangesByName: Map<string, DayRange>;
  },
): EntryPlacements => {
  const placements: Placement[] = [];
  const addEntryToDate = (placed: JournalEntry, date: Date) => {
    placements.push({
      calName: dateToString(startOfDayButItRespectsDayStartHour(date)),
      entry: placed,
    });
  };

  if (entry.__typename === "GoalSet" || entry.__typename === "GoalTodo") {
    addEntryToDate(entry, max([entry.dueOn, now]));
    return { placements, now };
  } else if (entry.__typename === "Sleep") {
    addEntryToDate(entry, entry.startedAt);

    // Hack for sleep ends as separate entries
    addEntryToDate(separatedEnd, entry.endedAt);
  } else if (entry.__typename === "Event") {
    const eventInterval = {
      start: max(
        [
          subHours(
            max(
              [
                "datetype" in entry && entry.datetype === "date"
                  ? roundToNearestDay(entry.start, { in: inTimeZone(timeZone) })
                  : null,
                "start" in entry ? entry.start : null,
                fetchingInterval.start,
              ].filter(Boolean),
            ),
            dayStartHour,
          ),
          fetchingInterval.start,
        ].filter(Boolean),
      ),
      end: min(
        [
          subHours(
            min(
              [
                "datetype" in entry && entry.datetype === "date"
                  ? roundToNearestDay(entry.end, { in: inTimeZone(timeZone) })
                  : null,
                "end" in entry ? entry.end : null,
                fetchingInterval.end,
              ].filter(Boolean),
            ),
            dayStartHour,
          ),
          fetchingInterval.end,
        ].filter(Boolean),
      ),
    };

    let insertedStart = false;
    for (const date of eachDayOfInterval(eventInterval, {
      in: inTimeZone(timeZone),
    })) {
      const dayStart = addHours(startOfDay(date), dayStartHour);
      const dayEnd = addHours(endOfDay(date), dayStartHour);
      const eventIsAllDay = isEventEntireDay(
        entry,
        // Falls back only if the user's timezone differs from the browser's
        dayRangesByName.get(dateToString(date)) ?? {
          start: dayStart,
          end: endOfDayButItRespectsDayStartHour(dayStart),
        },
      );

      if (entry.datetype === "date") {
        if (
          isBefore(dayEnd, addHours(entry.start, dayStartHour)) ||
          isAfter(dayStart, addHours(entry.end, dayStartHour))
        ) {
          continue;
        }
      }

      if (
        entry.datetype !== "date" &&
        "end" in entry &&
        entry.end &&
        isBefore(entry.end, dayEnd) &&
        !isEqual(entry.start, entry.end) // Don't insert an end for 0 duration events
      ) {
        // Do not insert event start event if the event started on a previous day, but insert an event end event, so that the event appears as ongoing until the end time, but not as starting at the start time

        if (
          !("start" in entry) ||
          !entry.start ||
          !isBefore(entry.start, dayStart)
        ) {
          if (!insertedStart) {
            addEntryToDate(entry, entry.start);
            insertedStart = true;
          }
        }

        addEntryToDate(separatedEnd, entry.end);
      } else if (!insertedStart || entry.datetype === "date" || eventIsAllDay) {
        addEntryToDate(entry, addHours(date, dayStartHour));
        insertedStart = true;
      }
    }

    if (!isEventWithinInterval(entry, fetchingInterval)) {
      return { placements, fetchingInterval };
    }
  } else if (entry.__typename === "Todo") {
    // If not done and no due date, this is a backlog item, we don't show in the diary
    if (!entry.due && !entry.completed) return { placements };

    addEntryToDate(
      entry,
      entry.completed || max([entry.due, now].filter(Boolean)),
    );
    if (!entry.completed) return { placements, now };
  } else if (entry.__typename === "Workout") {
    addEntryToDate(entry, getJournalEntryPrincipalDate(entry).start);
  } else if (entry.__typename === "Trip") {
    addEntryToDate(entry, entry.start);
    // Hack for trip ends as separate entries
    addEntryToDate(separatedEnd, entry.end);
  } else if (entry.__typename === "Meal") {
    addEntryToDate(entry, entry.datetime);
  } else if (entry.__typename === "Delivery") {
    addEntryToDate(entry, entry.timestamp);
  } else if (entry.__typename === "Achievement") {
    addEntryToDate(entry, entry.unlockedAt);
  } else {
    entry satisfies never;
  }

  return { placements };
};

type SeparatedEnds = Map<JournalEntry, WithSeparatedEnd<JournalEntry>>;
type SortedDay = {
  dayRange: DayRange;
  now: Date;
  input: JournalEntry[];
  sorted: JournalEntry[];
};
type LocatedDay = {
  dayRange: DayRange;
  sorted: JournalEntry[];
  previousDayLastEntry: JournalEntry | undefined;
  lastLocationBeforeDay: Location;
  userLocations: GQLocation[];
  located: ReturnType<typeof insertLocationChanges>;
};

export function DiaryAgendaDay({
  selectedDayStart,
  onlyTypes,
}: {
  selectedDayStart?: Date;
  /**
   * The types of entry to show nothing else than, on the days that have any.
   * A diary of other types is another one: this stays the same.
   */
  onlyTypes?: JournalEntryType[];
}) {
  const pollInterval = useVisibilityAwarePollInterval(300000);

  const client = useApolloClient();
  const {
    data: sessionData,
    isPending: sessionPending,
    error: sessionError,
  } = useSession();
  const sessionDataLoading = sessionPending;
  const sessionUser = sessionData?.user;

  const timeZone = sessionData?.user?.timeZone || DEFAULT_TIMEZONE;
  const now = useNow(60 * 1000, timeZone);

  const { after, before } = getDaysAroundToday(now, Boolean(onlyTypes));
  // These stay the days the page was opened with. Changing them while the query
  // is being refetched, as it is when the page becomes visible, makes Apollo
  // ignore the response, and drop cache updates until then.
  const variables = useMemo(
    (): { on?: string; after?: string; before?: string; types?: string[] } =>
      selectedDayStart
        ? { on: dateToString(startOfDay(selectedDayStart)) }
        : {
            ...getDaysAroundToday(now, Boolean(onlyTypes)),
            ...(onlyTypes && { types: onlyTypes }),
          },
    // eslint-disable-next-line react-hooks/exhaustive-deps, @eslint-react/exhaustive-deps -- see above
    [selectedDayStart, onlyTypes],
  );

  const { data: userLocationsData } = useQuery(UserLocationsDocument);

  const {
    data: fetchedData,
    previousData,
    loading,
    error,
    refetch,
  } = useQuery(UserJournalEntriesDocument, {
    variables,
    // What's saved of some types alone is from whenever they were last shown
    fetchPolicy:
      selectedDayStart || onlyTypes ? "cache-and-network" : "cache-first",
    errorPolicy: journalEntriesErrorPolicy,
  });
  // With this error policy, a refetch that fails altogether leaves the query
  // without data, though what it had is still cached
  const data = fetchedData ?? previousData;

  // Every entry's popup is the same page, which then opens without asking the
  // server for it, and so are the workouts'. Those of exercises and locations
  // come from the server, but can show that they're loading until they do, as
  // can the pages linked to from here, instead of nothing happening until then.
  //
  // Once the days have come though, which are asked for anew a moment after the
  // diary opens from what's saved, and then the rest of what's on screen. On a
  // slow connection all of this would be in their way.
  const router = useRouter();
  const [isPastOpening, setIsPastOpening] = useState(false);
  useEffect(() => {
    const timeout = setTimeout(() => setIsPastOpening(true), 2000);
    return () => clearTimeout(timeout);
  }, []);
  const [pageRefreshes, setPageRefreshes] = useState(0);
  // Again whenever the diary is shown again or has loaded anew, as refreshing
  // the page, which saving a workout and every scrape does, throws them away.
  // Those still there aren't asked for again.
  useEffect(() => {
    if (!isPastOpening || loading) return;
    const interval = setInterval(() => {
      const isLoadingAnything = Array.from(
        client.getObservableQueries("active"),
      ).some((query) => query.getCurrentResult().loading);
      if (isLoadingAnything) return;

      clearInterval(interval);
      // The last ones are asked for first
      router.prefetch("/user/goals");
      router.prefetch("/calendar");
      router.prefetch("/lists");
      router.prefetch("/diary/2026-01-01");
      router.prefetch("/diary/only/any");
      router.prefetch("/diary/locations/any");
      router.prefetch("/diary/exercises/1");
      router.prefetch("/diary/2026-01-01/workout/any");
      router.prefetch("/diary/2026-01-01/workout");
      router.prefetch("/diary/entries/Event:any");
    }, 250);
    return () => clearInterval(interval);
  }, [client, router, isPastOpening, loading, pageRefreshes]);

  // The days loaded during this visit. The cached connection also holds the days
  // loaded in earlier visits (it's persisted to localStorage), so its cursors
  // would make us render all of those on open.
  const [loadedRange, setLoadedRange] = useState<{
    after: Cursor;
    before: Cursor;
  }>(() => ({ after: variables.after, before: variables.before }));
  const dataPageInfo = data?.user?.journalEntries?.pageInfo;
  // The loaded range is set as more days are merged, but Apollo hands over the
  // merged entries a moment later, so new days would first render empty. They
  // wait for the data to cover them.
  const startCursor = selectedDayStart
    ? dataPageInfo?.startCursor
    : laterCursor(loadedRange.after, dataPageInfo?.startCursor);
  // The end moves along with today, as a page left open gets no scrolling to
  // load the days that come
  const endCursor = selectedDayStart
    ? dataPageInfo?.endCursor
    : earlierCursor(
        laterCursor(before, loadedRange.before),
        dataPageInfo?.endCursor,
      );

  // Only the days around today are refreshed, as they're the ones that change.
  // Refreshing all the days loaded while scrolling writes all of them to the
  // cache at once, and refetch would also make them the query's variables,
  // which DiaryPoller refetches on every scrape.
  //
  // Once the date has changed, that's done right away, and from where the
  // loaded days end, as the page can have been hidden for days.
  //
  // Changing a repeating event can change any of them though. And the days on
  // screen are refreshed too, when they're ones scrolled to.
  const isMissingDays =
    !selectedDayStart &&
    laterCursor(loadedRange.before, before) !== loadedRange.before;
  const refreshDays = (isEveryDay = false) => {
    const ranges = [
      selectedDayStart
        ? variables
        : isEveryDay
          ? {
              after: loadedRange.after,
              before: laterCursor(loadedRange.before, before),
            }
          : { after: earlierCursor(after, loadedRange.before), before },
    ];
    if (!selectedDayStart && !isEveryDay) {
      const daysOnScreen = Array.from(
        document.querySelectorAll<HTMLElement>("[data-day]"),
      )
        .filter((day) => {
          const rect = day.getBoundingClientRect();
          return (
            rect.right > 0 &&
            rect.bottom > 0 &&
            rect.left < window.innerWidth &&
            rect.top < window.innerHeight
          );
        })
        .map((day) => stringToDate(day.dataset.day!));
      if (daysOnScreen.length) {
        const onScreen = {
          after: dateToString(min(daysOnScreen)),
          before: dateToString(
            endOfDayButItRespectsDayStartHour(addDays(max(daysOnScreen), 1)),
          ),
        };
        // As one with the days around today, if they're next to each other
        if (
          stringToDate(onScreen.after) > stringToDate(before) ||
          stringToDate(onScreen.before) < stringToDate(after)
        ) {
          ranges.push(onScreen);
        } else {
          ranges[0] = {
            after: earlierCursor(ranges[0]!.after, onScreen.after),
            before: laterCursor(before, onScreen.before),
          };
        }
      }
    }
    Promise.all(
      ranges.map((range) =>
        client.query({
          query: UserJournalEntriesDocument,
          variables: { ...range, ...(onlyTypes && { types: onlyTypes }) },
          fetchPolicy: "network-only",
          errorPolicy: journalEntriesErrorPolicy,
        }),
      ),
    )
      .then(() => {
        setLoadedRange((loadedRange) => ({
          ...loadedRange,
          before: laterCursor(loadedRange.before, before),
        }));
      })
      .catch(() => {});
  };
  // Next keeps the diary around, hidden, while another page is open, and its
  // DiaryPoller doesn't hear of the changes made there, such as the workout
  // logged from a goal set, so the days are refreshed when it's shown again
  const refreshShownDays = useEffectEvent(refreshDays);
  const hasBeenShownRef = useRef(false);
  useEffect(() => {
    if (hasBeenShownRef.current) refreshShownDays();
    hasBeenShownRef.current = true;
  }, []);
  useEffect(() => {
    const onRefresh = (e: Event) =>
      refreshShownDays(e instanceof CustomEvent && e.detail === "all");
    window.addEventListener(REFRESH_DIARY_EVENT, onRefresh);
    return () => window.removeEventListener(REFRESH_DIARY_EVENT, onRefresh);
  }, []);
  useInterval(
    () => {
      refreshDays();
      void noop();
    },
    pollInterval,
    isMissingDays,
  );

  // A day looked at on its own begins with its own place
  const daysPlacedBefore = selectedDayStart ? 0 : DAYS_PLACED_BEFORE;
  const fetchingInterval = useMemo(
    () => ({
      start: subDays(
        startCursor
          ? stringToDate(startCursor)
          : selectedDayStart
            ? startOfDay(selectedDayStart)
            : startOfDay(subDays(now, INITIAL_DAYS_BEFORE)),
        daysPlacedBefore,
      ),
      end: endCursor
        ? stringToDate(endCursor)
        : selectedDayStart
          ? endOfDayButItRespectsDayStartHour(selectedDayStart)
          : endOfDayButItRespectsDayStartHour(addDays(now, INITIAL_DAYS_AFTER)),
    }),
    [selectedDayStart, startCursor, endCursor, now, daysPlacedBefore],
  );

  const daysOfInterval = useMemo(
    () =>
      eachDayOfInterval(fetchingInterval).filter(
        (date) => date <= fetchingInterval.end,
      ),
    [fetchingInterval],
  );

  // Loading more days only changes the days at the edges, so each grouping step
  // below hands back its previous result for a day while that day's inputs are the
  // same objects. Unchanged days then get identical props, and their
  // DiaryAgendaDayDay (a memo component) skips rendering. A day's range
  // only depends on its date, so a day keeps its range object.
  const dayRanges = useMemoWithPrevious(
    (previousDayRanges: DayRange[] | undefined) => {
      const previousDayRangesByName = new Map(
        previousDayRanges?.map((dayRange) => [dayRange.name, dayRange]),
      );
      return daysOfInterval
        .filter((date) => addHours(date, dayStartHour) <= fetchingInterval.end)
        .map((dayDate) => {
          const name = dateToString(dayDate);
          const previousDayRange = previousDayRangesByName.get(name);
          if (previousDayRange) return previousDayRange;

          const start = addHours(startOfDay(dayDate), dayStartHour);
          return { name, start, end: endOfDayButItRespectsDayStartHour(start) };
        });
    },
    [daysOfInterval, fetchingInterval.end],
  );
  const dayRangesByName = useMemo(
    () => new Map(dayRanges.map((dayRange) => [dayRange.name, dayRange])),
    [dayRanges],
  );

  const userLocations = userLocationsData?.user?.locations || emptyArray;
  const journalEntryNodes = data?.user?.journalEntries.nodes;
  // An entry that's made is added to every range of entries there is, also to
  // those of other types than its own
  const userJournalEntries = useMemo(
    () =>
      (onlyTypes
        ? journalEntryNodes?.filter((entry) =>
            onlyTypes.includes(entry.__typename),
          )
        : journalEntryNodes) || emptyArray,
    [journalEntryNodes, onlyTypes],
  );

  const nowDivider = useMemo(
    () =>
      ({
        __typename: "NowDivider",
        id: "now-divider",
        start: now,
        end: now,
      }) satisfies JournalEntry,
    [now],
  );
  // Separated ends are copies of their entry, made once per entry
  const separatedEnds = useMemoWithPrevious(
    (previousSeparatedEnds: SeparatedEnds | undefined) => {
      const separatedEnds: SeparatedEnds = new Map();
      for (const entry of userJournalEntries) {
        const separatedEnd: WithSeparatedEnd<JournalEntry> =
          previousSeparatedEnds?.get(entry) ?? {
            ...entry,
            _is_separated_end: true,
          };
        separatedEnds.set(entry, separatedEnd);
      }
      return separatedEnds;
    },
    [userJournalEntries],
  );

  // An entry's days are reused while the entry is the same object, unless they
  // depend on the time, or on the fetching interval cutting an event off
  const placements = useMemoWithPrevious(
    (previousPlacements: Placements | undefined): Placements => {
      const byEntry = new Map<JournalEntry, EntryPlacements>();
      for (const entry of userJournalEntries) {
        // The cache can hold entries from far outside the loaded days, like the
        // ones loaded in earlier visits, which there's no need to place
        if (!canBePlacedIn(entry, fetchingInterval)) continue;

        const previous =
          previousPlacements?.timeZone === timeZone
            ? previousPlacements.byEntry.get(entry)
            : undefined;
        const isPreviousValid =
          previous &&
          (!previous.now || previous.now === now) &&
          (previous.fetchingInterval
            ? isSameInterval(previous.fetchingInterval, fetchingInterval)
            : entry.__typename !== "Event" ||
              isEventWithinInterval(entry, fetchingInterval));
        byEntry.set(
          entry,
          isPreviousValid
            ? previous
            : placeJournalEntry(entry, separatedEnds.get(entry)!, {
                now,
                timeZone,
                fetchingInterval,
                dayRangesByName,
              }),
        );
      }
      return { timeZone, byEntry };
    },
    [
      userJournalEntries,
      separatedEnds,
      now,
      timeZone,
      fetchingInterval,
      dayRangesByName,
    ],
  );

  // Merging is order dependent, so it goes over every entry, but only looks up
  // the days each entry was placed on
  const journalEntriesByDate2 = useMemo(() => {
    const journalEntriesByDate: Record<string, JournalEntry[]> = {
      [dateToString(startOfDayButItRespectsDayStartHour(now))]: [nowDivider],
    };
    const placedIds = new Set<string>();
    for (const entry of userJournalEntries) {
      // A todo is only shown once
      if (entry.__typename === "Todo" && placedIds.has(entry.id)) continue;

      const entryPlacements = placements.byEntry.get(entry)?.placements;
      if (!entryPlacements) continue;
      for (const placement of entryPlacements) {
        const dayEntries = (journalEntriesByDate[placement.calName] ??= []);
        if (
          dayEntries.some((e) => isVisuallyIdenticalEvent(e, placement.entry))
        ) {
          // TODO: Find a better way of merging events that are duplicated between calendars, for now we just skip them if they are visually identical
          continue;
        }
        dayEntries.push(placement.entry);
        placedIds.add(placement.entry.id);
      }
    }

    return journalEntriesByDate;
  }, [userJournalEntries, placements, now, nowDivider]);

  const sortedDays = useMemoWithPrevious(
    (previousSortedDays: SortedDay[] | undefined) => {
      const previousByName = new Map(
        previousSortedDays?.map((day) => [day.dayRange.name, day]),
      );
      return dayRanges.map((dayRange): SortedDay => {
        const input = journalEntriesByDate2[dayRange.name] || emptyArray;
        const previous = previousByName.get(dayRange.name);
        // `now` is an input because the sorting filters depend on the current time
        const sorted =
          previous && previous.now === now && isSameList(previous.input, input)
            ? previous.sorted
            : sortDayJournalEntries(input, now, dayRange, Boolean(onlyTypes));
        return { dayRange, now, input, sorted };
      });
    },
    [dayRanges, journalEntriesByDate2, now, onlyTypes],
  );

  const locatedDays = useMemoWithPrevious(
    (previousLocatedDays: LocatedDay[] | undefined) => {
      const previousByName = new Map(
        previousLocatedDays?.map((day) => [day.dayRange.name, day]),
      );
      const days: LocatedDay[] = [];
      // The location at the end of each day carries over to the next
      let lastLocation: Location = null;
      for (const [dayIndex, { dayRange, sorted }] of sortedDays.entries()) {
        const previousDayLastEntry = sortedDays[dayIndex - 1]?.sorted.at(-1);
        const previous = previousByName.get(dayRange.name);
        const located: LocatedDay["located"] =
          previous &&
          previous.sorted === sorted &&
          previous.previousDayLastEntry === previousDayLastEntry &&
          previous.lastLocationBeforeDay?.name === lastLocation?.name &&
          previous.userLocations === userLocations
            ? previous.located
            : insertLocationChanges(
                dayRange,
                sorted,
                previousDayLastEntry,
                lastLocation,
                userLocations,
              );
        days.push({
          dayRange,
          sorted,
          previousDayLastEntry,
          lastLocationBeforeDay: lastLocation,
          userLocations,
          located,
        });
        lastLocation = located.lastLocation;
      }
      return days;
    },
    [sortedDays, userLocations],
  );

  const daysJournalEntriesIncludingLocationChanges2 = useMemo(
    () =>
      locatedDays
        .slice(daysPlacedBefore)
        // Of some types alone, only the days that have any, and today
        .filter((day) => !onlyTypes || day.located.entries.length)
        .map((day) => [day.dayRange, day.located.entries] as const),
    [locatedDays, daysPlacedBefore, onlyTypes],
  );

  const lastInteractedWithPageRef = useRef<Date | null>(null);
  useEffect(() => {
    const handleInteraction = () => {
      lastInteractedWithPageRef.current = new Date();
    };
    window.addEventListener("mousedown", handleInteraction);
    window.addEventListener("keydown", handleInteraction);
    return () => {
      window.removeEventListener("mousedown", handleInteraction);
      window.removeEventListener("keydown", handleInteraction);
    };
  }, []);

  const scrollToNow = useCallback(() => {
    if (typeof document === "undefined") return;
    const nowDivider = document.querySelector<HTMLElement>(".now-divider");
    const el = nowDivider?.closest<HTMLElement>(
      ".diary-agenda-day-entry",
    )?.parentElement;
    if (!el) return;

    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;
    const elVerticalCenter = el.offsetTop + el.offsetHeight / 2;
    const elHorizontalCenter = el.offsetLeft + el.offsetWidth / 2;
    nowDivider.scrollIntoView();
    // Today in the middle, or as near to it as keeps NOW within the middle
    // half of the screen when today is taller than that
    const nowRect = nowDivider.getBoundingClientRect();
    const nowCenter = window.scrollY + nowRect.top + nowRect.height / 2;
    window.scrollTo(
      elHorizontalCenter - viewportWidth / 2 + el.offsetWidth / 2,
      Math.min(
        Math.max(
          elVerticalCenter - viewportHeight / 2,
          nowCenter - viewportHeight * 0.75,
        ),
        nowCenter - viewportHeight * 0.25,
      ),
    );
  }, []);

  const isSSR = useIsSSR();
  const isIdle = useIdle();
  const openedAtRef = useRef<[number, number]>(null);
  useEffect(() => {
    if (isSSR) return;
    scrollToNow();
    openedAtRef.current = [window.scrollX, window.scrollY];
  }, [isSSR, scrollToNow]);
  // Of some types alone, the days it opens with are the ones saved from when
  // they were last shown, if any, and those that then come go in front of
  // today. Only those: the days are asked for anew whenever anything changes.
  // And only if it's still where it opened, not scrolled away from already.
  const hasOpenedRef = useRef(false);
  useIsomorphicLayoutEffect(() => {
    if (!onlyTypes || loading || hasOpenedRef.current) return;
    hasOpenedRef.current = true;
    const openedAt = openedAtRef.current;
    if (
      !openedAt ||
      (window.scrollX === openedAt[0] && window.scrollY === openedAt[1])
    ) {
      scrollToNow();
    }
  }, [onlyTypes, loading, scrollToNow]);

  useInterval(() => {
    // Not from under a popup that's being read
    if (isIdle && !document.querySelector("dialog[open]")) scrollToNow();
  }, 5000);

  // Where the day in view was before earlier days were added in front of it,
  // so it can be put back there. Browsers do this themselves when scrolling
  // vertically, except at the very top, but never when scrolling horizontally.
  const scrollAnchorRef = useRef<ReturnType<typeof getScrollAnchor>>(null);
  // Scrolling it back counts as moving whatever is being dragged, which would be
  // dropped days away, so earlier days aren't added until it has been
  const isDraggingRef = useRef(false);
  useDndMonitor({
    onDragStart: () => {
      isDraggingRef.current = true;
    },
    onDragEnd: () => {
      isDraggingRef.current = false;
    },
    onDragCancel: () => {
      isDraggingRef.current = false;
    },
  });
  const getScrollAnchor = () => {
    const dayInView =
      document
        .elementFromPoint(window.innerWidth / 2, window.innerHeight / 2)
        ?.closest<HTMLElement>("[data-day]") ??
      Array.from(document.querySelectorAll<HTMLElement>("[data-day]")).find(
        (day) => {
          const rect = day.getBoundingClientRect();
          return (
            rect.right > 0 &&
            rect.bottom > 0 &&
            rect.left < window.innerWidth &&
            rect.top < window.innerHeight
          );
        },
      );
    const date = dayInView?.dataset.day;
    if (!dayInView || !date) return null;
    const { left, top } = dayInView.getBoundingClientRect();
    return { date, left, top };
  };
  const scrollToAnchor = (anchor: ReturnType<typeof getScrollAnchor>) => {
    if (!anchor) return;
    const rect = document
      .querySelector(`[data-day="${anchor.date}"]`)
      ?.getBoundingClientRect();
    // Whatever shift the browser hasn't already made up for
    if (rect) window.scrollBy(rect.left - anchor.left, rect.top - anchor.top);
  };
  const firstDate = daysJournalEntriesIncludingLocationChanges2[0]
    ? dateToString(daysJournalEntriesIncludingLocationChanges2[0][0].start)
    : undefined;
  // Also when the days it was for have come without any that's shown, as of
  // some types alone, or it would be put back there whenever the first day
  // next changes
  useIsomorphicLayoutEffect(() => {
    scrollToAnchor(scrollAnchorRef.current);
    scrollAnchorRef.current = null;
  }, [firstDate, startCursor]);

  // Closing an entry opened on top goes back, where the browser scrolls to the
  // offset it was opened at, which is other days once earlier ones were added
  const keepDayInView = useEffectEvent(() => {
    const { pathname } = window.location;
    if (pathname !== "/diary" && !pathname.startsWith("/diary/only/")) return;
    const anchor = getScrollAnchor();
    requestAnimationFrame(() => scrollToAnchor(anchor));
  });
  useEffect(() => {
    const onPopState = () => keepDayInView();
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // What's in the middle of the screen as it's scrolled, to be put back there
  // when the screen changes size, like turning it, which lays the days out the
  // other way, instead of wherever the same scroll offsets land. Put back as
  // soon as it's resized, before reaching an end loads more days.
  useEffect(() => {
    let anchor: { element: Element; date?: string } | null = null;
    let frame = 0;
    // Putting it back scrolls too, but it's still what was in the middle, and
    // a day side by side might not reach the middle to be found there again
    let isRestoring = false;
    const capture = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (isRestoring) return;
        const x = window.innerWidth / 2;
        const y = window.innerHeight / 2;
        // The day nearest the middle, as a day side by side with the others
        // can end above it, and the point in it nearest the middle
        let nearest: { day: HTMLElement; distance: number } | null = null;
        for (const day of document.querySelectorAll<HTMLElement>(
          "[data-day]",
        )) {
          const rect = day.getBoundingClientRect();
          const distance = Math.hypot(
            Math.max(rect.left - x, 0, x - rect.right),
            Math.max(rect.top - y, 0, y - rect.bottom),
          );
          if (!nearest || distance < nearest.distance) {
            nearest = { day, distance };
          }
        }
        if (!nearest) return;
        const rect = nearest.day.getBoundingClientRect();
        const element = document.elementFromPoint(
          Math.min(Math.max(x, rect.left + 1), rect.right - 1),
          Math.min(Math.max(y, rect.top + 1), rect.bottom - 1),
        );
        anchor = {
          element:
            element && nearest.day.contains(element) ? element : nearest.day,
          date: nearest.day.dataset.day,
        };
      });
    };
    // Only a change of width lays the days out differently: the address bar
    // and keyboard on a phone change the height, and nothing moves for them
    let width = window.innerWidth;
    const restore = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      cancelAnimationFrame(frame);
      isRestoring = true;
      // After the scrolling it does has been heard of
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          isRestoring = false;
        }),
      );
      const element = anchor?.element.isConnected
        ? anchor.element
        : anchor?.date && document.querySelector(`[data-day="${anchor.date}"]`);
      // Not scrolled yet, so still where it opened
      if (!element) {
        scrollToNow();
        return;
      }
      element.scrollIntoView({
        block: "center",
        inline: "center",
        behavior: "instant",
      });
    };
    // Also the days' own scrolling, when they're side by side
    window.addEventListener("scroll", capture, {
      capture: true,
      passive: true,
    });
    window.addEventListener("resize", restore);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", capture, { capture: true });
      window.removeEventListener("resize", restore);
    };
  }, [scrollToNow]);

  /**
   * Loads one more page of days, which the cache merges into the ones it has.
   *
   * Not with fetchMore: an ObservableQuery skips delivering cache updates while
   * it has a fetchMore in flight, and forgets them, so with the two ends
   * loading at once new days often weren't delivered until loading stopped.
   */
  const loadDays = async (
    end: "earlier" | "later",
    range: { after: string; before: string },
    signal: AbortSignal,
    beforeAdding?: () => Promise<void>,
  ) => {
    const pageQuery = {
      query: UserJournalEntriesDocument,
      variables: {
        ...range,
        ...(onlyTypes && { types: onlyTypes }),
        // The already-loaded range covers anything spanning this one
        includeSpanning: false,
      },
    };
    const { data: page } = await client.query({
      ...pageQuery,
      fetchPolicy: "no-cache",
      errorPolicy: journalEntriesErrorPolicy,
    });
    // Like when the session has expired, for the loader to wait before trying
    // again instead of finding the end still near and asking right away
    if (!page?.user?.journalEntries) throw new Error("No days loaded");

    await beforeAdding?.();
    if (signal.aborted) return;
    setLoadedRange((loadedRange) => ({
      after: earlierCursor(loadedRange.after, range.after),
      before: laterCursor(loadedRange.before, range.before),
    }));
    // Written as the days it's of, so entries that are gone from them are dropped
    client.cache.writeQuery({ ...pageQuery, data: page });

    if (!onlyTypes) return;
    const { nodes, pageInfo } = page.user.journalEntries;
    const days = pageDaysRef.current[end];
    if (
      !(end === "earlier" ? pageInfo.hasPreviousPage : pageInfo.hasNextPage) ||
      (!nodes.length && days >= LAST_FILTERED_DAYS)
    ) {
      setEndsReached((endsReached) => ({ ...endsReached, [end]: true }));
    }
    pageDaysRef.current[end] = nodes.length
      ? FILTERED_DAYS
      : end === "later"
        ? LAST_FILTERED_DAYS
        : days * 2;
  };

  // Of some types alone, a page that has nothing adds no day, so its end stays
  // near, and the next is asked for at once. Going back, each is then of twice
  // as many days, to get past a year without any in a few, until five years
  // have had nothing. What's to come is little once a month has nothing, so the
  // next is of all the days that are asked about, and the last if it has
  // nothing either. Both end where the server knows of nothing further.
  const pageDaysRef = useRef({ earlier: FILTERED_DAYS, later: FILTERED_DAYS });
  const [endsReached, setEndsReached] = useState({
    earlier: false,
    later: false,
  });

  // Pages continue from the range already asked for, once the data covers it. It
  // doesn't while a mutation's optimistic response has the entries from before,
  // and the end would stay near however many were loaded.
  const loadEarlierDays = (signal: AbortSignal) => {
    if (loading || startCursor !== loadedRange.after) return null;
    if (!daysJournalEntriesIncludingLocationChanges2[0]) return null;

    const before = loadedRange.after || dateToString(new Date());
    return loadDays(
      "earlier",
      {
        after: dateToString(
          startOfDay(
            subDays(
              stringToDate(before),
              onlyTypes ? pageDaysRef.current.earlier : 4,
            ),
          ),
        ),
        before,
      },
      signal,
      async () => {
        while (isDraggingRef.current) {
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        scrollAnchorRef.current = getScrollAnchor();
      },
    );
  };
  const loadLaterDays = (signal: AbortSignal) => {
    if (
      loading ||
      earlierCursor(loadedRange.before, dataPageInfo?.endCursor) !==
        loadedRange.before
    ) {
      return null;
    }
    if (!daysJournalEntriesIncludingLocationChanges2.slice(-1)[0]) return null;

    const after = loadedRange.before || dateToString(new Date());
    return loadDays(
      "later",
      {
        after,
        before: dateToString(
          endOfDayButItRespectsDayStartHour(
            addDays(
              stringToDate(after),
              onlyTypes ? pageDaysRef.current.later : 4,
            ),
          ),
        ),
      },
      signal,
    );
  };
  // Only on the current day view, not when looking at a specific day
  const isLoadingMoreEnabled = !selectedDayStart && !isSSR;
  // Of some types alone, the days it opens with can be few, or none but today,
  // with nothing to scroll to: the rest are loaded until the screen is full
  const earlierDaysEdgeRef = useEdgeLoader(loadEarlierDays, {
    enabled: isLoadingMoreEnabled && !endsReached.earlier,
    waitsForInput: !onlyTypes,
  });
  const laterDaysEdgeRef = useEdgeLoader(loadLaterDays, {
    enabled: isLoadingMoreEnabled && !endsReached.later,
    waitsForInput: !onlyTypes,
  });

  const isPointerFine = useMediaQuery("(pointer: fine)");
  const isXL = useMediaQuery("(min-width: 64rem)");

  useEffect(() => {
    if (typeof document === "undefined") return;
    const element = document.scrollingElement || document.documentElement;
    if (!(element instanceof HTMLElement)) return;
    if (selectedDayStart) return;

    const transformScroll = (event: Event) => {
      // Also icons, which aren't HTMLElements
      const target = event.target instanceof Element ? event.target : null;
      const closestDayEntry = target?.closest(".diary-agenda-day-entry");
      if (
        target?.closest("dialog") ||
        !isPointerFine ||
        !isXL ||
        !(event instanceof WheelEvent) ||
        !event.deltaY ||
        // A swipe more sideways than up or down is the browser's to do, along
        // the days or along what goes sideways in one. What little it has of
        // up or down isn't the wheel.
        Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
        !(event.currentTarget instanceof HTMLElement) ||
        (closestDayEntry &&
          !(event.deltaY > 0
            ? closestDayEntry.scrollTop + closestDayEntry.clientHeight >=
              closestDayEntry.scrollHeight
            : closestDayEntry.scrollTop <= 0))
      ) {
        return;
      }

      // Firefox reports mouse wheels in lines rather than pixels
      event.currentTarget.scrollLeft +=
        event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? event.deltaY * 40
          : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? event.deltaY * event.currentTarget.clientWidth
            : event.deltaY;
    };

    element.addEventListener("wheel", transformScroll);
    if (isPointerFine && isXL) {
      element.style.overflowY = "hidden";
      element.style.overflowX = "scroll";
    }
    return () => {
      element.removeEventListener("wheel", transformScroll);
      if (isPointerFine && isXL) {
        element.style.overflowY = "";
        element.style.overflowX = "";
      }
    };
  }, [isPointerFine, isXL, selectedDayStart]);

  return (
    <NowContext value={now}>
      {/* Darkens the backdrop behind the days, as a dark halo around each day
          did. A halo that wide is redrawn for each day that scrolls into view,
          while this is drawn once. Side by side the days run along the top.
          It goes just above the backdrop, which comes later in the page. */}
      <div className="pointer-events-none fixed inset-0 -z-9 bg-black/3 lg:bg-transparent lg:bg-linear-to-b lg:from-black/6 lg:via-black/4.5 lg:via-55% lg:to-transparent lg:to-85%" />
      {/* Not when that can't be told, as it's only checked again an hour later */}
      {!sessionUser && !sessionDataLoading && !sessionError ? (
        <div
          className={
            "fixed inset-0 z-10 flex items-center justify-center p-4 backdrop-blur-sm"
          }
        >
          <FieldSetY
            legend={null}
            className="flex max-w-2xl flex-col items-center justify-center border-black/50 bg-black/50 px-[3.2vw] py-[1.6vw] text-center text-white"
          >
            <span className={"text-4xl"}>
              Please{" "}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a
                href="/api/auth/signin"
                className={
                  "text-yellow-300 underline underline-offset-4 hover:text-yellow-400"
                }
              >
                log in
              </a>{" "}
              to use io&apos;s journal
            </span>
            <hr className="my-4 w-9/10 border-t-2 border-gray-900/20" />
            <header className="mb-2 text-lg font-bold text-white">
              What is this⁉
            </header>
            <p className="font-medium text-gray-100">
              This is a diary that automatically fills itself with calendar
              events, todos, workouts, sleeps and more from the services that i
              already use.
            </p>
            <p className="mt-2 text-gray-100">
              I use it to get an overview of my day, reflect on how I spend my
              time, and plan my days by dragging and dropping the entries as
              well as setting up workout schedules that automatically populate
              the diary with my workouts based on set progressions and
              frequencies that I define.
            </p>

            <a
              href="https://github.com/klarstrup/io"
              target="_blank"
              rel="noopener noreferrer"
              className={
                "mt-4 block text-yellow-300 underline underline-offset-4 hover:text-yellow-400"
              }
            >
              Learn more and read the source code on GitHub
            </a>
          </FieldSetY>
        </div>
      ) : null}
      {(sessionUser || sessionError) && error && !data && !loading ? (
        // Until it's tried again or refreshed, as it is regularly
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
          <div className="pointer-events-auto rounded-xl bg-white p-4 shadow-lg shadow-black/50">
            <CouldntLoad onRetry={refetch} />
          </div>
        </div>
      ) : null}
      <div
        className={
          "flex flex-col items-stretch justify-center lg:flex-1 lg:flex-row lg:self-start lg:justify-self-center" +
          // A day by itself is as wide as its popup, whose Close is right below
          (selectedDayStart ? "" : " px-2 lg:gap-5 lg:px-0 lg:py-2")
        }
      >
        <div ref={earlierDaysEdgeRef} />
        <TodoSortableContext
          items={daysJournalEntriesIncludingLocationChanges2
            .flatMap(([_, dayJournalEntries]) => dayJournalEntries)
            .map(
              (journalEntry) =>
                (isSeparatedEnd(journalEntry) ? "end-of-" : "") +
                (journalEntry.__typename !== "LocationChange" &&
                journalEntry.__typename !== "NowDivider"
                  ? client.cache.identify(journalEntry)!
                  : journalEntry.id),
            )
            // An entry only follows the pointer over what's among these
            .concat(BACKLOG_ID)}
        >
          {daysJournalEntriesIncludingLocationChanges2.map(
            ([dayRange, dayJournalEntries]) => (
              <DiaryAgendaDayDay
                key={dateToString(dayRange.start)}
                now={now}
                date={dateToString(dayRange.start)}
                dayRange={dayRange}
                userTimeZone={timeZone}
                dayLocations={userLocations}
                dayJournalEntries={dayJournalEntries}
                isSelectedDay={Boolean(selectedDayStart)}
                isLoading={!data}
                onlyTypes={onlyTypes}
              />
            ),
          )}
        </TodoSortableContext>
        <div ref={laterDaysEdgeRef} />
        {sessionData?.user ? (
          <DiaryPoller
            userId={sessionData.user.id}
            onDataChanged={() => {
              refreshDays();
              setPageRefreshes((pageRefreshes) => pageRefreshes + 1);
            }}
          />
        ) : null}
      </div>
    </NowContext>
  );
}
