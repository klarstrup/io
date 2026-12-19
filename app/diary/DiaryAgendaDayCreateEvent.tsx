"use client";
import { useQuery } from "@apollo/client/react";
import Link from "next/link";
import { UserSourcesDocument } from "../../graphql.generated/graphql";

/** The user's Google calendars that events can be added to */
export const useWritableCalendars = () =>
  useQuery(UserSourcesDocument).data?.user?.calendars?.filter(
    ({ paused, config }) =>
      !paused &&
      (config as { sync?: { isWritable?: boolean } | null } | null)?.sync
        ?.isWritable,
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
