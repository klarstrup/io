import { TZDate } from "@date-fns/tz";
import { addHours } from "date-fns";
import Link from "next/link";
import type { GQWorkout } from "../../graphql.generated/graphql";
import type { DiaryEntry } from "../../lib";
import type { CalendarEvent } from "../../models/event";
import { exercisesById } from "../../models/exercises";
import { IUser } from "../../models/user";
import { getExerciseIcon } from "../../models/workout";
import {
  dateToString,
  dayStartHour,
  DEFAULT_TIMEZONE,
  getSchemeCategory10Color,
  isNonEmptyArray,
  startOfDayButItRespectsDayStartHour,
  uniqueBy,
} from "../../utils";

export function DiaryEntryItem({
  user,
  date,
  diaryEntry,
  events,
  bandCount,
}: {
  user?: IUser;
  date: `${number}-${number}-${number}`;
  diaryEntry?: DiaryEntry;
  /** What's in the calendars on the day alone */
  events?: CalendarEvent[];
  /** How many rows the events that last for days take up under its date */
  bandCount?: number;
}) {
  const { food, workouts } = diaryEntry || {};

  const dayTotalEnergy = food?.reduce(
    (acc, foodEntry) =>
      acc + (foodEntry.nutritionalContents?.energy.value || 0),
    0,
  );
  const dayTotalProtein = food?.reduce(
    (acc, foodEntry) => acc + (foodEntry.nutritionalContents?.protein || 0),
    0,
  );

  const timeZone = user?.timeZone || DEFAULT_TIMEZONE;
  const now = TZDate.tz(timeZone);
  // The diary's days start at dayStartHour, not midnight
  const [year, month, day] = date.split("-").map(Number);
  const dayStart = addHours(
    new TZDate(year!, month! - 1, day!, timeZone),
    dayStartHour,
  );
  const isToday =
    date === dateToString(startOfDayButItRespectsDayStartHour(now));
  const isFuture = now < dayStart;

  return (
    <Link
      key={date}
      href={`/diary/${date}`}
      // Where the calendar starts off, see CalendarWeeks
      data-today={isToday || undefined}
      style={{
        background:
          getSchemeCategory10Color(Number(date.split("-")[1])) +
          // Paler for the days to come
          (isFuture && !isToday ? "88" : "DD"),
      }}
      className={
        "diary-entry flex min-w-0 flex-1 flex-col rounded-xs border-b-[0.5px] border-l-[0.5px] border-black/50 p-1" +
        (isToday ? " outline-2 -outline-offset-2 outline-white" : "") +
        // Room for a couple of events, as nothing's been done in it yet
        (isFuture ? " min-h-16" : "")
      }
    >
      <div className="flex cursor-pointer items-center">
        <div
          className={
            "flex flex-1 items-center justify-center leading-none " +
            (isToday ? "font-bold" : "font-normal")
          }
        >
          {date.split("-")[2]}
        </div>
      </div>
      {/* What was in the calendars is in the room that a day gone by has for what was done in it, which gets no taller until both no longer fit */}
      <div className={"flex flex-1 flex-col" + (isFuture ? "" : " min-h-20")}>
        {bandCount ? (
          <div style={{ height: `calc(${bandCount} * var(--band))` }} />
        ) : null}
        {events?.map((event) => (
          <div
            key={event.id}
            title={event.summary}
            className="-mx-0.75 mt-px line-clamp-2 rounded-sm bg-white/85 px-0.5 text-[0.5625rem] leading-[calc(var(--band)-1px)] font-medium tracking-tight wrap-anywhere text-black 2xl:text-[0.6875rem]"
          >
            {event.summary}
          </div>
        ))}
        <div className="flex flex-1 flex-col flex-wrap">
          {isNonEmptyArray(workouts) ? (
            <WorkoutsSummary workouts={workouts} />
          ) : null}
          {dayTotalEnergy && dayTotalProtein ? (
            <div className="flex flex-wrap items-center justify-center gap-1 p-1 text-center text-[0.25em]">
              <div>{(dayTotalEnergy / 1000).toFixed(2)}mc</div>
              <div>{(dayTotalProtein / 100).toFixed(2)}hp</div>
            </div>
          ) : null}
        </div>
      </div>
    </Link>
  );
}

function WorkoutsSummary({ workouts }: { workouts: GQWorkout[] }) {
  const exercisesDone = new Set<number>();

  for (const workout of workouts) {
    for (const { exerciseId } of workout.exercises) {
      exercisesDone.add(exerciseId);
    }
  }

  return (
    <div
      style={{
        fontSize: "1.5em",
        padding: "0.25em",
        // A phone's days are narrower than an icon with its padding
        maxWidth: "100%",
        display: "flex",
        flexWrap: "wrap",
        gap: "0.25em",
        alignItems: "center",
        justifyContent: "center",
        lineHeight: 1,
      }}
    >
      {uniqueBy(
        Array.from(exercisesDone)
          .sort()
          .map((exerciseId) => {
            const exercise = exercisesById.get(exerciseId)!;

            const icon = getExerciseIcon(exercise) ?? (
              <span
                style={{
                  fontSize: "0.125em",
                  display: "inline-block",
                  maxWidth: "12em",
                }}
              >
                {exercise.name}
              </span>
            );

            return { id: exercise.id, name: exercise.name, icon };
          }),
        ({ icon }) => icon,
      ).map(({ id, name, icon }) => (
        <span key={id} title={name}>
          {icon}
        </span>
      ))}
    </div>
  );
}
