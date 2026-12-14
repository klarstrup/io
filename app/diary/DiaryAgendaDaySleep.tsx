"use client";
import { skipToken, useApolloClient, useQuery } from "@apollo/client/react";
import { faBed, faBedPulse } from "@fortawesome/free-solid-svg-icons";
import type { Interval } from "date-fns";
import { intervalToDuration } from "date-fns";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { twMerge } from "tailwind-merge";
import {
  type GQSleep,
  type GQUser,
  UserLocationsDocumentDocument,
} from "../../graphql.generated/graphql";
import { useClickOutside, useCurrentTime } from "../../hooks";
import {
  idealSleepIdPrefix,
  getSleepPlanNote,
  isIdealSleep,
} from "../../models/idealSleep";
import { formatShortDuration } from "../../models/workout";
import { cotemporality, DEFAULT_TIMEZONE } from "../../utils";
import { editSleepPlanLocation, editSleepPlanTime } from "./actions";
import { DiaryAgendaDayEntry } from "./DiaryAgendaDayEntry";
import type { LocationChange, WithOrWithoutSeparatedEnd } from "./diaryUtils";
import {
  getJournalEntryPrincipalDate,
  isSeparatedEnd,
  REFRESH_DIARY_EVENT,
} from "./diaryUtils";

const isHome = (location: { name: string }) =>
  location.name.toLowerCase() === "home";

/** Where a night is slept, as a drop-down's value, home being none */
const toPlaceValue = (place: {
  locationId?: string | null;
  address?: string | null;
}) =>
  place.locationId
    ? JSON.stringify({ locationId: place.locationId })
    : place.address
      ? JSON.stringify({ address: place.address })
      : "";

export default function DiaryAgendaDaySleep({
  className,
  sleep,
  userTimeZone,
  principalDate,
  cotemporalityOfSurroundingEvent,
  hasSeparatedEnd,
  dayLocationChanges,
}: {
  className?: string;
  sleep: WithOrWithoutSeparatedEnd<GQSleep>;
  /** Where the day's been, to suggest first for where the night's slept */
  dayLocationChanges?: LocationChange[];
  userTimeZone: GQUser["timeZone"];
  principalDate?: ReturnType<typeof getJournalEntryPrincipalDate>;
  cotemporalityOfSurroundingEvent?: "current" | "past" | "future" | null;
  hasSeparatedEnd?: boolean;
}) {
  const router = useRouter();
  const now = useCurrentTime();
  const duration = intervalToDuration({
    start: 0,
    end: sleep.totalSleepTime * 1000,
  });

  const timeZone = userTimeZone || DEFAULT_TIMEZONE;

  const handleOnClick = useCallback(() => {
    router.push(`/diary/entries/${sleep.__typename}:${sleep.id}`);
  }, [router, sleep.__typename, sleep.id]);

  const isSleepEnd = isSeparatedEnd(sleep);
  const isIdeal = isIdealSleep(sleep);
  // The date of the evening it's the night after
  const evening = isIdeal
    ? sleep.id.slice(idealSleepIdPrefix.length)
    : undefined;
  const [isEditing, setIsEditing] = useState(false);
  // An ideal night is planned at either end, and has no page of its own
  const onClick = !isIdeal
    ? handleOnClick
    : evening
      ? // Closing it is a click outside its form, which saves it
        () => setIsEditing(true)
      : undefined;
  // Only when it's been moved from it
  const idealTime = !isSleepEnd ? sleep.idealStartedAt : sleep.idealEndedAt;
  // For the names of the locations of the plan
  const locations = useQuery(
    UserLocationsDocumentDocument,
    sleep.plan ? {} : skipToken,
  ).data?.user?.locations;
  const note = idealTime
    ? `moved from ${idealTime.toLocaleTimeString("en-DK", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone,
      })}`
    : !isSleepEnd && sleep.plan
      ? getSleepPlanNote(sleep.plan, locations ?? [], timeZone)
      : undefined;
  const time = (
    !isSleepEnd ? sleep.startedAt : sleep.endedAt
  ).toLocaleTimeString("en-DK", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });

  return (
    <DiaryAgendaDayEntry
      date={getJournalEntryPrincipalDate(sleep).start}
      userTimeZone={timeZone}
      entry={sleep}
      icon={isSleepEnd ? faBedPulse : faBed}
      cotemporality={cotemporality(principalDate as Interval<Date, Date>, now)}
      cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEvent}
      isEntryWithSeparatedEnd={hasSeparatedEnd}
      onClick={onClick}
      className={twMerge(onClick && "cursor-pointer", className)}
      // So that a long note wraps instead of widening the day
      contentClassName="min-w-0"
    >
      <div className="relative flex min-w-0 items-center gap-1.5 leading-snug">
        {isEditing && evening ? (
          <SleepPlanEditForm
            evening={evening}
            field={!isSleepEnd ? "startedAt" : "endedAt"}
            time={time.replace(".", ":")}
            isTimeMoved={Boolean(idealTime)}
            place={toPlaceValue(sleep)}
            dayLocationChanges={dayLocationChanges}
            onDismiss={() => setIsEditing(false)}
          />
        ) : (
          <div className="text-center font-semibold tabular-nums">{time}</div>
        )}{" "}
        <div className="flex min-w-0 flex-col">
          <div className="flex items-baseline gap-2">
            <span className="whitespace-nowrap">
              {isIdeal
                ? idealTime
                  ? isSleepEnd
                    ? "Wake-up"
                    : "Bedtime"
                  : isSleepEnd
                    ? "Ideal wake-up"
                    : "Ideal bedtime"
                : isSleepEnd
                  ? "Got out of bed"
                  : "Went to bed"}
            </span>
            {isSleepEnd && !isIdeal ? (
              <span className="text-[0.666rem] whitespace-nowrap tabular-nums opacity-50">
                {duration ? <>{formatShortDuration(duration)} slept</> : null}
              </span>
            ) : null}
          </div>
          {note ? (
            <span className="text-[0.666rem] leading-tight opacity-50">
              {note}
            </span>
          ) : null}
        </div>
      </div>
    </DiaryAgendaDayEntry>
  );
}

/**
 * Edits an ideal night's bedtime or wake-up, or back to the ideal time, and
 * says where the night is slept, from the bedtime
 */
function SleepPlanEditForm({
  evening,
  field,
  time,
  isTimeMoved,
  place,
  dayLocationChanges = [],
  onDismiss,
}: {
  evening: string;
  field: "startedAt" | "endedAt";
  time: string;
  isTimeMoved: boolean;
  /** Where the night's slept, as the drop-down's value */
  place: string;
  dayLocationChanges?: LocationChange[];
  onDismiss: () => void;
}) {
  const [status, setStatus] = useState<"saving" | "failed" | null>(null);
  const ref = useRef<HTMLFormElement>(null);
  const isBedtime = field === "startedAt";
  const client = useApolloClient();
  const locations = useQuery(
    UserLocationsDocumentDocument,
    isBedtime ? {} : skipToken,
  ).data?.user?.locations;
  // The places of the day first, also those that aren't locations, then the
  // locations where nights have been slept the most, then the others by name
  const places = new Map<string, string>();
  for (const { locationId, location } of dayLocationChanges) {
    if (isHome({ name: location })) continue;
    const value = toPlaceValue(
      locationId ? { locationId } : { address: location },
    );
    places.set(value, places.get(value) ?? location.split(/[,(\n]/)[0]!.trim());
  }
  for (const { id, name } of [...(locations ?? [])]
    .filter((location) => !isHome(location))
    .sort(
      (a, b) =>
        (b.nightCount ?? 0) - (a.nightCount ?? 0) ||
        a.name.localeCompare(b.name),
    )) {
    const value = toPlaceValue({ locationId: id });
    if (!places.has(value)) places.set(value, name);
  }
  // Where it's slept, should that not be anywhere else
  if (place && !places.has(place)) {
    const { address } = JSON.parse(place) as { address?: string };
    places.set(place, address ?? "Somewhere");
  }

  const save = async (changes: { time?: string | null; place?: string }) => {
    if (changes.time === undefined && changes.place === undefined) {
      onDismiss();
      return;
    }

    setStatus("saving");
    try {
      if (changes.time !== undefined) {
        await editSleepPlanTime(evening, field, changes.time);
      }
      if (changes.place !== undefined) {
        await editSleepPlanLocation(
          evening,
          changes.place
            ? (JSON.parse(changes.place) as
                { locationId: string } | { address: string })
            : null,
        );
        // For the nights slept at each location
        void client.refetchQueries({
          include: [UserLocationsDocumentDocument],
        });
      }
      window.dispatchEvent(new Event(REFRESH_DIARY_EVENT));
      onDismiss();
    } catch (error) {
      console.error("Failed to edit sleep:", error);
      setStatus("failed");
    }
  };
  /** Saves what's been changed, leaving an unchanged time to follow the night's plan */
  const saveForm = () => {
    if (!ref.current || status === "saving") return;

    const form = new FormData(ref.current);
    const newTime = form.get("time");
    const newPlace = form.get("place");
    void save({
      time:
        typeof newTime === "string" && newTime && newTime !== time
          ? newTime
          : undefined,
      place:
        typeof newPlace === "string" && newPlace !== place
          ? newPlace
          : undefined,
    });
  };
  useClickOutside(ref, saveForm);

  return (
    <form
      ref={ref}
      className="flex flex-wrap gap-1"
      // Not to be taken for a click on the night
      onClick={(e) => e.stopPropagation()}
      onSubmit={(e) => {
        e.preventDefault();
        saveForm();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && status !== "saving") onDismiss();
        // A time input doesn't submit by itself without a submit button
        if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
          e.preventDefault();
          saveForm();
        }
      }}
    >
      <input
        type="time"
        name="time"
        aria-label={isBedtime ? "Bedtime" : "Wake-up"}
        title={
          isBedtime
            ? "Times before noon are after midnight"
            : "The morning after"
        }
        autoFocus
        required
        defaultValue={time}
        readOnly={status === "saving"}
        className="rounded border border-black/20 bg-white px-1 py-0.5 tabular-nums"
      />
      {isBedtime ? (
        <select
          name="place"
          aria-label="Sleeping at"
          defaultValue={place}
          disabled={status === "saving"}
          className="rounded border border-black/20 bg-white px-1 py-0.5"
        >
          <option value="">Home</option>
          {[...places].map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
      ) : null}
      {status === "failed" ? (
        <span className="self-center text-xs text-red-600">Failed</span>
      ) : null}
      {isTimeMoved ? (
        <button
          type="button"
          disabled={status === "saving"}
          onClick={() => void save({ time: null })}
          className="cursor-pointer rounded border border-black/20 px-1 disabled:opacity-50"
        >
          Reset
        </button>
      ) : null}
    </form>
  );
}
