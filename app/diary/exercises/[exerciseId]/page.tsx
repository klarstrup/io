import { Suspense } from "react";
import { Modal } from "../../../../components/Modal";
import { isExerciseHistoryTimeframe, isPRType } from "../../../../lib";
import DiaryExercise from "./DiaryExercise";

type Props = PageProps<"/diary/exercises/[exerciseId]">;

export default function DiaryExerciseModal(props: Props) {
  return (
    <Modal>
      <div className="h-screen w-full max-w-3xl overflow-auto overscroll-contain rounded-xl bg-white p-2 shadow-xl shadow-black/50">
        <Suspense fallback="Loading...">
          <DiaryExerciseFromParams {...props} />
        </Suspense>
        <span className="opacity-0">
          x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x
          x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x x
          x x
        </span>
      </div>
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
      scheduleId={scheduleId}
    />
  );
}
