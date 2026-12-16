import { Suspense } from "react";
import { Modal } from "../../../components/Modal";
import { dayStartHour } from "../../../utils";
import { DiaryAgendaDay } from "../DiaryAgendaDay";
import { TodoDragDropContainer } from "../TodoDroppable";

interface Props {
  params: Promise<{ date: `${number}-${number}-${number}` }>;
}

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

async function DiaryDay({ params }: Props) {
  const { date } = await params;

  const dayStart = new Date(date);
  dayStart.setHours(dayStartHour);

  return <DiaryAgendaDay selectedDayStart={dayStart} />;
}
