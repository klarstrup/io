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
import {
  defaultOptions,
  possibleTypes,
  typePolicies,
} from "./graphql.typePolicies";
import {
  LocalStorageWrapper,
  persistCacheSync,
} from "./vendor/apollo-cache-persist";
import { GraphQLSchema } from "graphql";

export const { link, useApolloNetworkStatus } = createNetworkStatusNotifier();

const graphqlUri = "/api/graphql";

// you need to create a component to wrap your app in
export function ApolloWrapper({ children }: PropsWithChildren) {
  const makeApolloClient = () => {
    const cache = new InMemoryCache({ typePolicies, possibleTypes });

    if (typeof window !== "undefined") {
      // Had data sources' tokens in it
      window.localStorage.removeItem("apollo-cache-persist");
      // await before instantiating ApolloClient, else queries might run before the cache is persisted
      persistCacheSync({
        cache,
        key: "apollo-cache-persist-2",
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
          : link.concat(
              ApolloLink.split(
                // Every weather badge has its own query, so send the ones
                // that start together as one request
                (operation) => operation.operationName === "DiaryWeather",
                new BatchHttpLink({ uri: graphqlUri, batchInterval: 20 }),
                new HttpLink({ uri: graphqlUri }),
              ),
            ),
      clientAwareness: {
        name:
          (typeof window === "undefined" ? "io-server" : "io-client") +
          (process.env.NODE_ENV === "development" ? "-dev" : ""),
        // commit
        version: process.env.NEXT_PUBLIC_COMMIT_SHA,
      },
    });

    return client;
  };

  return (
    <ApolloNextAppProvider makeClient={makeApolloClient}>
      {children}
      <ApolloFucker />
    </ApolloNextAppProvider>
  );
}
