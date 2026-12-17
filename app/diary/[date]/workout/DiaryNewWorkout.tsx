"use client";
import { useSearchParams } from "next/navigation";
import { use } from "react";
import { CouldntLoad } from "../../../../components/CouldntLoad";
import { WorkoutForm } from "../../WorkoutForm";
import { useWorkoutFormProps } from "./useWorkoutFormProps";
import { WorkoutModal } from "./WorkoutModal";

export default function DiaryNewWorkout({
  params,
}: {
  params: Promise<{ date: `${number}-${number}-${number}` }>;
}) {
  const { date } = use(params);
  // Where the goal set it's for is done, from "Do now"
  const locationId = useSearchParams().get("locationId");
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
      {user && locations ? (
        <WorkoutForm
          // Next keeps the page when just the search changes
          key={locationId}
          date={date}
          user={user}
          locations={locations}
          defaultLocationId={locations.find(({ id }) => id === locationId)?.id}
          exercisesStats={exercisesStats}
          dismissTo={dismissTo}
        />
      ) : loading ? (
        "Loading..."
      ) : error ? (
        <CouldntLoad onRetry={refetch} />
      ) : null}
    </WorkoutModal>
  );
}
