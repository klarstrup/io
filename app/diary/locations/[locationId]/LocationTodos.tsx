"use client";
import { useQuery } from "@apollo/client/react";
import {
  ListPageUserDocument,
  UserJournalEntriesDocument,
  UserLocationsDocumentDocument,
} from "../../../../graphql.generated/graphql";
import { NowContext, useNow } from "../../../../hooks";
import {
  DEFAULT_TIMEZONE,
  dateToString,
  endOfDayButItRespectsDayStartHour,
  startOfDayButItRespectsDayStartHour,
} from "../../../../utils";
import { DiaryAgendaDayCreateTodo } from "../../DiaryAgendaDayCreateTodo";
import { DiaryAgendaDayGoalSet } from "../../DiaryAgendaDayGoalSet";
import { DiaryAgendaDayGoalTodo } from "../../DiaryAgendaDayGoalTodo";
import { DiaryAgendaDayTodo } from "../../DiaryAgendaDayTodo";

/** The unfinished todos at a place, and the goals due there today */
export function LocationTodos({ locationId }: { locationId: string }) {
  const now = useNow(60 * 1000);
  const dayRange = {
    start: startOfDayButItRespectsDayStartHour(now),
    end: endOfDayButItRespectsDayStartHour(now),
  };
  const on = dateToString(dayRange.start);

  const { data } = useQuery(ListPageUserDocument, {
    fetchPolicy: "cache-and-network",
  });
  const { data: goalTodosData } = useQuery(UserJournalEntriesDocument, {
    variables: { on, type: "GoalTodo" },
    fetchPolicy: "cache-and-network",
  });
  const { data: goalSetsData } = useQuery(UserJournalEntriesDocument, {
    variables: { on, type: "GoalSet" },
    fetchPolicy: "cache-and-network",
  });
  const { data: locationsData } = useQuery(UserLocationsDocumentDocument);
  const timeZone = data?.user?.timeZone || DEFAULT_TIMEZONE;

  const entries = [
    ...(data?.user?.todos ?? []).filter(
      (todo) => !todo.completed && todo.locationId === locationId,
    ),
    // Done or snoozed here, they're due later, but still in the cache
    ...(goalTodosData?.user?.journalEntries?.nodes ?? []).filter(
      (entry) =>
        entry.__typename === "GoalTodo" &&
        entry.todoSchedule.locationId === locationId &&
        entry.dueOn <= dayRange.end,
    ),
    ...(goalSetsData?.user?.journalEntries?.nodes ?? []).filter(
      (entry) =>
        entry.__typename === "GoalSet" &&
        entry.locationId === locationId &&
        entry.dueOn <= dayRange.end,
    ),
  ];

  return (
    <NowContext value={now}>
      <div className="mt-4 flex items-center gap-2">
        <h2 className="text-xl font-semibold">To do here</h2>
        <DiaryAgendaDayCreateTodo locationId={locationId} />
      </div>
      {entries.map((entry) =>
        entry.__typename === "Todo" ? (
          <DiaryAgendaDayTodo key={entry.id} todo={entry} timeZone={timeZone} />
        ) : entry.__typename === "GoalTodo" ? (
          <DiaryAgendaDayGoalTodo
            key={entry.id}
            dayRange={dayRange}
            goalTodo={entry}
            timeZone={timeZone}
          />
        ) : entry.__typename === "GoalSet" ? (
          <DiaryAgendaDayGoalSet
            key={entry.id}
            dayRange={dayRange}
            goalSet={entry}
            exerciseInfo={entry.exerciseSchedule.exerciseInfo}
            locations={locationsData?.user?.locations ?? undefined}
            timeZone={timeZone}
          />
        ) : null,
      )}
    </NowContext>
  );
}
