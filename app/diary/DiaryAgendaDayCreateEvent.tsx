"use client";
import Link from "next/link";
import { useSession } from "../../lib/auth-client";
import { DataSource } from "../../sources/dataSource";

/** The user's Google calendars that events can be added to */
export const useWritableCalendars = () =>
  useSession().data?.user.dataSources?.filter(
    (dataSource) =>
      dataSource.source === DataSource.GoogleCalendar &&
      !dataSource.paused &&
      dataSource.config.sync?.isWritable,
  ) ?? [];

export function DiaryAgendaDayCreateEvent({ start }: { start: Date }) {
  if (!useWritableCalendars().length) return null;

  return (
    <Link
      prefetch={false}
      href={`/diary/entries/NewEvent:${start.getTime()}`}
      className={
        "cursor-pointer rounded-md bg-[#ff0] px-1 py-0.5 pr-1.5 text-sm font-semibold shadow-md shadow-black/30"
      }
    >
      <span className="text-xs">➕</span> Event
    </Link>
  );
}
