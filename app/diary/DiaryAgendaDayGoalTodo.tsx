"use client";
import { useMutation } from "@apollo/client/react";
import { faCircleCheck } from "@fortawesome/free-solid-svg-icons";
import { max, subSeconds } from "date-fns";
import { gql } from "graphql-tag";
import { useRef, useState } from "react";
import {
  CompleteTodoScheduleDocument,
  type GQGoalTodo,
  SetTodoScheduleLocationDocument,
  SnoozeTodoScheduleDocument,
} from "../../graphql.generated/graphql";
import { showCouldntSave } from "../../components/CouldntSave";
import { useClickOutside, useCurrentTime, useEvent } from "../../hooks";
import { ObjectId } from "../../vendor/objectid";
import { addTodoToCache } from "./DiaryAgendaDayCreateTodo";
import { DiaryAgendaDayEntry } from "./DiaryAgendaDayEntry";
import { GoalFrequency } from "./GoalFrequency";
import { GoalIndicator } from "./GoalIndicator";
import { SnoozeButton } from "./SnoozeButton";
import { TodoLocationSelect } from "./TodoLocation";
import {
  getCyclesOverdue,
  getJournalEntryPrincipalDate,
  getUpdatedGoalTodo,
  scrollIntoView,
} from "./diaryUtils";

// eslint-disable-next-line @typescript-eslint/no-unused-expressions
gql`
  mutation CompleteTodoSchedule($input: CompleteTodoScheduleInput!) {
    completeTodoSchedule(input: $input) {
      todo {
        id
        created
        due
        completed
        summary
        todoScheduleId
        locationId
      }
      goalTodo {
        id
        lastDoneAt
        dueOn
        todoSchedule {
          id
          name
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
          snoozedUntil
          locationId
        }
      }
    }
  }

  mutation SetTodoScheduleLocation($input: SetTodoScheduleLocationInput!) {
    setTodoScheduleLocation(input: $input) {
      goalTodo {
        id
        todoSchedule {
          id
          locationId
        }
      }
    }
  }

  mutation SnoozeTodoSchedule($input: SnoozeTodoScheduleInput!) {
    snoozeTodoSchedule(input: $input) {
      goalTodo {
        id
        lastDoneAt
        dueOn
        todoSchedule {
          id
          name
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
          snoozedUntil
          locationId
        }
      }
    }
  }
`;

/** Makes a goal's due todo a done one, and the goal due again later */
export function useCompleteGoalTodo() {
  const [completeTodoSchedule, { loading }] = useMutation(
    CompleteTodoScheduleDocument,
    {
      update(cache, { data }) {
        const todo = data?.completeTodoSchedule?.todo;
        if (todo) addTodoToCache(cache, todo);
      },
      onError: showCouldntSave,
    },
  );

  const complete = useEvent((goalTodo: GQGoalTodo, completedAt: Date) => {
    const { todoSchedule } = goalTodo;
    const todoId = new ObjectId().toString();
    void completeTodoSchedule({
      variables: {
        input: { todoScheduleId: todoSchedule.id, todoId, completedAt },
      },
      optimisticResponse: {
        completeTodoSchedule: {
          __typename: "CompleteTodoSchedulePayload",
          todo: {
            __typename: "Todo",
            id: todoId,
            created: new Date(),
            due: null,
            completed: completedAt,
            summary: todoSchedule.name,
            todoScheduleId: todoSchedule.id,
            locationId: todoSchedule.locationId ?? null,
          },
          goalTodo: getUpdatedGoalTodo(goalTodo, {
            doneAt: completedAt,
            snoozedUntil: null,
          }),
        },
      },
    });
  });

  return [complete, loading] as const;
}

/** A todo goal that's due. Ticked off, it's a done todo and due again later. */
export function DiaryAgendaDayGoalTodo({
  dayRange,
  goalTodo,
  cotemporalityOfSurroundingEvent,
  className,
  timeZone,
}: {
  dayRange: { start: Date; end: Date };
  goalTodo: GQGoalTodo;
  cotemporalityOfSurroundingEvent?: "past" | "current" | "future" | null;
  className?: string;
  timeZone: string;
}) {
  const { todoSchedule } = goalTodo;
  const [isActive, setIsActive] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setIsActive(false));
  const now = useCurrentTime();

  const [completeGoalTodo, isCompleting] = useCompleteGoalTodo();
  const [snoozeTodoSchedule] = useMutation(SnoozeTodoScheduleDocument, {
    onError: showCouldntSave,
  });
  const [setTodoScheduleLocation] = useMutation(
    SetTodoScheduleLocationDocument,
    { onError: showCouldntSave },
  );

  const complete = () => completeGoalTodo(goalTodo, subSeconds(new Date(), 1));

  const snooze = (snoozedUntil: Date | null) =>
    void snoozeTodoSchedule({
      variables: { input: { todoScheduleId: todoSchedule.id, snoozedUntil } },
      optimisticResponse: {
        snoozeTodoSchedule: {
          __typename: "SnoozeTodoSchedulePayload",
          goalTodo: getUpdatedGoalTodo(goalTodo, { snoozedUntil }),
        },
      },
    });

  const cyclesOverdue = getCyclesOverdue({
    lastDoneAt: goalTodo.lastDoneAt,
    dueOn: goalTodo.dueOn,
    frequency: todoSchedule.frequency,
    dayStart: dayRange.start,
  });

  return (
    <DiaryAgendaDayEntry
      userTimeZone={timeZone}
      isDraggable
      date={getJournalEntryPrincipalDate(goalTodo).start}
      entry={goalTodo}
      cotemporality="future"
      cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEvent}
      className={className}
      icon={faCircleCheck}
      iconDisabled={isCompleting}
      onIconClick={complete}
      contentClassName="flex items-center gap-1"
    >
      <div
        ref={ref}
        className={
          (isActive ? "flex" : "inline-flex cursor-pointer") +
          " relative flex-col items-stretch justify-center rounded-md border border-black/20 bg-white transition-shadow"
        }
        onClick={() => setIsActive(true)}
      >
        <div className="px-1.5 py-0.5 text-[1rem] font-medium wrap-break-word">
          {todoSchedule.name}
        </div>
        {isActive && (
          <div
            ref={scrollIntoView}
            className="flex flex-col gap-1 rounded-b-md border-t border-black/20 bg-white p-1"
          >
            <GoalFrequency frequency={todoSchedule.frequency} />
            <div className="flex flex-wrap items-center justify-center gap-1">
              <button
                type="button"
                disabled={isCompleting}
                onClick={complete}
                className="text-md cursor-pointer rounded-xl bg-green-500/80 px-3 py-1 leading-none font-semibold text-white disabled:bg-gray-200 disabled:opacity-50"
              >
                Do
              </button>
              <SnoozeButton
                from={max([goalTodo.dueOn, now])}
                onSnooze={snooze}
                className="text-md cursor-pointer rounded-xl bg-yellow-500/80 px-3 py-1 leading-none font-semibold text-white disabled:bg-gray-200 disabled:opacity-50"
              />
              {todoSchedule.snoozedUntil && todoSchedule.snoozedUntil > now ? (
                <button
                  type="button"
                  onClick={() => snooze(null)}
                  className="text-md cursor-pointer rounded-xl bg-red-500/80 px-3 py-1 leading-none font-semibold text-white"
                >
                  Unsnooze
                </button>
              ) : null}
            </div>
            <TodoLocationSelect
              locationId={todoSchedule.locationId}
              onChange={(locationId) =>
                void setTodoScheduleLocation({
                  variables: {
                    input: { todoScheduleId: todoSchedule.id, locationId },
                  },
                  optimisticResponse: {
                    setTodoScheduleLocation: {
                      __typename: "SetTodoScheduleLocationPayload",
                      goalTodo: {
                        __typename: "GoalTodo",
                        id: goalTodo.id,
                        todoSchedule: {
                          __typename: "TodoSchedule",
                          id: todoSchedule.id,
                          locationId,
                        },
                      },
                    },
                  },
                })
              }
            />
          </div>
        )}
      </div>
      <GoalIndicator />
      {cyclesOverdue !== null && cyclesOverdue >= 1 && (
        <span className="text-[0.666rem] whitespace-nowrap text-red-400 tabular-nums opacity-75">
          {Math.floor(cyclesOverdue)}x overdue
        </span>
      )}
    </DiaryAgendaDayEntry>
  );
}
