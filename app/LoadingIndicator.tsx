"use client";

import { useApolloClient, useReactiveVar } from "@apollo/client/react";
import { useIsMutating } from "@tanstack/react-query";
import { failedQueriesVar, useApolloNetworkStatus } from "../ApolloWrapper";
import { REFRESH_DIARY_EVENT } from "./diary/diaryUtils";

/** The page has one, and so does a popup, as the page's is dimmed behind it */
export default function LoadingIndicator({ inPopup }: { inPopup?: boolean }) {
  const networkStatus = useApolloNetworkStatus();
  const numPendingActions = useIsMutating();
  const isLoading =
    networkStatus.numPendingQueries > 0 ||
    networkStatus.numPendingMutations > 0 ||
    numPendingActions > 0;
  // What's on screen can be old then, until they're answered
  const hasFailed = useReactiveVar(failedQueriesVar).size > 0;
  const client = useApolloClient();

  // Don't return early because I want the div to be animating continuously,
  // so it doesn't jump back to 0 rotation when the network status changes.
  // Instead, conditionally render the hourglass inside the div. The animation
  // is paused while nothing loads, as running it costs a style recalculation
  // every frame, and resumes from where it was.

  return (
    <div
      data-loading-indicator
      className={
        "pointer-events-none fixed top-4 right-4 z-200 flex items-center justify-center p-4" +
        (inPopup
          ? // A question asked on top of a popup has its own
            " [dialog:has(dialog[open]_[data-loading-indicator])_>_&]:invisible"
          : " [body:has(dialog[open]_[data-loading-indicator])_&]:invisible")
      }
    >
      <span
        className={
          "animate-spin text-4xl" +
          (isLoading ? "" : " [animation-play-state:paused]")
        }
      >
        {isLoading ? "⏳" : null}
      </span>
      {hasFailed && !isLoading ? (
        // Run out and still, with a shake as it gives up
        <button
          type="button"
          title="Couldn’t refresh, try again"
          onClick={(e) => {
            // A popup closes when what's around it is clicked
            e.stopPropagation();
            void client.refetchQueries({ include: "active" });
            // The diary loads the days scrolled to by itself
            window.dispatchEvent(
              new CustomEvent(REFRESH_DIARY_EVENT, { detail: "all" }),
            );
          }}
          className="pointer-events-auto animate-[gave-up_0.5s] cursor-pointer text-4xl"
        >
          ⌛
        </button>
      ) : null}
    </div>
  );
}
