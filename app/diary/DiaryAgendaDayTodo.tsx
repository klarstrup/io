"use client";
import type { TypedDocumentNode } from "@apollo/client";
import { useMutation } from "@apollo/client/react";
import { faCircleCheck } from "@fortawesome/free-solid-svg-icons";
import { addDays, subSeconds } from "date-fns";
import gql from "graphql-tag";
import { useCallback, useRef, useState } from "react";
import { TextAreaThatGrows } from "../../components/TextAreaThatGrows";
import {
  DeleteTodoMutation,
  GQTodo,
  ListPageUserDocument,
  UpdateTodoMutation,
} from "../../graphql.generated/graphql";
import { useClickOutside, useEvent } from "../../hooks";
import { omitUndefined } from "../../utils";
import { useCreateTodo } from "./DiaryAgendaDayCreateTodo";
import { DiaryAgendaDayEntry } from "./DiaryAgendaDayEntry";
import { DiaryAgendaDayTodoMarkdown } from "./DiaryAgendaDayTodoMarkdown";
import { getJournalEntryPrincipalDate } from "./diaryUtils";

// eslint-disable-next-line @typescript-eslint/no-unused-expressions
gql`
  fragment DiaryAgendaDayTodo on Todo {
    id
    created
    due
    completed
    summary
  }
`;

export const DiaryAgendaDayTodo = function DiaryAgendaDayTodo({
  todo,
  cotemporalityOfSurroundingEvent,
  className,
  backlog,
  timeZone,
}: {
  todo: GQTodo;
  cotemporalityOfSurroundingEvent?: "past" | "current" | "future" | null;
  className?: string;
  backlog?: boolean;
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
          }
        }
      }
    ` as unknown as TypedDocumentNode<UpdateTodoMutation>,
  );
  const [deleteTodo] = useMutation(
    gql`
      mutation DeleteTodo($id: String!) {
        deleteTodo(id: $id)
      }
    ` as unknown as TypedDocumentNode<DeleteTodoMutation>,
  );
  const [createTodo] = useCreateTodo();

  const [isActive, setIsActive] = useState(false);
  const [unsavedSummary, setUnsavedSummary] = useState<string | null>(null);
  const innerWrapperRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const handleFormSubmit = useEvent((formElement: HTMLFormElement) => {
    const formData = new FormData(formElement);
    const summary = formData.get("summary");
    setIsActive(false);
    setUnsavedSummary(null);
    if (
      typeof summary === "string" &&
      summary.trim().length > 0 &&
      summary.trim() !== todo.summary?.trim()
    ) {
      void updateTodo({
        variables: {
          input: { id: todo.id, data: { summary: summary.trim() } },
        },
        optimisticResponse: {
          updateTodo: {
            __typename: "UpdateTodoPayload",
            todo: { ...omitUndefined(todo), summary: summary.trim() },
          },
        },
        onError: (error) => {
          console.error("Failed to update todo summary:", error);
          setUnsavedSummary(summary);
          setIsActive(true);
        },
      });
    }
    setIsActive(false);
  });

  const onClickOutside = () => {
    const formData = formRef.current && new FormData(formRef.current);
    const summary = formData?.get("summary");
    if (summary && typeof summary === "string" && summary.trim().length > 0) {
      if (formRef.current) handleFormSubmit(formRef.current);
    } else {
      setIsActive(false);
    }
  };
  useClickOutside(innerWrapperRef, onClickOutside);

  const handleIconClick = useCallback(() => {
    if (todo.completed) {
      void updateTodo({
        variables: {
          input: { id: todo.id, data: { completed: null } },
        },
        optimisticResponse: {
          updateTodo: {
            __typename: "UpdateTodoPayload",
            todo: { ...omitUndefined(todo), completed: null },
          },
        },
      });
    } else {
      const completed = subSeconds(new Date(), 1);
      void updateTodo({
        variables: {
          input: { id: todo.id, data: { completed } },
        },
        optimisticResponse: {
          updateTodo: {
            __typename: "UpdateTodoPayload",
            todo: { ...omitUndefined(todo), completed },
          },
        },
      });
    }
  }, [todo, updateTodo]);

  return (
    <DiaryAgendaDayEntry
      isDraggable={!backlog && !isActive}
      date={getJournalEntryPrincipalDate(todo).start}
      userTimeZone={timeZone}
      entry={todo}
      icon={backlog ? undefined : faCircleCheck}
      onIconClick={handleIconClick}
      // this should cope with todos with deadlines when that is implemented
      cotemporality={
        !todo.completed && !todo.due
          ? "backlog"
          : todo.completed
            ? "past"
            : "future"
      }
      cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEvent}
      className={className}
    >
      <div
        ref={innerWrapperRef}
        className={
          (isActive ? "flex rounded-b-none" : "inline-flex cursor-pointer") +
          " group relative break-inside-avoid flex-col items-stretch justify-center rounded-md border border-black/20 bg-white transition-shadow " +
          (backlog ? " bg-white/50 " : " bg-white ") +
          (todo.completed ? " flex-col-reverse" : "")
        }
        onClick={() => setIsActive(true)}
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
              if (formRef.current) handleFormSubmit(formRef.current);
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
                    if (formRef.current) handleFormSubmit(formRef.current);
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
          <div className="absolute top-full right-0 left-0 z-10 -mx-px flex flex-wrap items-center justify-center gap-1 rounded-b-md border border-black/20 bg-white p-1">
            {todo.completed ? (
              <button
                type="button"
                onClick={() =>
                  void updateTodo({
                    variables: {
                      input: { id: todo.id, data: { completed: null } },
                    },
                    optimisticResponse: {
                      updateTodo: {
                        __typename: "UpdateTodoPayload",
                        todo: { ...omitUndefined(todo), completed: null },
                      },
                    },
                  })
                }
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
                  onClick={() => {
                    const completed = new Date();
                    void updateTodo({
                      variables: {
                        input: {
                          id: todo.id,
                          data: { completed },
                        },
                      },
                      optimisticResponse: {
                        updateTodo: {
                          __typename: "UpdateTodoPayload",
                          todo: {
                            ...omitUndefined(todo),
                            completed,
                          },
                        },
                      },
                    });
                  }}
                  className={
                    "text-md cursor-pointer rounded-xl bg-green-500/80 px-3 py-1 leading-none font-semibold text-white disabled:bg-gray-200 disabled:opacity-50"
                  }
                >
                  Do
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const snoozedStart = addDays(todo.due ?? new Date(), 1);

                    void updateTodo({
                      variables: {
                        input: {
                          id: todo.id,
                          data: { due: snoozedStart },
                        },
                      },
                      optimisticResponse: {
                        updateTodo: {
                          __typename: "UpdateTodoPayload",
                          todo: { ...omitUndefined(todo), due: snoozedStart },
                        },
                      },
                    });
                  }}
                  className={
                    "text-md cursor-pointer rounded-xl bg-yellow-500/80 px-3 py-1 leading-none font-semibold text-white disabled:bg-gray-200 disabled:opacity-50"
                  }
                >
                  Snooze
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void updateTodo({
                      variables: {
                        input: { id: todo.id, data: { due: null } },
                      },
                      optimisticResponse: {
                        updateTodo: {
                          __typename: "UpdateTodoPayload",
                          todo: { ...omitUndefined(todo), due: null },
                        },
                      },
                    })
                  }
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
                onClick={() => {
                  const due = new Date();
                  void updateTodo({
                    variables: {
                      input: { id: todo.id, data: { due } },
                    },
                    optimisticResponse: {
                      updateTodo: {
                        __typename: "UpdateTodoPayload",
                        todo: { ...omitUndefined(todo), due },
                      },
                    },
                  });
                }}
                className={
                  "text-md cursor-pointer rounded-xl bg-blue-300/80 px-3 py-1 leading-none font-semibold text-white disabled:bg-gray-200 disabled:opacity-50"
                }
              >
                Put on Agenda
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                void createTodo({
                  variables: {
                    input: {
                      data: { summary: todo.summary, due: now },
                    },
                  },
                  optimisticResponse: {
                    createTodo: {
                      __typename: "CreateTodoPayload",
                      todo: {
                        id:
                          "temp-id-" +
                          Math.random().toString(36).substring(2, 15),
                        __typename: "Todo",
                        summary: todo.summary!,
                        created: now,
                        due: now,
                        completed: null,
                      },
                    },
                  },
                });
              }}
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
                    if (!data?.deleteTodo) return;

                    cache.updateQuery(
                      { query: ListPageUserDocument },
                      (existing) => {
                        if (!existing?.user?.todos) return existing;
                        return {
                          ...existing,
                          user: {
                            ...existing.user,
                            todos: existing.user.todos.filter(
                              (t) => t.id !== data.deleteTodo,
                            ),
                          },
                        };
                      },
                    );
                  },
                })
              }
              className={
                "text-md cursor-pointer rounded-xl bg-red-500/80 px-3 py-1 leading-none font-semibold text-white disabled:bg-gray-200 disabled:opacity-50"
              }
            >
              Delete
            </button>
          </div>
        )}
      </div>
    </DiaryAgendaDayEntry>
  );
};
