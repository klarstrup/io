"use client";
import { makeVar, type TypedDocumentNode } from "@apollo/client";
import { useMutation, useReactiveVar } from "@apollo/client/react";
import { faCircleCheck } from "@fortawesome/free-solid-svg-icons";
import { max, subSeconds } from "date-fns";
import gql from "graphql-tag";
import { useCallback, useRef, useState } from "react";
import { showCouldntSave } from "../../components/CouldntSave";
import { TextAreaThatGrows } from "../../components/TextAreaThatGrows";
import {
  DeleteTodoMutation,
  GQTodo,
  GQTodoInput,
  UpdateTodoMutation,
} from "../../graphql.generated/graphql";
import { useClickOutside, useCurrentTime, useEvent } from "../../hooks";
import { omitUndefined } from "../../utils";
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

export const DiaryAgendaDayTodo = function DiaryAgendaDayTodo({
  todo,
  cotemporalityOfSurroundingEvent,
  className,
  backlog,
  showLocation,
  timeZone,
}: {
  todo: GQTodo;
  cotemporalityOfSurroundingEvent?: "past" | "current" | "future" | null;
  className?: string;
  backlog?: boolean;
  /** Where there are no headings with the locations, like the diary has */
  showLocation?: boolean;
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
  useClickOutside(innerWrapperRef, onClickOutside);

  const handleIconClick = useCallback(() => {
    saveTodo({ completed: todo.completed ? null : subSeconds(new Date(), 1) });
  }, [saveTodo, todo.completed]);

  return (
    <DiaryAgendaDayEntry
      isDraggable={!backlog && !isActive}
      date={getJournalEntryPrincipalDate(todo).start}
      userTimeZone={timeZone}
      entry={todo}
      icon={backlog ? undefined : faCircleCheck}
      onIconClick={handleIconClick}
      // this should cope with todos with deadlines when that is implemented
      cotemporality={todo.completed ? "past" : "future"}
      cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEvent}
      className={className}
      contentClassName={showLocation ? "items-center gap-1" : undefined}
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
              <button
                type="button"
                onClick={() => saveTodo({ completed: null })}
                className={
                  "text-md cursor-pointer rounded-xl bg-teal-500/80 px-3 py-1 leading-none font-semibold text-white disabled:bg-gray-200 disabled:opacity-50"
                }
              >
                Undo
              </button>
            ) : todo.due ? (
              <>
                <button
                  type="button"
                  onClick={() => saveTodo({ completed: new Date() })}
                  className={
                    "text-md cursor-pointer rounded-xl bg-green-500/80 px-3 py-1 leading-none font-semibold text-white disabled:bg-gray-200 disabled:opacity-50"
                  }
                >
                  Do
                </button>
                <SnoozeButton
                  // An overdue todo is shown today, so it's snoozed from now
                  from={max([todo.due, now])}
                  onSnooze={(due) => saveTodo({ due })}
                  className={
                    "text-md cursor-pointer rounded-xl bg-yellow-500/80 px-3 py-1 leading-none font-semibold text-white disabled:bg-gray-200 disabled:opacity-50"
                  }
                />
                <button
                  type="button"
                  onClick={() => saveTodo({ due: null })}
                  className={
                    "text-md cursor-pointer rounded-xl bg-blue-300/80 px-3 py-1 leading-none font-semibold text-white disabled:bg-gray-200 disabled:opacity-50"
                  }
                >
                  Put in Backlog
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => saveTodo({ due: new Date() })}
                className={
                  "text-md cursor-pointer rounded-xl bg-blue-300/80 px-3 py-1 leading-none font-semibold text-white disabled:bg-gray-200 disabled:opacity-50"
                }
              >
                Put on Agenda
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                createTodo({
                  summary: getEditedSummary() ?? todo.summary,
                  due: new Date(),
                  locationId: todo.locationId,
                })
              }
              className={
                "text-md cursor-pointer rounded-xl bg-green-300 px-3 py-1 leading-none font-semibold text-white disabled:bg-gray-200 disabled:opacity-50"
              }
            >
              Copy to Today
            </button>
            <button
              type="button"
              onClick={() =>
                void deleteTodo({
                  variables: { id: todo.id },
                  optimisticResponse: { deleteTodo: todo.id },
                  update(cache, { data }) {
                    if (data?.deleteTodo) removeTodoFromCache(cache, todo.id);
                  },
                })
              }
              className={
                "text-md cursor-pointer rounded-xl bg-red-500/80 px-3 py-1 leading-none font-semibold text-white disabled:bg-gray-200 disabled:opacity-50"
              }
            >
              Delete
            </button>
            <TodoLocationSelect
              locationId={todo.locationId}
              onChange={(locationId) => saveTodo({ locationId })}
            />
          </div>
        )}
      </div>
      {showLocation && todo.locationId ? (
        <TodoLocationName locationId={todo.locationId} />
      ) : null}
    </DiaryAgendaDayEntry>
  );
};
