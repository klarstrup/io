import { Suspense } from "react";
import { Modal, ModalSheet } from "../../../../components/Modal";
import { isExerciseHistoryTimeframe, isPRType } from "../../../../lib";
import DiaryExercise from "./DiaryExercise";

type Props = PageProps<"/diary/exercises/[exerciseId]">;

export default function DiaryExerciseModal(props: Props) {
  return (
    <Modal>
      <ModalSheet>
        <Suspense fallback="Loading...">
          <DiaryExerciseFromParams {...props} />
        </Suspense>
      </ModalSheet>
    </Modal>
  );
}

async function DiaryExerciseFromParams(props: Props) {
  const exerciseId = Number((await props.params).exerciseId);

  const searchParams = await props.searchParams;
  const prType = isPRType(searchParams.prType)
    ? searchParams.prType
    : undefined;
  const timeframe = isExerciseHistoryTimeframe(searchParams.timeframe)
    ? searchParams.timeframe
    : undefined;

  const mergeWorkouts = searchParams.mergeWorkouts === "true";
  // The one place to show the workouts at
  const locationId =
    typeof searchParams.locationId === "string" && searchParams.locationId
      ? searchParams.locationId
      : undefined;
  // The schedule to edit, from a goal set's "Edit schedule"
  const scheduleId =
    typeof searchParams.scheduleId === "string"
      ? searchParams.scheduleId
      : undefined;

  return (
    <DiaryExercise
      exerciseId={exerciseId}
      mergeWorkouts={mergeWorkouts}
      prType={prType}
      timeframe={timeframe}
      locationId={locationId}
      scheduleId={scheduleId}
    />
  );
}
