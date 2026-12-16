import { faCalendar as faCalendarRegular } from "@fortawesome/free-regular-svg-icons";
import {
  faBirthdayCake,
  faExternalLink,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "../../components/FontAwesomeIcon";
import { differenceInDays, isBefore } from "date-fns";
import { useRouter } from "next/navigation";
import { use, useMemo, type ReactElement } from "react";
import { browser } from "react-dom";
import type { GQUser } from "../../graphql.generated/graphql";
import {
  cotemporality,
  dateToString,
  DEFAULT_TIMEZONE,
  endOfDayButItRespectsDayStartHour,
  startOfDayButItRespectsDayStartHour,
} from "../../utils";
import { DiaryAgendaDayEntry } from "./DiaryAgendaDayEntry";
import { getJournalEntryPrincipalDate, type JournalEntry } from "./diaryUtils";

const getJournalEntryPassed = (journalEntry: JournalEntry, now: Date) => {
  const principalDate = getJournalEntryPrincipalDate(journalEntry);
  return isBefore(principalDate.end, now);
};

export function DiaryAgendaDayDayAllDayEvents({
  now,
  date,
  dayRange,
  userTimeZone,
  dayJournalEntries,
  isSelectedDay,
}: {
  now: Date;
  date: `${number}-${number}-${number}`;
  dayRange: { start: Date; end: Date };
  userTimeZone?: GQUser["timeZone"];
  dayJournalEntries: JournalEntry[];
  isSelectedDay?: boolean;
}) {
  use(browser());
  const router = useRouter();
  const timeZone = userTimeZone || DEFAULT_TIMEZONE;
  const todayStr = useMemo(
    () => dateToString(startOfDayButItRespectsDayStartHour(now)),
    [now],
  );
  const isToday = date === todayStr;

  const allCompleted = dayJournalEntries.every((je) =>
    getJournalEntryPassed(je, now),
  );

  const allDayJournalItems = useMemo(() => {
    const allDayJournalEntryElements: ReactElement[] = [];

    for (const journalEntry of dayJournalEntries) {
      if (journalEntry.__typename === "Event") {
        const event = journalEntry;

        const startOfEventDay = startOfDayButItRespectsDayStartHour(
          event.start,
        );
        // All-day events start at midnight UTC, which is in the day before the
        // first one they show on
        const firstDayNo = event.datetype === "date" ? 0 : 1;
        const dayNo =
          differenceInDays(dayRange.start, startOfEventDay) + firstDayNo;
        const numDays =
          differenceInDays(
            endOfDayButItRespectsDayStartHour(event.end),
            startOfEventDay,
          ) + firstDayNo;
        const isFirstDay = dayNo === 1;
        const isLastDay = dayNo === numDays;

        const isBirthday =
          event.summary?.toLowerCase().includes("birthday") ||
          event.summary?.toLowerCase().includes("bday") ||
          event.summary?.toLowerCase().includes("fødselsdag");

        allDayJournalEntryElements.push(
          <DiaryAgendaDayEntry
            key={event.id}
            date={getJournalEntryPrincipalDate(event).start}
            entry={event}
            icon={isBirthday ? faBirthdayCake : faCalendarRegular}
            cotemporality={cotemporality(event, now)}
            userTimeZone={timeZone}
            onClick={() => router.push(`/diary/entries/Event:${event.id}`)}
            className={
              "relative z-5 cursor-pointer self-end overflow-hidden rounded-tl rounded-tr px-0.5 pr-2 text-sm " +
              (isSelectedDay
                ? "bg-white/90"
                : (dayRange.start < now && allCompleted) || dayRange.end < now
                  ? "bg-green-100/85"
                  : isToday
                    ? "bg-yellow-200/85"
                    : "bg-slate-100/85")
            }
            contentClassName="items-center"
            iconClassName="w-6 flex items-center gap-1 py-0 leading-none"
          >
            {numDays > 1 ? (
              isFirstDay && event.datetype === "date-time" ? (
                <>
                  {event.start.toLocaleTimeString("en-DK", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone,
                  })}
                  -
                </>
              ) : isLastDay && event.datetype === "date-time" ? (
                <>
                  -
                  {event.end.toLocaleTimeString("en-DK", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone,
                  })}
                </>
              ) : null
            ) : null}
            <span>{event.summary}</span>
            {numDays > 1 ? (
              <span className="flex items-baseline text-[0.555rem] whitespace-nowrap tabular-nums opacity-50">
                <span className="px-px text-[0.777rem]">{dayNo}</span>
                <span>/</span>
                <span className="px-px">{numDays}d</span>
              </span>
            ) : null}
            {event.url ? (
              <a
                href={event.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[0.666rem] text-[#edab00] hover:text-[#edab00]/80"
                onClick={(e) => e.stopPropagation()}
              >
                <FontAwesomeIcon icon={faExternalLink} />
              </a>
            ) : null}
          </DiaryAgendaDayEntry>,
        );
      }
    }

    return allDayJournalEntryElements;
  }, [
    allCompleted,
    dayJournalEntries,
    dayRange.end,
    dayRange.start,
    isSelectedDay,
    isToday,
    now,
    router,
    timeZone,
  ]);

  return allDayJournalItems;
}
