import {
  addMonths,
  eachDayOfInterval,
  endOfISOWeek,
  format,
  getISOWeek,
  getISOWeekYear,
  isWithinInterval,
  startOfISOWeek,
  startOfMonth,
  subWeeks,
} from "date-fns";
import { DiaryEntry } from "../../lib";
import { type CalendarEvent, getEventDays } from "../../models/event";
import { dateToString, DEFAULT_TIMEZONE, uniqueBy } from "../../utils";
import { DiaryEntryItem } from "./DiaryEntryItem";
import { IUser } from "../../models/user";

export function DiaryEntryWeek({
  user,
  weekDate,
  diaryEntries,
  events = [],
}: {
  user?: IUser;
  weekDate: Date;
  diaryEntries?: [`${number}-${number}-${number}`, DiaryEntry][];
  /** What's in the calendars that week */
  events?: CalendarEvent[];
}) {
  const weekInterval = {
    start: startOfISOWeek(weekDate),
    end: endOfISOWeek(weekDate),
  };
  const days = eachDayOfInterval(weekInterval);
  const dayKeys = days.map((dayte) => format(dayte, "yyyy-MM-dd"));
  const timeZone = user?.timeZone || DEFAULT_TIMEZONE;
  const dayEvents = uniqueBy(
    events
      // Not what's on every week at its time, which is the diary's to show
      .filter(({ datetype, seriesId }) => datetype === "date" || !seriesId)
      .map((event) => ({ event, ...getEventDays(event, timeZone) }))
      .filter(({ first, last }) => first <= dayKeys[6]! && last >= dayKeys[0]!),
    // One that's in two calendars under two ids is still one
    ({ event, first, last }) => `${event.summary} ${first} ${last}`,
  ).sort(
    (a, b) =>
      a.first.localeCompare(b.first) ||
      b.last.localeCompare(a.last) ||
      a.event.start.getTime() - b.event.start.getTime(),
  );
  // Those that last for days are across them, each in the first row that's
  // free on its days, the rest in their day
  const dayRows: true[][] = dayKeys.map(() => []);
  const bands = dayEvents
    .filter(({ first, last }) => first !== last)
    .map((band) => {
      const from = Math.max(
        dayKeys.findIndex((day) => day >= band.first),
        0,
      );
      const to = dayKeys.findLastIndex((day) => day <= band.last);
      const days = dayRows.slice(from, to + 1);
      let row = 0;
      while (days.some((day) => day[row])) row++;
      for (const day of days) day[row] = true;

      return { ...band, from, to, row };
    });

  return (
    <div
      key={`${getISOWeekYear(weekDate)}-${getISOWeek(weekDate)}`}
      // --band is how tall a row of events is with the gap under it: more where
      // there's the width for bigger text, and for the week's number to do
      // with less of it
      className="relative grid flex-1 grid-cols-8 [--band:0.875rem] xl:grid-cols-[4rem_repeat(7,minmax(0,1fr))] 2xl:[--band:1.0625rem]"
    >
      <div className="flex flex-1 flex-col flex-wrap items-center justify-center border-r-[0.5px] border-b-[0.5px] border-black/10 border-r-black bg-white p-[5%]">
        <span>{getISOWeek(weekDate)}</span>
        <span className="text-xs font-bold">
          {getISOWeekYear(weekDate) !== getISOWeekYear(subWeeks(weekDate, 1))
            ? getISOWeekYear(weekDate)
            : null}
        </span>
        <span className="text-xs font-bold">
          {isWithinInterval(startOfMonth(weekDate), weekInterval)
            ? weekDate.toLocaleDateString("en-DK", {
                month: "short",
              })
            : isWithinInterval(
                  startOfMonth(addMonths(weekDate, 1)),
                  weekInterval,
                )
              ? addMonths(weekDate, 1).toLocaleDateString("en-DK", {
                  month: "short",
                })
              : null}
        </span>
      </div>
      {days.map((dayte, i) => {
        const dateStr = dateToString(dayte);

        return (
          <DiaryEntryItem
            key={dateStr}
            user={user}
            diaryEntry={diaryEntries?.find(([date]) => date === dateStr)?.[1]}
            date={dateStr}
            events={dayEvents
              .filter(
                ({ first, last }) => first === last && first === dayKeys[i],
              )
              .map(({ event }) => event)}
            bandCount={dayRows[i]!.length}
          />
        );
      })}
      {bands.length ? (
        // Beside the week's number, right under the days' dates, where each
        // day leaves room for those it has, and over a day that's hovered
        <div className="pointer-events-none absolute top-[1.3125rem] right-0 left-[12.5%] z-20 grid auto-rows-[calc(var(--band)-1px)] grid-cols-7 gap-y-px xl:left-16">
          {bands.map(({ event, first, last, from, to, row }) => (
            <div
              key={event.id}
              style={{
                gridColumn: `${from + 1} / ${to + 2}`,
                gridRow: row + 1,
              }}
              className={
                "truncate bg-white/85 px-1 text-[0.5625rem] leading-[calc(var(--band)-1px)] font-semibold text-black 2xl:text-[0.6875rem]" +
                // Cut off where it goes on in another week
                (first < dayKeys[0]! ? "" : " ml-0.5 rounded-l-sm") +
                (last > dayKeys[6]! ? "" : " mr-0.5 rounded-r-sm")
              }
            >
              {event.summary}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
