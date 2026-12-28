"use client";
import { addSeconds, max, roundToNearestMinutes } from "date-fns";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";
import { twMerge } from "tailwind-merge";
import {
  dateMidpoint,
  dateToString,
  encodeGeohash,
  type cotemporality,
} from "../../utils";
import { DiaryAgendaDayCreateEvent } from "./DiaryAgendaDayCreateEvent";
import { DiaryAgendaDayCreateTodo } from "./DiaryAgendaDayCreateTodo";
import { DiaryAgendaDayEntry } from "./DiaryAgendaDayEntry";
import { DiaryAgendaDayLocationChangeWeather } from "./DiaryAgendaDayLocationChangeWeather";
import { NowDividerEntry } from "./diaryUtils";
import { useLocationHere } from "./TodoLocation";

export function DiaryAgendaDayNow({
  date,
  cotemporalityOfSurroundingEvent,
  now,
  nextEntryDate,
  surroundingLocationId,
  timeZone,
  className,
}: {
  date?: `${number}-${number}-${number}`;
  cotemporalityOfSurroundingEvent: ReturnType<typeof cotemporality> | null;
  now: Date;
  nextEntryDate: Date | null;
  /** Where what's going on is, which is already said above it */
  surroundingLocationId?: string;
  timeZone: string;
  className?: string;
}) {
  const here = useLocationHere();
  const isHereNamedAbove = here?.id === surroundingLocationId;
  const iconTxt = useMemo(
    () => <span className="text-[10px] font-bold text-[#EDAB00]">NOW</span>,
    [],
  );

  const entry = useMemo(
    () =>
      ({
        __typename: "NowDivider",
        id: "now-divider",
        start: now,
        end: now,
      }) satisfies NowDividerEntry,
    [now],
  );

  const newTodoDate = useMemo(() => {
    // Not past already, like halfway to something that was just ticked off can
    // be as `now` is up to a minute old, or it'd be created as done
    const soon = addSeconds(now, 69);
    return nextEntryDate ? max([dateMidpoint(nextEntryDate, now), soon]) : soon;
  }, [nextEntryDate, now]);

  // What's asked for from elsewhere: by a key, or the app icon's shortcuts
  const requested = useSearchParams().get("new");
  const router = useRouter();
  const newWorkoutHref = `/diary/${date ?? dateToString(now)}/workout` as const;
  useEffect(() => {
    if (requested === "workout") router.replace(newWorkoutHref);
  }, [requested, router, newWorkoutHref]);

  return (
    <DiaryAgendaDayEntry
      date={now}
      entry={entry}
      userTimeZone={timeZone}
      cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEvent}
      iconTxt={iconTxt}
      cotemporality="current"
      className={twMerge("now-divider pt-0.5 pb-1.5", className)}
      contentClassName="flex-wrap gap-x-2 gap-y-1"
    >
      <DiaryAgendaDayCreateTodo
        date={newTodoDate}
        draft={requested === "todo" ? "" : null}
      />
      <Link
        prefetch={false}
        href={newWorkoutHref}
        className={
          "cursor-pointer rounded-md bg-[#ff0] px-1 py-0.5 pr-1.5 text-sm font-semibold shadow-md shadow-black/30"
        }
      >
        <span className="text-xs">➕</span> Workout
      </Link>
      <DiaryAgendaDayCreateEvent
        start={roundToNearestMinutes(now, {
          nearestTo: 30,
          roundingMethod: "ceil",
        })}
      />
      <span>
        {now.toLocaleTimeString("en-DK", {
          hour: "numeric",
          minute: "2-digit",
          timeZone,
        })}
      </span>
      {here ? (
        // Looks like a LocationChange. Beside the buttons if there's room, also
        // for the weather to come, otherwise below them. A long name is cut short
        // instead of widening the whole day. Just the pin if it's named above.
        <span
          className={twMerge(
            "flex items-center gap-1 self-center text-xs leading-none font-medium text-stone-600 [font-variant:small-caps] *:[span]:shrink-0",
            !isHereNamedAbove && "grow basis-36 contain-inline-size",
          )}
        >
          <Link
            prefetch={false}
            href={`/diary/locations/${here.id}`}
            title={`You're at ${here.name}`}
            className="truncate py-0.5"
          >
            📍{isHereNamedAbove ? null : ` ${here.name}`}
          </Link>
          {isHereNamedAbove ? null : (
            <DiaryAgendaDayLocationChangeWeather
              date={now}
              geohash={encodeGeohash(here.latitude!, here.longitude!, 6)}
              now={now}
            />
          )}
        </span>
      ) : null}
    </DiaryAgendaDayEntry>
  );
}
