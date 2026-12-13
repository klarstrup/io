"use client";
import { useCurrentTime } from "../../hooks";
import { faBed, faBedPulse } from "@fortawesome/free-solid-svg-icons";
import type { Interval } from "date-fns";
import { intervalToDuration } from "date-fns";
import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { twMerge } from "tailwind-merge";
import type {
  GQSleep,
  GQSleepPlan,
  GQUser,
} from "../../graphql.generated/graphql";
import { getSleepPlanNote, isIdealSleep } from "../../models/idealSleep";
import { formatShortDuration } from "../../models/workout";
import { cotemporality, DEFAULT_TIMEZONE } from "../../utils";
import { DiaryAgendaDayEntry } from "./DiaryAgendaDayEntry";
import type { WithOrWithoutSeparatedEnd } from "./diaryUtils";
import { getJournalEntryPrincipalDate, isSeparatedEnd } from "./diaryUtils";

export default function DiaryAgendaDaySleep({
  className,
  sleep,
  userTimeZone,
  principalDate,
  cotemporalityOfSurroundingEvent,
  hasSeparatedEnd,
}: {
  className?: string;
  sleep: WithOrWithoutSeparatedEnd<GQSleep>;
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

  return (
    <DiaryAgendaDayEntry
      date={getJournalEntryPrincipalDate(sleep).start}
      userTimeZone={timeZone}
      entry={sleep}
      icon={isSleepEnd ? faBedPulse : faBed}
      cotemporality={cotemporality(principalDate as Interval<Date, Date>, now)}
      cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEvent}
      isEntryWithSeparatedEnd={hasSeparatedEnd}
      onClick={handleOnClick}
      className={twMerge("cursor-pointer", className)}
      // So that a long note wraps instead of widening the day
      contentClassName="min-w-0"
    >
      <div className="relative flex min-w-0 items-center gap-1.5 leading-snug">
        <div className="text-center font-semibold tabular-nums">
          {!isSleepEnd
            ? sleep.startedAt.toLocaleTimeString("en-DK", {
                hour: "2-digit",
                minute: "2-digit",
                timeZone,
              })
            : sleep.endedAt.toLocaleTimeString("en-DK", {
                hour: "2-digit",
                minute: "2-digit",
                timeZone,
              })}
        </div>{" "}
        <div className="flex min-w-0 flex-col">
          <div className="flex items-baseline gap-2">
            <span className="whitespace-nowrap">
              {isIdeal
                ? isSleepEnd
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
          {!isSleepEnd && sleep.plan ? (
            <SleepPlanNote plan={sleep.plan} timeZone={timeZone} />
          ) : null}
        </div>
      </div>
    </DiaryAgendaDayEntry>
  );
}

function SleepPlanNote({
  plan,
  timeZone,
}: {
  plan: GQSleepPlan;
  timeZone: string;
}) {
  return (
    <span className="text-[0.666rem] leading-tight opacity-50">
      {getSleepPlanNote(plan, timeZone)}
    </span>
  );
}
