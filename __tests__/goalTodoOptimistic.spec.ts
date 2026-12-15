import { InMemoryCache } from "@apollo/client";
import { addDays } from "date-fns";
import { describe, expect, test } from "bun:test";
import gql from "graphql-tag";
import { getUpdatedGoalTodo } from "../app/diary/diaryUtils";
import {
  CompleteTodoScheduleDocument,
  type GQGoalTodo,
  SnoozeTodoScheduleDocument,
} from "../graphql.generated/graphql";
import { possibleTypes, typePolicies } from "../graphql.typePolicies";

const now = new Date();
const inAMonth = addDays(now, 30);

/** Last done yesterday, so next due in 6 days */
const goalTodo = {
  __typename: "GoalTodo",
  id: "goal-vacuum",
  lastDoneAt: addDays(now, -1),
  dueOn: addDays(now, 6),
  todoSchedule: {
    __typename: "TodoSchedule",
    id: "vacuum",
    name: "Vacuum",
    enabled: true,
    frequency: {
      __typename: "Duration",
      years: null,
      months: null,
      weeks: null,
      days: 7,
      hours: null,
      minutes: null,
      seconds: null,
    },
    snoozedUntil: null,
  },
} satisfies GQGoalTodo;

const readGoalTodo = (cache: InMemoryCache) =>
  cache.readFragment<GQGoalTodo>({
    id: "GoalTodo:goal-vacuum",
    fragment: gql`
      fragment CachedGoalTodo on GoalTodo {
        lastDoneAt
        dueOn
        todoSchedule {
          id
          snoozedUntil
        }
      }
    `,
  })!;

/** What snoozing's optimistic response does to the cache */
const writeSnooze = (
  cache: InMemoryCache,
  todo: GQGoalTodo,
  snoozedUntil: Date | null,
) =>
  cache.write({
    dataId: "ROOT_MUTATION",
    query: SnoozeTodoScheduleDocument,
    variables: { input: { todoScheduleId: "vacuum", snoozedUntil } },
    result: {
      snoozeTodoSchedule: {
        __typename: "SnoozeTodoSchedulePayload",
        goalTodo: getUpdatedGoalTodo(todo, { snoozedUntil }),
      },
    },
  });

describe("a goal todo's optimistic response", () => {
  test("moves it to when it's next due right away when it's done", () => {
    const cache = new InMemoryCache({ typePolicies, possibleTypes });
    writeSnooze(cache, goalTodo, inAMonth);
    cache.write({
      dataId: "ROOT_MUTATION",
      query: CompleteTodoScheduleDocument,
      variables: {
        input: { todoScheduleId: "vacuum", todoId: "todo-1", completedAt: now },
      },
      result: {
        completeTodoSchedule: {
          __typename: "CompleteTodoSchedulePayload",
          todo: {
            __typename: "Todo",
            id: "todo-1",
            created: now,
            due: null,
            completed: now,
            summary: "Vacuum",
            todoScheduleId: "vacuum",
            locationId: null,
          },
          goalTodo: getUpdatedGoalTodo(goalTodo, {
            doneAt: now,
            snoozedUntil: null,
          }),
        },
      },
    });

    const cached = readGoalTodo(cache);
    expect(cached.lastDoneAt).toEqual(now);
    expect(cached.dueOn).toEqual(addDays(now, 7));
    expect(cached.todoSchedule.snoozedUntil).toBeNull();
  });

  test("moves it right away when it's snoozed", () => {
    const cache = new InMemoryCache({ typePolicies, possibleTypes });
    writeSnooze(cache, goalTodo, inAMonth);

    expect(readGoalTodo(cache).dueOn).toEqual(inAMonth);
    expect(readGoalTodo(cache).todoSchedule.snoozedUntil).toEqual(inAMonth);
  });

  test("moves it back right away when it's unsnoozed", () => {
    const cache = new InMemoryCache({ typePolicies, possibleTypes });
    writeSnooze(cache, goalTodo, inAMonth);
    writeSnooze(cache, goalTodo, null);

    expect(readGoalTodo(cache).dueOn).toEqual(addDays(now, 6));
    expect(readGoalTodo(cache).todoSchedule.snoozedUntil).toBeNull();
  });

  test("leaves when it was last done if it's done before that", () => {
    const updated = getUpdatedGoalTodo(goalTodo, {
      doneAt: addDays(now, -3),
      snoozedUntil: null,
    });

    expect(updated.lastDoneAt).toEqual(goalTodo.lastDoneAt);
    expect(updated.dueOn).toEqual(goalTodo.dueOn);
  });
});

test("a todo from another screen can be read, though it comes without a goal", () => {
  const cache = new InMemoryCache({ typePolicies, possibleTypes });
  cache.writeFragment({
    id: "Todo:todo-1",
    fragment: gql`
      fragment NewTodo on Todo {
        id
        summary
      }
    `,
    data: { __typename: "Todo", id: "todo-1", summary: "Vacuum" },
  });

  expect(
    cache.readFragment<{ todoScheduleId: string | null }>({
      id: "Todo:todo-1",
      fragment: gql`
        fragment CachedTodoGoal on Todo {
          id
          summary
          todoScheduleId
        }
      `,
    })?.todoScheduleId,
  ).toBeNull();
});
