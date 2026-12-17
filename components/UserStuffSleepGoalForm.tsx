"use client";
import { intervalToDuration } from "date-fns";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { updateUserSleepSchedule } from "../app/diary/actions";
import {
  bedtimeToTime,
  type SleepSchedule,
  toGoalFallAsleepSeconds,
  weekdaysFromMonday,
} from "../models/goalSleep";
import type { getUserSleepStats } from "../models/goalSleep.server";
import { formatShortDuration } from "../models/workout";
import { FieldSetY } from "./FieldSet";
import {
  formatPercent,
  GoalAdherenceCell,
  GoalNameCell,
} from "./ScheduleTable";

const getWeekdayName = (weekday: number) =>
  new Date(Date.UTC(2026, 0, 4 + weekday)).toLocaleDateString("en-DK", {
    weekday: "short",
    timeZone: "UTC",
  });

const formatMinutes = (minutes: number) =>
  formatShortDuration(
    intervalToDuration({ start: 0, end: Math.round(minutes) * 60_000 }),
  );

/** How much later than the goal, or earlier */
const formatLateness = (minutes: number) =>
  Math.round(minutes)
    ? (minutes > 0 ? "+" : "−") + formatMinutes(Math.abs(minutes))
    : "on time";

/** The times of day, or from the earliest until the latest if they differ */
const formatTimes = (times: number[]) =>
  [...new Set([Math.min(...times), Math.max(...times)])]
    .map(bedtimeToTime)
    .join("–");

export default function UserStuffSleepGoalForm({
  sleepSchedule,
  stats,
}: {
  sleepSchedule: SleepSchedule;
  stats: Awaited<ReturnType<typeof getUserSleepStats>>;
}) {
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, startSaving] = useTransition();
  const [hasFailed, setHasFailed] = useState(false);
  const nightMinutes =
    sleepSchedule.sleepMinutes +
    toGoalFallAsleepSeconds(stats.fallAsleepSeconds) / 60;

  return (
    <div className="flex w-full max-w-full flex-col gap-1">
      <h1 className="text-lg font-bold">Sleep Goal</h1>
      {isEditing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const formData = new FormData(e.currentTarget);
            startSaving(async () => {
              try {
                await updateUserSleepSchedule(formData);
                setHasFailed(false);
                router.refresh();
                setIsEditing(false);
              } catch (error) {
                console.error("Failed to save sleep goal:", error);
                setHasFailed(true);
              }
            });
          }}
        >
          <FieldSetY
            legend={
              <div className="-ml-2 flex flex-1 gap-1 text-sm font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditing(false);
                    setHasFailed(false);
                  }}
                  disabled={isSaving}
                  className="cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Cancel
                </button>
                <span style={{ color: "#edab00" }}>Sleep</span>
              </div>
            }
            className="flex flex-col gap-1.5"
          >
            <FieldSetY legend="Usual bedtime, unless the next morning needs earlier">
              <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1.5">
                {weekdaysFromMonday.map((weekday) => (
                  <label key={weekday} className="flex flex-col text-sm">
                    {getWeekdayName(weekday)} evening
                    <input
                      type="time"
                      name={`bedtime${weekday}`}
                      required
                      defaultValue={bedtimeToTime(
                        sleepSchedule.bedtimes[weekday]!,
                      )}
                      className="border-b-2 border-gray-200 focus:border-gray-500"
                    />
                  </label>
                ))}
              </div>
              <small className="text-gray-500">
                Times before noon are after midnight
              </small>
            </FieldSetY>
            <div className="grid grid-cols-2 gap-1.5">
              <FieldSetY legend="Sleep (hours)">
                <input
                  type="number"
                  name="sleepHours"
                  required
                  min={1}
                  max={16}
                  step={0.25}
                  defaultValue={sleepSchedule.sleepMinutes / 60}
                  className="border-b-2 border-gray-200 focus:border-gray-500"
                />
              </FieldSetY>
              <FieldSetY legend="Getting ready (minutes)">
                <input
                  type="number"
                  name="getReadyMinutes"
                  required
                  min={0}
                  max={240}
                  step={5}
                  defaultValue={sleepSchedule.getReadyMinutes}
                  className="border-b-2 border-gray-200 focus:border-gray-500"
                />
              </FieldSetY>
            </div>
            <small className="text-gray-500">
              Bedtimes also leave the {Math.round(stats.fallAsleepSeconds / 60)}{" "}
              minutes it usually takes to fall asleep, going by the latest
              nights from Withings
            </small>
            {hasFailed ? (
              <div role="alert" className="text-xs text-red-600">
                Couldn’t save, try again
              </div>
            ) : null}
            <button
              type="submit"
              disabled={isSaving}
              className="self-start rounded bg-blue-500 px-3 py-1 text-sm text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              Save
            </button>
          </FieldSetY>
        </form>
      ) : (
        <div className="overflow-x-auto">
          <table
            className={
              "w-full table-auto border-collapse border border-gray-200"
            }
          >
            <thead>
              <tr className={"border-b-2 border-gray-200 whitespace-nowrap"}>
                <th className="px-1 text-left text-sm font-semibold">
                  Evening <small>(count)</small>
                </th>
                <th
                  title="And how much later it usually is"
                  className="px-1 text-left text-sm font-semibold"
                >
                  Bedtime
                </th>
                <th
                  title="And how much of it there's been"
                  className="px-1 text-left text-sm font-semibold"
                >
                  Sleep
                </th>
                <th
                  title="And how much later it usually is"
                  className="px-1 text-left text-sm font-semibold"
                >
                  Wake-up
                </th>
              </tr>
            </thead>
            <tbody>
              {stats.adherence.map(({ weekday, month, quarter }) => {
                const bedtimes =
                  weekday === null
                    ? sleepSchedule.bedtimes
                    : [sleepSchedule.bedtimes[weekday]!];
                return (
                  <tr key={weekday}>
                    {weekday === null ? (
                      <GoalNameCell
                        stats={stats.total}
                        onEdit={() => setIsEditing(true)}
                      >
                        <span className="block font-semibold">Every night</span>
                      </GoalNameCell>
                    ) : (
                      <td className="pl-8 text-left font-semibold text-gray-900">
                        {getWeekdayName(weekday)}
                      </td>
                    )}
                    <GoalAdherenceCell
                      monthly={month && formatLateness(month.bedtimeMinutes)}
                      quarterly={
                        quarter && formatLateness(quarter.bedtimeMinutes)
                      }
                    >
                      {formatTimes(bedtimes)}
                    </GoalAdherenceCell>
                    <GoalAdherenceCell
                      monthly={month && formatPercent(month.sleepPercent)}
                      quarterly={quarter && formatPercent(quarter.sleepPercent)}
                    >
                      {formatMinutes(sleepSchedule.sleepMinutes)}
                    </GoalAdherenceCell>
                    <GoalAdherenceCell
                      monthly={month && formatLateness(month.wakeUpMinutes)}
                      quarterly={
                        quarter && formatLateness(quarter.wakeUpMinutes)
                      }
                    >
                      {formatTimes(
                        bedtimes.map((bedtime) => bedtime + nightMinutes),
                      )}
                    </GoalAdherenceCell>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
