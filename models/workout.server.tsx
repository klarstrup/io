import {
  addHours,
  compareAsc,
  type Interval,
  isBefore,
  isWithinInterval,
  subDays,
  subMonths,
  subQuarters,
  subYears,
} from "date-fns";
import { ObjectId, type WithId } from "mongodb";
import type { PRType } from "../lib";
import { dayStartHour, isUTCMidnight } from "../utils";
import { proxyCollection } from "../utils.server";
import { exercisesById } from "./exercises";
import {
  AssistType,
  type ExerciseData,
  InputType,
  SendType,
  TagType,
  Unit,
} from "./exercises.types";
import type { LocationData } from "./location";
import { Locations } from "./location.server";
import type { ITodoScheduleWithExerciseProgram } from "./user";
import {
  getDueOn,
  getSetGrade,
  isClimbingExercise,
  type WorkoutData,
  type WorkoutExercise,
  type WorkoutExerciseSet,
  type WorkoutExerciseSetInput,
} from "./workout";

export const Workouts = proxyCollection<Omit<WorkoutData, "id">>("workouts");

export const MaterializedWorkoutsView = proxyCollection<
  WorkoutData & { materializedAt?: Date }
>("materialized_workouts_view");

export type NextSetResult = {
  id: `next-${string}`;
  lastWorkedOutAt: Date | null;
  dueOn: Date;
  exerciseId: number;
  /** Null if there's nothing to tell it by, or too few sets were done */
  successful: boolean | null;
  nextWorkingSets: number | null;
  nextWorkingSetInputs: WorkoutExerciseSetInput[] | null;
  /** How much its effort is up or down from the last attempt's */
  effortChange: WorkoutExerciseSetInput | null;
  /** Where it's done, if anywhere in particular */
  locationId: string | null;
  /** Where the exercise has been done most often lately */
  usualLocationId: string | null;
  exerciseSchedule: ITodoScheduleWithExerciseProgram;
};

interface AttemptedSet {
  effort: number;
  reps?: number;
}
interface Attempt extends AttemptedSet {
  /** Null if cut short: nothing was failed, but there were too few sets */
  successful: boolean | null;
}

/**
 * Works out what was attempted in a workout from all of its sets, so also from
 * its warm-ups, extra sets and lighter ones done after failing a heavier one
 */
function getAttempt(
  sets: AttemptedSet[],
  {
    workingSets,
    workingReps,
  }: Pick<
    ITodoScheduleWithExerciseProgram["exerciseProgram"],
    "workingSets" | "workingReps"
  >,
  isWeight: boolean,
): Attempt | null {
  const goalSets = workingSets || 1;
  const reachesReps = ({ reps }: AttemptedSet) =>
    !workingReps || (reps ?? 0) >= workingReps;
  // Unlike weights, times and reps that were meant to be the same rarely are
  const getSetsAt = (goal: number) =>
    sets.filter(({ effort }) =>
      isWeight ? effort === goal : effort <= goal && effort >= goal * 0.9,
    );

  const heaviestFirst = sets.toSorted((a, b) => b.effort - a.effort);
  const heaviest = heaviestFirst[0];
  if (!heaviest) return null;

  for (const { effort } of heaviestFirst) {
    const reached = getSetsAt(effort).filter(reachesReps);
    if (reached.length < goalSets) continue;

    return {
      successful: true,
      effort: reached.toSorted((a, b) => b.effort - a.effort)[goalSets - 1]!
        .effort,
      reps: reached[reached.length - 1]!.reps,
    };
  }

  const wasCutShort = isWeight
    ? getSetsAt(heaviest.effort).every(reachesReps)
    : sets.length < goalSets;

  return { ...heaviest, successful: wasCutShort ? null : false };
}

/** For exercises that are only about doing more reps, over however many sets */
function getTotalRepsAttempt(
  sets: AttemptedSet[],
  workingReps?: number | null,
): Attempt | null {
  if (!sets.length) return null;

  const total = sets.reduce((sum, { effort }) => sum + effort, 0);

  return { successful: !workingReps || total >= workingReps, effort: total };
}

/** Pure computation: given a workout (or null) and schedule, returns the next set result. Caller must pass the correct workout (e.g. first successful for climbing). */
export function computeNextSetFromWorkout(
  workout: { workedOutAt: Date; exercise: WorkoutExercise } | null,
  exerciseSchedule: ITodoScheduleWithExerciseProgram,
  /** Where the latest workouts with the exercise were, the latest first */
  recentLocationIds: string[] = [],
): NextSetResult {
  const id = `next-${exerciseSchedule.id}` as const;

  const adjustedWorkedOutAt =
    workout &&
    (isUTCMidnight(workout.workedOutAt)
      ? addHours(workout.workedOutAt, dayStartHour)
      : workout.workedOutAt);

  const dueOn = getDueOn({
    lastDoneAt: adjustedWorkedOutAt,
    frequency: exerciseSchedule.frequency,
    snoozedUntil: exerciseSchedule.snoozedUntil,
  });

  // Where it's been done most often lately, and of those the latest
  const count = (id: string) =>
    recentLocationIds.filter((other) => other === id).length;
  const usualLocationId = recentLocationIds.reduce<string | null>(
    (usual, id) => (usual && count(usual) >= count(id) ? usual : id),
    null,
  );
  const { nextSetLocation } = exerciseSchedule;
  const locationId =
    nextSetLocation &&
    (nextSetLocation.lastWorkedOutAt?.getTime() ?? null) ===
      (workout?.workedOutAt.getTime() ?? null)
      ? nextSetLocation.locationId
      : (exerciseSchedule.locationId ?? usualLocationId);

  if (isClimbingExercise(exerciseSchedule.exerciseProgram.exerciseId)) {
    if (
      exerciseSchedule.exerciseProgram.workingSets &&
      exerciseSchedule.exerciseProgram.workingSets > 0 &&
      workout
    ) {
      const successfulSets = workout.exercise.sets.filter(
        (set) =>
          (set.inputs[2]?.value as SendType) === SendType.Flash ||
          (set.inputs[2]?.value as SendType) === SendType.Top ||
          (set.inputs[2]?.value as SendType) === SendType.Repeat,
      );
      const successful =
        successfulSets.length >= exerciseSchedule.exerciseProgram.workingSets;
      return {
        id,
        lastWorkedOutAt: workout.workedOutAt,
        dueOn,
        exerciseId: exerciseSchedule.exerciseProgram.exerciseId,
        successful,
        nextWorkingSets: exerciseSchedule.exerciseProgram.workingSets ?? null,
        nextWorkingSetInputs: [],
        effortChange: null,
        locationId,
        usualLocationId,
        exerciseSchedule,
      };
    }

    return {
      id,
      lastWorkedOutAt: workout?.workedOutAt ?? null,
      dueOn,
      exerciseId: exerciseSchedule.exerciseProgram.exerciseId,
      successful: true,
      nextWorkingSets: exerciseSchedule.exerciseProgram.workingSets ?? null,
      nextWorkingSetInputs: [],
      effortChange: null,
      locationId,
      usualLocationId,
      exerciseSchedule: {
        ...exerciseSchedule,
        ...exerciseSchedule.exerciseProgram,
      },
    };
  }

  const exercise = workout?.exercise;
  const exerciseDefinition = exercisesById.get(
    exerciseSchedule.exerciseProgram.exerciseId,
  )!;
  let effortInputIndex = exerciseDefinition.inputs.findIndex(
    ({ type }) =>
      type === InputType.Weight ||
      type === InputType.Weightassist ||
      type === InputType.Time,
  );
  if (effortInputIndex === -1) {
    effortInputIndex = exerciseDefinition.inputs.findIndex(
      ({ type }) => type === InputType.Reps,
    );
  }
  const repsInputIndex = exerciseDefinition.inputs.findIndex(
    ({ type }) => type === InputType.Reps,
  );
  const { workingSets, workingReps, increment, deloadFactor, baseWeight } =
    exerciseSchedule.exerciseProgram;
  const effortType = exerciseDefinition.inputs[effortInputIndex]?.type;

  const sets = (exercise?.sets ?? [])
    .map(({ inputs }) => ({
      effort:
        inputs[effortInputIndex]?.value ||
        // Without any weight added
        (effortType === InputType.Weightassist ? 0 : NaN),
      reps: inputs[repsInputIndex]?.value,
    }))
    .filter(
      ({ effort, reps }) =>
        !Number.isNaN(effort) && (repsInputIndex === -1 || (reps && reps > 0)),
    );

  const attempt =
    effortInputIndex === repsInputIndex && !workingSets
      ? getTotalRepsAttempt(sets, workingReps)
      : getAttempt(
          sets,
          { workingSets, workingReps },
          effortType === InputType.Weight ||
            effortType === InputType.Weightassist,
        );

  const goalEffort = !attempt
    ? baseWeight
    : !increment
      ? null
      : attempt.successful
        ? attempt.effort +
          increment *
            (workingReps && attempt.reps && attempt.reps >= workingReps * 2
              ? 2
              : 1)
        : attempt.successful === null
          ? attempt.effort
          : deloadFactor
            ? attempt.effort * deloadFactor
            : baseWeight;

  let nextWorkingSetsEffort = goalEffort;
  if (
    goalEffort &&
    effortType === InputType.Weight &&
    exerciseDefinition.tags?.some(
      ({ name, type }) => name === "Dumbbell" && type === TagType.Equipment,
    )
  ) {
    // Dumbbells come in steps of 2.5, or of 2 when that's what was lifted
    const step =
      attempt && attempt.effort % 2.5 && !(attempt.effort % 2) ? 2 : 2.5;
    nextWorkingSetsEffort = Math.round(goalEffort / step) * step;
    // A change too small to reach the next one still moves on to it
    if (attempt && nextWorkingSetsEffort === attempt.effort) {
      nextWorkingSetsEffort += Math.sign(goalEffort - attempt.effort) * step;
    }
  } else if (
    goalEffort &&
    exerciseDefinition.tags?.find(
      ({ name, type }) => name === "Barbell" && type === TagType.Equipment,
    ) &&
    Math.abs(goalEffort - Math.round(goalEffort)) < 0.5
  ) {
    nextWorkingSetsEffort = Math.round(goalEffort);
  }

  let nextWorkingSetInputs: WorkoutExerciseSetInput[] | null =
    exerciseDefinition.inputs.map(
      ({ type, metric_unit }, inputIndex): WorkoutExerciseSetInput =>
        nextWorkingSetsEffort && inputIndex === effortInputIndex
          ? {
              value: nextWorkingSetsEffort,
              unit: exercise?.sets[0]?.inputs[inputIndex]?.unit || metric_unit,
            }
          : exerciseSchedule.exerciseProgram.workingReps &&
              type === InputType.Reps
            ? {
                value:
                  exerciseSchedule.exerciseProgram.workingReps ??
                  exerciseSchedule.exerciseProgram.baseWeight,
                unit: Unit.Reps,
              }
            : { value: NaN },
    );

  const nextWorkingSets = exerciseSchedule.exerciseProgram.workingSets ?? null;

  const effortChange =
    attempt && nextWorkingSetsEffort != null
      ? {
          // Without the likes of 0.1 + 0.2's leftovers
          value:
            Math.round((nextWorkingSetsEffort - attempt.effort) * 100) / 100,
          unit:
            exercise?.sets[0]?.inputs[effortInputIndex]?.unit ||
            exerciseDefinition.inputs[effortInputIndex]?.metric_unit,
        }
      : null;

  if (
    nextWorkingSetInputs.every(({ value }) => Number.isNaN(value)) &&
    !nextWorkingSets
  ) {
    nextWorkingSetInputs = null;
  }

  return {
    id,
    lastWorkedOutAt: workout?.workedOutAt ?? null,
    locationId,
    usualLocationId,
    dueOn,
    exerciseId: exerciseSchedule.exerciseProgram.exerciseId,
    successful: attempt?.successful ?? null,
    nextWorkingSetInputs,
    nextWorkingSets,
    effortChange,
    exerciseSchedule,
  };
}

interface GetNextSetsDoc {
  exerciseId: number;
  workedOutAt: Date;
  exercise: WorkoutExercise;
}
export async function* getNextSets(
  userId: string,
  exerciseSchedules: ITodoScheduleWithExerciseProgram[],
  {
    asOf,
    interval,
  }: {
    asOf?: Date | null;
    /** Only yield next sets due within this interval */
    interval?: Interval | null;
  } = {},
) {
  const enabled = exerciseSchedules.filter((s) => s.enabled);
  if (enabled.length === 0) return [];

  // dueOn is never earlier than now (see computeNextSetFromWorkout), so an
  // interval entirely in the past can't contain any and the queries can be skipped
  if (interval && isBefore(interval.end, new Date())) return [];

  const enabledExerciseIds = Array.from(
    new Set(enabled.map((s) => s.exerciseProgram.exerciseId)),
  );

  // Where the exercises have been done lately
  const recentLocationIdsPromise = enabledExerciseIds.length
    ? MaterializedWorkoutsView.aggregate<{
        _id: number;
        locationIds: string[];
      }>([
        {
          $match: {
            userId,
            "exercises.exerciseId": { $in: enabledExerciseIds },
            locationId: { $nin: [null, ""] },
            deletedAt: { $exists: false },
          },
        },
        { $sort: { workedOutAt: -1 } },
        { $unwind: "$exercises" },
        { $match: { "exercises.exerciseId": { $in: enabledExerciseIds } } },
        {
          $group: {
            _id: "$exercises.exerciseId",
            locationIds: { $push: "$locationId" },
          },
        },
        { $project: { locationIds: { $slice: ["$locationIds", 10] } } },
      ]).toArray()
    : ([] as { _id: number; locationIds: string[] }[]);

  const mostRecentDocs = MaterializedWorkoutsView.aggregate<GetNextSetsDoc>([
    {
      $match: {
        workedOutAt: { $lte: asOf ?? new Date() },
        userId,
        "exercises.exerciseId": { $in: enabledExerciseIds },
        deletedAt: { $exists: false },
      },
    },
    { $sort: { workedOutAt: -1 } },
    { $unwind: "$exercises" },
    { $match: { "exercises.exerciseId": { $in: enabledExerciseIds } } },
    {
      $group: {
        _id: "$exercises.exerciseId",
        exerciseId: { $first: "$exercises.exerciseId" },
        workedOutAt: { $first: "$workedOutAt" },
        exercise: { $first: "$exercises" },
      },
    },
    { $project: { _id: 0, exerciseId: 1, workedOutAt: 1, exercise: 1 } },
  ]);

  const [mostRecent, recentLocations] = await Promise.all([
    mostRecentDocs.toArray(),
    recentLocationIdsPromise,
  ]);
  const recentLocationIdsByExerciseId = new Map<number, string[]>(
    recentLocations.map(({ _id, locationIds }) => [_id, locationIds]),
  );

  const firstSuccessfulByScheduleId = new Map<string, GetNextSetsDoc>();
  const mostRecentByExerciseId = new Map<number, GetNextSetsDoc>();
  const unloggedExerciseIds = new Set(enabledExerciseIds);
  for (const doc of mostRecent) {
    unloggedExerciseIds.delete(doc.exerciseId);
    for (const schedule of enabled.filter(
      (s) => s.exerciseProgram.exerciseId === doc.exerciseId,
    )) {
      if (
        isClimbingExercise(schedule.exerciseProgram.exerciseId) &&
        !firstSuccessfulByScheduleId.has(schedule.id) &&
        schedule.exerciseProgram.workingSets &&
        schedule.exerciseProgram.workingSets > 0
      ) {
        const climbingCursor =
          MaterializedWorkoutsView.aggregate<GetNextSetsDoc>([
            {
              $match: {
                userId,
                "exercises.exerciseId": schedule.exerciseProgram.exerciseId,
                deletedAt: { $exists: false },
              },
            },
            { $sort: { workedOutAt: -1 } },
            { $unwind: "$exercises" },
            {
              $match: {
                "exercises.exerciseId": schedule.exerciseProgram.exerciseId,
              },
            },
            {
              $project: {
                _id: 0,
                exerciseId: "$exercises.exerciseId",
                workedOutAt: 1,
                exercise: "$exercises",
              },
            },
          ]);
        for await (const doc of climbingCursor) {
          if (firstSuccessfulByScheduleId.has(schedule.id)) continue;
          const successfulSets = doc.exercise.sets.filter(
            (set) =>
              (set.inputs[2]?.value as SendType) === SendType.Flash ||
              (set.inputs[2]?.value as SendType) === SendType.Top ||
              (set.inputs[2]?.value as SendType) === SendType.Repeat,
          );
          if (
            schedule.exerciseProgram.workingSets &&
            successfulSets.length >= schedule.exerciseProgram.workingSets
          ) {
            firstSuccessfulByScheduleId.set(schedule.id, doc);
            break;
          }
        }
      } else {
        mostRecentByExerciseId.set(doc.exerciseId, doc);
      }

      const workout =
        (isClimbingExercise(schedule.exerciseProgram.exerciseId) &&
        schedule.exerciseProgram.workingSets != null &&
        schedule.exerciseProgram.workingSets > 0
          ? firstSuccessfulByScheduleId.get(schedule.id)
          : undefined) ??
        mostRecentByExerciseId.get(schedule.exerciseProgram.exerciseId);
      const nextSet = computeNextSetFromWorkout(
        workout ?? null,
        schedule,
        recentLocationIdsByExerciseId.get(schedule.exerciseProgram.exerciseId),
      );
      if (interval && !isWithinInterval(nextSet.dueOn, interval)) continue;

      yield nextSet;
    }
  }

  for (const schedule of enabled) {
    if (!unloggedExerciseIds.has(schedule.exerciseProgram.exerciseId)) continue;

    const nextSet = computeNextSetFromWorkout(
      null,
      schedule,
      recentLocationIdsByExerciseId.get(schedule.exerciseProgram.exerciseId),
    );
    if (interval && !isWithinInterval(nextSet.dueOn, interval)) continue;

    yield nextSet;
  }
}

/**
 * A set as numbers of which higher ones are always better, or null if it can't
 * be a PR
 */
function getSetScores(
  set: WorkoutExerciseSet,
  exercise: ExerciseData,
  boulderCircuits?: LocationData["boulderCircuits"],
) {
  if (isClimbingExercise(exercise.id)) {
    const sendType = set.inputs[2]?.value as SendType;
    const grade = getSetGrade(set, boulderCircuits);
    if (!grade || sendType === SendType.Zone || sendType === SendType.Attempt) {
      return null;
    }

    return [grade, sendType === SendType.Flash ? 1 : 0];
  }

  // Time without a distance is how long it was kept up for, not how fast it was,
  // and so it typically is for calisthenics
  const isForSpeed =
    exercise.inputs.some(({ type }) => type === InputType.Distance) &&
    !exercise.tags?.some(
      ({ name, type }) => name === "Calisthenics" && type === TagType.Type,
    );

  const values = exercise.inputs.map(({ allowed_units }, index) => {
    const input = set.inputs[index];
    const unit = allowed_units?.find(({ name }) => name === input?.unit);
    // Rounded, so that 45 min is the same as 0.75 hr
    return (
      Math.round(
        ((Number(input?.value) || 0) / (unit?.conversion_factor ?? 1)) * 1e6,
      ) / 1e6
    );
  });
  const distance =
    values[
      exercise.inputs.findIndex(({ type }) => type === InputType.Distance)
    ];

  return values.map((value, index) => {
    switch (exercise.inputs[index]!.type) {
      case InputType.Options:
      case InputType.Heartrate:
      // Only sometimes logged, and time and distance tell the same
      case InputType.Pace:
      case InputType.Rate:
        return 0;
      case InputType.Time:
        if (!isForSpeed) break;
        // Rounded, so that 5 km in 25 min is as fast as 10 km in 50 min
        return value && distance
          ? Number((distance / value).toPrecision(5))
          : 0;
    }

    return set.inputs[index]?.assistType === AssistType.Assisted
      ? -value
      : value;
  });
}

/**
 * Which PRs every set of an exercise was when it was done. A set isn't one if
 * an earlier set was at least as good in every way.
 */
export function getSetPRs(
  exerciseId: WorkoutExercise["exerciseId"],
  /** All of them, or a set could pass for a PR that it wasn't */
  workouts: Pick<WorkoutData, "workedOutAt" | "exercises" | "locationId">[],
  /** For the grades of climbs, which often only their gym's circuits tell */
  locations: WithId<Pick<LocationData, "boulderCircuits">>[],
) {
  const setPRs = new Map<WorkoutExerciseSet, Record<PRType, boolean>>();
  const exercise = exercisesById.get(exerciseId);
  if (!exercise) return setPRs;

  type ScoredSet = { scores: number[]; workedOutAt: Date };
  const isAsGoodAs = (a: ScoredSet, b: ScoredSet) =>
    a.scores.every((score, index) => score >= b.scores[index]!);

  // Most recent first, without those that a later set was as good as: whatever
  // they'd keep from being a PR, that one does as well, and for longer
  let standingSets: ScoredSet[] = [];

  for (const { workedOutAt, exercises, locationId } of workouts.toSorted(
    (a, b) => compareAsc(a.workedOutAt, b.workedOutAt),
  )) {
    const location = locations.find((l) => l._id.toString() === locationId);
    const yearAgo = subYears(workedOutAt, 1);
    const threeMonthsAgo = subMonths(workedOutAt, 3);

    for (const workoutExercise of exercises) {
      if (workoutExercise.exerciseId !== exerciseId) continue;

      for (const set of workoutExercise.sets) {
        const scores = getSetScores(set, exercise, location?.boulderCircuits);
        if (!scores) {
          setPRs.set(set, {
            allTimePR: false,
            oneYearPR: false,
            threeMonthPR: false,
          });
          continue;
        }

        const scoredSet = { scores, workedOutAt };
        const matchedAt = standingSets.find((standingSet) =>
          isAsGoodAs(standingSet, scoredSet),
        )?.workedOutAt;

        setPRs.set(set, {
          allTimePR: !matchedAt,
          oneYearPR: !matchedAt || matchedAt <= yearAgo,
          threeMonthPR: !matchedAt || matchedAt <= threeMonthsAgo,
        });

        standingSets = [
          scoredSet,
          ...standingSets.filter(
            (standingSet) => !isAsGoodAs(scoredSet, standingSet),
          ),
        ];
      }
    }
  }

  return setPRs;
}

type ExerciseSetPRs = Map<WorkoutExercise["id"], Record<PRType, boolean>[]>;

/** By the user of a request, as it has the same exercises in many workouts */
const exerciseSetPRsByUser = new WeakMap<
  object,
  Map<WorkoutExercise["exerciseId"], Promise<ExerciseSetPRs>>
>();

/** Which PRs the sets of an exercise were, by the workout exercise they're in */
export function getExerciseSetPRs(
  user: { id: string },
  exerciseId: WorkoutExercise["exerciseId"],
) {
  let exerciseSetPRs = exerciseSetPRsByUser.get(user);
  if (!exerciseSetPRs) {
    exerciseSetPRs = new Map<number, Promise<ExerciseSetPRs>>();
    exerciseSetPRsByUser.set(user, exerciseSetPRs);
  }

  let promise = exerciseSetPRs.get(exerciseId);
  if (!promise) {
    exerciseSetPRs.set(
      exerciseId,
      (promise = (async () => {
        const [workouts, locations] = await Promise.all([
          MaterializedWorkoutsView.find(
            {
              userId: user.id,
              "exercises.exerciseId": exerciseId,
              deletedAt: { $exists: false },
            },
            {
              // Only this exercise of each, as the others are most of them
              projection: {
                _id: 0,
                workedOutAt: 1,
                locationId: 1,
                exercises: {
                  $filter: {
                    input: "$exercises",
                    cond: { $eq: ["$$this.exerciseId", exerciseId] },
                  },
                },
              },
            },
          ).toArray(),
          isClimbingExercise(exerciseId)
            ? Locations.find(
                { userId: user.id },
                { projection: { boulderCircuits: 1 } },
              ).toArray()
            : [],
        ]);
        const setPRs = getSetPRs(exerciseId, workouts, locations);

        return new Map(
          workouts
            .flatMap(({ exercises }) => exercises)
            .filter((exercise) => exercise.exerciseId === exerciseId)
            .map(({ id, sets }) => [id, sets.map((set) => setPRs.get(set)!)]),
        );
      })()),
    );
  }
  return promise;
}

export const updateLocationCounts = async (userId: string) =>
  await MaterializedWorkoutsView.aggregate([
    {
      $match: {
        userId,
        locationId: { $exists: true, $ne: null },
        deletedAt: { $exists: false },
      },
    },
    { $addFields: { locationId: { $toObjectId: "$locationId" } } },
    {
      $lookup: {
        from: "locations",
        localField: "locationId",
        foreignField: "_id",
        as: "location",
      },
    },
    { $set: { location: { $first: "$location" } } },
    {
      $group: {
        _id: { locationId: { $toString: "$locationId" }, userId: "$userId" },
        location: { $first: "$location" },
        userId: { $first: "$userId" },
        visitCount: { $count: {} },
        mostRecentVisit: { $max: "$workedOutAt" },
      },
    },
    { $merge: { into: "workout_locations_view", whenMatched: "replace" } },
  ]).toArray();

export interface IWorkoutLocationsView {
  _id: { locationId: string; userId: string };
  location: WithId<LocationData>;
  visitCount?: number;
  mostRecentVisit: Date | null;
}

export const WorkoutLocationsView = proxyCollection<IWorkoutLocationsView>(
  "workout_locations_view",
);

export const getAllWorkoutLocations = async (userId: string) => {
  await WorkoutLocationsView.createIndexes([{ key: { userId: 1 } }]);

  return (await WorkoutLocationsView.find({ userId }).toArray()).map(
    (location) => ({
      ...location,
      _id: JSON.stringify(location._id),
      location: { ...location.location, _id: location.location._id.toString() },
    }),
  );
};

export const updateExerciseCounts = async (userId: string) => {
  // Calculcate quarterly and monthly frequency
  const now = new Date();
  const oneMonthAgo = subMonths(now, 1);
  const oneQuarterAgo = subQuarters(now, 1);

  await WorkoutExercisesView.createIndexes([{ key: { userId: 1 } }]);

  await MaterializedWorkoutsView.aggregate([
    { $match: { userId, deletedAt: { $exists: false } } },
    { $unwind: "$exercises" },
    {
      $group: {
        _id: { exerciseId: "$exercises.exerciseId", userId },
        exerciseId: { $first: "$exercises.exerciseId" },
        userId: { $first: "$userId" },
        exerciseCount: { $count: {} },
        workedOutAt: { $max: "$workedOutAt" },
        monthlyCount: {
          $sum: {
            $cond: [{ $gte: ["$workedOutAt", oneMonthAgo] }, 1, 0],
          },
        },
        quarterlyCount: {
          $sum: {
            $cond: [{ $gte: ["$workedOutAt", oneQuarterAgo] }, 1, 0],
          },
        },
      },
    },
    {
      $replaceWith: {
        $setField: { field: "userId", input: "$$ROOT", value: userId },
      },
    },
    { $merge: { into: "workout_exercises_view" } },
  ]).toArray();
};

/** Updates what's shown about the user's exercises and locations, from their materialized workouts */
export const updateWorkoutCounts = (userId: string) =>
  Promise.all([updateExerciseCounts(userId), updateLocationCounts(userId)]);

export interface IWorkoutExercisesView {
  userId: string;
  exerciseId: number;
  exerciseCount: number;
  workedOutAt: Date;
  monthlyCount: number;
  quarterlyCount: number;
}

export const WorkoutExercisesView = proxyCollection<IWorkoutExercisesView>(
  "workout_exercises_view",
);

export const getAllWorkoutExercises = async (userId: string) =>
  (await WorkoutExercisesView.find({ userId }).toArray()).map(
    ({ _id, ...location }) => ({ ...location, _id: _id.toString() }),
  );

export const getWorkoutExercise = async (userId: string, exerciseId: number) =>
  await WorkoutExercisesView.findOne({ userId, exerciseId });

export const calculate60dayTop10AverageSendGrade = (
  allBoulderingWorkouts: WithId<WorkoutData>[],
  locations: WithId<Pick<LocationData, "boulderCircuits">>[],
  date: Date,
) => {
  const workouts = allBoulderingWorkouts.filter(
    (w) => w.workedOutAt <= date && w.workedOutAt > subDays(date, 60),
  );
  const grades = workouts
    .flatMap((w) => {
      const location = locations.find((l) => l._id.toString() === w.locationId);
      return w.exercises
        .filter((e) => isClimbingExercise(e.exerciseId))
        .flatMap((e) =>
          e.sets
            .filter(
              (s) =>
                (s.inputs[2]?.value as SendType) === SendType.Top ||
                (s.inputs[2]?.value as SendType) === SendType.Flash,
            )
            .map((set) => getSetGrade(set, location?.boulderCircuits)),
        );
    })
    .filter((grade): grade is number => typeof grade === "number" && grade > 0)
    .sort((a, b) => b - a);

  if (!grades.length) return null;

  const top10 = grades.slice(0, 10);

  return top10.reduce((sum, grade) => sum + grade, 0) / top10.length;
};

export const calculate60dayTop10AverageFlashGrade = (
  allBoulderingWorkouts: WithId<WorkoutData>[],
  locations: WithId<Pick<LocationData, "boulderCircuits">>[],
  date: Date,
) => {
  const workouts = allBoulderingWorkouts.filter(
    (w) => w.workedOutAt <= date && w.workedOutAt > subDays(date, 60),
  );

  const grades = workouts
    .flatMap((w) => {
      const location = locations.find((l) => l._id.toString() === w.locationId);
      return w.exercises
        .filter((e) => isClimbingExercise(e.exerciseId))
        .flatMap((e) =>
          e.sets
            .filter((s) => (s.inputs[2]?.value as SendType) === SendType.Flash)
            .map((set) => getSetGrade(set, location?.boulderCircuits)),
        );
    })
    .filter((grade): grade is number => typeof grade === "number" && grade > 0)
    .sort((a, b) => b - a);

  if (!grades.length) return null;

  const top10 = grades.slice(0, 10);

  return top10.reduce((sum, grade) => sum + grade, 0) / top10.length;
};

export const calculate60dayTop10AverageAttemptGrade = (
  allBoulderingWorkouts: WithId<WorkoutData>[],
  locations: WithId<Pick<LocationData, "boulderCircuits">>[],
  date: Date,
) => {
  const workouts = allBoulderingWorkouts.filter(
    (w) => w.workedOutAt <= date && w.workedOutAt > subDays(date, 60),
  );

  const grades = workouts
    .flatMap((w) => {
      const location = locations.find((l) => l._id.toString() === w.locationId);
      return w.exercises
        .filter((e) => isClimbingExercise(e.exerciseId))
        .flatMap((e) =>
          e.sets
            .filter(
              (s) => (s.inputs[2]?.value as SendType) === SendType.Attempt,
            )
            .map((set) => getSetGrade(set, location?.boulderCircuits)),
        );
    })
    .filter((grade): grade is number => typeof grade === "number" && grade > 0)
    .sort((a, b) => b - a);

  if (!grades.length) return null;

  const top10 = grades.slice(0, 10);

  return top10.reduce((sum, grade) => sum + grade, 0) / top10.length;
};

export function mergeWorkoutsOfExercise(
  workouts: WithId<WorkoutData>[],
  userId: string,
  locations?: WithId<Pick<LocationData, "boulderCircuits" | "name">>[] | null,
) {
  return workouts.reduce<(typeof workouts)[number]>(
    (acc, workout) => {
      const location = workout.locationId
        ? locations?.find((l) => l._id.toString() === workout.locationId)
        : // eslint-disable-next-line @typescript-eslint/no-deprecated
          workout.location
          ? // eslint-disable-next-line @typescript-eslint/no-deprecated
            locations?.find((l) => l.name === workout.location)
          : undefined;

      for (const exercise of workout.exercises) {
        const existingExercise = acc.exercises.find(
          (e) => e.exerciseId === exercise.exerciseId,
        );

        let reversedSets = [...exercise.sets].reverse();

        if (isClimbingExercise(exercise.exerciseId)) {
          reversedSets = reversedSets.map((set) => ({
            ...set,
            inputs: set.inputs.map((input, index) =>
              index === 0
                ? {
                    ...input,
                    value: getSetGrade(set, location?.boulderCircuits) ?? NaN,
                  }
                : input,
            ),
          }));
        }

        if (existingExercise) {
          existingExercise.sets.push(...reversedSets);
        } else {
          acc.exercises.push({ ...exercise, sets: reversedSets });
          acc.workedOutAt =
            workout.workedOutAt > acc.workedOutAt
              ? workout.workedOutAt
              : acc.workedOutAt;
        }
      }

      return acc;
    },
    {
      _id: new ObjectId(),
      id: new ObjectId().toString(),
      workedOutAt: new Date(),
      exercises: [],
      userId,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  );
}
