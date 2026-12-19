"use client";
import { gql } from "@apollo/client";
import { useQuery } from "@apollo/client/react";
import { useDndContext, useDroppable } from "@dnd-kit/core";
import { getDayOfYear } from "date-fns";
import Link from "next/link";
import { useMemo, useState } from "react";
import { DiaryAgendaDayDayBacklogTodosDocument } from "../../graphql.generated/graphql";
import { useVisibilityAwarePollInterval } from "../../hooks";
import { useUserPosition } from "../../hooks/useUserPosition";
import { sortTodosNearbyFirst } from "../../models/nearby";
import { DEFAULT_TIMEZONE, shuffle } from "../../utils";
import { DiaryAgendaDayTodo } from "../diary/DiaryAgendaDayTodo";
import { BACKLOG_ID } from "./TodoDroppable";
import { useLocations } from "./TodoLocation";

// eslint-disable-next-line @typescript-eslint/no-unused-expressions
gql`
  query DiaryAgendaDayDayBacklogTodos {
    user {
      id
      timeZone
      todos {
        id
        created
        due
        completed
        summary
        locationId
      }
    }
  }
`;

export default function DiaryAgendaDayDayBacklog({
  dayRange,
}: {
  dayRange: { start: Date; end: Date };
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const pollInterval = useVisibilityAwarePollInterval(300000);
  const { data } = useQuery(DiaryAgendaDayDayBacklogTodosDocument, {
    pollInterval,
  });
  const startDay = getDayOfYear(dayRange.start);

  const calendarTodos = data?.user?.todos;
  const timeZone = data?.user?.timeZone || DEFAULT_TIMEZONE;
  const locations = useLocations();
  const { position } = useUserPosition();
  const shuffledTodos = useMemo(
    () =>
      shuffle(
        (calendarTodos || [])
          .filter((todo) => !todo.due && !todo.completed)
          .sort((a, b) => b.created!.getTime() - a.created!.getTime()),
        startDay,
      ),
    [calendarTodos, startDay],
  );
  const backlogTodos = useMemo(
    () => sortTodosNearbyFirst(shuffledTodos, locations ?? [], position),
    [shuffledTodos, locations, position],
  );
  const todosToShow = useMemo(
    () => (isExpanded ? backlogTodos : backlogTodos.slice(0, 4)),
    [backlogTodos, isExpanded],
  );

  // A todo dragged here from a day is put in the backlog. It's there to drop
  // on while one is dragged, also when it's empty.
  const { setNodeRef, isOver } = useDroppable({
    id: BACKLOG_ID,
    data: { backlog: true },
  });
  const dragged = useDndContext().active?.data.current;
  const canTakeDragged =
    (dragged?.entry as { __typename?: string } | undefined)?.__typename ===
      "Todo" && !dragged?.backlog;

  return (
    (backlogTodos.length > 0 || canTakeDragged) && (
      <>
        {/* Like a day's heading, with how many there are for its date */}
        <div className="mx-auto mt-1 -mb-px flex w-full max-w-lg items-center gap-1 leading-normal text-shadow-md text-shadow-white xl:max-w-none">
          <Link prefetch={false} href="/lists" className="font-bold">
            Backlog
          </Link>{" "}
          <span className="w-8 text-right font-mono text-xs tracking-[-1px] text-gray-900/70 tabular-nums">
            ({backlogTodos.length})
          </span>
        </div>
        {/* Side by side, the wheel moves along the days, except in a day's box,
            which this then scrolls like */}
        <div
          ref={setNodeRef}
          className={
            "diary-agenda-day-entry mx-auto mb-4 flex w-full max-w-lg flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-slate-100/85 p-1.5 lg:min-h-0 lg:overflow-y-auto xl:max-w-none" +
            // Like the line where an entry would go among a day's
            (isOver && canTakeDragged
              ? " outline-4 -outline-offset-4 outline-red-600/90"
              : "")
          }
        >
          {backlogTodos.length ? null : (
            <span className="px-1 text-sm font-semibold text-black/60">
              Put in Backlog
            </span>
          )}
          {todosToShow.map((todo) => (
            <DiaryAgendaDayTodo
              todo={todo}
              key={todo.id}
              // An open one gets the line to itself
              className="max-w-full bg-transparent p-0 has-[textarea]:w-full"
              timeZone={timeZone}
              backlog
              showLocation
            />
          ))}
          {backlogTodos.length > 4 ? (
            <button
              className="cursor-pointer px-1 text-sm font-semibold text-black/60 underline"
              onClick={() => setIsExpanded(!isExpanded)}
            >
              {isExpanded
                ? "Show fewer"
                : `${backlogTodos.length - todosToShow.length} more`}
            </button>
          ) : null}
        </div>
      </>
    )
  );
}
