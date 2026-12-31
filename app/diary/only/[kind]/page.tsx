"use client";
import { notFound } from "next/navigation";
import { Suspense, use } from "react";
import { DiaryAgendaDay } from "../../DiaryAgendaDay";
import { diaryFilters } from "../../DiaryFilters";
import { TodoDragDropContainer } from "../../TodoDroppable";

interface Props {
  params: Promise<{ kind: string }>;
}

/**
 * The diary with one kind of entry alone. A client component for it to open
 * without asking the server for it.
 */
export default function DiaryOnlyPage(props: Props) {
  return (
    <TodoDragDropContainer>
      <Suspense>
        <DiaryOnly {...props} />
      </Suspense>
    </TodoDragDropContainer>
  );
}

function DiaryOnly({ params }: Props) {
  const { kind } = use(params);
  const filter = diaryFilters.find(({ name }) => name.toLowerCase() === kind);
  if (!filter) notFound();

  return (
    <>
      {/* The tab's room under the bar with a mouse, where the days are one below
          the other */}
      <div className="h-3 lg:hidden pointer-coarse:hidden" />
      <DiaryAgendaDay onlyTypes={filter.types} />
      {/* And over it with a finger, with some more for the rows in view to grow
          into as they load when today is the last day, instead of pushing NOW
          under the tab, or out of view with a mouse */}
      <div className="h-12 lg:pointer-fine:hidden" />
    </>
  );
}
