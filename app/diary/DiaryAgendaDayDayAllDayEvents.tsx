import { faCalendar as faCalendarRegular } from "@fortawesome/free-regular-svg-icons";
import {
  faBirthdayCake,
  faExternalLink,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "../../components/FontAwesomeIcon";
import { differenceInDays } from "date-fns";
import { useRouter } from "next/navigation";
import { use, useMemo } from "react";
import { browser } from "react-dom";
import type { GQUser } from "../../graphql.generated/graphql";
import {
  cotemporality,
  DEFAULT_TIMEZONE,
  endOfDayButItRespectsDayStartHour,
  startOfDayButItRespectsDayStartHour,
} from "../../utils";
import { DiaryAgendaDayEntry } from "./DiaryAgendaDayEntry";
import { getJournalEntryPrincipalDate, type JournalEntry } from "./diaryUtils";

export function DiaryAgendaDayDayAllDayEvents({
  now,
  dayRange,
  userTimeZone,
  dayJournalEntries,
  colorClassName,
}: {
  now: Date;
  dayRange: { start: Date; end: Date };
  userTimeZone?: GQUser["timeZone"];
  dayJournalEntries: JournalEntry[];
  /** The background of the day's box, for these to have too */
  colorClassName: string;
}) {
  use(browser());
  const router = useRouter();
  const timeZone = userTimeZone || DEFAULT_TIMEZONE;
  const allDayJournalItems = useMemo(() => {
    const events = dayJournalEntries
      .filter((journalEntry) => journalEntry.__typename === "Event")
      .map((event) => {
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

        // One that lasts for days is there day after day, so it's a slim
        // strip on the days between its first and last
        return { event, dayNo, numDays, isStrip: dayNo > 1 && dayNo < numDays };
      })
      // Strips last. Otherwise as in a calendar: what began first comes first,
      // and of those that began on the same day, the longer one
      .sort(
        (a, b) =>
          Number(a.isStrip) - Number(b.isStrip) ||
          b.dayNo - a.dayNo ||
          b.numDays - a.numDays ||
          (a.event.summary ?? "").localeCompare(b.event.summary ?? ""),
      );

    // Full cells are two to a row and strips three to a row, never the two
    // in one row. Rows fill up from the last one, so the odd ones out are the
    // first of their kind: one full cell is beside the day, two strips are
    // halves of a row, and one strip is beside the day if nothing else is, or
    // else a row by itself.
    const fullCells = events.filter(({ isStrip }) => !isStrip).length;
    const oddStrips = (events.length - fullCells) % 3;

    return events.map(({ event, dayNo, numDays, isStrip }, i) => {
      const isFirstDay = dayNo === 1;
      const isLastDay = dayNo === numDays;
      const isOddStrip = isStrip && i - fullCells < oddStrips;
      const isBesideDay =
        i === 0 && (isStrip ? oddStrips === 1 : fullCells % 2 === 1);

      const isBirthday =
        event.summary?.toLowerCase().includes("birthday") ||
        event.summary?.toLowerCase().includes("bday") ||
        event.summary?.toLowerCase().includes("fødselsdag");

      return (
        <DiaryAgendaDayEntry
          key={event.id}
          date={getJournalEntryPrincipalDate(event).start}
          // The line from start to end that entries in the day have: begun
          // on the first day, passing on those between, ended on the last
          entry={
            numDays > 1 && isLastDay
              ? { ...event, _is_separated_end: true }
              : event
          }
          isEntryWithSeparatedEnd={numDays > 1 && isFirstDay}
          cotemporalityOfSurroundingEvent={
            isStrip ? cotemporality(event, now) : null
          }
          // The line stands in for a strip's icon
          icon={
            isStrip
              ? undefined
              : isBirthday
                ? faBirthdayCake
                : faCalendarRegular
          }
          cotemporality={cotemporality(event, now)}
          userTimeZone={timeZone}
          onClick={() => router.push(`/diary/entries/Event:${event.id}`)}
          className={
            // In a cell after the day's, apart from the day's box and the other
            // events, and without the glow of the day's name
            "relative z-5 mb-0.75 min-w-0 cursor-pointer overflow-hidden rounded whitespace-nowrap text-shadow-none " +
            (isStrip ? "py-0.5 pr-1 pl-3 text-xs " : "pr-2 pl-0.5 text-sm ") +
            (isBesideDay
              ? "col-span-3 col-start-4 row-start-1 self-end "
              : !isStrip || (isOddStrip && oddStrips === 2)
                ? "col-span-3 "
                : isOddStrip
                  ? "col-span-full "
                  : "col-span-2 ") +
            colorClassName
          }
          contentClassName="min-w-0 items-center gap-1"
          // With room to its left for the line
          iconClassName="w-7 pl-1 shrink-0 flex items-center gap-1 py-0 leading-none"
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
          <span className="truncate" title={event.summary ?? undefined}>
            {event.summary}
          </span>
          {numDays > 1 ? (
            <span className="ml-auto flex shrink-0 items-baseline text-[0.5rem] whitespace-nowrap tabular-nums opacity-50">
              <span className="text-[0.625rem]">{dayNo}</span>
              <span>/</span>
              <span>{numDays}d</span>
            </span>
          ) : null}
          {event.url ? (
            <a
              href={event.url}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 text-[0.666rem] text-[#edab00] hover:text-[#edab00]/80"
              onClick={(e) => e.stopPropagation()}
            >
              <FontAwesomeIcon icon={faExternalLink} />
            </a>
          ) : null}
        </DiaryAgendaDayEntry>
      );
    });
  }, [
    colorClassName,
    dayJournalEntries,
    dayRange.start,
    now,
    router,
    timeZone,
  ]);

  return allDayJournalItems;
}
