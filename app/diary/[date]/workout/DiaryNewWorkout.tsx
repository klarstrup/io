"use client";
import { useQuery } from "@apollo/client/react";
import { TZDate } from "@date-fns/tz";
import { gql } from "graphql-tag";
import { authUser } from "../../../../auth";
import { GetUserLocationsDocument } from "../../../../graphql.generated/graphql";
import {
  dateToString,
  DEFAULT_TIMEZONE,
  startOfDayButItRespectsDayStartHour,
} from "../../../../utils";
import { WorkoutForm } from "../../WorkoutForm";

export default function DiaryNewWorkout(props: {
  date: `${number}-${number}-${number}`;
  user: NonNullable<Awaited<ReturnType<typeof authUser>>>;
  /** Where the workout starts out at */
  locationId?: string;
}) {
  const { date, user, locationId } = props;

  const timeZone = user?.timeZone || DEFAULT_TIMEZONE;
  const isToday =
    date ===
    dateToString(startOfDayButItRespectsDayStartHour(TZDate.tz(timeZone)));

  const dismissTo = isToday ? "/diary" : (`/diary/${date}` as const);

  const { data, dataState } = useQuery(
    gql`
      query GetUserLocations {
        user {
          id
          locations {
            id
            createdAt
            updatedAt
            name
            userId
            knownAddresses
            visitCount
            mostRecentVisit
            boulderCircuits {
              id
              holdColor
              gradeEstimate
              gradeRange
              name
              labelColor
              hasZones
              description
              createdAt
              updatedAt
            }
          }
          exerciseStats {
            id
            exerciseId
            workedOutAt
            exerciseCount
            monthlyCount
            quarterlyCount
          }
        }
      }
    ` as unknown as typeof GetUserLocationsDocument,
  );
  const locations = data?.user?.locations;
  const exercisesStats = data?.user?.exerciseStats;

  if (!locations || dataState !== "complete") return null;

  return (
    <WorkoutForm
      date={date}
      user={user}
      locations={locations}
      defaultLocationId={
        locations.some(({ id }) => id === locationId) ? locationId : undefined
      }
      exercisesStats={exercisesStats ?? undefined}
      dismissTo={dismissTo}
    />
  );
}
