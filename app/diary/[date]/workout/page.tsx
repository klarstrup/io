"use client";
import { Suspense } from "react";
import DiaryNewWorkout from "./DiaryNewWorkout";
import { WorkoutModal } from "./WorkoutModal";

/** A client component for it to open without asking the server for it */
export default function DiaryNewWorkoutPage({
  params,
}: {
  params: Promise<{ date: `${number}-${number}-${number}` }>;
}) {
  return (
    <Suspense fallback={<WorkoutModal>Loading...</WorkoutModal>}>
      <DiaryNewWorkout params={params} />
    </Suspense>
  );
}
