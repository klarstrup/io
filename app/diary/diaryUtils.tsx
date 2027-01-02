import {
  addDays,
  addMinutes,
  type Interval,
  isEqual,
  isWithinInterval,
  max,
  min,
  startOfDay,
  subDays,
  subMilliseconds,
} from "date-fns";
import { isGoalSleep } from "../../models/goalSleep";
import {
  findLocationAtAddress,
  isOnlineMeetingLocation,
} from "../../models/location";
import type {
  GQAchievement,
  GQDelivery,
  GQGoalTodo,
  GQDuration,
  GQEvent,
  GQJournalEntryUnion,
  GQLocation,
  GQMeal,
  GQGoalSet,
  GQSleep,
  GQTodo,
  GQTrip,
  GQWorkout,
  GQWorkoutExercise,
  GQWorkoutSet,
} from "../../graphql.generated/graphql";
import {
  getDueOn,
  type WorkoutData,
  type WorkoutExercise,
  type WorkoutExerciseSet,
} from "../../models/workout";
import {
  dateToString,
  endOfDayButItRespectsDayStartHour,
  isUTCMidnight,
  omitUndefined,
  startOfDayButItRespectsDayStartHour,
} from "../../utils";

export type SeparatedEnd = { _is_separated_end: true };
export type WithSeparatedEnd<T> = T & SeparatedEnd;
export type WithOrWithoutSeparatedEnd<T> = T | WithSeparatedEnd<T>;

export interface NowDividerEntry {
  __typename: "NowDivider";
  id: "now-divider";
  start: Date;
  end: Date;
}

export type JournalEntry =
  | WithOrWithoutSeparatedEnd<GQEvent>
  | GQTodo
  | GQGoalSet
  | GQGoalTodo
  | GQWorkout
  | WithOrWithoutSeparatedEnd<GQSleep>
  | GQMeal
  | WithOrWithoutSeparatedEnd<GQTrip>
  | GQAchievement
  | GQDelivery
  // These are synthetic entries that don't correspond to models but are used for rendering purposes
  | LocationChange
  | NowDividerEntry;

/**
 * Dispatched on window when the user asks for the diary to be refreshed, for
 * the days around today, which refetching its query doesn't do once it's been
 * open since before them. As a CustomEvent with "all" as its detail, for every
 * day that's been loaded.
 */
export const REFRESH_DIARY_EVENT = "io:refresh-diary";
/** With the place in the diary's filters of the one to show alone, from 1, or 0 for all */
export const PICK_DIARY_FILTER_EVENT = "io:pick-diary-filter";

// Days around today to show on open. More load as soon as the user scrolls, and
// rendering fewer days at first gets the diary on screen sooner on slow phones.
export const INITIAL_DAYS_BEFORE = 1;
export const INITIAL_DAYS_AFTER = 2;
// Days on each side of today when only some types of entry are shown, and more
// at a time from there, as most days then have nothing and are left out
export const FILTERED_DAYS = 30;

/** The days the diary opens with */
export const getDaysAroundToday = (now: Date, isFiltered: boolean) => ({
  after: dateToString(
    startOfDay(subDays(now, isFiltered ? FILTERED_DAYS : INITIAL_DAYS_BEFORE)),
  ),
  before: dateToString(
    endOfDayButItRespectsDayStartHour(
      addDays(now, isFiltered ? FILTERED_DAYS : INITIAL_DAYS_AFTER),
    ),
  ),
});

export type JournalEntryType = Exclude<
  JournalEntry["__typename"],
  "NowDivider" | "LocationChange"
>;

export const journalEntryTypes = [
  "Todo",
  "Event",
  "Workout",
  "Sleep",
  "GoalSet",
  "GoalTodo",
  "Trip",
  "Meal",
  "Delivery",
  "Achievement",
] satisfies JournalEntryType[];

type MissingJournalEntryType = Exclude<
  GQJournalEntryUnion["__typename"],
  (typeof journalEntryTypes)[number]
>;
// A type error here names an entry type of the schema that is missing from
// journalEntryTypes, which the Apollo cache's possibleTypes come from
true satisfies [MissingJournalEntryType] extends [never]
  ? true
  : MissingJournalEntryType;

export const isValidJournalEntryType = (
  type: string,
): type is JournalEntryType =>
  journalEntryTypes.includes(type as JournalEntryType);

export const isEntryThatCanHaveSeparatedEnd = (
  entry: JournalEntry,
): entry is WithOrWithoutSeparatedEnd<GQEvent | GQTrip | GQSleep> =>
  entry.__typename === "Event" ||
  entry.__typename === "Trip" ||
  entry.__typename === "Sleep";

export const isSeparatedEnd = <T extends JournalEntry>(
  entry: T,
): entry is WithSeparatedEnd<T> =>
  "_is_separated_end" in entry && entry._is_separated_end;
export const omitSeparatedEnd = <
  T extends JournalEntry | (JournalEntry & SeparatedEnd),
>(
  entry: T,
): T => {
  const { _is_separated_end, ...rest } = entry as T & SeparatedEnd;
  return rest as T;
};

/**
 * Workouts logged before this have no time, and are stored as midnight UTC of
 * their day. In later ones that's a real time, such as 01:00 in Copenhagen.
 */
const workoutsHaveTimesSince = new Date("2026-02-18");

/**
 * When a timeless workout was, going by when it was logged if that was the same
 * day, and otherwise at the start of the day
 */
const getTimelessWorkoutDate = (workout: WorkoutData | GQWorkout): Date => {
  // Midnight UTC can be another day locally, so this is noon on that date instead
  const noon = new Date(
    workout.workedOutAt.getUTCFullYear(),
    workout.workedOutAt.getUTCMonth(),
    workout.workedOutAt.getUTCDate(),
    12,
  );
  const dayInterval = {
    start: startOfDayButItRespectsDayStartHour(noon),
    end: endOfDayButItRespectsDayStartHour(noon),
  };

  return max([
    dayInterval.start,
    ...[
      workout.createdAt,
      ...workout.exercises.flatMap((e: GQWorkoutExercise | WorkoutExercise) =>
        e.sets.flatMap((s: GQWorkoutSet | WorkoutExerciseSet) => [
          s.createdAt,
          s.updatedAt,
        ]),
      ),
    ]
      .filter(Boolean)
      .filter((date) => isWithinInterval(date, dayInterval)),
  ]);
};

// Fake client-only type for location changes, which are not stored in the database but are generated on the fly when rendering the diary agenda
export interface LocationChange {
  __typename: "LocationChange";
  id: string;
  location: string;
  locationId: string | null;
  /** Represents halfway between the precending and following entries */
  start: Date;
  /** Represents immediately before the entry this is location change for */
  end: Date;
}

export function hasStartDate<T extends JournalEntry>(
  entry: T,
): entry is T & { start: Date } {
  return "start" in entry && entry.start instanceof Date;
}
export function hasEndDate<T extends JournalEntry>(
  entry: T,
): entry is T & { end: Date } {
  return "end" in entry && entry.end instanceof Date;
}

export const isEqualInterval = (
  intervalA: Interval<Date, Date>,
  intervalB: Interval<Date, Date>,
): boolean =>
  isEqual(intervalA.start, intervalB.start) &&
  isEqual(intervalA.end, intervalB.end);

export const doEntriesOverlapExactly = (
  entryA: JournalEntry,
  entryB: JournalEntry,
): boolean =>
  isEqualInterval(
    getJournalEntryPrincipalDate(entryA),
    getJournalEntryPrincipalDate(entryB),
  );

export const getJournalEntryPrincipalDate = (
  entry: JournalEntry,
  /** The same for entries that are compared, as what's due by then is at once */
  now = new Date(),
): Interval<Date, Date> => {
  const slightlyIntoTheFuture = addMinutes(now, 5);
  if (isSeparatedEnd(entry)) {
    const principalDate = getJournalEntryPrincipalDate(
      omitSeparatedEnd(entry),
      now,
    );

    return { start: principalDate.end, end: principalDate.end };
  }
  if (entry.__typename === "Todo") {
    if (entry.completed) {
      // What's done is before NOW, which ticks up to a minute behind what's
      // just been ticked off
      const done = min([entry.completed, subMilliseconds(now, 1)]);
      return { start: done, end: done };
    }
    if (entry.due) {
      return {
        start: max([entry.due, slightlyIntoTheFuture]),
        end: max([entry.due, slightlyIntoTheFuture]),
      };
    }
    return { start: slightlyIntoTheFuture, end: slightlyIntoTheFuture };
  }
  if (entry.__typename === "Sleep") {
    return { start: entry.startedAt, end: entry.endedAt };
  }
  if (entry.__typename === "GoalSet") {
    const nextSet = entry;

    const effectiveDueDate = nextSet.exerciseSchedule.snoozedUntil
      ? max([nextSet.exerciseSchedule.snoozedUntil, nextSet.dueOn])
      : nextSet.dueOn;

    return {
      start: max([effectiveDueDate, slightlyIntoTheFuture]),
      end: max([effectiveDueDate, slightlyIntoTheFuture]),
    };
  }
  if (entry.__typename === "GoalTodo") {
    const dueOn = max([entry.dueOn, slightlyIntoTheFuture]);
    return { start: dueOn, end: dueOn };
  }
  if ("exercises" in entry) {
    const isTimeless =
      isUTCMidnight(entry.workedOutAt) &&
      entry.createdAt < workoutsHaveTimesSince;
    const date = isTimeless ? getTimelessWorkoutDate(entry) : entry.workedOutAt;

    return { start: date, end: date };
  }

  if (entry.__typename === "Meal") {
    return { start: entry.datetime, end: entry.datetime };
  }

  if (entry.__typename === "Delivery") {
    return { start: entry.timestamp, end: entry.timestamp };
  }

  if (hasStartDate(entry)) {
    if (hasEndDate(entry)) {
      return { start: entry.start, end: entry.end };
    }
  }

  if (entry.__typename === "Achievement") {
    return { start: entry.unlockedAt, end: entry.unlockedAt };
  }

  throw new Error(
    `Unknown entry type: ${JSON.stringify(entry satisfies never)}`,
  );
};

export const isEventEntireDay = (
  event: GQEvent,
  dayRange: { start: Date; end: Date },
): boolean => event.start <= dayRange.start && event.end >= dayRange.end;

/** A station's name without what kind of station it is, as "Nørreport" */
export const getStationName = (name: string) =>
  name
    .replace("(Metro)", "")
    .replace(/\(.+\)/, "")
    .trim()
    .replace(/st\.$/gi, "")
    .trim();

/** Meters between two points, flat, which is close enough within a city */
export const getMetersBetween = (
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
) =>
  6_371_000 *
  (Math.PI / 180) *
  Math.hypot(
    (b.longitude - a.longitude) *
      Math.cos(((a.latitude + b.latitude) / 2) * (Math.PI / 180)),
    b.latitude - a.latitude,
  );

/**
 * Where a trip goes from and to, as the diary works it out from where it was
 * before and where it is next, null when that's too far from the station
 */
export interface TripPlaces {
  fromLocation?: { id: string; name: string } | null;
  toLocation?: { id: string; name: string } | null;
}

/**
 * Where a goal or todo is done, null when that's nowhere in particular, and
 * undefined for other entries
 */
export const getGoalOrTodoLocationId = (entry: JournalEntry) =>
  entry.__typename === "GoalTodo"
    ? (entry.todoSchedule.locationId ?? null)
    : entry.__typename === "GoalSet" || entry.__typename === "Todo"
      ? (entry.locationId ?? null)
      : undefined;

export const getLocationFromJournalEntry = (
  locations: GQLocation[],
  entry: JournalEntry,
): { id: string; name: string } | null => {
  if (entry.__typename === "Workout" && entry.location) return entry.location;

  if (entry.__typename === "Workout" && entry.locationId) {
    for (const location of locations) {
      if (location.id === entry.locationId) return location;
    }

    return { id: entry.locationId, name: entry.locationId };
  }
  const goalOrTodoLocationId = getGoalOrTodoLocationId(entry);
  if (goalOrTodoLocationId) {
    return (
      locations.find((location) => location.id === goalOrTodoLocationId) ?? {
        id: goalOrTodoLocationId,
        name: goalOrTodoLocationId,
      }
    );
  }
  if (entry.__typename === "Sleep" && isGoalSleep(entry)) {
    // Where it's said to be slept, like an event's address, at home otherwise
    if (entry.address) {
      return (
        findLocationAtAddress(locations, entry.address) ?? {
          id: entry.address,
          name: entry.address,
        }
      );
    }
    return (
      (entry.locationId &&
        locations.find((location) => location.id === entry.locationId)) ||
      locations.find((location) => location.name.toLowerCase() === "home") ||
      null
    );
  }
  if (
    entry.__typename === "Sleep" &&
    "deviceId" in entry &&
    entry.deviceId &&
    typeof entry.deviceId === "string"
  ) {
    if (entry.deviceId.trim() === "a5805286bee9039cd23c4e59200b776eba02c6f7") {
      return locations.find((l) => l.name === "Home") || null;
    }
  }
  if (
    ((entry.__typename === "Event" && entry.datetype === "date-time") ||
      entry.__typename === "Meal") &&
    "location" in entry &&
    entry.location
  ) {
    const location = findLocationAtAddress(locations, entry.location);
    if (location) return location;

    if (entry.location.trim() === "") return null;
    // Not a place, so not shown as one
    if (isOnlineMeetingLocation(entry.location)) return null;

    return { id: entry.location, name: entry.location };
  }

  return null;
};

export function isVisuallyIdenticalEvent(a: JournalEntry, b: JournalEntry) {
  if (a.__typename !== "Event" || b.__typename !== "Event") return false;
  if (a.summary !== b.summary) return false;
  if (a.datetype !== b.datetype) return false;
  if (a.location !== b.location) return false;
  if (a.start.getTime() !== b.start.getTime()) return false;
  if (a.end.getTime() !== b.end.getTime()) return false;
  if (isSeparatedEnd(a) !== isSeparatedEnd(b)) return false;

  return true;
}

// Creating an Intl.DateTimeFormat is slow (Date#toLocaleDateString makes a new
// one on every call), so each one is created once and reused
const dateTimeFormats = new Map<string, Intl.DateTimeFormat>();
export function getDateTimeFormat(
  locale: string,
  options: Intl.DateTimeFormatOptions,
) {
  const key = `${locale} ${JSON.stringify(options)}`;
  let dateTimeFormat = dateTimeFormats.get(key);
  if (!dateTimeFormat) {
    dateTimeFormat = new Intl.DateTimeFormat(locale, options);
    dateTimeFormats.set(key, dateTimeFormat);
  }
  return dateTimeFormat;
}

/**
 * A day as it's written out wherever one is, like "Fri 1 Jan". With its year
 * from half a year off, as nearer than that it can only be the one's. In the
 * time zone given, or else a TZDate's own, or else the browser's.
 */
export const formatDay = (
  date: Date,
  now: Date,
  timeZone = "timeZone" in date && typeof date.timeZone === "string"
    ? date.timeZone
    : undefined,
) =>
  getDateTimeFormat("en-DK", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(Math.abs(date.getTime() - now.getTime()) >= 183 * 24 * 3600_000 && {
      year: "numeric",
    }),
    timeZone,
  })
    .format(date)
    // Some have a comma after the weekday
    .replace(",", "");

/** Ref for an opened entry's buttons, which can otherwise end up below the edge of the day or screen */
/** Puts today in the middle of the screen, with NOW in view */
export const scrollToNow = () => {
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
};

export const scrollIntoView = (element: HTMLElement | null) =>
  element?.scrollIntoView({ block: "nearest", inline: "nearest" });

/**
 * How many times the frequency has passed since something due was last done,
 * beyond the one it's due after, by the end of the day it's shown on
 */
export const getCyclesOverdue = ({
  lastDoneAt,
  dueOn,
  frequency,
  dayStart,
}: {
  lastDoneAt?: Date | null;
  dueOn: Date;
  frequency: GQDuration;
  dayStart: Date;
}) =>
  lastDoneAt
    ? (max([endOfDayButItRespectsDayStartHour(dayStart), dueOn]).getTime() -
        new Date(lastDoneAt).getTime()) /
        ((frequency.years ?? 0) * 365 * 24 * 60 * 60 * 1000 +
          (frequency.months ?? 0) * 30 * 24 * 60 * 60 * 1000 +
          (frequency.weeks ?? 0) * 7 * 24 * 60 * 60 * 1000 +
          (frequency.days ?? 0) * 24 * 60 * 60 * 1000 +
          (frequency.hours ?? 0) * 60 * 60 * 1000 +
          (frequency.minutes ?? 0) * 60 * 1000 +
          (frequency.seconds ?? 0) * 1000) -
      1
    : null;

/** A goal todo as doing, snoozing or unsnoozing it makes it, for the optimistic response */
export const getUpdatedGoalTodo = (
  { lastDoneAt: previouslyDoneAt, todoSchedule, ...goalTodo }: GQGoalTodo,
  { doneAt, snoozedUntil }: { doneAt?: Date; snoozedUntil: Date | null },
) => {
  // It can be done at a time before it was last done
  const doneTimes = [previouslyDoneAt, doneAt].filter(Boolean);
  const lastDoneAt = doneTimes.length ? max(doneTimes) : null;
  return {
    ...goalTodo,
    lastDoneAt,
    dueOn: getDueOn({
      lastDoneAt,
      frequency: todoSchedule.frequency,
      snoozedUntil,
    }),
    todoSchedule: {
      ...todoSchedule,
      locationId: todoSchedule.locationId ?? null,
      // The cache has all of its fields, though its type says they're optional
      frequency: todoSchedule.frequency as Required<GQDuration>,
      snoozedUntil,
    },
  };
};

/**
 * A goal set's exercise schedule as snoozing or unsnoozing it makes it, for the
 * optimistic response. The set's own schedule is snoozed too: it's the same one
 * in the cache, and of two dates for a field in one response Apollo keeps the
 * one it writes first, which is the set's.
 */
export const getSnoozedExerciseSchedule = <
  N extends { exerciseSchedule: object },
>(
  nextSet: N,
  snoozedUntil: Date | null,
  dueOn: Date,
) => {
  const exerciseSchedule = {
    ...omitUndefined<N["exerciseSchedule"]>(nextSet.exerciseSchedule),
    snoozedUntil,
  };
  return {
    ...exerciseSchedule,
    nextSet: { ...omitUndefined(nextSet), dueOn, exerciseSchedule },
  };
};
