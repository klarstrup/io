"use client";
import { useQuery } from "@apollo/client/react";
import gql from "graphql-tag";
import Link from "next/link";
import {
  type GQTodoSchedule,
  UserTodoSchedulesDocument,
} from "../../graphql.generated/graphql";

// eslint-disable-next-line @typescript-eslint/no-unused-expressions
gql`
  query UserTodoSchedules {
    user {
      id
      todoSchedules {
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
`;

/** How often a todo goal is to be done, and where to change that */
export function GoalFrequency({
  frequency,
}: {
  frequency?: GQTodoSchedule["frequency"];
}) {
  return (
    <p className="w-full text-center text-sm text-black/70">
      {!frequency
        ? "Goal"
        : frequency.days === 1
          ? "Every day"
          : `Every ${frequency.days?.toLocaleString("en-DK") ?? 0} days`}{" "}
      <Link
        prefetch={false}
        href="/user/goals"
        title="Edit goal"
        aria-label="Edit goal"
      >
        ✏️
      </Link>
    </p>
  );
}

/** The same for a goal's done todo, whose goal the diary may not have loaded */
export function TodoGoalFrequency({
  todoScheduleId,
}: {
  todoScheduleId: string;
}) {
  const { data } = useQuery(UserTodoSchedulesDocument, {
    // Goals may have been added since
    fetchPolicy: "cache-and-network",
  });

  return (
    <GoalFrequency
      frequency={
        data?.user?.todoSchedules?.find(({ id }) => id === todoScheduleId)
          ?.frequency
      }
    />
  );
}
