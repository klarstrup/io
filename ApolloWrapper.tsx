"use client";

import { ApolloLink, HttpLink } from "@apollo/client";
import { BatchHttpLink } from "@apollo/client/link/batch-http";
import {
  ApolloClient,
  ApolloNextAppProvider,
  InMemoryCache,
} from "@apollo/client-integration-nextjs";
import { SchemaLink } from "@apollo/client/link/schema";
import { type PropsWithChildren } from "react";
import { createNetworkStatusNotifier } from "react-apollo-network-status";
import ApolloFucker from "./ApolloFucker";
import { hideCouldntSaveLink } from "./components/CouldntSave";
import { QueryProvider } from "./components/QueryProvider";
import { UserJournalEntriesDocument } from "./graphql.generated/graphql";
import {
  defaultOptions,
  possibleTypes,
  typePolicies,
} from "./graphql.typePolicies";
import { createInOrderLink } from "./inOrderLink";
import {
  LocalStorageWrapper,
  persistCacheSync,
} from "./vendor/apollo-cache-persist";
import { GraphQLSchema } from "graphql";

export const { link, useApolloNetworkStatus } = createNetworkStatusNotifier();

const graphqlUri = "/api/graphql";

/**
 * Changes with the journal's query, to not restore a cache from before it did.
 * New entries merge with the cached ones, and if those lack a field that the
 * query now has, Apollo returns the response as is, with dates as strings.
 */
const persistKey = `apollo-cache-persist-${Array.from(
  JSON.stringify(UserJournalEntriesDocument),
).reduce((hash, char) => (Math.imul(hash, 31) + char.charCodeAt(0)) | 0, 0)}`;

// you need to create a component to wrap your app in
export function ApolloWrapper({ children }: PropsWithChildren) {
  const makeApolloClient = () => {
    const cache = new InMemoryCache({ typePolicies, possibleTypes });

    if (typeof window !== "undefined") {
      // Others are from when the journal's query was different, see persistKey
      for (const key of Object.keys(window.localStorage)) {
        if (key.startsWith("apollo-cache-persist") && key !== persistKey) {
          window.localStorage.removeItem(key);
        }
      }
      // await before instantiating ApolloClient, else queries might run before the cache is persisted
      persistCacheSync({
        cache,
        key: persistKey,
        storage: new LocalStorageWrapper(window.localStorage),
      });

      if (Object.keys(cache.extract()).length > 0) {
        cache._io_wasRestoredFromLocalStorage = true;
      }
    }

    const client = new ApolloClient({
      devtools: { enabled: true },
      cache,
      defaultOptions,
      link:
        typeof window === "undefined"
          ? new SchemaLink({
              // eslint-disable-next-line @typescript-eslint/no-require-imports
              schema: (require("./graphql.ts") as { schema: GraphQLSchema })
                .schema,
            })
          : ApolloLink.from([
              hideCouldntSaveLink,
              createInOrderLink(),
              link,
              ApolloLink.split(
                // Every weather badge has its own query, so send the ones
                // that start together as one request
                (operation) => operation.operationName === "DiaryWeather",
                new BatchHttpLink({ uri: graphqlUri, batchInterval: 20 }),
                new HttpLink({ uri: graphqlUri }),
              ),
            ]),
      clientAwareness: {
        name:
          (typeof window === "undefined" ? "io-server" : "io-client") +
          (process.env.NODE_ENV === "development" ? "-dev" : ""),
        // commit
        version: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA,
      },
    });

    return client;
  };

  return (
    <ApolloNextAppProvider makeClient={makeApolloClient}>
      <QueryProvider>{children}</QueryProvider>
      <ApolloFucker />
    </ApolloNextAppProvider>
  );
}
