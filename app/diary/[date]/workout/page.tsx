import { TZDate } from "@date-fns/tz";
import { authUser } from "../../../../auth";
import { Modal } from "../../../../components/Modal";
import {
  dateToString,
  DEFAULT_TIMEZONE,
  startOfDayButItRespectsDayStartHour,
} from "../../../../utils";
import DiaryNewWorkout from "./DiaryNewWorkout";

export default async function DiaryNewWorkoutModal(props: {
  params: Promise<{
    date: `${number}-${number}-${number}`;
  }>;
  searchParams: Promise<{ locationId?: string | string[] }>;
}) {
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
    <Modal dismissTo={dismissTo}>
      <div className="h-screen w-full max-w-3xl overflow-auto overscroll-contain rounded-xl bg-white p-2 shadow-xl shadow-black/50">
        <DiaryNewWorkout
          date={date}
          user={user}
          locationId={typeof locationId === "string" ? locationId : undefined}
        />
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
