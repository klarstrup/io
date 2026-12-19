"use client";

import { ApolloLink, HttpLink, makeVar, Observable } from "@apollo/client";
import { BatchHttpLink } from "@apollo/client/link/batch-http";
import { PersistedQueryLink } from "@apollo/client/link/persisted-queries";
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

/** The queries whose latest answer was no data at all, by name */
export const failedQueriesVar = makeVar<ReadonlySet<string>>(new Set());
const failedQueriesLink = new ApolloLink((operation, forward) => {
  const { operationName, operationType } = operation;
  if (operationType !== "query" || !operationName) return forward(operation);

  const setFailed = (isFailed: boolean) => {
    const names = new Set(failedQueriesVar());
    if (names.has(operationName) === isFailed) return;
    if (isFailed) names.add(operationName);
    else names.delete(operationName);
    failedQueriesVar(names);
  };
  return new Observable((observer) =>
    forward(operation).subscribe({
      next: (result) => {
        setFailed(!result.data);
        observer.next(result);
      },
      error: (error) => {
        setFailed(true);
        observer.error(error);
      },
      complete: () => observer.complete(),
    }),
  );
});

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

    const httpLink = ApolloLink.split(
      // Every weather badge has its own query, so send the ones
      // that start together as one request
      (operation) => operation.operationName === "DiaryWeather",
      new BatchHttpLink({ uri: graphqlUri, batchInterval: 20 }),
      new HttpLink({ uri: graphqlUri }),
    );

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
              failedQueriesLink,
              // A query goes as a short id of its text, which is most of what's
              // sent, and slow to send on a bad connection. The server keeps
              // the texts it has seen, and asks for one it hasn't, like after
              // a deploy. Changes go as they are, to not be sent twice then.
              // Only secure pages can make the ids.
              ApolloLink.split(
                (operation) =>
                  operation.operationType === "query" &&
                  Boolean(globalThis.crypto?.subtle),
                new PersistedQueryLink({
                  sha256: async (text) =>
                    Array.from(
                      new Uint8Array(
                        await crypto.subtle.digest(
                          "SHA-256",
                          new TextEncoder().encode(text),
                        ),
                      ),
                      (byte) => byte.toString(16).padStart(2, "0"),
                    ).join(""),
                }).concat(httpLink),
                httpLink,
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
