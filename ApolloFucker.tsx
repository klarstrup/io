import { useApolloClient } from "@apollo/client/react";
import { useEffect, useRef } from "react";
import { usePageVisibility } from "./hooks";

export default function ApolloFucker() {
  const client = useApolloClient();
  // What's shown from the saved copy is as old as the last visit
  useEffect(() => {
    // @ts-expect-error - failed to monkey patch this in the types
    if (!client.cache._io_wasRestoredFromLocalStorage) return;

    // The diary's days first, as on a slow connection everything asked for at
    // once takes as long as all of it together
    const isDays = (queryName?: string) => queryName === "UserJournalEntries";
    const refetch = (isDaysTurn: boolean) =>
      client
        .refetchQueries({
          include: "active",
          onQueryUpdated: ({ queryName }) => isDays(queryName) === isDaysTurn,
        })
        .catch(() => {
          // don't care
        });

    // Only queries of components that have mounted can be asked for, which
    // none has yet. The days are as soon as theirs has, and the rest get a
    // second for all of them to.
    const startedAt = Date.now();
    let days: Promise<unknown> | undefined;
    const interval = setInterval(() => {
      const isSecondUp = Date.now() - startedAt >= 1000;
      if (
        !days &&
        (isSecondUp ||
          Array.from(client.getObservableQueries("active")).some((query) =>
            isDays(query.queryName),
          ))
      ) {
        days = refetch(true);
      }
      if (days && isSecondUp) {
        clearInterval(interval);
        void days.then(() => refetch(false));
      }
    }, 50);

    return () => clearInterval(interval);
  }, [client]);

  const isPageVisible = usePageVisibility();

  const visibilityRef = useRef(isPageVisible);
  const lastVisibilityFetchRef = useRef(
    // eslint-disable-next-line react-hooks/purity, @eslint-react/purity
    typeof window !== "undefined" ? Date.now() : 0,
  );
  useEffect(() => {
    if (!visibilityRef.current && isPageVisible) {
      const now = Date.now();
      // Don't refetch if we've done so in the last 5 minutes, to avoid refetching when the user is switching tabs quickly
      if (now - lastVisibilityFetchRef.current < 300000) return;

      lastVisibilityFetchRef.current = now;
      console.log("Page became visible, refetching active queries");
      void client.refetchQueries({ include: "active" });
    }

    visibilityRef.current = isPageVisible;
  }, [client, isPageVisible]);

  return null;
}
