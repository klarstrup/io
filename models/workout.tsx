import type { TZDate } from "@date-fns/tz";
import { add, isAfter, max, type Duration as DateFnsDuration } from "date-fns";
import Grade, { frenchRounded } from "../grades";
import type {
  GQDuration,
  GQGoalSet,
  GQWorkout,
  GQWorkoutSet,
} from "../graphql.generated/graphql";
import type { Duration } from "../sources/fitocracy";
import { endOfDayButItRespectsDayStartHour, epoch } from "../utils";
import {
  InputType,
  SendType,
  TagType,
  Unit,
  type AssistType,
  type ExerciseData,
} from "./exercises.types";
import type { LocationData } from "./location";

export enum WorkoutSource {
  Fitocracy = "fitocracy",
  MyFitnessPal = "myfitnesspal",
  RunDouble = "rundouble",
  TopLogger = "toplogger",
  KilterBoard = "kilterboard",
  MoonBoard = "moonboard",
  Grippy = "grippy",
  Crimpd = "crimpd",
  ClimbAlong = "climbalong",
  Onsight = "onsight",
  Sportstiming = "sportstiming",
  Self = "self",
}

export interface WorkoutData {
  // String that uniquely and reproducibly identifies this workout
  id: string;
  exercises: WorkoutExercise[];
  // Io ID, not source user ID
  userId: string; // This is a string because it's a MongoDB ObjectId idc
  createdAt: Date;
  updatedAt: Date;
  workedOutAt: Date;
  deletedAt?: Date | null;
  source?: WorkoutSource | null;
  /** @deprecated Only used for materialized workouts, TODO: materialize locations with predictable location IDs */
  location?: string | null;
  // this type is maybe a string or ObjectId depending on if we're clientside or serverside
  locationId?: string | null;
}

export interface WorkoutExercise {
  // String that uniquely and reproducibly identifies this workout exercise
  id: string;
  exerciseId: number;
  displayName?: string | null;
  sets: WorkoutExerciseSet[];
  comment?: string | null;
}

export interface WorkoutExerciseSet {
  // String that uniquely and reproducibly identifies this workout exercise set
  id: string;
  createdAt?: Date | null;
  updatedAt?: Date | null;
  inputs: WorkoutExerciseSetInput[];
  comment?: string | null;
  meta?: Record<string, unknown> | null;
}

export interface WorkoutExerciseSetInput {
  unit?: Unit | null;
  value: number;
  assistType?: AssistType | null;
}

// This is a helper function to determine if an exercise is a climbing exercise,
// meaning that its set inputs are a specific shape and can be presented in a
// problem by problem format.
export const isClimbingExercise = (exerciseId: number) =>
  exerciseId === 2001 ||
  exerciseId === 2003 ||
  exerciseId === 2004 ||
  exerciseId === 2008;

/** The emoji an exercise goes by where there's no room for its name, if it's of a kind that has one */
export function getExerciseIcon({
  id,
  tags,
}: Pick<ExerciseData, "id" | "tags">) {
  if (isClimbingExercise(id)) {
    return "🧗‍♀️";
  } else if (id === 564) {
    return "🧘‍♀️";
  } else if (
    tags?.some(
      (tag) => tag.type === TagType.Equipment && tag.name === "Barbell",
    )
  ) {
    return "🏋️‍♀️";
  } else if (
    tags?.some(
      (tag) => tag.type === TagType.Equipment && tag.name === "Drumkit",
    )
  ) {
    return "🥁";
  } else if (
    tags?.some(
      (tag) =>
        tag.type === TagType.Equipment &&
        (tag.name === "Dumbbell" ||
          tag.name === "EZ Bar" ||
          tag.name === "Cables" ||
          tag.name === "Machine"),
    )
  ) {
    return "💪";
  } else if (
    tags?.some(
      (tag) => tag.type === TagType.MuscleGroup && tag.name === "Fingers",
    )
  ) {
    return "🤏";
  } else if (
    tags?.some(
      (tag) => tag.type === TagType.MuscleGroup && tag.name === "Cardio",
    )
  ) {
    return "🏃‍♀️";
  } else if (
    tags?.some(
      (tag) => tag.type === TagType.Type && tag.name === "Calisthenics",
    )
  ) {
    return "🤸‍♀️";
  } else if (
    tags?.some(
      (tag) => tag.type === TagType.Discipline && tag.name === "Martial Arts",
    )
  ) {
    return "🥋";
  }
}

const yearsInMs = 365.25 * 24 * 60 * 60 * 1000;
const monthsInMs = 30.44 * 24 * 60 * 60 * 1000;
const weeksInMs = 7 * 24 * 60 * 60 * 1000;
const daysInMs = 24 * 60 * 60 * 1000;
const hoursInMs = 60 * 60 * 1000;
const minutesInMs = 60 * 1000;
const secondsInMs = 1000;

export const msToDuration = (ms: number): Duration => {
  const years = Math.floor(ms / yearsInMs);
  ms -= years * yearsInMs;

  const months = Math.floor(ms / monthsInMs);
  ms -= months * monthsInMs;

  const weeks = Math.floor(ms / weeksInMs);
  ms -= weeks * weeksInMs;

  const days = Math.floor(ms / daysInMs);
  ms -= days * daysInMs;

  const hours = Math.floor(ms / hoursInMs);
  ms -= hours * hoursInMs;

  const minutes = Math.floor(ms / minutesInMs);
  ms -= minutes * minutesInMs;

  const seconds = Math.floor(ms / secondsInMs);

  return { years, months, weeks, days, hours, minutes, seconds };
};

export const durationToMs = (duration: Duration) =>
  (duration.years ?? 0) * yearsInMs +
  (duration.months ?? 0) * monthsInMs +
  (duration.weeks ?? 0) * weeksInMs +
  (duration.days ?? 0) * daysInMs +
  (duration.hours ?? 0) * hoursInMs +
  (duration.minutes ?? 0) * minutesInMs +
  (duration.seconds ?? 0) * secondsInMs;

export const coerceGQDurationToDuration = (
  gqDuration: GQDuration | DateFnsDuration | Duration,
): DateFnsDuration => ({
  years: gqDuration.years ?? undefined,
  months: gqDuration.months ?? undefined,
  weeks: gqDuration.weeks ?? undefined,
  days: gqDuration.days ?? undefined,
  hours: gqDuration.hours ?? undefined,
  minutes: gqDuration.minutes ?? undefined,
  seconds: gqDuration.seconds ?? undefined,
});

export const addDurationToDate = (
  date: Date,
  duration: Duration | GQDuration | DateFnsDuration,
) => {
  const { days = 0, hours = 0, ...rest } = coerceGQDurationToDuration(duration);
  const wholeDays = Math.trunc(days);

  // add() drops fractions of days, such as a workout every 3.5 days has
  return add(date, {
    ...rest,
    days: wholeDays,
    hours: hours + (days - wholeDays) * 24,
  });
};

/**
 * When something done every so often is next due: that long after it was last
 * done, or when it's snoozed to, if that's later. Never earlier than now, so
 * something overdue or never done is due now.
 */
export const getDueOn = ({
  lastDoneAt,
  frequency,
  snoozedUntil,
  now = new Date(),
}: {
  lastDoneAt: Date | null;
  frequency: Duration | GQDuration;
  snoozedUntil?: Date | null;
  now?: Date;
}) =>
  max([
    snoozedUntil &&
    snoozedUntil > now &&
    (!lastDoneAt || lastDoneAt < snoozedUntil)
      ? snoozedUntil
      : addDurationToDate(lastDoneAt || epoch, frequency),
    now,
  ]);

export const formatShortDuration = (
  duration: Duration,
  includeSmallestUnit: boolean = false,
) => {
  const parts: string[] = [];
  if (duration.years || (includeSmallestUnit && parts.length))
    parts.push(`${duration.years ?? 0}y`);
  if (duration.months || (includeSmallestUnit && parts.length))
    parts.push(`${duration.months ?? 0}mo`);
  if (duration.weeks || (includeSmallestUnit && parts.length))
    parts.push(`${duration.weeks ?? 0}w`);
  if (duration.days || (includeSmallestUnit && parts.length))
    parts.push(`${duration.days ?? 0}d`);
  if (duration.hours || (includeSmallestUnit && parts.length))
    parts.push(`${duration.hours ?? 0}h`);
  if (duration.minutes || (includeSmallestUnit && parts.length))
    parts.push(`${duration.minutes ?? 0}m`);
  if (duration.seconds || (includeSmallestUnit && parts.length))
    parts.push(`${duration.seconds ?? 0}s`);
  return parts.join("");
};

export const formatDurationAsTimer = (duration: Duration) => {
  const hours = duration.hours ?? 0;
  const minutes = duration.minutes ?? 0;
  const seconds = duration.seconds ?? 0;
  return `${hours > 0 ? `${hours}:` : ""}${hours > 0 ? String(minutes).padStart(2, "0") : minutes}:${String(
    seconds,
  ).padStart(2, "0")}`;
};

export const isDurationGreaterOrEqual = (a: Duration, b: Duration) =>
  durationToMs(a) >= durationToMs(b);

/** Whether the next set is due by the end of the day. An overdue set's dueOn is now. */
export const isNextSetDue = (tzDate: Date | TZDate, nextSet: GQGoalSet) =>
  !isAfter(nextSet.dueOn, endOfDayButItRespectsDayStartHour(tzDate));

// Copy of the exercise 2001 inputs for climbing exercises, to avoid loading all exercises when we just need climbing inputs
export const climbingExerciseInputs = [
  {
    allowed_units: [{ conversion_factor: 1.0, name: Unit.FrenchRounded }],
    bounds: { minimum: 2, maximum: 9.5 },
    display_name: "Grade",
    hidden_by_default: true,
    id: 0,
    input_ordinal: 1,
    imperial_unit: Unit.FrenchRounded,
    metric_unit: Unit.FrenchRounded,
    type: InputType.Grade,
  },
  {
    display_name: "Hold Color",
    hidden_by_default: true,
    id: 1,
    input_ordinal: 2,
    options: [
      // Don't mess with the order of these colors
      { value: "mint" },
      { value: "green" },
      { value: "yellow" },
      { value: "blue" },
      { value: "orange" },
      { value: "red" },
      { value: "black" },
      { value: "pink" },
      { value: "white" },
      { value: "purple" },
    ],
    type: InputType.Options,
  },
  {
    display_name: "Send",
    hidden_by_default: false,
    id: 2,
    input_ordinal: 3,
    default_value: 1,
    // Don't mess with the order of these options
    options: [
      { value: "flash" },
      { value: "top" },
      { value: "zone" },
      { value: "attempt" },
      { value: "repeat" },
    ],
    type: InputType.Options,
  },
] as const;

const colorOptions = climbingExerciseInputs[1].options;
export const getCircuitByLocationAndSetColor = (
  exercise: ExerciseData,
  set: Omit<WorkoutExerciseSet, "inputs"> & {
    meta?: Record<string, unknown> | null;
    inputs: (Omit<WorkoutExerciseSetInput, "value"> & {
      value: number | string;
    })[];
  },
  boulderCircuits: LocationData["boulderCircuits"],
) => {
  let boulderingSetColor: string | undefined;
  if (exercise.id === 2001) {
    const colorInput = set?.inputs[1];
    if (colorInput) {
      const color = colorOptions[Number(colorInput.value)]?.value;
      if (color) boulderingSetColor = color;
    }
  }

  const boulderingCircuit =
    boulderingSetColor && boulderCircuits
      ? getCircuitByLocationAndColor(boulderingSetColor, boulderCircuits)
      : undefined;

  return boulderingCircuit;
};

const getCircuitByLocationAndColor = (
  color: string,
  boulderCircuits: LocationData["boulderCircuits"],
) =>
  boulderCircuits?.find(
    (bC) => bC.holdColor?.toLowerCase() === color.toLowerCase(),
  );

const getGradeOfColorByLocation = (
  color: string,
  boulderCircuits: LocationData["boulderCircuits"],
) => getCircuitByLocationAndColor(color, boulderCircuits)?.gradeEstimate;

// Utility to paint over difference in DB and GraphQL representation of set meta
export const getSetMeta = (
  set: GQWorkoutSet | WorkoutExerciseSet,
  key: string,
): string | undefined => {
  if (!set.meta) return undefined;

  if (Array.isArray(set.meta)) {
    const metaItem = set.meta.find((m) => m.key === key);
    return metaItem?.value;
  } else {
    if (key in set.meta) return set.meta[key] as string | undefined;
  }

  return undefined;
};

export function getSetGrade(
  set: GQWorkoutSet | WorkoutExerciseSet,
  boulderCircuits: LocationData["boulderCircuits"] | undefined | null,
) {
  const inputGrade = set.inputs[0]!.value;
  if (inputGrade) return inputGrade;

  if (!boulderCircuits) return null;

  const boulderCircuitId = getSetMeta(set, "boulderCircuitId");

  const boulderingCircuit =
    boulderCircuitId && boulderCircuits?.find((c) => c.id === boulderCircuitId);
  if (boulderingCircuit) {
    return boulderingCircuit.gradeEstimate || null;
  }

  const color = colorOptions[set.inputs[1]!.value!]?.value;
  if (!color) return null;

  const colorGrade = getGradeOfColorByLocation(color, boulderCircuits);
  if (colorGrade) return colorGrade;

  return null;
}

/**
 * What grade a circuit seems to be, going by how many of its problems were
 * sent and how often those of each grade are sent elsewhere: the likeliest
 * grade, and the grades at least a fifth as likely as it. When all or none
 * were sent there's no likeliest one, and nothing to say how easy, or how
 * hard, it could be.
 */
export function estimateGradeFromSends(
  reference: { grade: number; sent: boolean }[],
  sent: number,
  tried: number,
) {
  const sentElsewhere = reference.filter((problem) => problem.sent).length;
  if (
    reference.length < 30 ||
    !sentElsewhere ||
    sentElsewhere === reference.length
  ) {
    return null;
  }

  // The grade half of the problems are sent at, and how fast that drops off
  let half =
    reference.reduce((sum, { grade }) => sum + grade, 0) / reference.length;
  let slope = 5;
  const sentShare = (grade: number) =>
    1 / (1 + Math.exp(-slope * (half - grade)));
  for (let i = 0; i < 2000; i++) {
    let halfStep = 0;
    let slopeStep = 0;
    for (const problem of reference) {
      const off = Number(problem.sent) - sentShare(problem.grade);
      halfStep += off * slope;
      slopeStep += off * (half - problem.grade);
    }
    half += (0.02 * halfStep) / reference.length;
    slope = Math.max(0.5, slope + (0.5 * slopeStep) / reference.length);
  }

  const likelihoods = frenchRounded.data.map(({ value }) => {
    const share = Math.min(1 - 1e-9, Math.max(1e-9, sentShare(value)));
    return {
      value,
      log: sent * Math.log(share) + (tried - sent) * Math.log(1 - share),
    };
  });
  const likeliest = likelihoods.reduce((a, b) => (b.log > a.log ? b : a));
  const likely = likelihoods.filter(
    ({ log }) => log >= likeliest.log + Math.log(0.2),
  );
  return {
    estimate: sent && sent < tried ? likeliest.value : null,
    range: [
      sent < tried ? likely[0]!.value : null,
      sent ? likely.at(-1)!.value : null,
    ] as [number | null, number | null],
  };
}

export function ClimbingStats({
  setAndLocationPairs,
}: {
  setAndLocationPairs: (readonly [
    set: GQWorkoutSet,
    boulderCircuits: LocationData["boulderCircuits"] | undefined,
    workout: GQWorkout | undefined,
  ])[];
}) {
  const successfulSetAndLocationPairs = setAndLocationPairs.filter(
    ([set]) =>
      (set.inputs[2]!.value as SendType) !== SendType.Attempt &&
      (set.inputs[2]!.value as SendType) !== SendType.Zone,
  );
  const problemCount = successfulSetAndLocationPairs.length;
  const gradeSum = successfulSetAndLocationPairs.reduce(
    (sum, [set, boulderCircuits]) =>
      sum + (getSetGrade(set, boulderCircuits) || 0),
    0,
  );
  const gradeTop5Average =
    successfulSetAndLocationPairs
      .map(([set, boulderCircuits]) => getSetGrade(set, boulderCircuits) ?? 0)
      .filter((grade) => grade > 0)
      .sort((a, b) => b - a)
      .slice(0, Math.min(5, successfulSetAndLocationPairs.length))
      .reduce((sum, grade) => sum + grade, 0) /
    Math.min(5, successfulSetAndLocationPairs.length);

  return (
    <small className="text-[10px]">
      {problemCount ? (
        <span className="whitespace-nowrap">PC: {problemCount}</span>
      ) : null}
      {gradeSum ? (
        <span>
          , <span className="whitespace-nowrap">GS: {gradeSum.toFixed(0)}</span>
        </span>
      ) : null}
      {gradeTop5Average ? (
        <span>
          ,{" "}
          <span className="whitespace-nowrap">
            T5A:
            {new Grade(gradeTop5Average).nameFloor}
            {new Grade(gradeTop5Average).subGradePercent ? (
              <small>+{new Grade(gradeTop5Average).subGradePercent}%</small>
            ) : null}
          </span>
        </span>
      ) : null}
    </small>
  );
}
