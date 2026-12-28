import { addHours, endOfISOWeek, startOfISOWeek } from "date-fns";
import { getUserEventsBetween } from "../../models/event.server";
import type { IUser } from "../../models/user";
import { dayStartHour } from "../../utils";
import { DiaryEntryWeek } from "./DiaryEntryWeek";
import { getDiaryEntriesShallow } from "./getDiaryEntries";

export async function DiaryEntryWeekWrapper({
  user,
  weekDate,
}: {
  user?: IUser;
  weekDate: Date;
}) {
  const from = startOfISOWeek(weekDate);
  const to = endOfISOWeek(weekDate);
  const [diaryEntries, events] = await Promise.all([
    // Nothing's been done in a week to come
    user && from <= new Date()
      ? getDiaryEntriesShallow({ from, to })
      : undefined,
    user &&
      getUserEventsBetween(user, {
        start: new Date(from),
        // The last day goes on past midnight, as the diary's do
        end: addHours(new Date(to), dayStartHour),
      }),
  ]);
  return (
    <DiaryEntryWeek
      user={user}
      weekDate={weekDate}
      diaryEntries={diaryEntries}
      events={events}
    />
  );
}
