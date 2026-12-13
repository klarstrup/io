"use client";
import { useApolloClient } from "@apollo/client/react";
import { useRouter } from "next/navigation";
import { noop } from "../../actions";
import { useChannel } from "../../hooks/useChannel";
import useInterval from "../../hooks/useInterval";
import { MINUTE_IN_SECONDS } from "../../utils";

export function DiaryPoller({
  userId,
  onDataChanged,
}: {
  userId: string;
  /** To refresh what refetching the queries on the page doesn't */
  onDataChanged?: () => void;
}) {
  const client = useApolloClient();
  const router = useRouter();

  const refresh = () => {
    router.refresh();
    void client.refetchObservableQueries();
    // Second, so a query for the same days joins the refetch's request
    onDataChanged?.();
  };
  useChannel(
    `GraphQL:${userId}`,
    (message) => {
      if (message.name !== "dataChanged") return;

      console.info("Refreshing diary because data changed", message.data);
      refresh();
    },
    () => {
      console.info("Refreshing diary because updates may have been missed");
      refresh();
    },
  );

  useInterval(
    async () => {
      await fetch("/api/cron"); // Throwaway request to trigger a random scraper
      void noop();
    },
    MINUTE_IN_SECONDS * 1000 * 5,
  );

  return null;
}
