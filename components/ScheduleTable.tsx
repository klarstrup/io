import { addHours, isFuture, isValid, subMonths, subQuarters } from "date-fns";
import type { ComponentProps, ReactNode } from "react";
import { components } from "react-select";
import { useCurrentTime } from "../hooks";
import {
  formatFrequencyDays,
  getAdherencePercent,
} from "../models/todoSchedules";
import { dayStartHour, stringToDate } from "../utils";
import { DistanceToNowStrict } from "./DistanceToNowStrict";

// What the tables and forms of exercise goals and todo goals share

export const ScheduleSelectInput = (props) => (
  <components.Input {...props} aria-activedescendant={undefined} />
);

/**
 * Create a date YYYY-MM-DD date string that is typecasted as a `Date`.
 * Hack when using `defaultValues` in `react-hook-form`
 * This is because `react-hook-form` doesn't support `defaultValue` of type `Date` even if the types say so
 */
export function dateToInputDate(date?: Date) {
  if (!date || !isValid(date)) return undefined;

  return date.toJSON().slice(0, 10) as unknown as Date;
}

/** The start of the day, which `valueAsDate`, midnight UTC, is before */
export const startOfDayOrNull = {
  setValueAs: (value: string | Date | null | undefined) =>
    typeof value === "string" && value
      ? addHours(stringToDate(value), dayStartHour)
      : value || null,
};

const frequencies: [days: number, name: string][] = [
  [7 / 14, "Biseptantweekly"],
  [7 / 12, "Unciweekly"],
  [7 / 8, "Octantweekly"],
  [7 / 7, "Septantweekly"],
  [7 / 6, "Sextantweekly"],
  [7 / 5, "Quinqueweekly"],
  [7 / 4, "Quadrantweekly"],
  [7 / 3, "Trientweekly"],
  [7 / 2, "Semiweekly"],
  [7 / 1.5, "Sesquiweekly"],
  [7 / 1.25, "Quasquiweekly"],
  [7, "Weekly"],
  [7 * 2, "Biweekly"],
  [7 * 3, "Triweekly"],
  [7 * 4, "Quadriweekly"],
  [365 / 4, "Quarterly"],
  [365 / 2, "Semiannually"],
  [365, "Annually"],
];

export function FrequencySelect({
  currentDays,
  ...props
}: ComponentProps<"select"> & {
  /** Also an option when it's none of the named ones, like a suggested one */
  currentDays?: number | null;
}) {
  return (
    <select {...props} className="w-full">
      {currentDays && !frequencies.some(([days]) => days === currentDays) ? (
        <option value={currentDays}>
          Every {currentDays.toLocaleString("en-DK")} days
        </option>
      ) : null}
      {frequencies.map(([days, name]) => (
        <option key={days} value={days}>
          {name} ({formatFrequencyDays(days)})
        </option>
      ))}
    </select>
  );
}

export function ScheduleHeaderCells({
  children,
  anySnoozed,
}: {
  children: ReactNode;
  anySnoozed: boolean;
}) {
  return (
    <>
      <th className="px-1 text-left text-sm font-semibold">
        {children} <small>(count)</small>
      </th>
      {anySnoozed ? (
        <th className="px-1 text-left text-sm font-semibold">Snoozed Until</th>
      ) : null}
      <th className="px-1 text-left text-sm font-semibold">Frequency</th>
    </>
  );
}

/** What a goal is called, whether it's on and how often it's been done */
export function GoalNameCell({
  children,
  enabled = true,
  stats,
  onEdit,
}: {
  /** Its name */
  children: ReactNode;
  enabled?: boolean;
  /** None when it's never been done */
  stats?: { lastDoneAt?: Date | null; count: number } | null;
  onEdit: () => void;
}) {
  return (
    <td className={"px-1 text-left md:whitespace-nowrap"}>
      <div
        className={
          "flex items-center gap-1 " +
          (enabled ? "text-gray-900" : "text-gray-500")
        }
      >
        <div className={"flex flex-col items-center leading-snug"}>
          <button
            type="button"
            onClick={onEdit}
            className="cursor-pointer text-xl text-gray-500"
          >
            ✍️
          </button>
          <span
            title={enabled ? "Enabled" : "Disabled"}
            className={"cursor-help text-xs"}
          >
            {enabled ? "✅" : "❌"}
          </span>
        </div>
        <div className={"flex flex-col leading-snug"}>
          {children}
          {stats ? (
            <div className="text-xs text-gray-500">
              {stats.lastDoneAt ? (
                <>
                  ⏳ <DistanceToNowStrict date={stats.lastDoneAt} />{" "}
                </>
              ) : null}
              ({stats.count} total)
            </div>
          ) : null}
        </div>
      </div>
    </td>
  );
}

export const formatPercent = (percent: number) =>
  `${percent.toLocaleString("en-DK", { maximumFractionDigits: 0 })}%`;

/** What a goal is and how well it's been kept to, like in percent */
export function GoalAdherenceCell({
  children,
  monthly,
  quarterly,
}: {
  /** The goal, like "every 7 days" */
  children: ReactNode;
  monthly?: string | null;
  quarterly?: string | null;
}) {
  return (
    <td className="leading-none text-gray-500">
      {children}
      <br />
      <small>
        <small>
          {monthly ? `${monthly} 1M` : "N/A"} /{" "}
          {quarterly ? `${quarterly} 1Q` : "N/A"}
        </small>
      </small>
    </td>
  );
}

/** What a schedule is of, until when it's snoozed and how well it's kept to */
export function ScheduleCells({
  children,
  schedule,
  stats,
  anySnoozed,
  onEdit,
}: {
  /** Its name */
  children: ReactNode;
  schedule: {
    enabled: boolean;
    snoozedUntil?: Date | null;
    frequency: { days?: number | null };
  };
  /** None when it's never been done */
  stats?: {
    lastDoneAt?: Date | null;
    count: number;
    monthlyCount: number;
    quarterlyCount: number;
  };
  anySnoozed: boolean;
  onEdit: () => void;
}) {
  const now = useCurrentTime();
  const { days } = schedule.frequency;
  const getAdherence = (count: number | undefined, since: Date) =>
    count && days
      ? formatPercent(getAdherencePercent(count, since, now, days))
      : null;

  return (
    <>
      <GoalNameCell enabled={schedule.enabled} stats={stats} onEdit={onEdit}>
        {children}
      </GoalNameCell>
      {anySnoozed ? (
        <td className="text-xs text-gray-500">
          {schedule.snoozedUntil && isFuture(schedule.snoozedUntil)
            ? schedule.snoozedUntil.toJSON().slice(0, 10)
            : null}
        </td>
      ) : null}
      <GoalAdherenceCell
        monthly={getAdherence(stats?.monthlyCount, subMonths(now, 1))}
        quarterly={getAdherence(stats?.quarterlyCount, subQuarters(now, 1))}
      >
        {days ? formatFrequencyDays(days) : "every N/A"}
      </GoalAdherenceCell>
    </>
  );
}
