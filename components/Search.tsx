"use client";
import { gql } from "@apollo/client";
import { skipToken, useQuery } from "@apollo/client/react";
import type { Route } from "next";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { DiaryAgendaDayTodo } from "../app/diary/DiaryAgendaDayTodo";
import { formatDay } from "../app/diary/diaryUtils";
import {
  GetUserLocationsDocument,
  SearchDocument,
} from "../graphql.generated/graphql";
import { useNow } from "../hooks";
import { exercisesById } from "../models/exercises";
import { findLocationAtAddress } from "../models/location";
import {
  dateToString,
  DEFAULT_TIMEZONE,
  isUTCMidnight,
  startOfDayButItRespectsDayStartHour,
} from "../utils";
import { CouldntLoad } from "./CouldntLoad";
import { ExerciseName } from "./ExerciseName";
import { FieldSetY } from "./FieldSet";

/** What opens the search from elsewhere: the navigation, or a key */
export const OPEN_SEARCH_EVENT = "io:open-search";

// eslint-disable-next-line @typescript-eslint/no-unused-expressions
gql`
  query Search($text: String!) {
    user {
      id
      search(text: $text) {
        text
        events {
          eventId
          summary
          location
          start
          end
          count
        }
        todos {
          id
          created
          due
          completed
          summary
          todoScheduleId
          locationId
        }
      }
    }
  }
`;

/** One of what's found, with how many times it's been and when it last was or next is */
function Found<R extends string>({
  href,
  count,
  date,
  timeZone,
  now,
  isPast,
  children,
}: {
  href: Route<R>;
  count?: number | null;
  date?: Date | null;
  timeZone: string;
  now: Date;
  isPast?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <Link
        prefetch={false}
        href={href}
        className={
          "flex flex-1 items-baseline gap-2 rounded-md px-2 py-0.5 outline-none hover:bg-[#ff0]/40 focus-visible:bg-[#ff0]" +
          (isPast ? " text-black/60" : "")
        }
      >
        <span className="min-w-0 font-medium wrap-break-word">{children}</span>
        {count && count > 1 ? (
          <span className="shrink-0 text-xs opacity-75">×{count}</span>
        ) : null}
      </Link>
      {date ? (
        <Link
          prefetch={false}
          // The day the diary has it on: the one before, when it's before a day
          // starts. Not what has no time, which is midnight UTC of its day.
          href={`/diary/${dateToString(
            isUTCMidnight(date)
              ? date
              : startOfDayButItRespectsDayStartHour(date),
          )}`}
          // Not one of what the arrow keys go through
          data-day-link
          className="ml-auto shrink-0 cursor-pointer rounded-md text-xs whitespace-nowrap underline underline-offset-2 opacity-75 outline-none hover:bg-[#ff0]/40 focus-visible:bg-[#ff0]"
        >
          {formatDay(date, now, timeZone)}
        </Link>
      ) : null}
    </div>
  );
}

const boxClassName = "flex flex-none flex-col";
const legend = (name: string) => <span className="font-bold">{name}</span>;

/**
 * The search, as a popup over whatever page is open. Escape, a phone's back
 * button and a press beside it close it, as does following what it's found.
 */
export function Search() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Nothing's looked for while it's closed
  const [isOpen, setIsOpen] = useState(false);
  // What was last looked for is still there when it's opened again
  const [text, setText] = useState("");

  useEffect(() => {
    const open = () => {
      const dialog = dialogRef.current;
      if (!dialog || dialog.open) return;
      dialog.showModal();
      // To type over
      inputRef.current?.select();
      setIsOpen(true);
    };
    window.addEventListener(OPEN_SEARCH_EVENT, open);
    return () => window.removeEventListener(OPEN_SEARCH_EVENT, open);
  }, []);

  const isSearching = isOpen && text.length > 1;
  const { data, previousData, error, refetch } = useQuery(
    SearchDocument,
    isSearching
      ? {
          variables: { text },
          // What was last found is there at once, when it's opened again
          fetchPolicy: "cache-and-network",
        }
      : skipToken,
  );
  // Which have few enough to go through here
  const { data: ownData } = useQuery(
    GetUserLocationsDocument,
    isOpen ? { fetchPolicy: "cache-and-network" } : skipToken,
  );

  const timeZone = ownData?.user?.timeZone || DEFAULT_TIMEZONE;
  const now = useNow(60 * 1000);
  // While another is looked for, what the last one found
  const results = isSearching
    ? (data ?? (error ? undefined : previousData))?.user?.search
    : undefined;
  const isNamed = (...names: string[]) =>
    names.some((name) => name.toLowerCase().includes(text.toLowerCase()));
  const exercises = ((isSearching && ownData?.user?.exerciseStats) || [])
    .filter(({ exerciseId }) => {
      const exercise = exercisesById.get(exerciseId);
      return exercise && isNamed(exercise.name, ...exercise.aliases);
    })
    .sort((a, b) => b.workedOutAt.getTime() - a.workedOutAt.getTime());
  const places = ((isSearching && ownData?.user?.locations) || [])
    .filter(({ name }) => isNamed(name))
    .sort(
      (a, b) =>
        (b.mostRecentVisit?.getTime() ?? 0) -
        (a.mostRecentVisit?.getTime() ?? 0),
    );

  return (
    <dialog
      ref={dialogRef}
      onClose={() => setIsOpen(false)}
      onClick={() => dialogRef.current?.close()}
      className="m-0 size-full max-h-none max-w-none flex-col items-center overscroll-contain bg-transparent p-2 backdrop:bg-black/50 backdrop:backdrop-blur-xs open:flex pointer-fine:py-[10dvh]"
    >
      <div
        // Not what's found: following it closes the search too
        onClick={(e) => {
          if (!(e.target instanceof Element && e.target.closest("a[href]"))) {
            e.stopPropagation();
          }
        }}
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          // From the text through what's found, and back
          const stops = [
            ...e.currentTarget.querySelectorAll<HTMLElement>(
              "input, a[href]:not([data-day-link])",
            ),
          ];
          const at = stops.indexOf(e.target as HTMLElement);
          const next = stops[at + (e.key === "ArrowDown" ? 1 : -1)];
          if (at < 0 || !next) return;
          e.preventDefault();
          next.focus();
        }}
        className="flex max-h-full min-h-0 w-full max-w-2xl flex-col gap-2 rounded-xl bg-white p-2 shadow-xl shadow-black/50"
      >
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            // On to what's first, and a phone's keyboard out of the way of
            // what's found
            const first =
              dialogRef.current?.querySelector<HTMLElement>("fieldset a[href]");
            if (first) first.focus();
            else inputRef.current?.blur();
          }}
        >
          <input
            // No type: Escape would empty a search box of the browser's own
            // before closing this, and the app's text boxes have a line under
            // them
            aria-label="Search"
            placeholder="🔎 Events, todos, exercises and places"
            enterKeyHint="search"
            autoComplete="off"
            ref={inputRef}
            onChange={({ currentTarget: { value } }) => {
              clearTimeout(timeoutRef.current);
              timeoutRef.current = setTimeout(() => setText(value.trim()), 200);
            }}
            className="w-full rounded-lg border-y-3 border-gray-900/20 bg-white px-3 py-2 text-lg font-medium outline-none focus:border-gray-900/50"
          />
        </form>
        <div className="flex min-h-0 flex-col gap-2 overflow-auto overscroll-contain empty:hidden">
          {results?.events.length ? (
            <FieldSetY className={boxClassName} legend={legend("Events")}>
              {results.events.map((event) => (
                <Found
                  key={event.eventId}
                  href={`/diary/entries/Event:${event.eventId}`}
                  count={event.count}
                  date={event.start}
                  timeZone={timeZone}
                  now={now}
                  isPast={event.end < now}
                >
                  {event.summary}{" "}
                  {event.location ? (
                    <small className="font-normal opacity-75">
                      {
                        // Their own place's name, or else what the address
                        // starts with
                        findLocationAtAddress(
                          ownData?.user?.locations ?? [],
                          event.location,
                        )?.name ?? event.location.split(/,|\n/)[0]
                      }
                    </small>
                  ) : null}
                </Found>
              ))}
            </FieldSetY>
          ) : null}
          {results?.todos.length ? (
            <FieldSetY
              className={boxClassName + " gap-2 pl-0"}
              legend={legend("Todos")}
            >
              {results.todos.map((todo) => (
                <DiaryAgendaDayTodo
                  key={todo.id}
                  todo={todo}
                  timeZone={timeZone}
                  showLocation
                  showDue
                  isFixed
                />
              ))}
            </FieldSetY>
          ) : null}
          {exercises.length ? (
            <FieldSetY className={boxClassName} legend={legend("Exercises")}>
              {exercises.map((stat) => (
                <Found
                  key={stat.id}
                  href={`/diary/exercises/${stat.exerciseId}`}
                  count={stat.exerciseCount}
                  date={stat.workedOutAt}
                  timeZone={timeZone}
                  now={now}
                >
                  <ExerciseName
                    exerciseInfo={exercisesById.get(stat.exerciseId)!}
                  />
                </Found>
              ))}
            </FieldSetY>
          ) : null}
          {places.length ? (
            <FieldSetY className={boxClassName} legend={legend("Places")}>
              {places.map((place) => (
                <Found
                  key={place.id}
                  href={`/diary/locations/${place.id}`}
                  count={place.visitCount}
                  date={place.mostRecentVisit}
                  timeZone={timeZone}
                  now={now}
                >
                  {place.name}
                </Found>
              ))}
            </FieldSetY>
          ) : null}
          {isSearching && error && !data ? (
            <CouldntLoad onRetry={refetch} />
          ) : !isSearching ||
            exercises.length ||
            places.length ||
            results?.events.length ||
            results?.todos.length ||
            !data?.user?.search ? null : (
            <p className="px-2 py-1 text-sm text-gray-500">
              Nothing with “{text}” in its name
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}
