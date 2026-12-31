"use client";
import { addDays } from "date-fns";
import { useRouter } from "next/navigation";
import { Suspense, use, useEffect, useEffectEvent, useMemo } from "react";
import { Modal } from "../../../components/Modal";
import { dateToString, dayStartHour, stringToDate } from "../../../utils";
import { DiaryAgendaDay } from "../DiaryAgendaDay";
import { TodoDragDropContainer } from "../TodoDroppable";

interface Props {
  params: Promise<{ date: `${number}-${number}-${number}` }>;
}

/** A client component for it to open without asking the server for it */
export default function DiaryDayModal(props: Props) {
  return (
    // Nothing's focused in it, or going through days with the arrow keys would
    // ring the first link of each
    <Modal dismissTo={`/diary`} focusless top>
      <TodoDragDropContainer>
        <Suspense>
          <DiaryDay {...props} />
        </Suspense>
      </TodoDragDropContainer>
    </Modal>
  );
}

function DiaryDay({ params }: Props) {
  const { date } = use(params);
  const router = useRouter();

  const dayStart = useMemo(() => {
    const dayStart = stringToDate(date);
    dayStart.setHours(dayStartHour);
    return dayStart;
  }, [date]);

  const showDay = useEffectEvent((daysAway: number) => {
    // In this one's place, for closing it to still go back to where the first
    // was opened from
    router.replace(`/diary/${dateToString(addDays(dayStart, daysAway))}`);
  });

  // ← and → show the day before and the day after
  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.repeat) return;
    if (
      // Not while something's typed, nor under the popup of something of the
      // day's
      (e.target instanceof Element &&
        e.target.closest("input, textarea, select, [contenteditable]")) ||
      document.querySelectorAll("dialog[open]").length > 1
    ) {
      return;
    }

    e.preventDefault();
    showDay(e.key === "ArrowLeft" ? -1 : 1);
  });
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => onKeyDown(e);
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // As does a quick swipe across it, the day after coming from the right
  useEffect(() => {
    let from: Touch | undefined;
    let startedAt = 0;
    const handleTouchStart = (e: TouchEvent) => {
      from = e.touches.length === 1 ? e.touches[0] : undefined;
      startedAt = e.timeStamp;
      // Not along what goes sideways itself, nor under the popup of
      // something of the day's
      if (document.querySelectorAll("dialog[open]").length > 1)
        from = undefined;
      for (
        let el = e.target instanceof Element ? e.target : null;
        el && from;
        el = el.parentElement
      ) {
        if (
          el.scrollWidth > el.clientWidth &&
          /auto|scroll/.test(getComputedStyle(el).overflowX)
        ) {
          from = undefined;
        }
      }
    };
    const handleTouchEnd = (e: TouchEvent) => {
      const to = e.changedTouches[0];
      if (!from || to?.identifier !== from.identifier) return;
      const x = to.clientX - from.clientX;
      // A held todo is moved slower than this, and a scroll is more up or down
      if (
        e.timeStamp - startedAt < 300 &&
        Math.abs(x) > 60 &&
        Math.abs(x) > 2 * Math.abs(to.clientY - from.clientY)
      ) {
        showDay(x < 0 ? 1 : -1);
      }
      from = undefined;
    };
    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchend", handleTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchend", handleTouchEnd);
    };
  }, []);

  return <DiaryAgendaDay selectedDayStart={dayStart} />;
}
