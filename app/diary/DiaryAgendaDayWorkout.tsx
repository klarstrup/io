"use client";
import { useCurrentTime } from "../../hooks";
import { faDumbbell } from "@fortawesome/free-solid-svg-icons";
import { max, min } from "date-fns";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MouseEvent, useCallback } from "react";
import { twMerge } from "tailwind-merge";
import { ExerciseName } from "../../components/ExerciseName";
import type {
  GQWorkout,
  GQWorkoutExercise,
  GQWorkoutSet,
} from "../../graphql.generated/graphql";
import type { LocationData } from "../../models/location";
import {
  ClimbingStats,
  isClimbingExercise,
  WorkoutSource,
} from "../../models/workout";
import { cotemporality } from "../../utils";
import { DiaryAgendaDayEntry } from "./DiaryAgendaDayEntry";
import { WorkoutEntryExercise } from "./WorkoutEntryExercise";
import { getJournalEntryPrincipalDate } from "./diaryUtils";

export function DiaryAgendaDayWorkout({
  location,
  workout,
  workoutDateStr,
  timeZone,
  cotemporalityOfSurroundingEvent,
  className,
}: {
  location?: LocationData | null;
  workout: GQWorkout;
  workoutDateStr: string;
  timeZone: string;
  cotemporalityOfSurroundingEvent?: ReturnType<typeof cotemporality> | null;
  className?: string;
}) {
  const now = useCurrentTime();
  const router = useRouter();

  const handleIconClick = useCallback(
    (e: MouseEvent) => {
      if (workout.source === WorkoutSource.Self || !workout.source) {
        const url = `/diary/${workoutDateStr}/workout/${workout.id}` as const;
        if (e.getModifierState("Meta")) {
          window.open(url, "_blank");
        } else {
          router.push(url);
        }
      }
    },
    [router, workoutDateStr, workout.id, workout.source],
  );

  return (
    <DiaryAgendaDayEntry
      isDraggable
      date={getJournalEntryPrincipalDate(workout).start}
      userTimeZone={timeZone}
      entry={workout}
      icon={faDumbbell}
      cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEvent}
      cotemporality={cotemporality(
        {
          start: min([
            workout.workedOutAt,
            ...workout.exercises
              .flatMap((we) => we.sets.map((s) => s.createdAt))
              .filter(Boolean),
          ]),
          end: max([
            workout.workedOutAt,
            ...workout.exercises
              .flatMap((we) => we.sets.map((s) => s.updatedAt))
              .filter(Boolean),
          ]),
        },
        now,
      )}
      onIconClick={handleIconClick}
    >
      <div
        className={twMerge(
          "inline-flex flex-col items-start gap-1",
          workout.source === WorkoutSource.Self
            ? "rounded-[5px] border border-black/20 bg-white px-1"
            : "",
          workout.exercises.some((we) => isClimbingExercise(we.exerciseId))
            ? "w-full"
            : "",
          className,
        )}
      >
        {workout.exercises.filter((we) => !isClimbingExercise(we.exerciseId))
          .length ? (
          <div className={"flex flex-row flex-wrap gap-1"}>
            {workout.exercises
              .filter((we) => !isClimbingExercise(we.exerciseId))
              .map((we) => (
                <DiaryAgendaDayWorkoutSet
                  key={we.exerciseId}
                  workout={workout}
                  workoutExercise={we}
                  location={location}
                />
              ))}
          </div>
        ) : null}
        {workout.exercises
          .filter((we) => isClimbingExercise(we.exerciseId))
          .map((we) => (
            <div
              key={we.exerciseId}
              className={
                "w-full" +
                (workout.source === WorkoutSource.Self ? " pb-1" : "")
              }
            >
              <DiaryAgendaDayWorkoutSet
                key={we.exerciseId}
                workout={workout}
                workoutExercise={we}
                location={location}
              />
            </div>
          ))}
      </div>
    </DiaryAgendaDayEntry>
  );
}

export function DiaryAgendaDayWorkoutSet({
  workout,
  workoutExercise,
  location,
}: {
  workout: GQWorkout;
  workoutExercise: GQWorkoutExercise;
  location?: LocationData | null;
}) {
  const { exerciseInfo } = workoutExercise;

  const setsWithLocation = workoutExercise.sets.map(
    (set) =>
      [
        {
          ...set,
          meta: (set.meta?.reduce((acc, curr) => {
            acc[curr.key] = curr.value;
            return acc;
          }, {}) || {}) as GQWorkoutSet["meta"],
        },
        location?.boulderCircuits,
        workout,
      ] as const,
  );

  return (
    <div className="flex flex-col">
      <div
        className={
          "flex flex-col flex-wrap items-stretch justify-center leading-tight " +
          (!isClimbingExercise(workoutExercise.exerciseId) &&
          workout.source === WorkoutSource.Self
            ? " px-1"
            : "") +
          (workout.source === WorkoutSource.Self ? " text-sm" : "")
        }
      >
        <div
          className={
            "flex items-baseline gap-2 text-center" +
            (isClimbingExercise(exerciseInfo.id)
              ? " justify-start"
              : " justify-center")
          }
        >
          <Link prefetch={false} href={`/diary/exercises/${exerciseInfo.id}`}>
            {workoutExercise.displayName || (
              <ExerciseName exerciseInfo={exerciseInfo} />
            )}
          </Link>
          {isClimbingExercise(exerciseInfo.id) ? (
            <ClimbingStats setAndLocationPairs={setsWithLocation} />
          ) : null}
        </div>
      </div>
      {setsWithLocation.length > 0 ? (
        <div
          className={
            "flex flex-1 items-start justify-center text-xs " +
            (workout.source === WorkoutSource.Self &&
            !isClimbingExercise(exerciseInfo.id)
              ? " border-t border-t-black/20 px-1"
              : "")
          }
        >
          <WorkoutEntryExercise
            exercise={exerciseInfo}
            setsWithLocations={setsWithLocation}
            exerciseIndex={0}
            exerciseSetPRs={
              workoutExercise.setPRs ? [workoutExercise.setPRs] : undefined
            }
          />
        </div>
      ) : null}
    </div>
  );
}
