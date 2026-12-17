"use client";
import { useApolloClient, useMutation } from "@apollo/client/react";
import {
  closestCenter,
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  MouseSensor,
  TouchSensor,
  type UniqueIdentifier,
  useDndContext,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  type SortableContextProps,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { addMinutes, isDate, isFuture, isPast, max, min } from "date-fns";
import gql from "graphql-tag";
import { type ReactNode, useId } from "react";
import { showCouldntSave } from "../../components/CouldntSave";
import { graphql } from "../../graphql.generated/gql";
import {
  type GQGoalTodo,
  type GQGoalSet,
  type GQTodo,
  type GQUpdateTodoInput,
  type GQWorkout,
  SnoozeExerciseScheduleDocument,
  SnoozeTodoScheduleDocument,
  UpdateTodoDocument,
  UpdateWorkoutWorkedOutAtDocument,
} from "../../graphql.generated/graphql";
import { typePolicies } from "../../graphql.typePolicies";
import { useEvent } from "../../hooks";
import {
  dateMidpoint,
  endOfDayButItRespectsDayStartHour,
  haptic,
  omitUndefined,
  startOfDayButItRespectsDayStartHour,
} from "../../utils";
import {
  addEntryToDiaryCache,
  removeTodoFromCache,
} from "./DiaryAgendaDayCreateTodo";
import { useCompleteGoalTodo } from "./DiaryAgendaDayGoalTodo";
import {
  getJournalEntryPrincipalDate,
  getSnoozedExerciseSchedule,
  getUpdatedGoalTodo,
  type JournalEntry,
  type NowDividerEntry,
} from "./diaryUtils";

export function TodoDroppable(props: { children: ReactNode; date: Date }) {
  const { isOver, setNodeRef } = useDroppable({
    id: "droppable-day-" + props.date.toISOString().split("T")[0]!,
    data: { date: props.date },
  });

  return (
    <div
      ref={setNodeRef}
      className={
        "flex flex-col items-center lg:h-full lg:w-[30vw] lg:max-w-xl lg:items-stretch " +
        (isOver
          ? "rounded-lg outline-4 outline-offset-4 outline-purple-500"
          : "")
      }
    >
      {props.children}
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-unused-expressions
gql`
  mutation UpdateWorkoutWorkedOutAt($input: UpdateWorkoutWorkedOutAtInput!) {
    updateWorkoutWorkedOutAt(input: $input) {
      workout {
        id
        createdAt
        updatedAt
        workedOutAt
        materializedAt
        locationId
        source
      }
    }
  }
`;

const CachedGoalTodoFragment = graphql(`
  fragment CachedGoalTodo on GoalTodo {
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
`);

const customCollisionDetectionAlgorithm: CollisionDetection = ({
  droppableContainers,
  ...args
}) =>
  closestCenter({
    ...args,
    droppableContainers: droppableContainers.filter(
      ({ data }) =>
        data.current &&
        "date" in data.current &&
        (typeof data.current.date === "string" ||
          typeof data.current.date === "number" ||
          isDate(data.current.date)),
    ),
  });

export function TodoDragDropContainer(props: { children: ReactNode }) {
  const client = useApolloClient();
  const [updateTodo] = useMutation(UpdateTodoDocument, {
    onError: showCouldntSave,
  });
  const [snoozeExerciseSchedule] = useMutation(SnoozeExerciseScheduleDocument, {
    onError: showCouldntSave,
  });
  const [completeGoalTodo] = useCompleteGoalTodo();
  const [snoozeTodoSchedule] = useMutation(SnoozeTodoScheduleDocument, {
    onError: showCouldntSave,
  });
  const [updateWorkoutWorkedOutAt] = useMutation(
    UpdateWorkoutWorkedOutAtDocument,
    { onError: showCouldntSave },
  );

  const handleDragEnd = useEvent((event: DragEndEvent) => {
    const { active, over } = event;
    if (!active.data.current || !over?.data.current) return;
    // Held or nudged, but not moved anywhere
    if (active.id === over.id) return;

    const overCurrent = over.data.current as Record<string, unknown>;
    const activeCurrent = active.data.current as Record<string, unknown>;
    const activeTypename =
      typeof activeCurrent.entry === "object" &&
      activeCurrent.entry &&
      "__typename" in activeCurrent.entry
        ? activeCurrent.entry.__typename
        : undefined;

    console.log("Drag ended", { active, over });

    const items: UniqueIdentifier[] | undefined =
      typeof overCurrent === "object" &&
      overCurrent &&
      "sortable" in overCurrent &&
      typeof overCurrent.sortable === "object" &&
      overCurrent.sortable &&
      "items" in overCurrent.sortable &&
      Array.isArray(overCurrent.sortable.items)
        ? overCurrent.sortable.items
        : undefined;

    const sortableItems = items?.map((id) => String(id));

    const nowItemDate =
      (event.collisions?.find(
        (collision) => collision.id === "now-divider",
      ) // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
      ?.data?.droppableContainer?.data?.current?.date as Date | undefined) ||
      new Date();

    const oldIndex = sortableItems?.indexOf(active.id.toString());
    const newIndex = sortableItems?.indexOf(over.id.toString());

    const newSortableItems =
      sortableItems &&
      oldIndex != null &&
      newIndex != null &&
      oldIndex > -1 &&
      newIndex > -1
        ? arrayMove(sortableItems, oldIndex, newIndex)
        : undefined;

    const cacheData = client.cache.extract() as Record<string, JournalEntry>;
    const readSortableEntry = (sortableId: string) => {
      if (sortableId === "now-divider") {
        return {
          __typename: "NowDivider",
          id: "now-divider",
          start: nowItemDate,
          end: nowItemDate,
        } satisfies NowDividerEntry;
      }

      const cacheId = sortableId.startsWith("end-of-")
        ? sortableId.slice("end-of-".length)
        : sortableId;
      if (!Object.hasOwn(cacheData, cacheId)) return undefined;

      const object = { ...cacheData[cacheId]! };
      const __typename = object.__typename;
      for (const [key, value] of Object.entries(object)) {
        if (key === "__typename") continue;
        const fieldPolicy = typePolicies[__typename]?.fields?.[key];
        if (!fieldPolicy) continue;
        if (typeof fieldPolicy === "function") {
          // @ts-expect-error -- I know my read policies don't need the second argument, but the type signature says they do.
          // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
          object[key] = fieldPolicy(value);
        } else if (
          "read" in fieldPolicy &&
          typeof fieldPolicy.read === "function"
        ) {
          // @ts-expect-error -- I know my read policies don't need the second argument, but the type signature says they do.
          // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
          object[key] = fieldPolicy.read(value);
        }
      }
      // They're only references in the cache, without the sets that would be read
      if (object.__typename === "Workout") object.exercises = [];

      return object;
    };

    // Only the dragged entry's neighbours are read from the cache. Items that
    // aren't in it, like location changes, are skipped.
    const activeIndex = newSortableItems?.indexOf(active.id.toString()) ?? -1;
    const findNeighbour = (direction: -1 | 1) => {
      if (!newSortableItems || activeIndex === -1) return undefined;
      if (!readSortableEntry(newSortableItems[activeIndex]!)) return undefined;

      for (
        let i = activeIndex + direction;
        i >= 0 && i < newSortableItems.length;
        i += direction
      ) {
        const entry = readSortableEntry(newSortableItems[i]!);
        if (entry) return [newSortableItems[i]!, entry] as const;
      }
    };
    const precedingEntry = findNeighbour(-1);
    const followingEntry = findNeighbour(1);

    const precedingDate =
      precedingEntry &&
      (precedingEntry[0].startsWith("end-of-")
        ? getJournalEntryPrincipalDate(precedingEntry[1]).end
        : getJournalEntryPrincipalDate(precedingEntry[1]).start);

    const followingDate =
      followingEntry &&
      (followingEntry[0].startsWith("end-of-")
        ? getJournalEntryPrincipalDate(followingEntry[1]).end
        : getJournalEntryPrincipalDate(followingEntry[1]).start);

    const overStart =
      overCurrent.date &&
      (typeof overCurrent.date === "string" ||
        typeof overCurrent.date === "number" ||
        isDate(overCurrent.date))
        ? new Date(overCurrent.date)
        : undefined;
    const dayStart = startOfDayButItRespectsDayStartHour(overStart!);
    const dayEnd = endOfDayButItRespectsDayStartHour(overStart!);

    let targetDate = dateMidpoint(
      precedingDate || dayStart,
      followingDate || dayEnd,
    );

    // Ensure targetDate is within the day boundaries
    targetDate = min([max([targetDate, dayStart]), dayEnd]);

    if (activeTypename === "GoalSet") {
      const nextSet = activeCurrent.entry as GQGoalSet;

      // Exercise schedules can only be snoozed into the future, so if the target date is in the past, we set it to now
      targetDate = max([targetDate, addMinutes(new Date(), 2)]);

      void snoozeExerciseSchedule({
        variables: {
          input: {
            exerciseScheduleId: nextSet.exerciseSchedule.id,
            snoozedUntil: targetDate,
          },
        },
        optimisticResponse: {
          snoozeExerciseSchedule: {
            __typename: "SnoozeExerciseSchedulePayload",
            // @ts-expect-error -- I don't fucking care, deep required is a pain to type.
            exerciseSchedule: getSnoozedExerciseSchedule(
              nextSet,
              targetDate,
              targetDate,
            ),
          },
        },
      });
      return;
    } else if (activeTypename === "GoalTodo") {
      const goalTodo = activeCurrent.entry as GQGoalTodo;

      if (isPast(targetDate)) {
        completeGoalTodo(goalTodo, targetDate);
        return;
      }

      void snoozeTodoSchedule({
        variables: {
          input: {
            todoScheduleId: goalTodo.todoSchedule.id,
            snoozedUntil: targetDate,
          },
        },
        optimisticResponse: {
          snoozeTodoSchedule: {
            __typename: "SnoozeTodoSchedulePayload",
            goalTodo: getUpdatedGoalTodo(goalTodo, {
              snoozedUntil: targetDate,
            }),
          },
        },
      });
      return;
    } else if (activeTypename === "Todo") {
      const todo = activeCurrent.entry as GQTodo;
      const { todoScheduleId } = todo;

      if (isFuture(targetDate) && todo.completed && todoScheduleId) {
        // A goal's done todo, which is the goal not being done but snoozed
        const goalTodo = client.cache.readFragment({
          id: `GoalTodo:goal-${todoScheduleId}`,
          fragment: CachedGoalTodoFragment,
        });

        void snoozeTodoSchedule({
          variables: {
            input: {
              todoScheduleId,
              snoozedUntil: targetDate,
              undoneTodoId: todo.id,
            },
          },
          optimisticResponse: {
            snoozeTodoSchedule: {
              __typename: "SnoozeTodoSchedulePayload",
              // It's not cached if it's due later than the loaded days
              goalTodo:
                goalTodo &&
                getUpdatedGoalTodo(goalTodo, { snoozedUntil: targetDate }),
            },
          },
          update(cache, { data }) {
            if (!data?.snoozeTodoSchedule) return;
            removeTodoFromCache(cache, todo.id);
            const { goalTodo } = data.snoozeTodoSchedule;
            if (goalTodo) addEntryToDiaryCache(cache, goalTodo);
          },
        });
      } else if (isFuture(targetDate)) {
        const updatedTodo = {
          due: targetDate,
          completed: null,
        } satisfies GQUpdateTodoInput["data"];

        void updateTodo({
          variables: {
            input: { id: todo.id, data: updatedTodo },
          },
          optimisticResponse: {
            updateTodo: {
              __typename: "UpdateTodoPayload",
              todo: { ...omitUndefined(todo), ...updatedTodo },
            },
          },
        });
      } else {
        const updatedTodo = {
          completed: targetDate,
        } as const;

        void updateTodo({
          variables: {
            input: { id: todo.id, data: updatedTodo },
          },
          optimisticResponse: {
            updateTodo: {
              __typename: "UpdateTodoPayload",
              todo: { ...omitUndefined(todo), ...updatedTodo },
            },
          },
        });
      }
    } else if (activeTypename === "Workout") {
      const workout = activeCurrent.entry as GQWorkout;

      if (isPast(targetDate)) {
        void updateWorkoutWorkedOutAt({
          variables: {
            input: {
              id: workout.id,
              data: { workedOutAt: targetDate },
            },
          },
          optimisticResponse: {
            updateWorkoutWorkedOutAt: {
              __typename: "UpdateWorkoutPayload",
              workout: { ...omitUndefined(workout), workedOutAt: targetDate },
            },
          },
          update(cache, { data }) {
            if (!data?.updateWorkoutWorkedOutAt?.workout) return;

            cache.modify({
              id: cache.identify(data.updateWorkoutWorkedOutAt.workout),
              fields: {
                workedOutAt() {
                  return targetDate;
                },
              },
            });
          },
        });
      }
    }

    haptic();
  });

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 10 },
    }),
  );

  const id = useId();

  return (
    <DndContext
      id={"TodoDragDropContainer-" + id}
      sensors={sensors}
      onDragStart={() => haptic()}
      onDragEnd={handleDragEnd}
      collisionDetection={customCollisionDetectionAlgorithm}
    >
      {props.children}
    </DndContext>
  );
}

const NO_ITEMS: SortableContextProps["items"] = [];

export function TodoSortableContext({
  children,
  items,
  ...props
}: SortableContextProps) {
  // Every sortable re-renders whenever the items change, which loading more days
  // does, so they only get the items while something is being dragged.
  const isDragging = useDndContext().active !== null;

  return (
    <SortableContext
      strategy={verticalListSortingStrategy}
      items={isDragging ? items : NO_ITEMS}
      {...props}
    >
      {children}
    </SortableContext>
  );
}
