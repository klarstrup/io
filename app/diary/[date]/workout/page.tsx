import { TZDate } from "@date-fns/tz";
import { Suspense } from "react";
import { authUser } from "../../../../auth";
import {
  dateToString,
  DEFAULT_TIMEZONE,
  startOfDayButItRespectsDayStartHour,
} from "../../../../utils";
import DiaryNewWorkout from "./DiaryNewWorkout";
import { WorkoutModal } from "./WorkoutModal";

interface Props {
  params: Promise<{
    date: `${number}-${number}-${number}`;
  }>;
  searchParams: Promise<{ locationId?: string | string[] }>;
}

export default function DiaryNewWorkoutModal(props: Props) {
  return (
    <Suspense fallback={<WorkoutModal>Loading...</WorkoutModal>}>
      <NewWorkoutOfDate {...props} />
    </Suspense>
  );
}

async function NewWorkoutOfDate(props: Props) {
  const { date } = await props.params;
  // Where the goal set it's for is done, from "Do now"
  const { locationId } = await props.searchParams;
  const user = await authUser();

  const timeZone = user?.timeZone || DEFAULT_TIMEZONE;
  const isToday =
    date ===
    dateToString(startOfDayButItRespectsDayStartHour(TZDate.tz(timeZone)));

  const dismissTo = isToday ? "/diary" : (`/diary/${date}` as const);

  if (!user) {
    return null;
  }

  return (
    <WorkoutModal dismissTo={dismissTo}>
      <DiaryNewWorkout
        date={date}
        user={user}
        locationId={typeof locationId === "string" ? locationId : undefined}
      />
    </WorkoutModal>
  );
}
