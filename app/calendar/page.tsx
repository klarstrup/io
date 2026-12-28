import { TZDate } from "@date-fns/tz";
import {
  addWeeks,
  eachWeekOfInterval,
  endOfISOWeek,
  isAfter,
  subWeeks,
} from "date-fns";
import { Suspense } from "react";
import { authUser } from "../../auth";
import LoadMore from "../../components/LoadMore";
import { SignIn } from "../../components/SignIn";
import { DEFAULT_TIMEZONE } from "../../utils";
import { DiaryPoller } from "../diary/DiaryPoller";
import { CalendarWeeks } from "./CalendarWeeks";
import { DiaryEntryWeek } from "./DiaryEntryWeek";
import { DiaryEntryWeekWrapper } from "./DiaryEntryWeekWrapper";
import { connection } from "next/server";

export const maxDuration = 45;

const WEEKS_PER_PAGE = 9;

async function loadMoreData(cursor: {
  start: Date;
  end: Date;
  /** Towards the weeks to come, instead of those gone by */
  later?: boolean;
}) {
  "use server";

  const user = await authUser();

  if (!cursor.start || !cursor.end) throw new Error("isoYearAndWeek not found");
  // In the user's time zone, as the weeks it starts with are, to go on from
  // just where those leave off
  const timeZone = user?.timeZone || DEFAULT_TIMEZONE;
  const start = new TZDate(cursor.start, timeZone);
  const end = new TZDate(cursor.end, timeZone);
  const { later } = cursor;

  const isAtLimit = isAfter(new Date(2013, 9), start);

  if (isAtLimit) return [null, null] as const;

  const weeks = eachWeekOfInterval({ start, end }, { weekStartsOn: 1 });

  return [
    <Suspense
      key={JSON.stringify({ start, end })}
      fallback={weeks.map((weekDate) => (
        <DiaryEntryWeek
          key={String(weekDate)}
          user={user}
          weekDate={weekDate}
        />
      ))}
    >
      {weeks.map((weekDate) => (
        <DiaryEntryWeekWrapper
          key={String(weekDate)}
          user={user}
          weekDate={weekDate}
        />
      ))}
    </Suspense>,
    // As many again, the same way
    {
      start: addWeeks(start, (later ? 1 : -1) * (1 + WEEKS_PER_PAGE)),
      end: addWeeks(end, (later ? 1 : -1) * (1 + WEEKS_PER_PAGE)),
      later,
    },
  ] as const;
}

export default async function CalendarLayout(_props: PageProps<"/calendar">) {
  await connection();
  const user = await authUser();
  if (!user)
    return (
      <div className="mt-4 self-center rounded-xl bg-white px-4 py-2">
        <SignIn />
      </div>
    );

  const timeZone = user.timeZone || DEFAULT_TIMEZONE;
  const now = TZDate.tz(timeZone);

  const start = endOfISOWeek(now);
  const end = subWeeks(start, WEEKS_PER_PAGE);
  // The weeks to come that are above this one to begin with, which it starts
  // off at: enough to scroll up through while more are loaded
  const latest = addWeeks(start, 1 + WEEKS_PER_PAGE);

  const weeks = eachWeekOfInterval({ start: latest, end }, { weekStartsOn: 1 });

  return (
    <div className="max-h-screen min-h-screen">
      {/* Afresh in another week: what's loaded at its ends goes on from these */}
      <CalendarWeeks key={start.toISOString()}>
        <LoadMore
          before
          quiet
          initialCursor={{
            start: addWeeks(latest, 1 + WEEKS_PER_PAGE),
            end: addWeeks(latest, 1),
            later: true,
          }}
          loadMoreAction={loadMoreData}
        >
          <LoadMore
            quiet
            initialCursor={{
              start: subWeeks(end, 1),
              end: subWeeks(end, 1 + WEEKS_PER_PAGE),
            }}
            loadMoreAction={loadMoreData}
          >
            <Suspense
              fallback={weeks.map((weekDate) => (
                <DiaryEntryWeek
                  key={String(weekDate)}
                  user={user}
                  weekDate={weekDate}
                />
              ))}
            >
              {weeks.map((weekDate) => (
                <DiaryEntryWeekWrapper
                  key={String(weekDate)}
                  user={user}
                  weekDate={weekDate}
                />
              ))}
            </Suspense>
          </LoadMore>
        </LoadMore>
      </CalendarWeeks>
      <DiaryPoller userId={user.id} />
    </div>
  );
}
