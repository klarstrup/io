"use client";
import { useApolloClient, useQuery } from "@apollo/client/react";
import { compareDesc, isFuture } from "date-fns";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import Select, { OnChangeValue } from "react-select";
import {
  createUserExerciseSchedule,
  updateUserExerciseSchedule,
} from "../app/diary/actions";
import { UserLocationsDocumentDocument } from "../graphql.generated/graphql";
import { exercises, exercisesById } from "../models/exercises";
import { InputType } from "../models/exercises.types";
import type {
  ITodoSchedule,
  ITodoScheduleWithExerciseProgram,
  IUser,
} from "../models/user";
import { IWorkoutExercisesView } from "../models/workout.server";
import type { ExerciseSchedule } from "../sources/fitocracy";
import { epoch } from "../utils";
import { ExerciseName } from "./ExerciseName";
import { FieldSetY } from "./FieldSet";
import {
  dateToInputDate,
  FrequencySelect,
  ScheduleCells,
  ScheduleHeaderCells,
  ScheduleSelectInput,
  startOfDayOrNull,
} from "./ScheduleTable";

/** Unlike `valueAsNumber`, which makes an empty input NaN, which GraphQL rejects */
const numberOrNull = {
  setValueAs: (value: string | number | null) =>
    value === "" || value === null ? null : Number(value),
};

const exerciseScheduleForForm = (
  exerciseSchedule?: ITodoScheduleWithExerciseProgram,
) => ({
  ...exerciseSchedule,
  snoozedUntil:
    exerciseSchedule?.snoozedUntil && isFuture(exerciseSchedule.snoozedUntil)
      ? dateToInputDate(exerciseSchedule.snoozedUntil)
      : undefined,
});

function UserStuffWorkoutScheduleForm({
  user,
  exerciseSchedule,
  onDismiss,
}: {
  user: IUser;
  exerciseSchedule: ITodoScheduleWithExerciseProgram;
  onDismiss: () => void;
}) {
  const client = useApolloClient();
  const router = useRouter();
  const locations = useQuery(UserLocationsDocumentDocument).data?.user
    ?.locations;
  const {
    handleSubmit,
    register,
    reset,
    setError,
    formState: { dirtyFields, errors, isDirty, isSubmitting },
  } = useForm<ITodoScheduleWithExerciseProgram>({
    defaultValues: exerciseScheduleForForm(exerciseSchedule),
  });

  const exercise = exercisesById.get(
    exerciseSchedule.exerciseProgram.exerciseId,
  );
  if (!exercise) {
    throw new Error(
      `Exercise with ID ${exerciseSchedule.exerciseProgram.exerciseId} not found`,
    );
  }
  return (
    <form
      onSubmit={handleSubmit(async (data) => {
        const newSchedule = await updateUserExerciseSchedule(
          user.id,
          exerciseSchedule.id,
          {
            ...data,
            // The form only has its date, not the time of day
            snoozedUntil:
              (dirtyFields.snoozedUntil
                ? data.snoozedUntil
                : exerciseSchedule.snoozedUntil
              )?.toISOString() ?? null,
          },
        ).catch(console.error);
        if (!newSchedule) {
          setError("root", { message: "Couldn’t save, try again" });
          return;
        }

        reset(
          exerciseScheduleForForm(
            newSchedule as ITodoScheduleWithExerciseProgram,
          ),
        );
        router.refresh();
        await client.refetchQueries({ include: "all" });
        onDismiss();
      })}
    >
      <FieldSetY
        legend={
          <div className="-ml-2 flex flex-1 gap-1 text-sm font-semibold">
            <button
              type="button"
              onClick={() => {
                reset(exerciseScheduleForForm(exerciseSchedule));
                onDismiss();
              }}
              disabled={isSubmitting}
              className="cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancel
            </button>
            <Link
              href={`/diary/exercises/${exercise.id}`}
              style={{ color: "#edab00" }}
            >
              <ExerciseName exerciseInfo={exercise} />
            </Link>
            <label>
              <input type="checkbox" {...register("enabled")} /> Enabled
            </label>
          </div>
        }
        className="flex flex-col gap-1"
      >
        <div className="grid grid-cols-2 gap-1 text-sm">
          <label className="flex gap-1">
            Snoozed until:
            <input
              type="date"
              {...register(`snoozedUntil`, startOfDayOrNull)}
              className={"border-b-2 border-gray-200 focus:border-gray-500"}
            />
          </label>
          {/* Only with its options, or it would start out blank and save that */}
          {locations ? (
            <label className="flex gap-1">
              Location:
              <select {...register("locationId")} className="min-w-0 flex-1">
                <option value="">Anywhere</option>
                {locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="col-[span_2] flex gap-1">
            Frequency:
            <FrequencySelect
              {...register(`frequency.days`, { valueAsNumber: true })}
              currentDays={exerciseSchedule.frequency.days}
            />
          </label>
          <label className="flex gap-1">
            Sets:
            <input
              type="number"
              {...register(`exerciseProgram.workingSets`, numberOrNull)}
              className="w-full"
            />
          </label>
          {exercise.inputs.some((input) => input.type === InputType.Reps) &&
          !exercise.inputs.every((input) => input.type === InputType.Reps) ? (
            <>
              <label className="flex gap-1">
                Reps:
                <input
                  type="number"
                  {...register(`exerciseProgram.workingReps`, numberOrNull)}
                  className="w-full"
                />
              </label>
            </>
          ) : null}
          {exercise.inputs.some(
            (input) =>
              input.type === InputType.Weight ||
              input.type === InputType.Weightassist ||
              input.type === InputType.Time ||
              input.type === InputType.Reps,
          ) ? (
            <>
              <label className="flex gap-1">
                Base Effort:
                <input
                  type="number"
                  step={0.01}
                  {...register(`exerciseProgram.baseWeight`, numberOrNull)}
                  className="w-full"
                />
                {
                  exercise.inputs.find(
                    (input) =>
                      input.type === InputType.Weight ||
                      input.type === InputType.Weightassist ||
                      input.type === InputType.Time ||
                      input.type === InputType.Reps,
                  )?.metric_unit
                }
              </label>
              <label className="flex gap-1">
                Increment:
                <input
                  type="number"
                  step={0.01}
                  {...register(`exerciseProgram.increment`, numberOrNull)}
                  className="w-full"
                />
                {
                  exercise.inputs.find(
                    (input) =>
                      input.type === InputType.Weight ||
                      input.type === InputType.Weightassist ||
                      input.type === InputType.Time ||
                      input.type === InputType.Reps,
                  )?.metric_unit
                }
              </label>
              <label className="flex gap-1">
                Deload:
                <input
                  type="number"
                  step={0.01}
                  {...register(`exerciseProgram.deloadFactor`, numberOrNull)}
                  className="w-full"
                />
              </label>
            </>
          ) : null}
        </div>
        {errors.root ? (
          <div role="alert" className="text-xs text-red-600">
            {errors.root.message}
          </div>
        ) : null}
        <button
          type="submit"
          disabled={!isDirty || isSubmitting}
          className="self-start rounded bg-blue-500 px-3 py-1 text-sm text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          Save
        </button>
      </FieldSetY>
    </form>
  );
}

export default function UserStuffWorkoutSchedulesForm({
  user,
  exercisesStats,
  exerciseId,
  editingScheduleId,
}: {
  user: IUser;
  exercisesStats: IWorkoutExercisesView[];
  exerciseId?: number;
  /** The schedule to start out editing */
  editingScheduleId?: string;
}) {
  const router = useRouter();
  const exerciseSchedules =
    user.todoSchedules?.filter(
      (
        schedule,
      ): schedule is ITodoSchedule & {
        exerciseProgram: NonNullable<ITodoSchedule["exerciseProgram"]>;
      } =>
        Boolean(
          "exerciseProgram" in schedule &&
          schedule.exerciseProgram &&
          "exerciseId" in schedule.exerciseProgram &&
          typeof schedule.exerciseProgram.exerciseId === "number" &&
          (!exerciseId || schedule.exerciseProgram.exerciseId === exerciseId),
        ),
    ) ?? [];

  const [exerciseScheduleBeingEditedId, setExerciseScheduleBeingEditedId] =
    useState<ExerciseSchedule["id"] | null>(editingScheduleId ?? null);
  // One that was just added isn't there until the page has refreshed
  const exerciseScheduleBeingEdited = exerciseSchedules.find(
    (schedule) => schedule.id === exerciseScheduleBeingEditedId,
  );

  const anySnoozed = exerciseSchedules.some(
    (schedule) => schedule.snoozedUntil && isFuture(schedule.snoozedUntil),
  );

  const selectId = useId();
  const [hasAddingFailed, setHasAddingFailed] = useState(false);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row",
        flexWrap: "wrap",
        gap: "1em",
      }}
      className="w-full max-w-full"
    >
      <div className="flex w-full max-w-full flex-col gap-1 overflow-x-scroll">
        <h1 className="text-lg font-bold">
          {exerciseId ? `Workout Schedule` : `Exercise Goals`}
        </h1>
        {exerciseScheduleBeingEdited ? (
          <UserStuffWorkoutScheduleForm
            user={user}
            exerciseSchedule={exerciseScheduleBeingEdited}
            onDismiss={() => setExerciseScheduleBeingEditedId(null)}
          />
        ) : exerciseSchedules.length > 0 ? (
          <table
            className={
              "w-full table-auto border-collapse border border-gray-200"
            }
          >
            <thead>
              <tr className={"border-b-2 border-gray-200 whitespace-nowrap"}>
                <ScheduleHeaderCells anySnoozed={anySnoozed}>
                  Exercise
                </ScheduleHeaderCells>
                <th className="px-1 text-left text-sm font-semibold">Sets</th>
                <th className="px-1 text-left text-sm font-semibold">Reps</th>
                <th className="px-1 text-left text-sm font-semibold">
                  Base Effort
                </th>
                <th className="px-1 text-left text-sm font-semibold">
                  Increment
                </th>
                <th className="px-1 text-left text-sm font-semibold">Deload</th>
              </tr>
            </thead>
            <tbody>
              {[...exerciseSchedules]
                .sort((a, b) =>
                  a.enabled === b.enabled
                    ? compareDesc(
                        exercisesStats.find(
                          (stat) =>
                            stat.exerciseId === a.exerciseProgram.exerciseId,
                        )?.workedOutAt ?? epoch,
                        exercisesStats.find(
                          (stat) =>
                            stat.exerciseId === b.exerciseProgram.exerciseId,
                        )?.workedOutAt ?? epoch,
                      )
                    : a.enabled
                      ? -1
                      : 1,
                )
                .map((schedule) => {
                  const exercise = exercisesById.get(
                    schedule.exerciseProgram.exerciseId,
                  );
                  if (!exercise) return null;

                  const stats = exercisesStats.find(
                    (stat) =>
                      stat.exerciseId === schedule.exerciseProgram.exerciseId,
                  );

                  let effortInputIndex = exercise.inputs.findIndex(
                    ({ type }) =>
                      type === InputType.Weight ||
                      type === InputType.Weightassist ||
                      type === InputType.Time,
                  );
                  if (effortInputIndex === -1) {
                    effortInputIndex = exercise.inputs.findIndex(
                      ({ type }) => type === InputType.Reps,
                    );
                  }

                  return (
                    <tr key={schedule.id}>
                      <ScheduleCells
                        schedule={schedule}
                        stats={
                          stats && {
                            ...stats,
                            lastDoneAt: stats.workedOutAt,
                            count: stats.exerciseCount,
                          }
                        }
                        anySnoozed={anySnoozed}
                        onEdit={() =>
                          setExerciseScheduleBeingEditedId(schedule.id)
                        }
                      >
                        <Link
                          href={`/diary/exercises/${exercise.id}`}
                          className="block font-semibold"
                        >
                          <ExerciseName exerciseInfo={exercise} />
                        </Link>
                      </ScheduleCells>
                      <td className="text-xs text-gray-500">
                        {schedule.exerciseProgram.workingSets
                          ? schedule.exerciseProgram.workingSets
                          : null}
                      </td>
                      <td className="text-xs text-gray-500">
                        {exercise.inputs.some(
                          (input) => input.type === InputType.Reps,
                        ) &&
                        !exercise.inputs.every(
                          (input) => input.type === InputType.Reps,
                        ) ? (
                          <>
                            {schedule.exerciseProgram.workingReps
                              ? `${schedule.exerciseProgram.workingReps}`
                              : null}
                          </>
                        ) : null}
                      </td>
                      {exercise.inputs.some(
                        (input) =>
                          input.type === InputType.Weight ||
                          input.type === InputType.Weightassist ||
                          input.type === InputType.Time ||
                          input.type === InputType.Reps,
                      ) ? (
                        <>
                          <td className="text-xs text-gray-500">
                            {schedule.exerciseProgram.baseWeight
                              ? `${schedule.exerciseProgram.baseWeight} ${
                                  exercise.inputs[effortInputIndex]
                                    ?.metric_unit || ""
                                }`
                              : null}
                          </td>
                          <td className="text-xs text-gray-500">
                            {schedule.exerciseProgram.increment
                              ? `+${schedule.exerciseProgram.increment} ${
                                  exercise.inputs[effortInputIndex]
                                    ?.metric_unit || ""
                                }`
                              : null}
                          </td>
                          <td className="text-xs text-gray-500">
                            {schedule.exerciseProgram.deloadFactor
                              ? `${schedule.exerciseProgram.deloadFactor * 100}%`
                              : null}
                          </td>
                        </>
                      ) : null}
                    </tr>
                  );
                })}
            </tbody>
          </table>
        ) : (
          <div>No schedules yet</div>
        )}
        {!exerciseScheduleBeingEdited && !exerciseId ? (
          <Select
            components={{ Input: ScheduleSelectInput }}
            instanceId={selectId}
            placeholder="Add exercise schedule..."
            options={exercises
              .map((exercise) => ({
                ...exercise,
                stats: exercisesStats.find(
                  (stat) => stat.exerciseId === exercise.id,
                ),
              }))
              .sort((a, b) =>
                compareDesc(
                  a.stats?.workedOutAt ?? epoch,
                  b.stats?.workedOutAt ?? epoch,
                ),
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
            onChange={async (
              selected: OnChangeValue<{ label: string; value: number }, false>,
            ) => {
              if (!selected) return;

              const schedule = await createUserExerciseSchedule(
                user.id,
                selected.value,
              ).catch(console.error);
              setHasAddingFailed(!schedule);
              if (!schedule) return;

              setExerciseScheduleBeingEditedId(schedule.id);
              router.refresh();
            }}
          />
        ) : null}
        {hasAddingFailed ? (
          <div role="alert" className="text-xs text-red-600">
            Couldn’t add it, try again
          </div>
        ) : null}
      </div>
    </div>
  );
}
