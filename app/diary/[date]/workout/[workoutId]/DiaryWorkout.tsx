"use client";

import { useQuery } from "@apollo/client/react";
import gql from "graphql-tag";
import { use } from "react";
import { CouldntLoad } from "../../../../../components/CouldntLoad";
import { ModalNote } from "../../../../../components/Modal";
import { GetWorkoutDocument } from "../../../../../graphql.generated/graphql";
import { WorkoutForm } from "../../../WorkoutForm";
import { useWorkoutFormProps } from "../useWorkoutFormProps";
import { WorkoutModal } from "../WorkoutModal";

// eslint-disable-next-line @typescript-eslint/no-unused-expressions
gql`
  query GetWorkout($id: ID!) {
    user {
      id
      workout(id: $id) {
        id
        createdAt
        updatedAt
        workedOutAt
        materializedAt
        locationId
        source
        exercises {
          id
          exerciseId
          displayName
          comment
          exerciseInfo {
            id
            aliases
            name
            isHidden
            inputs {
              type
              options {
                value
              }
            }
            tags {
              name
              type
            }
          }
          sets {
            id
            comment
            createdAt
            updatedAt
            inputs {
              unit
              value
              assistType
            }
            meta {
              key
              value
            }
          }
        }
      }
    }
  }
`;

export default function DiaryWorkout({
  params,
}: {
  params: Promise<{ date: `${number}-${number}-${number}`; workoutId: string }>;
}) {
  const { date, workoutId } = use(params);
  const {
    data,
    loading: workoutLoading,
    error: workoutError,
    refetch: refetchWorkout,
  } = useQuery(GetWorkoutDocument, {
    variables: { id: workoutId },
    // It can have been changed elsewhere since the diary got it
    fetchPolicy: "cache-and-network",
  });
  const workout = data?.user?.workout;
  const {
    loading,
    error,
    refetch,
    dismissTo,
    user,
    locations,
    exercisesStats,
  } = useWorkoutFormProps(date);

  return (
    <WorkoutModal dismissTo={dismissTo}>
      {user && workout && locations ? (
        <WorkoutForm
          key={workout.id}
          date={date}
          user={user}
          workout={workout}
          locations={locations}
          exercisesStats={exercisesStats}
          dismissTo={dismissTo}
        />
      ) : loading || workoutLoading ? (
        "Loading..."
      ) : error || workoutError || !user ? (
        <CouldntLoad
          onRetry={() => Promise.all([refetch(), refetchWorkout()])}
        />
      ) : (
        <ModalNote>This isn’t in your diary anymore</ModalNote>
      )}
    </WorkoutModal>
  );
}
