"use client";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import type { EventScope } from "../../graphql.generated/graphql";
import LoadingIndicator from "../LoadingIndicator";

const choices: [EventScope, dots: string, label: string, text: string][] = [
  ["ONE", "○○●○○", "Single", "Only this event. The others stay as they are."],
  [
    "FOLLOWING",
    "○○●●●",
    "Future",
    "This event and all after it. Earlier ones stay as they are.",
  ],
  ["ALL", "●●●●●", "All events", "Every event in this series."],
];

/** Asks which occurrences of a repeating event a change is for, as Teamup does */
function RepeatingEventDialog({
  question,
  canSplit,
  onAnswer,
}: {
  question: string;
  /** Whether those after it can be changed without those before */
  canSplit: boolean;
  onAnswer: (scope: EventScope | null) => void;
}) {
  const dialogRef = useRef<ComponentRef<"dialog">>(null);
  useEffect(() => dialogRef.current?.showModal(), []);

  return (
    <dialog
      ref={dialogRef}
      aria-label="Repeating event"
      onClose={() => onAnswer(null)}
      // Its backdrop counts as itself
      onClick={(e) => e.target === e.currentTarget && onAnswer(null)}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-xl bg-white text-sm backdrop:bg-black/50"
    >
      <LoadingIndicator inPopup />
      <div className="flex flex-col gap-3 p-5">
        <h3 className="text-center text-lg font-semibold">Repeating event</h3>
        <p className="text-center">{question}</p>
        <div className="divide-y divide-black/10 rounded-sm border border-black/10 bg-stone-100">
          {choices.map(([scope, dots, label, text]) =>
            scope === "FOLLOWING" && !canSplit ? null : (
              <button
                key={scope}
                type="button"
                onClick={() => onAnswer(scope)}
                className="flex w-full cursor-pointer items-center gap-4 p-3 text-left hover:bg-[#ff0]"
              >
                <span className="w-20 shrink-0 text-center font-semibold">
                  <span aria-hidden className="block text-base">
                    {dots}
                  </span>
                  {label}
                </span>
                {text}
              </button>
            ),
          )}
        </div>
        <button
          type="button"
          onClick={() => onAnswer(null)}
          className="cursor-pointer self-start px-1"
        >
          Cancel
        </button>
      </div>
    </dialog>
  );
}

/** The dialog to render, and a way to ask with it */
export function useRepeatingEventDialog({ canSplit }: { canSplit: boolean }) {
  const [question, setQuestion] = useState<{
    text: string;
    answer: (scope: EventScope | null) => void;
  } | null>(null);

  return {
    /** Null to not do it after all */
    askScope: async (text: string) => {
      const scope = await new Promise<EventScope | null>((answer) =>
        setQuestion({ text, answer }),
      );
      setQuestion(null);
      return scope;
    },
    scopeDialog: question && (
      <RepeatingEventDialog
        question={question.text}
        canSplit={canSplit}
        onAnswer={question.answer}
      />
    ),
  };
}
