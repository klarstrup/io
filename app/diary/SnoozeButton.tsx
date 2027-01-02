"use client";
import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  format,
  isSaturday,
  isSunday,
  nextMonday,
  nextSaturday,
  setHours,
} from "date-fns";
import { type ReactNode, useRef, useState } from "react";
import { Button } from "../../components/FormButtons";
import { useCurrentTime } from "../../hooks";
import { startOfDayButItRespectsDayStartHour } from "../../utils";
import { formatDay } from "./diaryUtils";

const partsOfDay = [
  { key: "afternoon", hour: 13, today: "This afternoon", name: "afternoon" },
  { key: "evening", hour: 18, today: "This evening", name: "evening" },
  { key: "night", hour: 21, today: "Tonight", name: "night" },
];

/** Until when something due `from` can be snoozed, as of `now` */
export function getSnoozeOptions(from: Date, now: Date) {
  const day = startOfDayButItRespectsDayStartHour(from);
  const isToday =
    day.getTime() === startOfDayButItRespectsDayStartHour(now).getTime();

  const laterThatDay = partsOfDay
    .map(({ key, hour, today, name }) => {
      const until = setHours(day, hour);
      return {
        key,
        label: `${isToday ? today : `${format(day, "EEE")} ${name}`} (${format(until, "HH:mm")})`,
        until,
      };
    })
    .filter(({ until }) => until > from);

  const isWeekend = isSaturday(day) || isSunday(day);
  // Days later at the same time of day, by the diary's days
  const onDay = (date: Date) =>
    addDays(from, differenceInCalendarDays(date, day));
  const days = [
    // The named ones first, to be kept of those on the same day
    {
      key: "tomorrow",
      label: isToday ? "Tomorrow" : "Next day",
      until: addDays(from, 1),
    },
    {
      key: "weekend",
      label: isWeekend ? "Next weekend" : "This weekend",
      until: onDay(nextSaturday(day)),
    },
    { key: "next-week", label: "Next week", until: onDay(nextMonday(day)) },
    { key: "2-days", label: "In 2 days", until: addDays(from, 2) },
    { key: "week", label: "In a week", until: addDays(from, 7) },
    { key: "month", label: "In a month", until: addMonths(from, 1) },
  ]
    .filter(
      ({ until }, i, options) =>
        options.findIndex((other) => +other.until === +until) === i,
    )
    .sort((a, b) => +a.until - +b.until)
    .map((option) => ({
      ...option,
      label: `${option.label} (${formatDay(startOfDayButItRespectsDayStartHour(option.until), now)})`,
    }));

  return [...laterThatDay, ...days];
}

/** Snoozes until what's chosen in it, tomorrow at first */
export function SnoozeButton({
  from,
  onSnooze,
  children,
  compact = false,
}: {
  /** When it's due, or now if that's later */
  from: Date;
  onSnooze: (until: Date) => void;
  children?: ReactNode;
  /** Just its icon, which always asks until when */
  compact?: boolean;
}) {
  const pickerRef = useRef<HTMLInputElement>(null);
  const options = getSnoozeOptions(from, useCurrentTime());
  const [chosenKey, setChosenKey] = useState("tomorrow");
  // Tomorrow again, once the part of the day chosen has passed
  const chosen =
    options.find(({ key }) => key === chosenKey) ??
    options.find(({ key }) => key === "tomorrow")!;

  const choose = (key: string) => {
    if (key === "pick") pickerRef.current?.showPicker();
    else if (compact) onSnooze(options.find((o) => o.key === key)!.until);
    else setChosenKey(key);
  };
  const optionElements = (
    <>
      {options.map(({ key, label }) => (
        <option key={key} value={key}>
          {label}
        </option>
      ))}
      <option value="pick">Pick a date…</option>
    </>
  );

  return (
    <>
      {compact ? (
        <span className="relative">
          {children}
          {/* Invisible over the icon, as dropdowns are styled differently */}
          <select
            aria-label="Snooze until"
            value=""
            onChange={(e) => choose(e.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
          >
            <option value="" hidden />
            {optionElements}
          </select>
        </span>
      ) : (
        <Button
          className="bg-yellow-500/80 text-white"
          onClick={() => onSnooze(chosen.until)}
        >
          Snooze
          <select
            aria-label="Snooze until"
            value={chosen.key}
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
            }}
            onChange={(e) => choose(e.target.value)}
            className="rounded-md border border-black/5 bg-white px-1 py-0.5 text-sm text-black"
          >
            {optionElements}
          </select>
        </Button>
      )}
      <input
        ref={pickerRef}
        type="datetime-local"
        tabIndex={-1}
        aria-hidden
        className="sr-only"
        onChange={(e) => {
          if (e.target.value) onSnooze(new Date(e.target.value));
        }}
      />
    </>
  );
}
