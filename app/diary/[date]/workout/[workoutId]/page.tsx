import { TZDate } from "@date-fns/tz";
import { Suspense } from "react";
import { authUser } from "../../../../../auth";
import {
  dateToString,
  DEFAULT_TIMEZONE,
  startOfDayButItRespectsDayStartHour,
} from "../../../../../utils";
import { WorkoutModal } from "../WorkoutModal";
import DiaryWorkout from "./DiaryWorkout";

interface Props {
  params: Promise<{
    date: `${number}-${number}-${number}`;
    workoutId: string;
  }>;
}

export default function DiaryWorkoutModal(props: Props) {
  return (
    <Suspense fallback={<WorkoutModal>Loading...</WorkoutModal>}>
      <ExistingWorkout {...props} />
    </Suspense>
  );
}

async function ExistingWorkout(props: Props) {
  const { date, workoutId } = await props.params;
  const user = await authUser();

  const timeZone = user?.timeZone || DEFAULT_TIMEZONE;
  const isToday =
    date ===
    dateToString(startOfDayButItRespectsDayStartHour(TZDate.tz(timeZone)));
  const dismissTo = isToday ? "/diary" : (`/diary/${date}` as const);

  if (!user) return null;

  return (
    <WorkoutModal dismissTo={dismissTo}>
      <DiaryWorkout date={date} workoutId={workoutId} user={user} />
    </WorkoutModal>
  );
}
