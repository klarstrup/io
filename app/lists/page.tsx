"use client";
import { gql } from "@apollo/client";
import { useQuery } from "@apollo/client/react";
import { addSeconds } from "date-fns";
import { useSearchParams } from "next/navigation";
import { CouldntLoad } from "../../components/CouldntLoad";
import { FieldSetY } from "../../components/FieldSet";
import { ListPageUserDocument } from "../../graphql.generated/graphql";
import { useNow, useVisibilityAwarePollInterval } from "../../hooks";
import { DEFAULT_TIMEZONE } from "../../utils";
import {
  DiaryAgendaDayCreateTodo,
  getSharedTodoSummary,
} from "../diary/DiaryAgendaDayCreateTodo";
import { DiaryAgendaDayTodo } from "../diary/DiaryAgendaDayTodo";

// eslint-disable-next-line @typescript-eslint/no-unused-expressions
gql`
  query ListPageUser {
    user {
      id
      timeZone
      todos {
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
`;

export default function ListPage() {
  const pollInterval = useVisibilityAwarePollInterval(300000);
  const { data, loading, refetch } = useQuery(ListPageUserDocument, {
    pollInterval,
  });
  const now = useNow(60 * 1000);
  // What's shared to the app comes here, see the manifest's share_target
  const searchParams = useSearchParams();
  const shared = getSharedTodoSummary({
    title: searchParams.get("title"),
    text: searchParams.get("text"),
    url: searchParams.get("url"),
  });

  const calendarTodos = data?.user?.todos || [];
  const timeZone = data?.user?.timeZone || DEFAULT_TIMEZONE;
  const todos = calendarTodos
    .filter((todo) => !todo.completed && todo.due)
    .sort((a, b) => {
      const aDate = a.due;
      const bDate = b.due;

      if (aDate && bDate) {
        return bDate.getTime() - aDate.getTime();
      } else if (aDate) {
        return -1;
      } else if (bDate) {
        return 1;
      } else {
        return 0;
      }
    });
  const todones = calendarTodos
    .filter((todo) => todo.completed)
    .sort((a, b) => b.completed!.getTime() - a.completed!.getTime());
  const backlogTodos = calendarTodos
    .filter((todo) => !todo.due && !todo.completed)
    .sort((a, b) => b.created!.getTime() - a.created!.getTime());

  return (
    <div className="mx-auto max-w-2xl self-stretch border-black/25 px-2">
      <FieldSetY
        className="mb-2 flex flex-col gap-2 bg-white pl-0"
        legend={
          <div className="flex items-center gap-2">
            <span className="font-bold text-shadow-md text-shadow-white">
              Todos
            </span>{" "}
            {/* With a date that's already past, it'd be created as done */}
            <DiaryAgendaDayCreateTodo date={addSeconds(now, 69)} />
          </div>
        }
      >
        {todos.map((todo) => (
          <DiaryAgendaDayTodo
            todo={todo}
            key={todo.id}
            timeZone={timeZone}
            showLocation
            showDue
            isFixed
          />
        ))}
        {data?.user ? (
          todos.length ? null : (
            <div className="pl-2 text-gray-400 italic">Nothing to do</div>
          )
        ) : loading ? (
          <div className="min-h-8">Loading...</div>
        ) : (
          <div className="px-2">
            <CouldntLoad onRetry={refetch} />
          </div>
        )}
      </FieldSetY>
      {data?.user?.todos && (
        <FieldSetY
          className="mb-2 flex flex-col gap-2 bg-white pl-0"
          legend={
            <div className="flex items-center gap-2">
              <span className="font-bold text-shadow-md text-shadow-white">
                Backlog
              </span>{" "}
              <DiaryAgendaDayCreateTodo draft={shared || null} />
            </div>
          }
        >
          {backlogTodos.length ? null : (
            <div className="pl-2 text-gray-400 italic">
              Nothing without a date
            </div>
          )}
          {backlogTodos.map((todo) => (
            <DiaryAgendaDayTodo
              todo={todo}
              key={todo.id}
              timeZone={timeZone}
              showLocation
              isFixed
            />
          ))}
        </FieldSetY>
      )}
      {todones.length > 0 && (
        <FieldSetY
          className="mb-2 flex flex-col gap-2 bg-white pl-0"
          legend={
            <span className="font-bold text-shadow-md text-shadow-white">
              Done
            </span>
          }
        >
          {todones.map((todo) => (
            <DiaryAgendaDayTodo
              todo={todo}
              key={todo.id}
              timeZone={timeZone}
              showLocation
              isFixed
            />
          ))}
        </FieldSetY>
      )}
    </div>
  );
}
