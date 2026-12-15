import { ApolloServer } from "@apollo/server";
import { ApolloServerPluginUsageReporting } from "@apollo/server/plugin/usageReporting";
import { startServerAndCreateNextHandler } from "@as-integrations/next";
import { NextRequest } from "next/server";
import { authUser } from "../../../auth";
import { resolvers, typeDefs } from "../../../graphql";

export const maxDuration = 60;

const server = new ApolloServer({
  resolvers,
  typeDefs,
  // The client batches some queries, see ApolloWrapper
  allowBatchedHttpRequests: true,
  // Without a key the reporting keeps the server from starting
  plugins: process.env.APOLLO_KEY
    ? [
        ApolloServerPluginUsageReporting({
          sendVariableValues: { all: true },
          // Masked by default, which only says that something failed
          sendErrors: { unmodified: true },
        }),
      ]
    : [],
});

const handler = startServerAndCreateNextHandler(server, {
  context: async () => ({ user: (await authUser()) || null }),
});

export async function GET(request: NextRequest) {
  return handler(request);
}

export async function POST(request: NextRequest) {
  return handler(request);
}
