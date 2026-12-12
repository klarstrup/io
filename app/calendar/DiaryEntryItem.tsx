import { TZDate } from "@date-fns/tz";
import { addHours } from "date-fns";
import Link from "next/link";
import type { JSX } from "react";
import type { GQWorkout } from "../../graphql.generated/graphql";
import type { DiaryEntry } from "../../lib";
import { exercisesById } from "../../models/exercises";
import { TagType } from "../../models/exercises.types";
import { IUser } from "../../models/user";
import { isClimbingExercise } from "../../models/workout";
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
}: {
  user?: IUser;
  date: `${number}-${number}-${number}`;
  diaryEntry?: DiaryEntry;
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

  if (isFuture && !isToday) return null;

  return (
    <Link
      key={date}
      href={`/diary/${date}`}
      style={{
        background: getSchemeCategory10Color(Number(date.split("-")[1])) + "DD",
      }}
      className={
        "diary-entry flex flex-1 flex-col rounded-xs border-b-[0.5px] border-l-[0.5px] border-black/50 p-1"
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
      <div className="flex min-h-20 flex-1 flex-col flex-wrap">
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

            let icon: JSX.Element | string = (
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

            if (isClimbingExercise(exercise.id)) {
              icon = "🧗‍♀️";
            } else if (exercise.id === 564) {
              icon = "🧘‍♀️";
            } else if (
              exercise.tags?.some(
                (tag) =>
                  tag.type === TagType.Equipment && tag.name === "Barbell",
              )
            ) {
              icon = "🏋️‍♀️";
            } else if (
              exercise.tags?.some(
                (tag) =>
                  tag.type === TagType.Equipment && tag.name === "Drumkit",
              )
            ) {
              icon = "🥁";
            } else if (
              exercise.tags?.some(
                (tag) =>
                  tag.type === TagType.Equipment &&
                  (tag.name === "Dumbbell" ||
                    tag.name === "EZ Bar" ||
                    tag.name === "Cables" ||
                    tag.name === "Machine"),
              )
            ) {
              icon = "💪";
            } else if (
              exercise.tags?.some(
                (tag) =>
                  tag.type === TagType.MuscleGroup && tag.name === "Fingers",
              )
            ) {
              icon = "🤏";
            } else if (
              exercise.tags?.some(
                (tag) =>
                  tag.type === TagType.MuscleGroup && tag.name === "Cardio",
              )
            ) {
              icon = "🏃‍♀️";
            } else if (
              exercise.tags?.some(
                (tag) =>
                  tag.type === TagType.Type && tag.name === "Calisthenics",
              )
            ) {
              icon = "🤸‍♀️";
            } else if (
              exercise.tags?.some(
                (tag) =>
                  tag.type === TagType.Discipline &&
                  tag.name === "Martial Arts",
              )
            ) {
              icon = "🥋";
            }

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
