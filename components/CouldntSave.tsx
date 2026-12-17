"use client";

import { ApolloLink, makeVar } from "@apollo/client";
import { useReactiveVar } from "@apollo/client/react";

const isShownVar = makeVar(false);
let timeout: ReturnType<typeof setTimeout>;

/** Says that a change which showed at once has been undone, as it wasn't saved */
export function showCouldntSave(error: unknown) {
  console.error("Failed to save:", error);
  isShownVar(true);
  clearTimeout(timeout);
  timeout = setTimeout(() => isShownVar(false), 8 * 1000);
}

/** Hides it when it's tried again */
export const hideCouldntSaveLink = new ApolloLink((operation, forward) => {
  if (operation.operationType === "mutation") isShownVar(false);
  return forward(operation);
});

export function CouldntSave() {
  if (!useReactiveVar(isShownVar)) return null;

  return (
    <div
      role="alert"
      className="border border-black/25 bg-[#edab00] px-3 py-1.5 text-center font-semibold pointer-coarse:rounded-t-2xl pointer-coarse:border-b-0 pointer-fine:rounded-b-2xl pointer-fine:border-t-0"
    >
      ⚠️ Couldn’t save it, try again
    </div>
  );
}
