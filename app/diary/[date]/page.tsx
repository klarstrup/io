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
    // In this one's place, for closing it to still go back to where the first
    // was opened from
    router.replace(
      `/diary/${dateToString(addDays(dayStart, e.key === "ArrowLeft" ? -1 : 1))}`,
    );
  });
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => onKeyDown(e);
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return <DiaryAgendaDay selectedDayStart={dayStart} />;
}
