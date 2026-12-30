"use client";
import { makeVar, type TypedDocumentNode } from "@apollo/client";
import { useDraggable } from "@dnd-kit/core";
import { useMutation, useReactiveVar } from "@apollo/client/react";
import { faCircleCheck } from "@fortawesome/free-solid-svg-icons";
import { TZDate } from "@date-fns/tz";
import {
  differenceInCalendarDays,
  format,
  formatDistanceStrict,
  max,
  subSeconds,
} from "date-fns";
import gql from "graphql-tag";
import { useCallback, useRef, useState } from "react";
import { showCouldntSave } from "../../components/CouldntSave";
import { DeleteButton, Button } from "../../components/FormButtons";
import { TextAreaThatGrows } from "../../components/TextAreaThatGrows";
import {
  DeleteTodoMutation,
  GQTodo,
  GQTodoInput,
  UpdateTodoMutation,
} from "../../graphql.generated/graphql";
import { useClickOutside, useCurrentTime, useEvent } from "../../hooks";
import {
  omitUndefined,
  startOfDayButItRespectsDayStartHour,
} from "../../utils";
import {
  addTodoToCache,
  removeTodoFromCache,
  useCreateTodo,
} from "./DiaryAgendaDayCreateTodo";
import { DiaryAgendaDayEntry } from "./DiaryAgendaDayEntry";
import { DiaryAgendaDayTodoMarkdown } from "./DiaryAgendaDayTodoMarkdown";
import { TodoGoalFrequency } from "./GoalFrequency";
import { SnoozeButton } from "./SnoozeButton";
import { TodoLocationName, TodoLocationSelect } from "./TodoLocation";
import { getJournalEntryPrincipalDate, scrollIntoView } from "./diaryUtils";

// eslint-disable-next-line @typescript-eslint/no-unused-expressions
gql`
  fragment DiaryAgendaDayTodo on Todo {
    id
    created
    due
    completed
    summary
    todoScheduleId
    locationId
  }
`;

// By todo id. What couldn't be saved, put back to try again. Not in the component's
// state, as a todo that failed to move is mounted again where it was
const unsavedSummariesVar = makeVar<Record<string, string | undefined>>({});

/** The day a todo is due, for lists that aren't in the diary's days */
export function TodoDue({
  due,
  now,
  timeZone,
  isDone,
}: {
  due: Date;
  now: Date;
  timeZone: string;
  /** When it's the day it was done instead, which isn't late */
  isDone?: boolean;
}) {
  const day = startOfDayButItRespectsDayStartHour(new TZDate(due, timeZone));
  const today = startOfDayButItRespectsDayStartHour(new TZDate(now, timeZone));
  const days = differenceInCalendarDays(day, today);

  return (
    <span
      className={
        "shrink-0 text-[0.666rem] whitespace-nowrap " +
        (days < 0 && !isDone ? "font-semibold text-red-600" : "opacity-75")
      }
    >
      {days === 0
        ? "Today"
        : days === 1
          ? "Tomorrow"
          : days === -1
            ? "Yesterday"
            : // Further off a weekday alone could be either week's
              days > 1 && days < 7
              ? format(day, "EEEE")
              : // Nearer than half a year it can only be the one year's
                format(
                  day,
                  Math.abs(days) < 183 ? "EEE d MMM" : "EEE d MMM yyyy",
                )}
    </span>
  );
}

export const DiaryAgendaDayTodo = function DiaryAgendaDayTodo({
  todo,
  cotemporalityOfSurroundingEvent,
  className,
  backlog,
  showLocation,
  showDue,
  isFixed,
  timeZone,
}: {
  todo: GQTodo;
  cotemporalityOfSurroundingEvent?: "past" | "current" | "future" | null;
  className?: string;
  backlog?: boolean;
  /** Where there are no headings with the locations, like the diary has */
  showLocation?: boolean;
  /** Where it isn't in the day it's due or was done, like it is in the diary */
  showDue?: boolean;
  /** Where there's nowhere to drag it to, like in the lists */
  isFixed?: boolean;
  timeZone: string;
}) {
  const [updateTodo] = useMutation(
    gql`
      mutation UpdateTodo($input: UpdateTodoInput!) {
        updateTodo(input: $input) {
          todo {
            id
            created
            due
            completed
            summary
            todoScheduleId
            locationId
          }
        }
      }
    ` as unknown as TypedDocumentNode<UpdateTodoMutation>,
    {
      update(cache, { data }) {
        if (!data?.updateTodo) return;
        const updatedTodo = data.updateTodo.todo;
        if (updatedTodo) addTodoToCache(cache, updatedTodo);
        else removeTodoFromCache(cache, todo.id);
      },
      onError: showCouldntSave,
    },
  );
  const [deleteTodo] = useMutation(
    gql`
      mutation DeleteTodo($id: String!) {
        deleteTodo(id: $id)
      }
    ` as unknown as TypedDocumentNode<DeleteTodoMutation>,
    { onError: showCouldntSave },
  );
  const createTodo = useCreateTodo();

  const unsavedSummary = useReactiveVar(unsavedSummariesVar)[todo.id];
  const setUnsavedSummary = (summary: string | undefined) =>
    unsavedSummariesVar({ ...unsavedSummariesVar(), [todo.id]: summary });
  const [isOpen, setIsOpen] = useState(false);
  const isActive = isOpen || unsavedSummary !== undefined;
  const close = () => {
    setIsOpen(false);
    if (unsavedSummary !== undefined) setUnsavedSummary(undefined);
  };
  const now = useCurrentTime();
  const innerWrapperRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  /** The summary being typed, if it's open and was changed */
  const getEditedSummary = () => {
    const summary =
      formRef.current && new FormData(formRef.current).get("summary");
    const trimmed = typeof summary === "string" ? summary.trim() : "";

    return trimmed && trimmed !== todo.summary?.trim() ? trimmed : undefined;
  };

  // Also saves what's being typed, as the todo may move to another day or list,
  // where it's no longer open
  const saveTodo = useEvent((data: Omit<GQTodoInput, "summary">) => {
    const summary = getEditedSummary();
    const changes = { ...data, ...(summary ? { summary } : undefined) };
    if (unsavedSummary !== undefined) setUnsavedSummary(undefined);

    void updateTodo({
      variables: { input: { id: todo.id, data: changes } },
      optimisticResponse: {
        updateTodo: {
          __typename: "UpdateTodoPayload",
          // A goal's todo is deleted when it's unticked, the goal is due again
          todo:
            todo.todoScheduleId && !summary && changes.completed === null
              ? null
              : { ...omitUndefined(todo), ...changes },
        },
      },
      onError: (error) => {
        showCouldntSave(error);
        if (summary) setUnsavedSummary(summary);
      },
    });
  });

  const handleFormSubmit = useEvent(() => {
    const summary = getEditedSummary();
    close();
    if (summary) {
      void updateTodo({
        variables: {
          input: { id: todo.id, data: { summary } },
        },
        optimisticResponse: {
          updateTodo: {
            __typename: "UpdateTodoPayload",
            todo: { ...omitUndefined(todo), summary },
          },
        },
        onError: (error) => {
          showCouldntSave(error);
          setUnsavedSummary(summary);
        },
      });
    }
  });

  const onClickOutside = () => {
    const formData = formRef.current && new FormData(formRef.current);
    const summary = formData?.get("summary");
    if (summary && typeof summary === "string" && summary.trim().length > 0) {
      handleFormSubmit();
    } else {
      close();
    }
  };
  useClickOutside(innerWrapperRef, onClickOutside, isActive);

  const handleIconClick = useCallback(() => {
    saveTodo({ completed: todo.completed ? null : subSeconds(new Date(), 1) });
  }, [saveTodo, todo.completed]);

  // A backlog todo isn't among the days' entries, which are sorted among
  // themselves, so it's dragged by itself, onto a day
  const draggable = useDraggable({
    id: "backlog-Todo:" + todo.id,
    data: { entry: todo, backlog: true },
    disabled: !backlog || isActive,
  });

  const entry = (
    <DiaryAgendaDayEntry
      isDraggable={!backlog && !isActive && !isFixed}
      date={getJournalEntryPrincipalDate(todo).start}
      userTimeZone={timeZone}
      entry={todo}
      icon={backlog ? undefined : faCircleCheck}
      onIconClick={handleIconClick}
      // this should cope with todos with deadlines when that is implemented
      cotemporality={todo.completed ? "past" : "future"}
      cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEvent}
      className={className}
      contentClassName={
        showLocation || showDue ? "items-center gap-1" : undefined
      }
    >
      <div
        ref={innerWrapperRef}
        className={
          (isActive ? "flex" : "inline-flex cursor-pointer") +
          " group relative break-inside-avoid flex-col items-stretch justify-center rounded-md border border-black/20 bg-white transition-shadow " +
          (backlog ? " bg-white/50" : " bg-white")
        }
        onClick={() => setIsOpen(true)}
      >
        <div
          className={
            "h-full self-stretch" +
            (isActive ? " px-1 pt-1 pb-1" : " px-1.5 py-0")
          }
        >
          <form
            ref={formRef}
            onSubmit={(e) => {
              e.preventDefault();
              handleFormSubmit();
            }}
          >
            {isActive ? (
              <TextAreaThatGrows
                autoFocus
                name="summary"
                defaultValue={unsavedSummary ?? todo.summary ?? ""}
                className="-mt-px -mb-px w-full bg-transparent p-0.5 font-mono text-sm"
                ref={(el) => {
                  if (!el) return;
                  const length = el.value.length;
                  el.setSelectionRange(length, length);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    handleFormSubmit();
                  }
                }}
              />
            ) : (
              <DiaryAgendaDayTodoMarkdown
                todo={todo}
                onUpdateTodo={(updatedTodo) => {
                  return updateTodo({
                    variables: {
                      input: {
                        id: todo.id,
                        data: {
                          summary: updatedTodo.summary,
                          completed: updatedTodo.completed,
                        },
                      },
                    },
                    optimisticResponse: {
                      updateTodo: {
                        __typename: "UpdateTodoPayload",
                        todo: {
                          ...omitUndefined(todo),
                          ...omitUndefined(updatedTodo),
                        },
                      },
                    },
                  });
                }}
              />
            )}
            <button type="submit" className="hidden" />
          </form>
        </div>
        {isActive && (
          <div
            ref={scrollIntoView}
            className="flex flex-wrap items-center justify-center gap-1 rounded-b-md border-t border-black/20 bg-white p-1"
          >
            {todo.todoScheduleId ? (
              <TodoGoalFrequency todoScheduleId={todo.todoScheduleId} />
            ) : null}
            {todo.completed ? (
              <Button
                className="bg-teal-500/80 text-white"
                onClick={() => saveTodo({ completed: null })}
              >
                Undo
              </Button>
            ) : todo.due ? (
              <>
                <Button
                  className="bg-green-500/80 text-white"
                  onClick={() => saveTodo({ completed: new Date() })}
                >
                  Do
                </Button>
                <SnoozeButton
                  // An overdue todo is shown today, so it's snoozed from now
                  from={max([todo.due, now])}
                  onSnooze={(due) => saveTodo({ due })}
                />
                <Button
                  className="bg-blue-300/80 text-white"
                  onClick={() => saveTodo({ due: null })}
                >
                  Put in Backlog
                </Button>
              </>
            ) : (
              <Button
                className="bg-blue-300/80 text-white"
                onClick={() => saveTodo({ due: new Date() })}
              >
                Put on Agenda
              </Button>
            )}
            <Button
              className="bg-green-300 text-white"
              onClick={() =>
                createTodo({
                  summary: getEditedSummary() ?? todo.summary,
                  due: new Date(),
                  locationId: todo.locationId,
                })
              }
            >
              Copy to Today
            </Button>
            <div className="flex w-full items-center gap-1">
              <TodoLocationSelect
                locationId={todo.locationId}
                onChange={(locationId) => saveTodo({ locationId })}
              />
              <DeleteButton
                onClick={() => {
                  if (!confirm(`Delete "${todo.summary ?? ""}"?`)) return;
                  void deleteTodo({
                    variables: { id: todo.id },
                    optimisticResponse: { deleteTodo: todo.id },
                    update(cache, { data }) {
                      if (data?.deleteTodo) removeTodoFromCache(cache, todo.id);
                    },
                  });
                }}
              />
            </div>
          </div>
        )}
      </div>
      {showDue && (todo.completed || todo.due) ? (
        <TodoDue
          due={(todo.completed || todo.due)!}
          now={now}
          timeZone={timeZone}
          isDone={Boolean(todo.completed)}
        />
      ) : null}
      {backlog && todo.created ? (
        // How long it's been waiting
        <span className="shrink-0 text-[0.666rem] whitespace-nowrap opacity-75">
          {formatDistanceStrict(todo.created, now)}
        </span>
      ) : null}
      {showLocation && todo.locationId ? (
        <TodoLocationName locationId={todo.locationId} />
      ) : null}
    </DiaryAgendaDayEntry>
  );

  return backlog ? (
    <div
      ref={draggable.setNodeRef}
      {...draggable.listeners}
      {...draggable.attributes}
      className={
        "max-w-full has-[textarea]:w-full" +
        (isActive ? "" : " cursor-grab select-none") +
        (draggable.isDragging ? " opacity-40" : "")
      }
    >
      {entry}
    </div>
  ) : (
    entry
  );
};
