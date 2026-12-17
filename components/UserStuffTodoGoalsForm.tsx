"use client";
import { useApolloClient, useQuery } from "@apollo/client/react";
import { compareDesc, isFuture } from "date-fns";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import CreatableSelect from "react-select/creatable";
import {
  createUserTodoSchedule,
  deleteUserTodoSchedule,
  updateUserTodoSchedule,
} from "../app/diary/actions";
import { UserLocationsDocumentDocument } from "../graphql.generated/graphql";
import type { TodoScheduleSuggestion } from "../models/todoSchedules";
import type { getTodoScheduleHistories } from "../models/todoSchedules.server";
import type { ITodoSchedule } from "../models/user";
import { epoch } from "../utils";
import { FieldSetY } from "./FieldSet";
import {
  dateToInputDate,
  FrequencySelect,
  ScheduleCells,
  ScheduleHeaderCells,
  ScheduleSelectInput,
  startOfDayOrNull,
} from "./ScheduleTable";

/** Like what the actions return, for when they can't be reached at all */
const toSaveError = (error: unknown, message = "Couldn’t save, try again") => {
  console.error(error);
  return { error: message };
};

function UserStuffTodoGoalForm({
  userId,
  todoSchedule,
  onDismiss,
}: {
  userId: string;
  todoSchedule: ITodoSchedule;
  onDismiss: () => void;
}) {
  const client = useApolloClient();
  const router = useRouter();
  const locations = useQuery(UserLocationsDocumentDocument).data?.user
    ?.locations;
  const { id } = todoSchedule;
  const {
    handleSubmit,
    register,
    setError,
    formState: { dirtyFields, errors, isDirty, isSubmitting },
  } = useForm({
    defaultValues: {
      name: todoSchedule.name,
      enabled: todoSchedule.enabled,
      frequencyDays: todoSchedule.frequency.days ?? 7,
      snoozedUntil:
        todoSchedule.snoozedUntil && isFuture(todoSchedule.snoozedUntil)
          ? dateToInputDate(todoSchedule.snoozedUntil)
          : undefined,
      locationId: todoSchedule.locationId ?? "",
    },
  });

  return (
    <form
      onSubmit={handleSubmit(async (data) => {
        const result = await updateUserTodoSchedule(userId, id, {
          ...data,
          // The form only has its date, not the time of day
          snoozedUntil:
            (dirtyFields.snoozedUntil
              ? data.snoozedUntil
              : todoSchedule.snoozedUntil
            )?.toISOString() ?? null,
        }).catch(toSaveError);
        if (result.error !== undefined) {
          setError("root", { message: result.error });
          return;
        }
        // The diary only refetches the days around today, and it can be due later
        const { dueOn, name, frequency, snoozedUntil, locationId } = result;
        if (dueOn) {
          client.cache.modify({
            id: `GoalTodo:goal-${id}`,
            fields: { dueOn: () => dueOn },
          });
          client.cache.modify({
            id: `TodoSchedule:${id}`,
            fields: {
              name: () => name,
              frequency: (cached: object) => ({ ...cached, ...frequency }),
              snoozedUntil: () => snoozedUntil,
              locationId: () => locationId,
            },
          });
        } else {
          client.cache.evict({ id: `GoalTodo:goal-${id}` });
        }
        router.refresh();
        onDismiss();
      })}
    >
      <FieldSetY
        legend={
          <div className="-ml-2 flex flex-1 gap-1 text-sm font-semibold">
            <button
              type="button"
              onClick={onDismiss}
              disabled={isSubmitting}
              className="cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancel
            </button>
            <span style={{ color: "#edab00" }}>{todoSchedule.name}</span>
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
              {...register("snoozedUntil", startOfDayOrNull)}
              className={"border-b-2 border-gray-200 focus:border-gray-500"}
            />
          </label>
          <label className="flex gap-1">
            Todo:
            <input
              type="text"
              required
              {...register("name")}
              className="w-full"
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
              {...register("frequencyDays", { valueAsNumber: true })}
              currentDays={todoSchedule.frequency.days}
            />
          </label>
        </div>
        {errors.root ? (
          <div role="alert" className="text-xs text-red-600">
            {errors.root.message}
          </div>
        ) : null}
        <div className="flex justify-between">
          <button
            type="submit"
            disabled={!isDirty || isSubmitting}
            className="self-start rounded bg-blue-500 px-3 py-1 text-sm text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            Save
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            title="Delete"
            aria-label="Delete"
            onClick={async () => {
              if (
                !confirm(
                  `Delete the goal "${todoSchedule.name}"? Its done todos stay in the diary.`,
                )
              ) {
                return;
              }
              try {
                await deleteUserTodoSchedule(userId, id);
              } catch (error) {
                setError("root", {
                  message: toSaveError(error, "Couldn’t delete, try again")
                    .error,
                });
                return;
              }
              client.cache.evict({ id: `GoalTodo:goal-${id}` });
              router.refresh();
              onDismiss();
            }}
            className="cursor-pointer text-xl"
          >
            🗑️
          </button>
        </div>
      </FieldSetY>
    </form>
  );
}

const ADD_ALL = "all the suggestions";

export default function UserStuffTodoGoalsForm({
  userId,
  todoSchedules,
  histories,
  suggestions,
}: {
  userId: string;
  todoSchedules: ITodoSchedule[];
  histories: Awaited<ReturnType<typeof getTodoScheduleHistories>>;
  suggestions: TodoScheduleSuggestion[];
}) {
  const router = useRouter();
  const selectId = useId();
  const [isAdding, startAdding] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [editedId, setEditedId] = useState<string | null>(null);
  // One that was just added isn't there until the page has refreshed
  const editedSchedule = todoSchedules.find(({ id }) => id === editedId);

  const anySnoozed = todoSchedules.some(
    ({ snoozedUntil }) => snoozedUntil && isFuture(snoozedUntil),
  );

  const add = (
    added: Pick<TodoScheduleSuggestion, "name" | "frequencyDays">[],
  ) =>
    startAdding(async () => {
      setError(null);
      for (const { name, frequencyDays } of added) {
        const result = await createUserTodoSchedule(userId, {
          name,
          frequencyDays,
        }).catch(toSaveError);
        if (result.error !== undefined) {
          setError(result.error);
          break;
        }
        if (added.length === 1) setEditedId(result.id);
      }
      router.refresh();
    });

  return (
    <div className="flex w-full max-w-full flex-col gap-1">
      <h1 className="text-lg font-bold">Todo Goals</h1>
      {editedSchedule ? (
        <UserStuffTodoGoalForm
          userId={userId}
          todoSchedule={editedSchedule}
          onDismiss={() => setEditedId(null)}
        />
      ) : (
        <>
          {todoSchedules.length > 0 ? (
            <div className="overflow-x-auto">
              <table
                className={
                  "w-full table-auto border-collapse border border-gray-200"
                }
              >
                <thead>
                  <tr
                    className={"border-b-2 border-gray-200 whitespace-nowrap"}
                  >
                    <ScheduleHeaderCells anySnoozed={anySnoozed}>
                      Todo
                    </ScheduleHeaderCells>
                  </tr>
                </thead>
                <tbody>
                  {[...todoSchedules]
                    .sort((a, b) =>
                      a.enabled === b.enabled
                        ? compareDesc(
                            histories.get(a.id)?.lastDoneAt ?? epoch,
                            histories.get(b.id)?.lastDoneAt ?? epoch,
                          )
                        : a.enabled
                          ? -1
                          : 1,
                    )
                    .map((todoSchedule) => (
                      <tr key={todoSchedule.id}>
                        <ScheduleCells
                          schedule={todoSchedule}
                          stats={histories.get(todoSchedule.id)}
                          anySnoozed={anySnoozed}
                          onEdit={() => setEditedId(todoSchedule.id)}
                        >
                          <span className="block font-semibold whitespace-normal">
                            {todoSchedule.name}
                          </span>
                        </ScheduleCells>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div>No goals yet</div>
          )}
          <CreatableSelect
            components={{ Input: ScheduleSelectInput }}
            instanceId={selectId}
            placeholder="Add todo goal..."
            noOptionsMessage={() => "Type a todo to do regularly"}
            formatCreateLabel={(name) => `Add "${name}"`}
            isDisabled={isAdding}
            value={null}
            // Todos done often enough to be goals
            options={[
              ...suggestions.map(({ name, count }) => ({
                label: `${name} (${count})`,
                value: name,
              })),
              ...(suggestions.length > 1
                ? [
                    {
                      label: `All ${suggestions.length} of these`,
                      value: ADD_ALL,
                    },
                  ]
                : []),
            ]}
            onChange={(selected) => {
              if (!selected) return;
              const { value } = selected;
              add(
                value === ADD_ALL
                  ? suggestions
                  : [
                      suggestions.find(({ name }) => name === value) ?? {
                        name: value,
                        frequencyDays: 7,
                      },
                    ],
              );
            }}
          />
          {error ? (
            <div role="alert" className="text-xs text-red-600">
              {error}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
