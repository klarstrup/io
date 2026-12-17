import { useQuery } from "@apollo/client/react";
import { TZDate } from "@date-fns/tz";
import { gql } from "graphql-tag";
import type { Route } from "next";
import {
  type GQExerciseStat,
  type GQLocation,
  GetUserLocationsDocument,
} from "../../../../graphql.generated/graphql";
import {
  dateToString,
  DEFAULT_TIMEZONE,
  startOfDayButItRespectsDayStartHour,
} from "../../../../utils";

// eslint-disable-next-line @typescript-eslint/no-unused-expressions
gql`
  query GetUserLocations {
    user {
      id
      timeZone
      locations {
        id
        createdAt
        updatedAt
        name
        userId
        knownAddresses
        latitude
        longitude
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
`;

/** What a new workout's form and an existing one's both need */
export function useWorkoutFormProps(date: `${number}-${number}-${number}`) {
  const { data, loading, error, refetch } = useQuery(GetUserLocationsDocument, {
    fetchPolicy: "cache-and-network",
    // The diary has the locations already, just not how often they're visited
    returnPartialData: true,
  });
  const user = data?.user;
  const isToday =
    date ===
    dateToString(
      startOfDayButItRespectsDayStartHour(
        TZDate.tz(user?.timeZone || DEFAULT_TIMEZONE),
      ),
    );

  return {
    loading,
    error,
    refetch,
    dismissTo: (isToday ? "/diary" : `/diary/${date}`) as Route,
    user: user?.id ? { id: user.id, timeZone: user.timeZone } : undefined,
    locations: user?.locations as GQLocation[] | undefined,
    exercisesStats: (user?.exerciseStats ?? undefined) as
      GQExerciseStat[] | undefined,
  };
}
