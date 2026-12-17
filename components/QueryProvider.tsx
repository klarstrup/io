"use client";

import {
  MutationCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { type ReactNode, useState } from "react";

/** For what isn't GraphQL, like server actions, which Apollo has no part in */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        mutationCache: new MutationCache({
          onError: (error) => console.error("Failed:", error),
        }),
        // Otherwise they wait for a connection, without a word
        defaultOptions: { mutations: { networkMode: "always" } },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
