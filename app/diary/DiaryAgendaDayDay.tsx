import { TZDate } from "@date-fns/tz";
import { isBefore, setHours } from "date-fns";
import Link from "next/link";
import { memo, Suspense, useMemo } from "react";
import { FieldSetX } from "../../components/FieldSet";
import type { GQLocation, GQUser } from "../../graphql.generated/graphql";
import {
  dateToString,
  DEFAULT_TIMEZONE,
  startOfDayButItRespectsDayStartHour,
} from "../../utils";
import { DiaryAgendaDayCreateExpander } from "./DiaryAgendaDayCreateExpander";
import { DiaryAgendaDayCreateEvent } from "./DiaryAgendaDayCreateEvent";
import { DiaryAgendaDayCreateTodo } from "./DiaryAgendaDayCreateTodo";
import { DiaryAgendaDayDayAllDayEvents } from "./DiaryAgendaDayDayAllDayEvents";
import DiaryAgendaDayDayBacklog from "./DiaryAgendaDayDayBacklog";
import { DiaryAgendaDayDayContents } from "./DiaryAgendaDayDayContents";
import { DiaryAgendaDayOnThisDay } from "./DiaryAgendaDayOnThisDay";
import {
  getJournalEntryPrincipalDate,
  isEventEntireDay,
  getDateTimeFormat,
  type JournalEntry,
  type JournalEntryType,
} from "./diaryUtils";

const getJournalEntryPassed = (journalEntry: JournalEntry, now: Date) => {
  const principalDate = getJournalEntryPrincipalDate(journalEntry);
  return isBefore(principalDate.end, now);
};

function DiaryAgendaDayDayImpl({
  now,
  date,
  dayRange,
  userTimeZone,
  dayLocations,
  dayJournalEntries,
  isSelectedDay,
  isLoading,
  onlyTypes,
}: {
  now: Date;
  date: `${number}-${number}-${number}`;
  dayRange: { start: Date; end: Date };
  userTimeZone?: GQUser["timeZone"];
  dayLocations: GQLocation[];
  dayJournalEntries: JournalEntry[];
  isSelectedDay?: boolean;
  /** Nothing's been fetched yet, so the day may not be as empty as it looks */
  isLoading?: boolean;
  /** The types of entry the diary shows nothing else than */
  onlyTypes?: JournalEntryType[];
}) {
  const timeZone = userTimeZone || DEFAULT_TIMEZONE;
  const todayStr = useMemo(
    () => dateToString(startOfDayButItRespectsDayStartHour(now)),
    [now],
  );
  const isToday = date === todayStr;

  const dayName = dateToString(dayRange.start);

  const allCompleted = dayJournalEntries.every((je) =>
    getJournalEntryPassed(je, now),
  );
  // Of the day's box, and of the all-day events above it
  const colorClassName = isSelectedDay
    ? "bg-white/95"
    : (dayRange.start < now && allCompleted) || dayRange.end < now
      ? "bg-green-50/90"
      : isToday
        ? "bg-yellow-100/90"
        : "bg-slate-50/90";

  return (
    <div
      data-day={date}
      className={
        "flex flex-col items-center lg:h-full lg:w-[30vw] lg:max-w-xl lg:items-stretch" +
        // The backlog below today scrolls in what's left of the screen
        (isToday ? " lg:max-h-[calc(100dvh-6.5rem)]" : "")
      }
    >
      <div
        className={
          // Above the day's box, as wide as it: the day in the first row, its
          // all-day events as halves and thirds of the rows after
          "relative z-5 mx-auto mt-1 grid w-full max-w-lg grid-cols-6 gap-x-0.75 leading-loose transition-colors xl:max-w-none"
        }
        style={{
          textShadow:
            "0 0 1px rgba(255,255,255,0.5),0 0 2px rgba(255,255,255,0.5),0 0 3px rgba(255,255,255,0.5),0 0 4px rgba(255,255,255,0.5),0 0 5px rgba(255,255,255,0.5),0 0 6px rgba(255,255,255,0.5)",
        }}
      >
        <div
          className={
            // An all-day event that's the odd one out is put beside it, in the
            // other half of the row
            "relative z-10 col-span-full row-start-1 flex items-center gap-1 self-center justify-self-start has-[+.row-start-1]:col-span-3"
          }
        >
          <Link
            prefetch={false}
            href="/calendar"
            className={
              "w-8 text-right font-mono text-xs tracking-[-1px] text-gray-900/70 tabular-nums"
            }
          >
            {getDateTimeFormat("da-DK", {
              month: "numeric",
              day: "numeric",
              timeZone,
            }).format(new TZDate(dayName, timeZone))}
          </Link>
          <Link
            prefetch={false}
            href={`/diary/${dayName}`}
            className="font-bold"
          >
            {isToday
              ? "Today"
              : getDateTimeFormat("en-DK", {
                  weekday: "long",
                  timeZone,
                }).format(new TZDate(dayName, timeZone))}
          </Link>
          {/* Of some types alone the days are far apart, and soon years back */}
          {onlyTypes && dayName.split("-")[0] !== todayStr.split("-")[0] ? (
            <span className="font-mono text-xs tracking-[-1px] text-gray-900/70 tabular-nums">
              {dayName.split("-")[0]}
            </span>
          ) : null}
          {todayStr === dayName ? null : (
            <DiaryAgendaDayCreateExpander
              inactiveButtonClassName={
                dayRange.end < now ? "bg-green-200" : "bg-yellow-200"
              }
            >
              <DiaryAgendaDayCreateTodo date={dayRange.start} />
              {dayRange.start < now ? (
                <>
                  <Link
                    prefetch={false}
                    href={`/diary/${date}/workout`}
                    className={
                      "cursor-pointer rounded-md bg-[#ff0] px-1 py-0.5 pr-1.5 text-sm font-semibold shadow-md shadow-black/30"
                    }
                  >
                    <span className="text-xs opacity-25">➕</span> Workout
                  </Link>
                </>
              ) : null}
              <DiaryAgendaDayCreateEvent start={setHours(dayRange.start, 12)} />
            </DiaryAgendaDayCreateExpander>
          )}
        </div>
        <Suspense>
          <DiaryAgendaDayDayAllDayEvents
            now={now}
            dayRange={dayRange}
            userTimeZone={userTimeZone}
            dayJournalEntries={dayJournalEntries.filter(
              (je) =>
                je.__typename === "Event" &&
                (isEventEntireDay(je, dayRange) || je.datetype === "date"),
            )}
            colorClassName={colorClassName}
          />
        </Suspense>
      </div>
      <FieldSetX
        legend={null}
        className={
          "diary-agenda-day-entry z-4 w-full border-0 " +
          "mx-auto mb-1 flex max-w-lg flex-0! flex-col items-stretch p-0 transition-colors lg:max-h-[calc(80vh-80px)] lg:overflow-x-hidden lg:overflow-y-auto xl:max-w-none " +
          // Leaves a few lines for the backlog. Square where what was on this
          // day is its foot, which a todo being typed at NOW is over.
          (isToday
            ? "has-[.now-divider_textarea]:z-6 has-[+.on-this-day]:rounded-b-none lg:max-h-[min(80vh-80px,100dvh-16rem)] lg:shrink-0! "
            : "") +
          colorClassName
        }
        style={{
          boxShadow:
            "0 0 16px #edab00, 0 0 8px #edab00, 0 0 4px #edab00, 0 0 4px #edab00, 0 0 1px rgba(0, 0, 0, 1)",
        }}
      >
        <Suspense
          fallback={
            <div className={"pl-10 text-gray-400/50 italic"}>Loading...</div>
          }
        >
          <DiaryAgendaDayDayContents
            now={now}
            isLoading={isLoading}
            date={date}
            dayRange={dayRange}
            dayLocations={dayLocations}
            userTimeZone={userTimeZone}
            dayJournalEntries={dayJournalEntries.filter(
              (je) =>
                je.__typename !== "Event" ||
                (!isEventEntireDay(je, dayRange) && je.datetype !== "date"),
            )}
            isSelectedDay={isSelectedDay}
          />
        </Suspense>
      </FieldSetX>
      {isToday && !onlyTypes ? <DiaryAgendaDayOnThisDay date={date} /> : null}
      {/* Todos, though of no day */}
      {isToday && (!onlyTypes || onlyTypes.includes("Todo")) ? (
        <DiaryAgendaDayDayBacklog dayRange={dayRange} />
      ) : null}
    </div>
  );
}

/**
 * DiaryAgendaDay keeps each unchanged day's props identical when loading more days,
 * so only days whose entries changed re-render.
 */
export const DiaryAgendaDayDay = memo(DiaryAgendaDayDayImpl);
