"use client";
import { Suspense, use, useMemo } from "react";
import { Modal } from "../../../components/Modal";
import { dayStartHour, stringToDate } from "../../../utils";
import { DiaryAgendaDay } from "../DiaryAgendaDay";
import { TodoDragDropContainer } from "../TodoDroppable";

interface Props {
  params: Promise<{ date: `${number}-${number}-${number}` }>;
}

/** A client component for it to open without asking the server for it */
export default function DiaryDayModal(props: Props) {
  return (
    <Modal dismissTo={`/diary`}>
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

  const dayStart = useMemo(() => {
    const dayStart = stringToDate(date);
    dayStart.setHours(dayStartHour);
    return dayStart;
  }, [date]);

  return <DiaryAgendaDay selectedDayStart={dayStart} />;
}
