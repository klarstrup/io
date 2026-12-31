"use client";
import type { Reference, TypedDocumentNode } from "@apollo/client";
import { useMutation, useQuery } from "@apollo/client/react";
import { tz, TZDate } from "@date-fns/tz";
import {
  addHours,
  compareAsc,
  compareDesc,
  formatDistanceToNowStrict,
  isPast,
  isValid,
  parseISO,
  subMilliseconds,
} from "date-fns";
import gql from "graphql-tag";
import { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import Select, { components, OnChangeValue } from "react-select";
import Creatable from "react-select/creatable";
import { FieldSetX } from "../../components/FieldSet";
import {
  belowPopupClassName,
  FormButtons,
  SaveButton,
} from "../../components/FormButtons";
import { StealthButton } from "../../components/StealthButton";
import { graphql } from "../../graphql.generated/gql";
import { frenchRounded } from "../../grades";
import {
  type CachedGoalSetFragment as GQCachedGoalSet,
  CreateWorkoutForWorkoutFormDocument,
  UpdateWorkoutForWorkoutFormDocument,
  WorkoutFormNextSetsQuery,
  type GQBoulderCircuit,
  type GQCreateWorkoutDataInput,
  type GQExerciseStat,
  type GQLocation,
  type GQUser,
  type GQGoalSet,
  type GQUpdateWorkoutDataInput,
  type GQWorkout,
} from "../../graphql.generated/graphql";
import { useEvent, useNow } from "../../hooks";
import { useDismiss } from "../../hooks/useDismiss";
import {
  requestUserPosition,
  useUserPosition,
} from "../../hooks/useUserPosition";
import { exercises, exercisesById } from "../../models/exercises";
import {
  AssistType,
  InputType,
  SendType,
  TagType,
  Unit,
  type ExerciseData,
} from "../../models/exercises.types";
import type { LocationData } from "../../models/location";
import { findLocationHere, sortNearbyFirst } from "../../models/nearby";
import {
  addDurationToDate,
  getCircuitByLocationAndSetColor,
  isClimbingExercise,
  isNextSetDue,
  WorkoutSource,
  type WorkoutData,
  type WorkoutExercise,
  type WorkoutExerciseSet,
  type WorkoutExerciseSetInput,
} from "../../models/workout";
import {
  colorNameToEmoji,
  dateToString,
  dayStartHour,
  DEFAULT_TIMEZONE,
  endOfDayButItRespectsDayStartHour,
  epoch,
  isNonEmptyArray,
  isSameDayButItRespectsDayStartHour,
  omit,
} from "../../utils";
import { ObjectId } from "../../vendor/objectid";
import { deleteWorkout, snoozeUserExerciseSchedule } from "./actions";
import { NextSets } from "./NextSets";
import { SetTimer } from "./SetTimer";
import { WorkoutEntryExerciseSetRow } from "./WorkoutEntryExerciseSetRow";

/**
 * Create a date YYYY-MM-DD date string that is typecasted as a `Date`.
 * Hack when using `defaultValues` in `react-hook-form`
 * This is because `react-hook-form` doesn't support `defaultValue` of type `Date` even if the types say so
 */
function dateToInputDate(
  date?: Date,
  timeZone: string = DEFAULT_TIMEZONE,
): Date | undefined {
  if (!date || !isValid(date)) return undefined;

  return (
    new TZDate(date, timeZone)
      .toISOString()
      .split(".")[0]!
      // The browser drops them too, which would make the form start out dirty
      .replace(/:00$/, "") as unknown as Date
  );
}

const isWeightInput = ({ type }: ExerciseData["inputs"][number]) =>
  type === InputType.Weight || type === InputType.Weightassist;

const setValueAs = (v: unknown) =>
  v === "" || Number.isNaN(Number(v)) ? null : Number(v);
const getValueAs = (v: unknown) =>
  v === null || Number.isNaN(Number(v)) ? "" : Number(v);
const getValueAsFont = (v: unknown) =>
  v === null || Number.isNaN(Number(v)) || v === 0 ? "" : Number(v);

interface WorkoutDataFormData extends Omit<
  WorkoutData,
  "exercises" | "locationId" | "location"
> {
  locationId?: string | null;
  exercises: (Omit<WorkoutExercise, "sets"> & {
    sets: (Omit<WorkoutExerciseSet, "inputs"> & {
      meta?: Record<string, unknown> | null;
      inputs: (Omit<WorkoutExerciseSetInput, "value"> & {
        value: number | string;
      })[];
    })[];
  })[];
}

/** A goal set as the diary has it, with what's asked for of those due here */
const CachedGoalSetFragment = graphql(`
  fragment CachedGoalSet on GoalSet {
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
    }
  }
`);

export function WorkoutForm<R extends string>({
  user,
  workout,
  date,
  dismissTo,
  locations,
  defaultLocationId,
  exercisesStats,
}: {
  user?: Pick<GQUser, "id" | "timeZone">;
  workout?: GQWorkout;
  date: `${number}-${number}-${number}`;
  dismissTo: Route<R>;
  locations?: GQLocation[];
  /** Where a new workout starts out at */
  defaultLocationId?: string;
  exercisesStats?: GQExerciseStat[];
}) {
  const router = useRouter();
  const dismiss = useDismiss(dismissTo);
  const tzDate = useMemo(
    () =>
      addHours(
        new TZDate(date, user?.timeZone || DEFAULT_TIMEZONE),
        dayStartHour,
      ),
    [date, user?.timeZone],
  );
  const now = useMemo(() => new Date(), []);

  const [updateWorkout, { error: updateError }] = useMutation(
    gql`
      mutation UpdateWorkoutForWorkoutForm($input: UpdateWorkoutInput!) {
        updateWorkout(input: $input) {
          workout {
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
    ` as unknown as typeof UpdateWorkoutForWorkoutFormDocument,
  );
  const [createWorkout, { error: createError }] = useMutation(
    gql`
      mutation CreateWorkoutForWorkoutForm($input: CreateWorkoutInput!) {
        createWorkout(input: $input) {
          workout {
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
    ` as unknown as typeof CreateWorkoutForWorkoutFormDocument,
  );
  const {
    data: nextSetsData,
    client,
    observable: nextSetsObservable,
  } = useQuery(
    gql`
      query WorkoutFormNextSets($asOf: Date!, $exerciseIds: [Int!]) {
        user {
          id
          timeZone
          nextSets(asOf: $asOf, exerciseIds: $exerciseIds) {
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
            }
          }
        }
      }
    ` as unknown as TypedDocumentNode<WorkoutFormNextSetsQuery>,
    {
      variables: {
        asOf: workout?.workedOutAt
          ? subMilliseconds<Date, Date>(workout.workedOutAt, 1)
          : endOfDayButItRespectsDayStartHour(tzDate),
      },
      // A new workout's are passed on to its form once it's saved, see below
      fetchPolicy: "cache-and-network",
    },
  );

  // What "Do now" was tapped on, until what's due is here
  const [goalSetFromDiary, setGoalSetFromDiary] = useState<GQCachedGoalSet>();
  const nextSets = useMemo(
    () =>
      nextSetsData?.user?.nextSets?.filter(Boolean) ??
      (goalSetFromDiary && [goalSetFromDiary]),
    [nextSetsData, goalSetFromDiary],
  );

  const defaultValues = useMemo(
    () =>
      workout
        ? {
            ...omit(workout, "__typename"),
            workedOutAt: dateToInputDate(
              workout?.workedOutAt,
              user?.timeZone ?? DEFAULT_TIMEZONE,
            ),
            source: workout.source as WorkoutSource | undefined,
            exercises: workout.exercises.map((exercise) => ({
              ...omit(exercise, "__typename", "exerciseInfo"),
              sets: exercise.sets.map((set) => ({
                ...omit(set, "__typename"),
                inputs: set.inputs.map((input) => ({
                  ...omit(input, "__typename"),
                  unit: (input.unit ?? undefined) as Unit | undefined,
                  assistType: input.assistType as AssistType | undefined,
                  value:
                    input.unit === Unit.FrenchRounded
                      ? getValueAsFont(input.value)
                      : getValueAs(input.value),
                })),
                meta: set.meta
                  ? set.meta.reduce((acc, curr) => {
                      acc[curr.key] = curr.value;
                      return acc;
                    }, {})
                  : undefined,
              })),
            })),
          }
        : defaultLocationId
          ? { locationId: defaultLocationId }
          : undefined,
    [workout, user?.timeZone, defaultLocationId],
  );

  const {
    handleSubmit,
    register,
    control,
    getValues,
    setValue,
    formState: { isDirty, isSubmitting },
    reset,
    watch,
  } = useForm<WorkoutDataFormData>({ mode: "onChange", defaultValues });

  // A newer version of it, from having been saved, or changed elsewhere, shows
  // unless this one's being changed
  const version = workout && +workout.updatedAt;
  const shownVersionRef = useRef(version);
  useEffect(() => {
    if (isDirty || shownVersionRef.current === version) return;
    shownVersionRef.current = version;
    reset(defaultValues);
  }, [isDirty, version, defaultValues, reset]);

  // Next keeps the form around after it's left, and reruns its effects when it's
  // opened again. Unless it has an unsaved workout, the new one starts then.
  const startNewWorkoutNow = useEvent(() => {
    if (workout || getValues("exercises")?.length) return;
    const now = new Date();
    if (!isSameDayButItRespectsDayStartHour(tzDate, now)) return;
    setValue(
      "workedOutAt",
      dateToInputDate(now, user?.timeZone ?? DEFAULT_TIMEZONE)!,
    );
  });
  useEffect(() => startNewWorkoutNow(), [startNewWorkoutNow]);

  // A new workout starts at the gym the user's at, if there's one, until it's
  // picked or cleared, or there are exercises that were done there
  const isNewToday =
    !workout &&
    !defaultLocationId &&
    isSameDayButItRespectsDayStartHour(tzDate, now);
  const { position } = useUserPosition();
  const locationHereId = findLocationHere(
    // Not home, where those done elsewhere are written down
    locations?.filter(
      ({ name, visitCount }) => visitCount && name.toLowerCase() !== "home",
    ) ?? [],
    position,
  )?.id;
  const filledInLocationIdRef = useRef<string>(undefined);
  const fillInLocation = useEvent(() => {
    const filledInLocationId = filledInLocationIdRef.current;
    if (
      !isNewToday ||
      locationHereId === filledInLocationId ||
      (getValues("locationId") ?? undefined) !== filledInLocationId ||
      (filledInLocationId && getValues("exercises")?.length)
    ) {
      return;
    }
    filledInLocationIdRef.current = locationHereId;
    setValue("locationId", locationHereId ?? null, { shouldDirty: true });
  });
  useEffect(() => fillInLocation(), [fillInLocation, locationHereId]);
  useEffect(() => {
    if (isNewToday) requestUserPosition();
  }, [isNewToday]);

  const { fields, append, update, remove } = useFieldArray({
    control,
    name: "exercises",
  });

  const dueSets = useMemo(
    () =>
      nextSets
        ?.filter((nextSet) => isNextSetDue(tzDate, nextSet))
        .filter(
          (nextSet) =>
            !fields.some(
              (exerciseValue) =>
                exerciseValue.exerciseId === nextSet.exerciseId,
            ),
        ),
    [fields, nextSets, tzDate],
  );

  const futureSets = useMemo(
    () =>
      nextSets
        ?.filter((nextSet) => !isNextSetDue(tzDate, nextSet))
        .filter(
          (nextSet) =>
            !fields.some(
              (exerciseValue) =>
                exerciseValue.exerciseId === nextSet.exerciseId,
            ),
        )
        .sort((a, b) =>
          compareAsc(
            addDurationToDate(
              a.lastWorkedOutAt ?? epoch,
              a.exerciseSchedule.frequency,
            ),
            addDurationToDate(
              b.lastWorkedOutAt ?? epoch,
              b.exerciseSchedule.frequency,
            ),
          ),
        ),
    [nextSets, tzDate, fields],
  );

  const handleAddExercise = useEvent((goalSet: GQGoalSet) => {
    const exerciseSchedule = goalSet.exerciseSchedule;

    const exerciseDefinition = exercisesById.get(goalSet.exerciseId)!;

    const weightInputIndex = exerciseDefinition.inputs.findIndex(isWeightInput);
    const goalWeight =
      goalSet.nextWorkingSetInputs?.[weightInputIndex]?.value ?? NaN;

    const setWeights = new Array<number>(
      // Climbing goals are for problems, of which there can be many
      (!isClimbingExercise(goalSet.exerciseId) &&
        exerciseSchedule.workingSets) ||
        1,
    ).fill(goalWeight);

    // Schedule entries without a working set goal don't get warmup sets
    if (exerciseSchedule.workingSets) {
      // Weight added to one's own starts at none, others at the empty bar or
      // the lightest dumbbells
      const isAddedWeight =
        exerciseDefinition.inputs[weightInputIndex]?.type ===
        InputType.Weightassist;
      // Dumbbells come in steps of 2.5 or of 2, so theirs are from the nearest
      // one to the goal. Others are from the goal, so its small plates stay
      // on, but for the smallest ones of added weight
      const dumbbellStep = !exerciseDefinition.tags?.some(
        ({ name, type }) => name === "Dumbbell" && type === TagType.Equipment,
      )
        ? null
        : goalWeight % 2.5 && !(goalWeight % 2)
          ? 2
          : 2.5;
      const lightest = isAddedWeight
        ? 0
        : Math.max(
            exerciseSchedule.baseWeight || (dumbbellStep ? 5 : 20),
            // Deadlifts are from the floor, which takes the big plates
            !dumbbellStep && exerciseDefinition.name.includes("Deadlift")
              ? 60
              : 0,
          );
      const heaviest = dumbbellStep
        ? Math.round(goalWeight / dumbbellStep) * dumbbellStep
        : isAddedWeight && goalWeight % 2.5
          ? Math.floor(goalWeight)
          : goalWeight;
      // The biggest steps that leave two warmup sets
      const step = (
        dumbbellStep ? [20, 10, dumbbellStep * 2, dumbbellStep] : [20, 10, 5]
      ).find((step) => heaviest - 2 * step >= lightest);
      if (step) {
        // Two of them, or the big plates all the way down
        for (
          let weight = heaviest - step, count = 0;
          weight >= lightest && (step === 20 || count < 2);
          weight -= step, count++
        ) {
          setWeights.unshift(weight);
        }
      } else if (isAddedWeight && goalWeight > 5) {
        setWeights.unshift(0, 5);
      }
    }

    const sets = setWeights.map((setWeight): WorkoutExerciseSet => ({
      id: new ObjectId().toString(),
      createdAt: new Date(),
      updatedAt: new Date(),
      inputs: exerciseDefinition.inputs.map(
        (input, i): WorkoutExerciseSetInput => ({
          value:
            i === weightInputIndex ? setWeight : (input.default_value ?? NaN),
          unit: input.metric_unit,
        }),
      ),
    }));

    append({
      id: new ObjectId().toString(),
      exerciseId: goalSet.exerciseId,
      sets,
    });
  });

  // The one "Do now" was tapped on. It leaves the address even when it's here
  // already, as it'd otherwise be added again to the form a saved one leaves
  const addExerciseFromAddress = useEvent(() => {
    const url = new URL(window.location.href);
    const exerciseScheduleId = url.searchParams.get("exerciseScheduleId");
    if (!exerciseScheduleId) return;

    let goalSet = nextSets?.find(
      (nextSet) => nextSet.exerciseSchedule.id === exerciseScheduleId,
    );
    if (!nextSetsData) {
      // The diary it was tapped in has it already
      goalSet ??=
        client.cache.readFragment({
          id: `GoalSet:next-${exerciseScheduleId}`,
          fragment: CachedGoalSetFragment,
        }) ?? undefined;
      if (!goalSet) return;
      setGoalSetFromDiary(goalSet);
    }
    if (
      goalSet &&
      !getValues("exercises")?.some(
        (exercise) => exercise.exerciseId === goalSet.exerciseId,
      )
    ) {
      handleAddExercise(goalSet);
    }

    url.searchParams.delete("exerciseScheduleId");
    window.history.replaceState({}, "", url.toString());
  });
  useEffect(
    () => addExerciseFromAddress(),
    [addExerciseFromAddress, nextSetsData],
  );

  // Next keeps a new workout's form around, hidden, once it's left
  const onLeftRef = useRef<(() => void) | null>(null);
  useEffect(() => () => onLeftRef.current?.(), []);

  // Of something other than saving the workout
  const [failure, setFailure] = useState<string | null>(null);
  const handleSnoozeGoalSet = useEvent(
    async (goalSet: GQGoalSet, snoozedUntil: Date) => {
      if (!user) return;

      try {
        await snoozeUserExerciseSchedule(
          user.id,
          goalSet.exerciseSchedule.id,
          snoozedUntil.toISOString(),
        );
        setFailure(null);
      } catch (error) {
        console.error("Failed to snooze:", error);
        setFailure("Couldn’t snooze it, try again");
        return;
      }

      router.refresh();
      void client.refetchObservableQueries();
    },
  );

  const locationInstanceId = useId();

  const saveError = updateError ?? createError;

  // eslint-disable-next-line react-hooks/incompatible-library
  const locationId = watch("locationId");
  const location = locations?.find(({ id }) => id === locationId);
  // A new form can count as dirty from just its time
  const isEmpty = !workout && !fields.length && !locationId;

  return (
    <div className="flex w-full flex-1 flex-col gap-1">
      <form
        onSubmit={handleSubmit(async (data) => {
          if (!user) return;
          setFailure(null);

          const newWorkout = {
            // Shit that will change
            // Shown in the user's time zone, which might not be the browser's
            workedOutAt: parseISO(String(data.workedOutAt), {
              in: tz(user.timeZone ?? DEFAULT_TIMEZONE),
            }),
            exercises: data.exercises?.map((exercise) => ({
              ...exercise,
              sets: exercise.sets.map((set) => ({
                ...set,
                inputs: set.inputs.map((input) => ({
                  ...input,
                  value: setValueAs(input.value) as number,
                })),
                meta: set.meta
                  ? Object.entries(set.meta).map(([key, value]) => ({
                      key,
                      value: String(value),
                    }))
                  : undefined,
              })),
            })),
            source: WorkoutSource.Self,
            locationId: data.locationId,
          } satisfies GQCreateWorkoutDataInput | GQUpdateWorkoutDataInput;

          if (workout) {
            await updateWorkout({
              variables: { input: { id: workout.id, data: newWorkout } },
            });
            // The exercise page it may have been opened from still has the old sets
            router.refresh();
            // It's saved, so it's no longer dirty
            reset(data, { keepValues: true });
            // Invalidate user workout schedules so that next sets are recalculated based on the updated workout
            client.cache.evict({
              id: client.cache.identify({ __typename: "User", id: user.id }),
              fieldName: "exerciseSchedules",
            });
            return;
          } else {
            const { data: createWorkoutPayload } = await createWorkout({
              variables: { input: { data: newWorkout } },
              update: (cache, { data: createWorkoutPayloadData }) => {
                const newWorkoutEntry =
                  createWorkoutPayloadData?.createWorkout?.workout;
                if (!newWorkoutEntry) return;
                cache.modify({
                  id: cache.identify({ __ref: "User:" + user.id }),
                  fields: {
                    journalEntries(
                      existing: { nodes: Reference[] },
                      { toReference },
                    ) {
                      const workoutRef = toReference(newWorkoutEntry);
                      if (
                        !workoutRef ||
                        existing.nodes.some((n) => n.__ref === workoutRef.__ref)
                      ) {
                        return existing;
                      }
                      return {
                        ...existing,
                        nodes: [...existing.nodes, workoutRef],
                      };
                    },
                  },
                });
              },
            });

            // Invalidate user workout schedules so that next sets are recalculated based on the updated workout
            client.cache.evict({
              id: client.cache.identify({ __typename: "User", id: user.id }),
              fieldName: "exerciseSchedules",
            });

            const newWorkoutId =
              createWorkoutPayload?.createWorkout?.workout?.id;

            const newWorkedOutAt = createWorkoutPayload?.createWorkout?.workout
              ?.workedOutAt as Date | string | undefined;
            if (newWorkoutId) {
              // Its form asks what was due just before it, which is what's here
              if (nextSetsData && newWorkedOutAt) {
                client.writeQuery({
                  query: nextSetsObservable.query,
                  variables: {
                    asOf: subMilliseconds<Date, Date>(
                      new Date(newWorkedOutAt),
                      1,
                    ),
                  },
                  data: nextSetsData,
                });
              }
              // Not push, as closing the workout would go back to the empty form
              router.replace(`/diary/${date}/workout/${newWorkoutId}`);
              // Emptied for the next one once its own form is here, as it'd be
              // an empty form until then if that page isn't here already
              await new Promise<void>((resolve) => {
                onLeftRef.current = resolve;
              });
            }

            reset();
            filledInLocationIdRef.current = undefined;
            return;
          }
        })}
        className="flex flex-col gap-1"
      >
        <div>
          <Controller
            name="locationId"
            control={control}
            render={({ field }) => (
              <Creatable<{ label: string; value: string }>
                className="text-2xl"
                instanceId={locationInstanceId}
                placeholder="Pick location..."
                isDisabled={isSubmitting}
                isMulti={false}
                isClearable={true}
                components={{
                  // eslint-disable-next-line @eslint-react/no-nested-component-definitions
                  Input: (props) => (
                    <components.Input
                      {...props}
                      aria-activedescendant={undefined}
                    />
                  ),
                }}
                options={
                  locations &&
                  sortNearbyFirst(
                    [...locations].sort((a, b) =>
                      compareDesc(
                        a.mostRecentVisit ?? 0,
                        b.mostRecentVisit ?? 0,
                      ),
                    ),
                    position,
                  ).map(({ id, name, visitCount }) => ({
                    label:
                      visitCount === undefined
                        ? name
                        : `${name} (${visitCount || 0})`,
                    value: id,
                  }))
                }
                {...field}
                value={
                  field.value
                    ? {
                        label:
                          locations?.find((l) => l.id === field.value)?.name ??
                          field.value,
                        value: field.value,
                      }
                    : null
                }
                onChange={(
                  selected: OnChangeValue<
                    { label: string; value: string },
                    false
                  >,
                ) => {
                  field.onChange(selected?.value || null);
                }}
              />
            )}
          />
          <center>
            <input
              type="datetime-local"
              // By default, only times whole minutes from the first one are valid
              step="any"
              required
              {...register("workedOutAt")}
              defaultValue={String(
                dateToInputDate(
                  workout?.workedOutAt ??
                    (isSameDayButItRespectsDayStartHour(tzDate, now)
                      ? now
                      : tzDate),
                  user?.timeZone ?? DEFAULT_TIMEZONE,
                ),
              )}
              className="border-b-2 border-gray-200 text-center text-xl focus:border-gray-500"
            />
          </center>
        </div>
        <div className="flex flex-col gap-1">
          {fields.map((field, index) => {
            if (!field.exerciseId) {
              console.warn(
                `Exercise ID is missing for field with id ${field.id}`,
                field,
              );
              return null;
            }
            const exercise = exercisesById.get(field.exerciseId);
            if (!exercise) {
              throw new Error(`Exercise with ID ${field.exerciseId} not found`);
            }
            const nextExerciseSet = nextSets?.find(
              (nextSet) => nextSet.exerciseId === exercise.id,
            );

            return (
              <FieldSetX
                key={field.id}
                className="flex flex-col"
                legend={
                  <div className="-ml-2 flex flex-1 gap-1 text-sm font-semibold">
                    <Link
                      href={`/diary/exercises/${exercise.id}`}
                      style={{ color: "#edab00" }}
                    >
                      {exercise.name}
                    </Link>
                    <StealthButton
                      onClick={() => {
                        if (confirm(`Delete ${exercise.name} and its sets?`))
                          remove(index);
                      }}
                      disabled={isSubmitting}
                      className="leading-0"
                    >
                      🗑️
                    </StealthButton>
                    {field.comment != undefined ? (
                      <StealthButton
                        onClick={() =>
                          update(index, {
                            ...getValues(`exercises.${index}`),
                            comment: null,
                          })
                        }
                        className="mx-0.5"
                      >
                        ✍️
                      </StealthButton>
                    ) : (
                      <StealthButton
                        onClick={() =>
                          update(index, {
                            ...getValues(`exercises.${index}`),
                            comment: "",
                          })
                        }
                        className="mx-0.5"
                      >
                        ✍️
                      </StealthButton>
                    )}
                  </div>
                }
              >
                {nextExerciseSet?.nextWorkingSetInputs ? (
                  <div className="leading-none">
                    <span className="text-sm">
                      Goal{" "}
                      <table className="inline-table w-auto max-w-0">
                        <tbody>
                          <WorkoutEntryExerciseSetRow
                            exercise={exercise}
                            set={{
                              __typename: "WorkoutSet",
                              id: nextExerciseSet.id,
                              inputs: nextExerciseSet.nextWorkingSetInputs,
                            }}
                            repeatCount={nextExerciseSet.nextWorkingSets}
                          />
                        </tbody>
                      </table>
                    </span>
                    {nextExerciseSet.lastWorkedOutAt ? (
                      <span className="text-xs">
                        {" "}
                        based on{" "}
                        <Link
                          href={`/diary/${dateToString(nextExerciseSet.lastWorkedOutAt)}`}
                          style={{ color: "#edab00" }}
                        >
                          last set{" "}
                          {nextExerciseSet.lastWorkedOutAt.toLocaleDateString(
                            "da-DK",
                          )}
                        </Link>
                      </span>
                    ) : null}
                  </div>
                ) : null}
                {field.comment != undefined ? (
                  <textarea
                    {...register(`exercises.${index}.comment`)}
                    className="w-full border-b-2 border-gray-200 text-xs focus:border-gray-500"
                  />
                ) : null}
                <SetsForm
                  control={control}
                  register={register}
                  setValue={setValue}
                  getValues={getValues}
                  parentIndex={index}
                  exercise={exercise}
                  isDisabled={isSubmitting}
                  location={location}
                  goalInputs={nextExerciseSet?.nextWorkingSetInputs}
                />
              </FieldSetX>
            );
          })}
          <Select
            components={{
              // eslint-disable-next-line @eslint-react/no-nested-component-definitions
              Input: (props) => (
                <components.Input
                  {...props}
                  aria-activedescendant={undefined}
                />
              ),
            }}
            instanceId={useId()}
            isDisabled={isSubmitting}
            placeholder="Add exercise..."
            // Adds the selected exercise, and doesn't keep it selected
            value={null}
            className="text-2xl"
            options={exercises
              .filter((exercise) => !exercise.is_hidden)
              .map((exercise) => ({
                ...exercise,
                stats: exercisesStats?.find(
                  (stat) => stat.exerciseId === exercise.id,
                ),
              }))
              .sort((a, b) =>
                compareDesc(
                  a.stats?.workedOutAt ?? epoch,
                  b.stats?.workedOutAt ?? epoch,
                ),
              )
              .filter(
                ({ id }) => !fields.some((field) => field.exerciseId === id),
              )
              .map(({ id, name, aliases, stats }) => ({
                label:
                  `${name} ${
                    aliases.length > 1
                      ? `(${new Intl.ListFormat("en-DK", {
                          type: "disjunction",
                        }).format(aliases)})`
                      : aliases[0]
                        ? `(${aliases[0]})`
                        : ""
                  }` + (stats ? ` (${stats.exerciseCount})` : ""),
                value: id,
              }))}
            onChange={(
              selected: OnChangeValue<{ label: string; value: number }, false>,
            ) => {
              if (!selected) return;

              append({
                id: new ObjectId().toString(),
                exerciseId: selected.value,
                sets: [],
              });
            }}
          />
        </div>
        <FormButtons
          isSubmitting={isSubmitting}
          onDelete={
            workout &&
            (async () => {
              if (!confirm("Are you sure you want to delete this?")) return;
              try {
                await deleteWorkout(workout.id);
              } catch (error) {
                console.error("Failed to delete workout:", error);
                setFailure("Couldn’t delete it, try again");
                return;
              }
              client.cache.evict({ id: client.cache.identify(workout) });
              dismiss();
            })
          }
          className={belowPopupClassName}
        >
          {saveError || failure ? (
            <div
              role="alert"
              className="absolute bottom-full left-2 mb-1.5 w-max max-w-[80vw] rounded-t-2xl border border-b-0 border-black/25 bg-[#edab00] px-3 py-1.5 text-base font-semibold text-black"
            >
              ⚠️ {failure ?? <>Couldn’t save: {saveError?.message}</>}
            </div>
          ) : null}
          {isDirty && !isEmpty ? (
            <>
              <SaveButton disabled={isSubmitting}>
                {workout ? "Update" : "Create"}
              </SaveButton>
              <button
                type="button"
                onClick={dismiss}
                className="cursor-pointer px-1"
              >
                Close
              </button>
            </>
          ) : null}
        </FormButtons>
      </form>
      <div>
        {isNonEmptyArray(dueSets) ? (
          <div>
            <b>Due Sets:</b>
            <NextSets
              user={user}
              nextSets={dueSets}
              onAddExerciseAction={handleAddExercise}
              onSnoozeGoalSetAction={handleSnoozeGoalSet}
            />
          </div>
        ) : null}
        {isNonEmptyArray(futureSets) ? (
          <div>
            <small>
              <b>Future Sets:</b>
              <NextSets
                user={user}
                nextSets={futureSets}
                onAddExerciseAction={handleAddExercise}
                showDueDate
              />
            </small>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function SetsForm({
  control,
  getValues,
  setValue,
  parentIndex,
  register,
  exercise,
  isDisabled = false,
  location,
  goalInputs,
}: {
  control: ReturnType<typeof useForm<WorkoutDataFormData>>["control"];
  register: ReturnType<typeof useForm<WorkoutDataFormData>>["register"];
  getValues: ReturnType<typeof useForm<WorkoutDataFormData>>["getValues"];
  setValue: ReturnType<typeof useForm<WorkoutDataFormData>>["setValue"];
  parentIndex: number;
  exercise: ExerciseData;
  isDisabled?: boolean;
  location?: GQLocation;
  /** Of the exercise's goal, if it has one */
  goalInputs?: { value?: number | null }[] | null;
}) {
  const {
    fields: sets,
    append,
    update,
    remove,
  } = useFieldArray({
    control,
    name: `exercises.${parentIndex}.sets`,
  });

  useEffect(() => {
    exercise.inputs.forEach((input, inputIndex) => {
      if (input.allowed_units && input.allowed_units.length > 1) return;

      const unit = input.metric_unit ?? input.allowed_units?.[0]?.name;

      sets.forEach((set, setIndex) => {
        if (set.inputs[inputIndex]!.unit === unit) return;

        update(setIndex, {
          ...set,
          inputs: set.inputs.map((setInput, setInputIndex) =>
            setInputIndex === inputIndex ? { ...setInput, unit } : setInput,
          ),
        });
      });
    });
  }, [exercise.inputs, sets, update]);

  const watchedSets = useWatch({
    control,
    name: `exercises.${parentIndex}.sets`,
  });

  const lastSet = watchedSets?.[watchedSets?.length - 1];

  // Holds and the like, which are timed while they're done
  const timeInputIndex = exercise.inputs.findIndex(
    (input) => input.type === InputType.Time && input.metric_unit === Unit.SEC,
  );
  const [timedSetId, setTimedSetId] = useState<string | null>(null);

  const boulderCircuits =
    exercise.id === 2001
      ? location?.boulderCircuits
          ?.filter((c) => !c.deletedAt || !isPast(c.deletedAt))
          .sort((a, b) =>
            a.gradeEstimate && b.gradeEstimate
              ? a.gradeEstimate - b.gradeEstimate
              : a.name.localeCompare(b.name),
          )
      : undefined;

  const showAttemptsInput =
    isClimbingExercise(exercise.id) &&
    watchedSets?.some(
      (set) =>
        (set.meta &&
          "attemptCount" in set.meta &&
          set.meta?.attemptCount &&
          Number(set.meta.attemptCount) >= 0) ||
        Number(set.inputs[2]?.value) === SendType.Attempt ||
        Number(set.inputs[2]?.value) === SendType.Top ||
        Number(set.inputs[2]?.value) === SendType.Zone,
    );

  const showZoneAttemptsInput =
    isClimbingExercise(exercise.id) &&
    watchedSets?.some(
      (set) =>
        (set.meta &&
          "zoneAttemptCount" in set.meta &&
          set.meta?.zoneAttemptCount &&
          Number(set.meta.zoneAttemptCount) >= 0) ||
        Number(set.inputs[2]?.value) === SendType.Zone ||
        location?.boulderCircuits?.some((c) => c.hasZones),
    );

  return (
    <table
      className={
        // Taller for a finger, and wider where a phone has the room
        "w-full max-w-md min-w-1/2 border-separate border-spacing-0.5 pointer-coarse:[&_button]:min-h-9 pointer-coarse:min-[360px]:[&_button]:min-w-7 pointer-coarse:[&_input]:min-h-9 pointer-coarse:[&_select]:min-h-9"
      }
    >
      <thead>
        <tr className="text-xs">
          <th className="text-base">
            <StealthButton
              disabled={isDisabled}
              onClick={() =>
                append({
                  id: new ObjectId().toString(),
                  createdAt: new Date(),
                  updatedAt: new Date(),
                  meta: lastSet?.meta,
                  inputs: exercise.inputs.map((input, inputIndex) => {
                    const lastSetInput = lastSet?.inputs[inputIndex];

                    return {
                      value: lastSetInput?.value ?? input.default_value ?? NaN,
                      assistType: lastSetInput?.assistType,
                      unit:
                        lastSetInput?.unit ??
                        input.metric_unit ??
                        input.allowed_units?.[0]?.name,
                    };
                  }),
                })
              }
              className="leading-0"
            >
              ➕
            </StealthButton>
          </th>
          {boulderCircuits?.length ? <th>Circuit</th> : null}
          {exercise.inputs.map((input, inputIndex) =>
            boulderCircuits?.length &&
            (input.type === InputType.Grade ||
              (input.display_name === "Hold Color" &&
                boulderCircuits?.every((c) => c.holdColor))) ? null : (
              // eslint-disable-next-line @eslint-react/no-array-index-key
              <th key={inputIndex}>
                {input.display_name}{" "}
                <small>
                  {input.allowed_units && input.allowed_units.length > 1 ? (
                    <select
                      disabled={isDisabled}
                      value={sets[0]?.inputs[inputIndex]?.unit ?? undefined}
                      className="flex-1 [font-size:inherit]"
                      onChange={(event) => {
                        const unit = event.target.value as Unit;
                        // Unlike in `sets`, these include what's been typed
                        const currentSets = getValues(
                          `exercises.${parentIndex}.sets`,
                        );
                        currentSets.forEach((set, setIndex) => {
                          update(setIndex, {
                            ...set,
                            updatedAt: new Date(),
                            inputs: set.inputs.map((setInput, setInputIndex) =>
                              setInputIndex === inputIndex
                                ? { ...setInput, unit }
                                : setInput,
                            ),
                          });
                        });
                      }}
                    >
                      {[...input.allowed_units]
                        .sort(
                          (a, b) =>
                            (a.name === input.metric_unit ? -1 : 1) -
                            (b.name === input.metric_unit ? -1 : 1),
                        )
                        .map((unit) => (
                          <option key={unit.name} value={unit.name}>
                            {unit.name}
                          </option>
                        ))}
                    </select>
                  ) : input.metric_unit?.toLowerCase() !==
                      input.display_name.toLowerCase() &&
                    input.type !== InputType.Options &&
                    input.type !== InputType.Grade ? (
                    <>
                      (
                      <span className="w-auto flex-1">{input.metric_unit}</span>
                      )
                    </>
                  ) : null}
                </small>
              </th>
            ),
          )}
          {showZoneAttemptsInput ? <th>aZ</th> : null}
          {showAttemptsInput ? <th>aT</th> : null}
        </tr>
      </thead>
      <tbody>
        {sets.map(({ id: fieldId, ...set }, index) => (
          <Fragment key={fieldId}>
            <tr className={index % 2 ? "bg-gray-100" : "bg-gray-300"}>
              <td width="1%">
                {isClimbingExercise(exercise.id) &&
                  watchedSets[index] &&
                  `${index + 1}.`}
              </td>
              {boulderCircuits?.length ? (
                <td width="20%">
                  <select
                    disabled={isDisabled}
                    {...register(
                      `exercises.${parentIndex}.sets.${index}.meta.boulderCircuitId`,
                      {
                        setValueAs: (v) =>
                          typeof v === "string" && v ? v : undefined,
                      },
                    )}
                    className="w-full"
                  >
                    <option value="">
                      ---{" "}
                      {location &&
                      getCircuitByLocationAndSetColor(
                        exercise,
                        watchedSets[index]!,
                        location?.boulderCircuits as LocationData["boulderCircuits"],
                      )
                        ? `("${
                            getCircuitByLocationAndSetColor(
                              exercise,
                              watchedSets[index]!,
                              location?.boulderCircuits as LocationData["boulderCircuits"],
                            )!.name
                          }" assumed)`
                        : null}
                    </option>
                    {boulderCircuits.map((c) => (
                      <option value={c.id} key={c.id}>
                        {colorNameToEmoji(c.holdColor) || c.name}
                      </option>
                    ))}
                  </select>
                </td>
              ) : null}
              <InputsForm
                register={register}
                getValues={getValues}
                setValue={setValue}
                parentIndex={parentIndex}
                setIndex={index}
                exercise={exercise}
                isDisabled={isDisabled}
                boulderCircuits={boulderCircuits}
              />
              {showZoneAttemptsInput ? (
                <td width="1%">
                  {location?.boulderCircuits?.find(
                    (bC) =>
                      bC.id === watchedSets[index]?.meta?.boulderCircuitId,
                  )?.hasZones ? (
                    <input
                      disabled={
                        isDisabled ||
                        Number(watchedSets[index]?.inputs[2]?.value ?? -1) ===
                          SendType.Flash
                      }
                      {...register(
                        `exercises.${parentIndex}.sets.${index}.meta.zoneAttemptCount`,
                        {
                          setValueAs: (v) =>
                            v === "" || Number.isNaN(Number(v))
                              ? undefined
                              : String(v),
                        },
                      )}
                      type="number"
                      onFocus={(e) => e.target.select()}
                      className="w-7 border-b-2 border-gray-200 text-right text-2xl leading-none focus:border-gray-500"
                    />
                  ) : null}
                </td>
              ) : null}
              {showAttemptsInput ? (
                <td width="1%">
                  <input
                    disabled={
                      isDisabled ||
                      Number(watchedSets[index]?.inputs[2]?.value ?? -1) ===
                        SendType.Flash
                    }
                    {...register(
                      `exercises.${parentIndex}.sets.${index}.meta.attemptCount`,
                      {
                        setValueAs: (v) =>
                          v === "" || Number.isNaN(Number(v))
                            ? undefined
                            : String(v),
                      },
                    )}
                    type="number"
                    onFocus={(e) => e.target.select()}
                    className="w-7 border-b-2 border-gray-200 text-right text-2xl leading-none focus:border-gray-500"
                  />
                </td>
              ) : null}
              {timeInputIndex !== -1 ? (
                <td width="1%">
                  <StealthButton
                    disabled={isDisabled}
                    title="Time it"
                    onClick={() => setTimedSetId(fieldId)}
                  >
                    ⏱️
                  </StealthButton>
                </td>
              ) : null}
              <td width="1%">
                <StealthButton
                  disabled={isDisabled}
                  onClick={() => {
                    // It's next to what's pressed for every set
                    if (confirm(`Delete set ${index + 1}?`)) remove(index);
                  }}
                >
                  🗑️
                </StealthButton>
              </td>
              <td width="1%">
                {set.comment != undefined ? (
                  <StealthButton
                    disabled={isDisabled}
                    onClick={() => {
                      const setState = getValues(
                        `exercises.${parentIndex}.sets.${index}`,
                      );

                      update(index, { ...setState, comment: null });
                    }}
                  >
                    ✍️
                  </StealthButton>
                ) : (
                  <StealthButton
                    disabled={isDisabled}
                    onClick={() => {
                      const setState = getValues(
                        `exercises.${parentIndex}.sets.${index}`,
                      );
                      update(index, { ...setState, comment: "" });
                    }}
                  >
                    ✍️
                  </StealthButton>
                )}
              </td>
              <td width="1%">
                <StealthButton
                  disabled={isDisabled}
                  onClick={() => {
                    const setState = getValues(
                      `exercises.${parentIndex}.sets.${index}`,
                    );

                    append({
                      ...setState,
                      id: new ObjectId().toString(),
                      createdAt: new Date(),
                      updatedAt: new Date(),
                      inputs: exercise.inputs.map((input, inputIndex) => {
                        const setInput = setState.inputs[inputIndex];

                        return {
                          value: setInput?.value ?? input.default_value ?? NaN,
                          assistType: setInput?.assistType,
                          unit:
                            setInput?.unit ??
                            input.metric_unit ??
                            input.allowed_units?.[0]?.name,
                        };
                      }),
                    });
                  }}
                >
                  ➕
                </StealthButton>
              </td>
            </tr>
            {timedSetId === fieldId ? (
              <tr>
                <td
                  colSpan={
                    exercise.inputs.length +
                    6 +
                    (boulderCircuits?.length ? 1 : 0)
                  }
                >
                  <SetTimer
                    target={goalInputs?.[timeInputIndex]?.value || undefined}
                    onCancel={() => setTimedSetId(null)}
                    onStop={(seconds) => {
                      const setKey =
                        `exercises.${parentIndex}.sets.${index}` as const;
                      const setState = getValues(setKey);
                      setValue(setKey, {
                        ...setState,
                        updatedAt: new Date(),
                        inputs: setState.inputs.map((setInput, inputIndex) =>
                          inputIndex === timeInputIndex
                            ? { ...setInput, value: seconds }
                            : setInput,
                        ),
                      });
                      setTimedSetId(null);
                    }}
                  />
                </td>
              </tr>
            ) : null}
            {set.comment != undefined ? (
              <tr className={index % 2 ? "bg-gray-200" : "bg-white"}>
                <td
                  colSpan={
                    exercise.inputs.length +
                    5 +
                    (boulderCircuits?.length ? 1 : 0)
                  }
                >
                  <textarea
                    disabled={isDisabled}
                    {...register(
                      `exercises.${parentIndex}.sets.${index}.comment`,
                    )}
                    className="w-full border-b-2 border-gray-200 text-xs focus:border-gray-500"
                  />
                </td>
              </tr>
            ) : null}
          </Fragment>
        ))}
      </tbody>
      {lastSet?.updatedAt ? (
        <tfoot>
          <tr>
            <td colSpan={exercise.inputs.length + 5}>
              <TimeSince date={lastSet.updatedAt} />
            </td>
          </tr>
        </tfoot>
      ) : null}
    </table>
  );
}

function TimeSince({ date }: { date: Date }) {
  useNow(1000);

  return (
    <small className="italic">
      Last updated{" "}
      <span className="tabular-nums">
        {formatDistanceToNowStrict(date, { addSuffix: true })}
      </span>
    </small>
  );
}

function InputsForm({
  parentIndex,
  setIndex,
  register,
  getValues,
  setValue,
  exercise,
  isDisabled = false,
  boulderCircuits,
}: {
  register: ReturnType<typeof useForm<WorkoutDataFormData>>["register"];
  getValues: ReturnType<typeof useForm<WorkoutDataFormData>>["getValues"];
  setValue: ReturnType<typeof useForm<WorkoutDataFormData>>["setValue"];
  parentIndex: number;
  setIndex: number;
  exercise: ExerciseData;
  isDisabled?: boolean;
  boulderCircuits?: GQBoulderCircuit[];
}) {
  const updateSet = () => {
    const setKey = `exercises.${parentIndex}.sets.${setIndex}` as const;

    setValue(setKey, {
      ...getValues(setKey),
      updatedAt: new Date(),
    });
  };
  const onChange = useEvent(() => updateSet());

  return exercise.inputs.map((input, index) =>
    boulderCircuits?.length &&
    (input.type === InputType.Grade ||
      (input.display_name === "Hold Color" &&
        boulderCircuits?.every((c) => c.holdColor))) ? null : (
      // eslint-disable-next-line @eslint-react/no-array-index-key
      <td key={index}>
        {input.display_name === "Hold Color" &&
        boulderCircuits?.find(
          (bC) =>
            bC.id ===
            getValues(
              `exercises.${parentIndex}.sets.${setIndex}.meta.boulderCircuitId`,
            ),
        )?.holdColor ? null : (
          <>
            {input.type === InputType.Options && input.options ? (
              <select
                disabled={isDisabled}
                {...register(
                  `exercises.${parentIndex}.sets.${setIndex}.inputs.${index}.value`,
                  {
                    onChange: () => {
                      if (exercise.id === 2001 && index === 2) {
                        const setKey =
                          `exercises.${parentIndex}.sets.${setIndex}` as const;
                        const setState = getValues(setKey);
                        const sendType: SendType = Number(
                          setState.inputs[2]?.value ?? -1,
                        );

                        if (sendType === SendType.Flash) {
                          setValue(setKey, {
                            ...setState,
                            meta: { ...setState.meta, attemptCount: 1 },
                          });
                        } else if (sendType === SendType.Top) {
                          if (
                            !setState.meta?.attemptCount ||
                            Number(setState.meta.attemptCount) <= 1
                          ) {
                            setValue(setKey, {
                              ...setState,
                              meta: { ...setState.meta, attemptCount: 2 },
                            });
                          }
                        }
                      }
                      onChange();
                    },
                  },
                )}
                className="w-full min-w-9"
              >
                {input.hidden_by_default ? <option value="">---</option> : null}
                {input.options.map((option, i) => (
                  <option key={option.value} value={i}>
                    {input.display_name === "Hold Color"
                      ? colorNameToEmoji(option.value)
                      : input.display_name === "Send"
                        ? option.value === "flash"
                          ? "⚡️"
                          : option.value === "top"
                            ? "■"
                            : option.value === "zone"
                              ? "◪"
                              : option.value === "repeat"
                                ? "🔁"
                                : option.value === "attempt"
                                  ? "□"
                                  : option.value
                        : option.value}
                  </option>
                ))}
              </select>
            ) : null}
            {input.type === InputType.Weightassist && input.options ? (
              <select
                disabled={isDisabled}
                {...register(
                  `exercises.${parentIndex}.sets.${setIndex}.inputs.${index}.assistType`,
                  {
                    setValueAs: (v) =>
                      typeof v === "string" && v ? v : undefined,
                    onChange,
                  },
                )}
                className={
                  input.type === InputType.Weightassist ? "w-3/5" : "w-full"
                }
              >
                {input.hidden_by_default ? <option value="">---</option> : null}
                {input.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.value}
                  </option>
                ))}
              </select>
            ) : null}
            {input.type !== InputType.Options ? (
              input.type === InputType.Grade ? (
                <select
                  disabled={isDisabled}
                  {...register(
                    `exercises.${parentIndex}.sets.${setIndex}.inputs.${index}.value`,
                    { onChange },
                  )}
                  className="w-full"
                >
                  {input.hidden_by_default ? (
                    <option value="">---</option>
                  ) : null}
                  {frenchRounded.data.map(({ value, name }) => (
                    <option key={value} value={value}>
                      {name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  disabled={isDisabled}
                  {...register(
                    `exercises.${parentIndex}.sets.${setIndex}.inputs.${index}.value`,
                    { onChange },
                  )}
                  type="number"
                  onFocus={(e) => e.target.select()}
                  step={input.metric_unit === Unit.Reps ? "1" : "0.01"}
                  className={
                    "border-b-2 border-gray-200 text-right text-2xl leading-none focus:border-gray-500 " +
                    (input.type === InputType.Weightassist ? "w-2/5" : "w-full")
                  }
                  onKeyDown={(e) => {
                    const input = e.currentTarget;
                    const formElements = input.form?.elements;
                    if (!formElements) return;
                    if (e.key == "Enter") {
                      const followingFormElements = Array.from(
                        formElements,
                      ).slice(Array.from(formElements).indexOf(input) + 1);

                      for (const element of followingFormElements) {
                        if (
                          element instanceof HTMLInputElement &&
                          element.type === "number"
                        ) {
                          e.preventDefault();
                          e.stopPropagation();

                          element.focus();
                          break;
                        }
                      }
                    }
                  }}
                />
              )
            ) : null}
          </>
        )}
      </td>
    ),
  );
}
