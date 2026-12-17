"use client";
import { useSession } from "../lib/auth-client";
import { isDataSourceBroken } from "../sources/scrapeSchedule";

/** How many of the user's data sources have stopped working, if any */
export function BrokenSourcesBadge() {
  const count =
    useSession().data?.user.dataSources?.filter(isDataSourceBroken).length;
  if (!count) return null;

  return (
    <span
      title={`${count} ${count === 1 ? "source has" : "sources have"} been failing for over a day`}
      className="absolute top-0 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-xs leading-none font-bold text-white tabular-nums"
    >
      {count}
    </span>
  );
}
