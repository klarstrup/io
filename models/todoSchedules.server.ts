import {
  type Interval,
  isBefore,
  isWithinInterval,
  subMonths,
  subQuarters,
} from "date-fns";
import type { GQGoalTodo } from "../graphql.generated/graphql";
import type { MongoVTodo } from "../lib";
import { IcalEvents } from "../sources/ical.server";
import { getTodoMatchKey, getTodoScheduleSuggestions } from "./todoSchedules";
import type { ITodoSchedule, IUser } from "./user";
import { getDueOn } from "./workout";

/** When and how often todo goals have been done, for those that have been */
export const getTodoScheduleHistories = async (
  userId: string,
  todoScheduleIds: string[],
) => {
  const now = new Date();
  const countSince = (date: Date) => ({
    $sum: { $cond: [{ $gte: ["$completed", date] }, 1, 0] },
  });
  const histories = await IcalEvents.aggregate<{
    _id: string;
    lastDoneAt: Date;
    count: number;
    monthlyCount: number;
    quarterlyCount: number;
  }>([
    {
      $match: {
        _io_userId: userId,
        _io_todoScheduleId: { $in: todoScheduleIds },
        type: "VTODO",
        completed: { $type: "date" },
      },
    },
    {
      $group: {
        _id: "$_io_todoScheduleId",
        lastDoneAt: { $max: "$completed" },
        count: { $count: {} },
        monthlyCount: countSince(subMonths(now, 1)),
        quarterlyCount: countSince(subQuarters(now, 1)),
      },
    },
  ]).toArray();
  return new Map(histories.map(({ _id, ...history }) => [_id, history]));
};

/** When todo goals are next due, see getNextSets for those with an exercise */
export const getGoalTodos = async (
  userId: string,
  todoSchedules: ITodoSchedule[],
  {
    interval,
  }: {
    /** Only todos due within this interval */
    interval?: Interval | null;
  } = {},
) => {
  const enabled = todoSchedules.filter((s) => s.enabled && !s.exerciseProgram);
  // They're never due earlier than now
  if (!enabled.length || (interval && isBefore(interval.end, new Date()))) {
    return [];
  }

  const histories = await getTodoScheduleHistories(
    userId,
    enabled.map(({ id }) => id),
  );
  return enabled
    .map((todoSchedule) => {
      const { id, name, frequency, snoozedUntil, locationId } = todoSchedule;
      const lastDoneAt = histories.get(id)?.lastDoneAt ?? null;
      return {
        __typename: "GoalTodo",
        id: `goal-${id}`,
        lastDoneAt,
        dueOn: getDueOn({ lastDoneAt, frequency, snoozedUntil }),
        todoSchedule: {
          __typename: "TodoSchedule",
          id,
          name,
          enabled: todoSchedule.enabled,
          frequency: { ...frequency, __typename: "Duration" },
          snoozedUntil,
          locationId,
        },
      } satisfies GQGoalTodo;
    })
    .filter(({ dueOn }) => !interval || isWithinInterval(dueOn, interval));
};

/** Makes the todos done before a todo goal was created, by its name, its history */
export const linkPastTodosToSchedule = async (
  userId: string,
  { id, name }: Pick<ITodoSchedule, "id" | "name">,
) => {
  await IcalEvents.createIndexes([
    // For getTodoScheduleHistories
    { key: { _io_userId: 1, _io_todoScheduleId: 1, completed: -1 } },
  ]);
  const matchKey = getTodoMatchKey(name);
  const unlinkedTodos = await IcalEvents.find<MongoVTodo>({
    _io_userId: userId,
    _io_todoScheduleId: { $exists: false },
    type: "VTODO",
    completed: { $type: "date" },
  }).toArray();
  await IcalEvents.updateMany(
    {
      _id: {
        $in: unlinkedTodos
          .filter(
            ({ summary }) =>
              matchKey && summary && getTodoMatchKey(summary) === matchKey,
          )
          .map(({ _id }) => _id),
      },
    },
    { $set: { _io_todoScheduleId: id } },
  );
};

/** What could be todo goals, going by the todos that have been done */
export const getUserTodoScheduleSuggestions = async (user: IUser) =>
  getTodoScheduleSuggestions(
    await IcalEvents.find<MongoVTodo & { completed: Date }>({
      _io_userId: user.id,
      // Those of a goal were done as it, even if it's called something else now
      _io_todoScheduleId: { $exists: false },
      type: "VTODO",
      completed: { $type: "date" },
    }).toArray(),
    (user.todoSchedules ?? [])
      .filter((s) => !s.exerciseProgram)
      .map(({ name }) => name),
  );
