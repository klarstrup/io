"use client";
import { Suspense } from "react";
import { WorkoutModal } from "../WorkoutModal";
import DiaryWorkout from "./DiaryWorkout";

/** A client component for it to open without asking the server for it */
export default function DiaryWorkoutPage({
  params,
}: {
  params: Promise<{ date: `${number}-${number}-${number}`; workoutId: string }>;
}) {
  return (
    <Suspense fallback={<WorkoutModal>Loading...</WorkoutModal>}>
      <DiaryWorkout params={params} />
    </Suspense>
  );
}
