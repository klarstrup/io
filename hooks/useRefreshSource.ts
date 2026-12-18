import { useApolloClient } from "@apollo/client/react";
import { useMutation, useMutationState } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { REFRESH_DIARY_EVENT } from "../app/diary/diaryUtils";
import { useSession } from "../lib/auth-client";

type Source = { id: string; source: string };

const mutationKey = ["refreshSource"];

/** Fetches data sources anew, and then everything that's made from them */
export function useRefreshSource() {
  const client = useApolloClient();
  const router = useRouter();
  const { refetch: refetchSession } = useSession();

  const { mutate, isError, variables } = useMutation({
    mutationKey,
    mutationFn: async ({ id, source }: Source) => {
      const response = await fetch(
        `/api/${source}_scrape?userDataSourceId=${id}&force=true`,
      );
      if (!response.ok) throw new Error(`Got a ${response.status}`);
      // It streams until the scrape is done, while fetch resolves as soon as
      // it starts
      await response.text();
    },
    onSettled: () => {
      router.refresh();
      const refetches = [
        client.refetchQueries({ include: "all" }),
        // Has the sources' statuses, which refreshing the page doesn't fetch
        refetchSession(),
      ];
      // The diary's query is only of the days around today, and the entry it
      // was refreshed from can be closed by now, on any of the days scrolled to
      window.dispatchEvent(
        new CustomEvent(REFRESH_DIARY_EVENT, { detail: "all" }),
      );
      return Promise.allSettled(refetches);
    },
  });

  return {
    refreshSource: mutate,
    /** Wherever they were refreshed from */
    refreshingIds: useMutationState({
      filters: { mutationKey, status: "pending" },
      select: ({ state }) => (state.variables as Source).id,
    }),
    failedId: isError ? variables.id : undefined,
  };
}
