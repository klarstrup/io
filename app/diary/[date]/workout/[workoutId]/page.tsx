import { TZDate } from "@date-fns/tz";
import { authUser } from "../../../../../auth";
import { Modal } from "../../../../../components/Modal";
import {
  dateToString,
  DEFAULT_TIMEZONE,
  startOfDayButItRespectsDayStartHour,
} from "../../../../../utils";
import DiaryWorkout from "./DiaryWorkout";

export default async function DiaryWorkoutModal(props: {
  params: Promise<{
    date: `${number}-${number}-${number}`;
    workoutId: string;
  }>;
}) {
  const { date, workoutId } = await props.params;
  const user = await authUser();

  const timeZone = user?.timeZone || DEFAULT_TIMEZONE;
  const isToday =
    date ===
    dateToString(startOfDayButItRespectsDayStartHour(TZDate.tz(timeZone)));
  const dismissTo = isToday ? "/diary" : (`/diary/${date}` as const);

  if (!user) return null;

  return (
    <Modal dismissTo={dismissTo}>
      <div className="h-screen max-w-3xl overflow-auto overscroll-contain rounded-xl bg-white p-2 shadow-xl shadow-black/50">
        <DiaryWorkout date={date} workoutId={workoutId} user={user} />
        <div className="opacity-0 select-none">
          afgaisdfuh afgaisdfuh afgaisdfuh afgaisdfuh afgaisdfuh afgaisdfuh
          afgaisdfuh afgaisdfuh afgaisdfuh afgaisdfuh afgaisdfuh afgaisdfuh
          afgaisdfuh afgaisdfuh afgaisdfuh afgaisdfuh afgaisdfuh afgaisdfuh
          afgaisdfuh afgaisdfuh
        </div>
      </div>
    </Modal>
  );
}
