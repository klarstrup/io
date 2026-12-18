"use client";
import { skipToken, useApolloClient, useQuery } from "@apollo/client/react";
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { faBed, faBedPulse } from "@fortawesome/free-solid-svg-icons";
import type { Interval } from "date-fns";
import { addMinutes, intervalToDuration } from "date-fns";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useId, useRef, useState } from "react";
import { twMerge } from "tailwind-merge";
import { showCouldntSave } from "../../components/CouldntSave";
import { Button } from "../../components/FormButtons";
import {
  type GQSleep,
  type GQUser,
  UserLocationsDocumentDocument,
} from "../../graphql.generated/graphql";
import { graphql } from "../../graphql.generated/gql";
import { useClickOutside, useCurrentTime } from "../../hooks";
import {
  goalSleepIdPrefix,
  getSleepPlanNote,
  isGoalSleep,
  moveGoalSleep,
  sleepPlanTimeToDate,
} from "../../models/goalSleep";
import { formatShortDuration } from "../../models/workout";
import { cotemporality, DEFAULT_TIMEZONE } from "../../utils";
import { editSleepPlanLocation, editSleepPlanTimes } from "./actions";
import { DiaryAgendaDayEntry } from "./DiaryAgendaDayEntry";
import { GoalIndicator } from "./GoalIndicator";
import type { LocationChange, WithOrWithoutSeparatedEnd } from "./diaryUtils";
import {
  getJournalEntryPrincipalDate,
  isSeparatedEnd,
  REFRESH_DIARY_EVENT,
  scrollIntoView,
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

const formatTime = (date: Date, timeZone: string) =>
  date.toLocaleTimeString("en-DK", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });
/**
 * On the five minutes, as the ideal times are to the second, like from how
 * long it takes to fall asleep
 */
const toFiveMinutes = (date: Date) =>
  new Date(Math.round(+date / 300_000) * 300_000);
/** A time of day as a time input's value */
const toTimeValue = (date: Date, timeZone: string) =>
  formatTime(date, timeZone).replace(".", ":");

/** For moving a goal night at once, the way it'll be once it's saved */
const UserSleepSchedule = graphql(`
  query UserSleepSchedule {
    user {
      id
      sleepSchedule {
        bedtimes
        sleepMinutes
        getReadyMinutes
      }
    }
  }
`);

/** How far a goal night's time is dragged for each step it's moved by */
const DRAG_STEP_PIXELS = 10;
const DRAG_STEP_MINUTES = 5;

export default function DiaryAgendaDaySleep({
  className,
  sleep,
  userTimeZone,
  principalDate,
  cotemporalityOfSurroundingEvent,
  hasSeparatedEnd,
  isFirstOfDay,
  isLastOfDay,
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
  isFirstOfDay?: boolean;
  isLastOfDay?: boolean;
}) {
  const router = useRouter();
  const now = useCurrentTime();
  const client = useApolloClient();
  const duration = intervalToDuration({
    start: 0,
    end: sleep.totalSleepTime * 1000,
  });

  const timeZone = userTimeZone || DEFAULT_TIMEZONE;

  const handleOnClick = useCallback(() => {
    router.push(`/diary/entries/${sleep.__typename}:${sleep.id}`);
  }, [router, sleep.__typename, sleep.id]);

  const isSleepEnd = isSeparatedEnd(sleep);
  // A goal night's bedtime last in its day and wake-up first in the next
  // are open towards each other, for one card through the night, and as wide
  // as the day on small or upright screens, for its halves to line up
  const openEdgeClassName = isGoalSleep(sleep)
    ? !isSleepEnd
      ? isLastOfDay && "rounded-b-none border-b-0 max-sm:w-full portrait:w-full"
      : isFirstOfDay &&
        "rounded-t-none border-t-0 max-sm:w-full portrait:w-full"
    : undefined;
  const field = !isSleepEnd ? "startedAt" : "endedAt";
  // The date of the evening it's the night after, a goal night being
  // planned at either end, and having no page of its own
  const evening = isGoalSleep(sleep)
    ? sleep.id.slice(goalSleepIdPrefix.length)
    : undefined;
  // Only when it's been moved from it
  const idealTime = !isSleepEnd ? sleep.idealStartedAt : sleep.idealEndedAt;
  // For the names of the locations of the plan
  const locations = useQuery(
    UserLocationsDocumentDocument,
    sleep.plan ? {} : skipToken,
  ).data?.user?.locations;
  const at = !isSleepEnd ? sleep.startedAt : sleep.endedAt;
  // Kept at the ideal time, like when the other end's been moved, or moved by
  // less than a minute, isn't moved
  const isMoved = Boolean(
    idealTime && formatTime(idealTime, timeZone) !== formatTime(at, timeZone),
  );
  const note = isMoved
    ? `moved from ${formatTime(idealTime!, timeZone)}`
    : !isSleepEnd && sleep.plan
      ? getSleepPlanNote(sleep.plan, locations ?? [], timeZone)
      : undefined;

  const [isActive, setIsActive] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setIsActive(false), isActive);
  const [status, setStatus] = useState<"saving" | "failed" | null>(null);
  const schedule = useQuery(UserSleepSchedule, evening ? {} : skipToken).data
    ?.user?.sleepSchedule;
  /** Saves the night's times, back to the ideal ones when null, or where it's slept */
  const save = async (changes: {
    times?: { startedAt?: string | null; endedAt?: string | null };
    place?: string;
  }) => {
    if (!evening) return false;

    setStatus("saving");
    // Moved at once, both ends, as it'll be once it's saved, and back should
    // saving it fail
    const id = client.cache.identify(sleep);
    let undo: (() => void) | undefined;
    if (changes.times && schedule && id) {
      const { times } = changes;
      const toDate = (field: "startedAt" | "endedAt") => {
        const time = times[field];
        // Null being back to the ideal time
        if (time === null || time === undefined) return time;
        return sleepPlanTimeToDate(evening, field, time, timeZone);
      };
      const toCache = (night: ReturnType<typeof moveGoalSleep>) => ({
        id,
        fields: Object.fromEntries(
          Object.entries(night).map(([name, value]) => [
            name,
            () =>
              value instanceof Date ? value.toISOString() : (value ?? null),
          ]),
        ),
      });
      const before = toCache({
        startedAt: sleep.startedAt,
        endedAt: sleep.endedAt,
        totalSleepTime: sleep.totalSleepTime,
        idealStartedAt: sleep.idealStartedAt,
        idealEndedAt: sleep.idealEndedAt,
      });
      client.cache.modify(
        toCache(
          moveGoalSleep(
            sleep,
            { startedAt: toDate("startedAt"), endedAt: toDate("endedAt") },
            timeZone,
            schedule,
          ),
        ),
      );
      undo = () => client.cache.modify(before);
    }
    try {
      if (changes.times) await editSleepPlanTimes(evening, changes.times);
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
      setStatus(null);
      return true;
    } catch (error) {
      // Also says so when it was dragged, with its panel closed
      showCouldntSave(error);
      undo?.();
      setStatus("failed");
      return false;
    }
  };

  // Dragging the night up or down moves its time instead of it, and letting
  // go of it sideways leaves it be
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 10 },
    }),
  );
  const dndContextId = useId();
  const toDrag = ({ x, y }: { x: number; y: number }) => ({
    minutes: Math.round(y / DRAG_STEP_PIXELS) * DRAG_STEP_MINUTES,
    isSideways: Math.abs(x) > Math.abs(y),
  });
  const [drag, setDrag] = useState<ReturnType<typeof toDrag> | null>(null);
  // How far the pointer's been moved, as dnd-kit's own delta also counts the
  // page scrolling and the night changing size, it being for moving things
  const dragRef = useRef<{
    by: { x: number; y: number };
    stop: () => void;
  } | null>(null);
  const endDrag = () => {
    const by = dragRef.current?.by;
    dragRef.current?.stop();
    dragRef.current = null;
    setDrag(null);
    return by;
  };
  // Shown where it was dropped until its new time gets here, which is a render
  // later, instead of back at the old time in between
  const [drop, setDrop] = useState<{ from: number; minutes: number } | null>(
    null,
  );
  const shownMinutes = drag
    ? drag.isSideways
      ? 0
      : drag.minutes
    : drop?.from === +at
      ? drop.minutes
      : 0;
  const time = formatTime(
    shownMinutes ? toFiveMinutes(addMinutes(at, shownMinutes)) : at,
    timeZone,
  );

  const content = (
    <>
      <div className="text-center font-semibold tabular-nums">{time}</div>{" "}
      <div className="flex min-w-0 flex-col">
        <div className="flex items-baseline gap-2">
          <span className="whitespace-nowrap">
            {evening
              ? isSleepEnd
                ? "Wake-up"
                : "Bedtime"
              : isSleepEnd
                ? "Got out of bed"
                : "Went to bed"}
          </span>
          {isSleepEnd && !evening ? (
            <span className="text-[0.666rem] whitespace-nowrap tabular-nums opacity-50">
              {duration ? <>{formatShortDuration(duration)} slept</> : null}
            </span>
          ) : null}
        </div>
        {shownMinutes ? (
          <span className="text-[0.666rem] leading-tight tabular-nums opacity-50">
            {shownMinutes > 0 ? "+" : "−"}
            {formatShortDuration(
              intervalToDuration({
                start: 0,
                end: Math.abs(shownMinutes) * 60_000,
              }),
            )}
          </span>
        ) : note ? (
          <span className="text-[0.666rem] leading-tight opacity-50">
            {note}
          </span>
        ) : null}
      </div>
    </>
  );

  return (
    <DiaryAgendaDayEntry
      date={getJournalEntryPrincipalDate(sleep).start}
      userTimeZone={timeZone}
      entry={sleep}
      icon={isSleepEnd ? faBedPulse : faBed}
      cotemporality={cotemporality(principalDate as Interval<Date, Date>, now)}
      cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEvent}
      isEntryWithSeparatedEnd={hasSeparatedEnd}
      onClick={evening ? undefined : handleOnClick}
      className={twMerge(
        !evening && "cursor-pointer",
        className,
        openEdgeClassName &&
          (isSleepEnd ? "rounded-t-none pt-0" : "rounded-b-none pb-0"),
      )}
      // So that a long note wraps instead of widening the day
      contentClassName="min-w-0 gap-1"
    >
      {evening ? (
        <DndContext
          id={dndContextId}
          sensors={sensors}
          autoScroll={false}
          onDragStart={({ activatorEvent }) => {
            const pointAt = (e: Event) =>
              "touches" in e
                ? (e as TouchEvent).touches[0]
                : (e as MouseEvent | PointerEvent);
            const from = pointAt(activatorEvent);
            if (!from) return;
            const { clientX, clientY } = from;
            const onMove = (e: Event) => {
              const to = pointAt(e);
              if (!to || !dragRef.current) return;
              dragRef.current.by = {
                x: to.clientX - clientX,
                y: to.clientY - clientY,
              };
              setDrag(toDrag(dragRef.current.by));
            };
            window.addEventListener("mousemove", onMove);
            window.addEventListener("touchmove", onMove);
            dragRef.current = {
              by: { x: 0, y: 0 },
              stop: () => {
                window.removeEventListener("mousemove", onMove);
                window.removeEventListener("touchmove", onMove);
              },
            };
          }}
          onDragCancel={endDrag}
          onDragEnd={() => {
            const by = endDrag();
            if (!by) return;
            const { minutes, isSideways } = toDrag(by);
            if (isSideways || !minutes) return;

            setDrop({ from: +at, minutes });
            void save({
              times: {
                [field]: toTimeValue(
                  toFiveMinutes(addMinutes(at, minutes)),
                  timeZone,
                ),
              },
            }).then(() => setDrop(null));
          }}
        >
          <div
            ref={ref}
            className={twMerge(
              "min-w-0 rounded-md border border-black/20 bg-white",
              !isActive && "cursor-pointer",
              openEdgeClassName,
            )}
            onClick={() => setIsActive(true)}
          >
            <TimeDragHandle
              id={sleep.id + field}
              disabled={status === "saving"}
              className={
                "flex min-w-0 items-center gap-1.5 px-1.5 py-0.5 leading-snug select-none [-webkit-touch-callout:none] " +
                (drag ? "cursor-ns-resize" : "")
              }
            >
              {content}
            </TimeDragHandle>
            {isActive ? (
              <GoalSleepPanel
                sleep={sleep}
                timeZone={timeZone}
                dayLocationChanges={dayLocationChanges}
                status={status}
                save={save}
              />
            ) : null}
          </div>
          {/* Its room is kept when hidden, for the halves of the card through
          the night to stay equally wide when only one of them's been moved */}
          <GoalIndicator className={isMoved ? "invisible" : "mt-1"} />
        </DndContext>
      ) : (
        <div className="relative flex min-w-0 items-center gap-1.5 leading-snug">
          {content}
        </div>
      )}
    </DiaryAgendaDayEntry>
  );
}

/** Dragged without moving, for how far it's dragged to move the night's time */
function TimeDragHandle({
  id,
  disabled,
  className,
  children,
}: {
  id: string;
  disabled: boolean;
  className: string;
  children: React.ReactNode;
}) {
  const { setNodeRef, listeners } = useDraggable({ id, disabled });
  return (
    <div ref={setNodeRef} {...listeners} className={className}>
      {children}
    </div>
  );
}

/**
 * Moves a goal night's bedtime, wake-up or how long it's slept, or back to
 * the ideal times, and says where the night is slept
 */
function GoalSleepPanel({
  sleep,
  timeZone,
  dayLocationChanges = [],
  status,
  save,
}: {
  sleep: GQSleep;
  timeZone: string;
  dayLocationChanges?: LocationChange[];
  status: "saving" | "failed" | null;
  save: (changes: {
    times?: { startedAt?: string | null; endedAt?: string | null };
    place?: string;
  }) => Promise<boolean>;
}) {
  const place = toPlaceValue(sleep);
  const locations = useQuery(UserLocationsDocumentDocument).data?.user
    ?.locations;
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
  const isSaving = status === "saving";

  const bedtime = toTimeValue(sleep.startedAt, timeZone);
  const wakeUp = toTimeValue(sleep.endedAt, timeZone);
  const hours = String(Math.round(sleep.totalSleepTime / 36) / 100);
  const fallAsleepMs =
    +sleep.endedAt - +sleep.startedAt - sleep.totalSleepTime * 1000;
  // Sleeping longer or shorter keeps the wake-up when there's something to
  // get up for and the bedtime hasn't been moved, or the wake-up has, and
  // otherwise the bedtime
  const isWakeUpKept = Boolean(
    sleep.idealEndedAt || (sleep.plan && !sleep.idealStartedAt),
  );
  /** Saved when it's changed, on Enter or leaving it, and undone on Escape */
  const inputProps = (value: string, onChange: (newValue: string) => void) => ({
    defaultValue: value,
    readOnly: isSaving,
    onBlur: (e: React.FocusEvent<HTMLInputElement>) => {
      const newValue = e.currentTarget.value;
      if (newValue && newValue !== value) onChange(newValue);
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Escape") e.currentTarget.value = value;
      if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
    },
    className:
      "rounded-md border border-black/10 bg-white px-1 py-0.5 text-black tabular-nums",
  });

  return (
    <div
      ref={scrollIntoView}
      className="flex flex-col items-center gap-1 rounded-b-[5px] border-t border-black/20 bg-white p-1 text-sm text-black/60"
    >
      {sleep.idealStartedAt || sleep.idealEndedAt || status === "failed" ? (
        <div className="flex flex-wrap items-center justify-center gap-1">
          {sleep.idealStartedAt || sleep.idealEndedAt ? (
            <Button
              className="bg-red-500/80 text-white"
              disabled={isSaving}
              onClick={() =>
                void save({ times: { startedAt: null, endedAt: null } })
              }
            >
              Reset
            </Button>
          ) : null}
          {status === "failed" ? (
            <span className="text-xs text-red-600">Failed</span>
          ) : null}
        </div>
      ) : null}
      {/* The inputs are keyed by their values to show them again once the night's been refreshed */}
      <div className="grid grid-cols-[auto_auto] items-center gap-x-1.5 gap-y-1">
        <label className="contents">
          <span className="text-right">Bedtime</span>
          <input
            key={bedtime}
            type="time"
            required
            title="Times before noon are after midnight"
            {...inputProps(bedtime, (startedAt) => {
              void save({ times: { startedAt } });
            })}
          />
        </label>
        <label className="contents">
          <span className="text-right">Sleep</span>
          <span className="flex items-center gap-1">
            <input
              key={hours}
              type="number"
              aria-label="Sleep"
              required
              min={1}
              max={20}
              step={0.25}
              {...inputProps(hours, (newHours) => {
                const ms = Number(newHours) * 3_600_000 + fallAsleepMs;
                if (!(Number(newHours) > 0) || ms >= 86_400_000) return;
                void save({
                  times: isWakeUpKept
                    ? {
                        startedAt: toTimeValue(
                          toFiveMinutes(new Date(+sleep.endedAt - ms)),
                          timeZone,
                        ),
                        endedAt: wakeUp,
                      }
                    : {
                        startedAt: bedtime,
                        endedAt: toTimeValue(
                          toFiveMinutes(new Date(+sleep.startedAt + ms)),
                          timeZone,
                        ),
                      },
                });
              })}
              className="w-16 rounded-md border border-black/10 bg-white px-1 py-0.5 text-black tabular-nums"
            />
            h
            <Link
              prefetch={false}
              href="/user/goals"
              title="Edit sleep schedule"
              aria-label="Edit sleep schedule"
            >
              ✏️
            </Link>
          </span>
        </label>
        <label className="contents">
          <span className="text-right">Wake-up</span>
          <input
            key={wakeUp}
            type="time"
            required
            title="The morning after"
            {...inputProps(wakeUp, (endedAt) => {
              void save({ times: { endedAt } });
            })}
          />
        </label>
        <label className="contents">
          <span className="text-right">Sleeping at</span>
          <select
            value={place}
            disabled={isSaving}
            onChange={(e) => void save({ place: e.target.value })}
            className="justify-self-start rounded-md border border-black/10 bg-white px-1 py-0.5 text-black"
          >
            <option value="">Home</option>
            {[...places].map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
