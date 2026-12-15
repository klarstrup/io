import {
  ApolloClient,
  InMemoryCache,
  registerApolloClient,
} from "@apollo/client-integration-nextjs";
import { SchemaLink } from "@apollo/client/link/schema";
import { schema } from "./graphql";
import { possibleTypes, typePolicies } from "./graphql.typePolicies";

const makeApolloClient = () =>
  new ApolloClient({
    cache: new InMemoryCache({ typePolicies, possibleTypes }),
    link: new SchemaLink({ schema }),
    clientAwareness: {
      name:
        "io-server" + (process.env.NODE_ENV === "development" ? "-dev" : ""),
      // commit
      version: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA,
    },
  });

/** user shit won't work in RSC because i didnt figure out context auth in this scenario */
export const { getClient, query, PreloadQuery } =
  registerApolloClient(makeApolloClient);
