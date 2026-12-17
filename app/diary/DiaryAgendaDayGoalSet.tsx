"use client";
import { useMutation } from "@apollo/client/react";
import { faDumbbell } from "@fortawesome/free-solid-svg-icons";
import { addHours, formatDuration, max, min } from "date-fns";
import { gql } from "graphql-tag";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { showCouldntSave } from "../../components/CouldntSave";
import { ExerciseName } from "../../components/ExerciseName";
import SourceWidget from "../../components/SourceWidget";
import {
  type GQExerciseInfo,
  type GQLocation,
  type GQGoalSet,
  type GQWorkout,
  SetNextSetLocationDocument,
  SnoozeExerciseScheduleDocument,
  UnsnoozeExerciseScheduleDocument,
} from "../../graphql.generated/graphql";
import { useCurrentTime, useClickOutside } from "../../hooks";
import { useUserPosition } from "../../hooks/useUserPosition";
import { sortNearbyFirst } from "../../models/nearby";
import { addDurationToDate, isClimbingExercise } from "../../models/workout";
import { exerciseIdToDataSourceMapping } from "../../sources/dataSource";
import {
  type cotemporality,
  dateToString,
  dayStartHour,
  epoch,
  isUTCMidnight,
  startOfDayButItRespectsDayStartHour,
} from "../../utils";
import { DiaryAgendaDayEntry } from "./DiaryAgendaDayEntry";
import { SnoozeButton } from "./SnoozeButton";
import {
  getCyclesOverdue,
  getJournalEntryPrincipalDate,
  getSnoozedExerciseSchedule,
  scrollIntoView,
} from "./diaryUtils";
import { WorkoutEntryExerciseSetRow } from "./WorkoutEntryExerciseSetRow";

// eslint-disable-next-line @typescript-eslint/no-unused-expressions
gql`
  mutation SnoozeExerciseSchedule($input: SnoozeExerciseScheduleInput!) {
    snoozeExerciseSchedule(input: $input) {
      exerciseSchedule {
        id
        exerciseId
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
        nextSet {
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
  }
`;

// eslint-disable-next-line @typescript-eslint/no-unused-expressions
gql`
  mutation UnsnoozeExerciseSchedule($input: UnsnoozeExerciseScheduleInput!) {
    unsnoozeExerciseSchedule(input: $input) {
      exerciseSchedule {
        id
        exerciseId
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
        nextSet {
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
  }
`;

// eslint-disable-next-line @typescript-eslint/no-unused-expressions
gql`
  mutation SetNextSetLocation($input: SetNextSetLocationInput!) {
    setNextSetLocation(input: $input) {
      exerciseSchedule {
        id
        locationId
        nextSet {
          id
          locationId
          usualLocationId
        }
      }
    }
  }
`;

/** Where a goal set's done, for a new workout to start out at */
const toLocationSearch = (goalSet: GQGoalSet) =>
  goalSet.locationId ? `&locationId=${goalSet.locationId}` : "";

/** How often it's done, to what goal, and how that goes up or down */
function GoalSetProgram({ goalSet }: { goalSet: GQGoalSet }) {
  const { frequency, workingSets, workingReps } = goalSet.exerciseSchedule;
  const { days } = frequency;
  const isOnlyDays =
    days &&
    !frequency.years &&
    !frequency.months &&
    !frequency.weeks &&
    !frequency.hours &&
    !frequency.minutes &&
    !frequency.seconds;
  // A whole number of times in a week or two reads better than a fraction of days
  const isWhole = (n: number) => Math.abs(n - Math.round(n)) < 0.01;
  const timesAWeek = days ? Math.round(7 / days) : 0;
  const how = !isOnlyDays
    ? `Every ${formatDuration({
        years: frequency.years ?? undefined,
        months: frequency.months ?? undefined,
        weeks: frequency.weeks ?? undefined,
        days: frequency.days ?? undefined,
        hours: frequency.hours ?? undefined,
        minutes: frequency.minutes ?? undefined,
        seconds: frequency.seconds ?? undefined,
      })}`
    : days === 7
      ? "Once a week"
      : Number.isInteger(days)
        ? days === 1
          ? "Every day"
          : `Every ${days} days`
        : isWhole(7 / days)
          ? timesAWeek === 2
            ? "Twice a week"
            : `${timesAWeek} times a week`
          : isWhole(14 / days)
            ? `${Math.round(14 / days)} times every 2 weeks`
            : `Every ${+days.toFixed(1)} days`;

  const isClimbing = isClimbingExercise(goalSet.exerciseId);
  const goal = isClimbing
    ? workingSets && `${workingSets} sends`
    : workingSets && workingReps
      ? `${workingSets}×${workingReps}`
      : workingSets
        ? `${workingSets} sets`
        : workingReps && `${workingReps} reps in all`;

  // How much this one's up or down from the last one
  const change = goalSet.effortChange?.value;
  const unit = goalSet.effortChange?.unit
    ? ` ${goalSet.effortChange.unit}`
    : "";
  const trend = change
    ? change > 0
      ? `📈 +${change}${unit}`
      : `📉 −${-change}${unit}`
    : null;

  return (
    <p className="text-center text-sm text-black/70">
      {[how, goal].filter(Boolean).join(" · ")}
      {trend ? ` ${trend}` : ""}{" "}
      <Link
        prefetch={false}
        href={`/diary/exercises/${goalSet.exerciseId}?scheduleId=${goalSet.exerciseSchedule.id}`}
        title="Edit schedule"
        aria-label="Edit schedule"
      >
        ✏️
      </Link>
    </p>
  );
}

export function DiaryAgendaDayGoalSet({
  dayRange,
  goalSet,
  exerciseInfo,
  workouts,
  locations,
  cotemporalityOfSurroundingEvent,
  timeZone,
  ...props
}: {
  dayRange: { start: Date; end: Date };
  goalSet: GQGoalSet;
  exerciseInfo: GQExerciseInfo;
  workouts?: GQWorkout[];
  locations?: GQLocation[];
  cotemporalityOfSurroundingEvent?: ReturnType<typeof cotemporality> | null;
  timeZone: string;
} & React.HTMLAttributes<HTMLDivElement>) {
  const [isActive, setIsActive] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const onClickOutside = () => setIsActive(false);
  useClickOutside(ref, onClickOutside);
  const router = useRouter();
  const now = useCurrentTime();
  const { position } = useUserPosition();

  const [snoozeExerciseSchedule] = useMutation(SnoozeExerciseScheduleDocument, {
    onError: showCouldntSave,
  });

  const [unsnoozeExerciseSchedule] = useMutation(
    UnsnoozeExerciseScheduleDocument,
    { onError: showCouldntSave },
  );
  const [setNextSetLocation, { loading: isMoving }] = useMutation(
    SetNextSetLocationDocument,
    { onError: showCouldntSave },
  );
  // Where it's done unless it's moved
  const defaultLocationId =
    goalSet.exerciseSchedule.locationId ?? goalSet.usualLocationId;
  // Its own places first: where it's scheduled, usually done and moved to
  const topLocationIds = [
    goalSet.exerciseSchedule.locationId,
    goalSet.usualLocationId,
    goalSet.locationId,
  ];
  const locationRank = (id: string) =>
    topLocationIds.indexOf(id) + 1 || topLocationIds.length + 1;

  const handleIconClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      // Hidden exercises cannot be manually logged
      if (exerciseInfo.isHidden) return;

      // Done now, even if it's due later: a workout dated later doesn't count
      // until then, so the goal set would stay
      const dateStr = dateToString(
        startOfDayButItRespectsDayStartHour(min([dayRange.start, new Date()])),
      );
      const searchStr = `exerciseScheduleId=${goalSet.exerciseSchedule.id}${toLocationSearch(goalSet)}`;
      router.push(`/diary/${dateStr}/workout?${searchStr}`);
    },
    [goalSet, exerciseInfo.isHidden, router, dayRange.start],
  );

  const cyclesOverdue = getCyclesOverdue({
    lastDoneAt: goalSet.lastWorkedOutAt,
    dueOn: goalSet.dueOn,
    frequency: goalSet.exerciseSchedule.frequency,
    dayStart: dayRange.start,
  });

  return (
    <DiaryAgendaDayEntry
      userTimeZone={timeZone}
      isDraggable
      date={getJournalEntryPrincipalDate(goalSet).start}
      entry={goalSet}
      cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEvent}
      {...props}
      icon={faDumbbell}
      onIconClick={handleIconClick}
      contentClassName={"flex items-center gap-1"}
    >
      <div
        ref={ref}
        className={
          "relative items-stretch justify-center rounded-md border border-black/20 bg-white transition-shadow " +
          (isActive ? "grid grid-cols-[1fr_auto]" : "flex cursor-pointer")
        }
        onClick={() => setIsActive(true)}
      >
        <div
          className={
            "h-full self-stretch px-1.5 py-0.5 text-left text-[1rem] font-medium " +
            (isActive
              ? "rounded-l-[5px] rounded-b-none "
              : "rounded-l-[5px] ") +
            (goalSet.nextWorkingSetInputs?.length || goalSet.nextWorkingSets
              ? ""
              : " rounded-r-[5px]")
          }
        >
          {!isActive ? (
            <ExerciseName exerciseInfo={exerciseInfo} />
          ) : (
            <Link
              prefetch={false}
              href={`/diary/exercises/${exerciseInfo.id}`}
              className="hover:underline"
            >
              <ExerciseName exerciseInfo={exerciseInfo} />
            </Link>
          )}
        </div>
        {goalSet.nextWorkingSetInputs?.length || goalSet.nextWorkingSets ? (
          <div
            className={
              "flex items-center justify-center self-stretch border-l border-l-black/20 px-1.5 text-xs " +
              (isActive ? "rounded-br-none" : "rounded-br-[5px]")
            }
          >
            <table className="w-auto max-w-0">
              <tbody>
                <WorkoutEntryExerciseSetRow
                  exercise={exerciseInfo}
                  set={{
                    __typename: "WorkoutSet",
                    id: goalSet.id,
                    inputs: goalSet.nextWorkingSetInputs ?? [],
                  }}
                  repeatCount={goalSet.nextWorkingSets}
                />
              </tbody>
            </table>
          </div>
        ) : null}
        {isActive && (
          <div
            ref={scrollIntoView}
            className="col-span-full flex flex-col gap-1 rounded-b-[5px] border-t border-black/20 bg-white p-1"
          >
            <GoalSetProgram goalSet={goalSet} />
            <div className="flex flex-wrap items-center justify-center gap-1">
              {exerciseInfo.isHidden ? null : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    const select = e.currentTarget.querySelector(
                      "select",
                    ) as HTMLSelectElement;
                    const selectedExistingWorkout = select.value || null;

                    const dateStr = dateToString(
                      startOfDayButItRespectsDayStartHour(new Date()),
                    );
                    const searchStr = `exerciseScheduleId=${goalSet.exerciseSchedule.id}`;
                    router.push(
                      selectedExistingWorkout
                        ? `/diary/${dateStr}/workout/${selectedExistingWorkout}?${searchStr}`
                        : `/diary/${dateStr}/workout?${searchStr}${toLocationSearch(goalSet)}`,
                    );
                  }}
                  className={
                    "text-md cursor-pointer rounded-xl bg-green-500/80 px-2 py-1 leading-none font-semibold text-white disabled:bg-gray-200 disabled:opacity-50"
                  }
                >
                  Do now{" "}
                  <select
                    // The workout already started where it's done
                    defaultValue={
                      (goalSet.locationId &&
                        workouts?.find(
                          ({ locationId }) => locationId === goalSet.locationId,
                        )?.id) ||
                      ""
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                    }}
                    className="ml-1 rounded-md border border-black/5 bg-white px-1 py-0.5 text-black"
                  >
                    <option value="">in new workout</option>
                    {workouts?.map((workout) => {
                      const location = locations?.find(
                        (loc) => loc.id === workout.locationId,
                      );

                      return (
                        <option value={workout.id} key={workout.id}>
                          at {location ? location.name : "Unknown location"}
                        </option>
                      );
                    })}
                  </select>
                </button>
              )}
              <SnoozeButton
                from={max([goalSet.dueOn, now])}
                onSnooze={(snoozedUntil) =>
                  void snoozeExerciseSchedule({
                    variables: {
                      input: {
                        exerciseScheduleId: goalSet.exerciseSchedule.id,
                        snoozedUntil,
                      },
                    },
                    optimisticResponse: {
                      snoozeExerciseSchedule: {
                        __typename: "SnoozeExerciseSchedulePayload",
                        // @ts-expect-error -- I don't fucking care, deep required is a pain to type.
                        exerciseSchedule: getSnoozedExerciseSchedule(
                          goalSet,
                          snoozedUntil,
                          snoozedUntil,
                        ),
                      },
                    },
                  })
                }
                className={
                  "text-md cursor-pointer rounded-xl bg-yellow-500/80 px-2 py-1 leading-none font-semibold text-white disabled:bg-gray-200 disabled:opacity-50"
                }
              />
              {goalSet.exerciseSchedule.snoozedUntil &&
              goalSet.exerciseSchedule.snoozedUntil > now ? (
                <button
                  type="button"
                  onClick={() =>
                    void unsnoozeExerciseSchedule({
                      variables: {
                        input: {
                          exerciseScheduleId: goalSet.exerciseSchedule.id,
                        },
                      },
                      optimisticResponse: {
                        unsnoozeExerciseSchedule: {
                          __typename: "UnsnoozeExerciseSchedulePayload",
                          // @ts-expect-error -- I don't fucking care, deep required is a pain to type.
                          exerciseSchedule: getSnoozedExerciseSchedule(
                            goalSet,
                            null,
                            addDurationToDate(
                              (goalSet?.lastWorkedOutAt &&
                              isUTCMidnight(goalSet.lastWorkedOutAt)
                                ? addHours(
                                    goalSet.lastWorkedOutAt,
                                    dayStartHour,
                                  )
                                : goalSet.lastWorkedOutAt) || epoch,
                              goalSet.exerciseSchedule.frequency,
                            ),
                          ),
                        },
                      },
                    })
                  }
                  className="text-md cursor-pointer rounded-xl bg-red-500/80 px-2 py-1 leading-none font-semibold text-white"
                >
                  Unsnooze
                </button>
              ) : null}
            </div>
            {locations?.length ? (
              <label className="flex items-center justify-center gap-1 text-sm text-black/60">
                Done at
                <select
                  aria-label="Done at"
                  value={
                    goalSet.locationId !== defaultLocationId
                      ? (goalSet.locationId ?? "")
                      : ""
                  }
                  disabled={isMoving}
                  onChange={(e) =>
                    void setNextSetLocation({
                      variables: {
                        input: {
                          exerciseScheduleId: goalSet.exerciseSchedule.id,
                          locationId: e.target.value || null,
                        },
                      },
                    })
                  }
                  className="rounded-md border border-black/10 bg-white px-1 py-0.5 text-black"
                >
                  {locations.some(
                    ({ id }) => id === defaultLocationId,
                  ) ? null : (
                    <option value="">Anywhere</option>
                  )}
                  {sortNearbyFirst(locations, position)
                    .sort((a, b) => locationRank(a.id) - locationRank(b.id))
                    .map(({ id, name }) => {
                      const marks = [
                        id === goalSet.exerciseSchedule.locationId &&
                          "scheduled",
                        id === goalSet.usualLocationId && "usual",
                      ].filter(Boolean);
                      return (
                        <option
                          key={id}
                          value={id === defaultLocationId ? "" : id}
                        >
                          {name}
                          {marks.length ? ` (${marks.join(", ")})` : ""}
                        </option>
                      );
                    })}
                </select>
              </label>
            ) : null}
            {goalSet.exerciseId in exerciseIdToDataSourceMapping &&
            exerciseIdToDataSourceMapping[goalSet.exerciseId] ? (
              <div className="border-t border-black/10 pt-1 empty:hidden">
                {exerciseIdToDataSourceMapping[goalSet.exerciseId]?.map(
                  (source) => (
                    <SourceWidget key={source} dataSource={source} />
                  ),
                )}
              </div>
            ) : null}
          </div>
        )}
      </div>
      {cyclesOverdue !== null && cyclesOverdue >= 1 && (
        <span className="text-[0.666rem] whitespace-nowrap text-red-400 tabular-nums opacity-75">
          {Math.floor(cyclesOverdue)}x overdue
        </span>
      )}
    </DiaryAgendaDayEntry>
  );
}
