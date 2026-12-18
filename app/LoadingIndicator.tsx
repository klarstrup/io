"use client";

import { useIsMutating } from "@tanstack/react-query";
import { useApolloNetworkStatus } from "../ApolloWrapper";

/** The page has one, and so does a popup, as the page's is dimmed behind it */
export default function LoadingIndicator({ inPopup }: { inPopup?: boolean }) {
  const networkStatus = useApolloNetworkStatus();
  const numPendingActions = useIsMutating();
  const isLoading =
    networkStatus.numPendingQueries > 0 ||
    networkStatus.numPendingMutations > 0 ||
    numPendingActions > 0;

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
          ? ""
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
    </div>
  );
}
