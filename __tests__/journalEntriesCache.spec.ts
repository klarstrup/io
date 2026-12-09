import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import { describe, expect, it } from "bun:test";
import { Observable } from "rxjs";
import { UserJournalEntriesDocument } from "../graphql.generated/graphql";
import {
  defaultOptions,
  possibleTypes,
  typePolicies,
} from "../graphql.typePolicies";

// One event at noon on each day of December
const makeEvents = () =>
  Array.from({ length: 14 }, (_, i) => {
    const start = new Date(Date.UTC(2026, 11, i + 1, 12));
    return {
      __typename: "Event" as const,
      id: `event-12-${i + 1}`,
      created: start.toISOString(),
      summary: `Event on 12-${i + 1}`,
      start: start.toISOString(),
      end: new Date(start.getTime() + 60 * 60 * 1000).toISOString(),
      datetype: "date-time",
      location: null,
      url: null,
      transparency: null,
    };
  });

/** A client whose server has `events`, the way the diary's client is set up */
const makeClient = (
  events: ReturnType<typeof makeEvents>,
  options: { defaultOptions?: typeof defaultOptions } = { defaultOptions },
) =>
  new ApolloClient({
    cache: new InMemoryCache({ typePolicies, possibleTypes }),
    ...options,
    link: new ApolloLink(
      ({ variables }) =>
        new Observable((observer) => {
          const { after, before } = variables as {
            after: string;
            before: string;
          };
          const [start, end] = [after, before].map((d) => new Date(d));
          observer.next({
            data: {
              user: {
                __typename: "User",
                id: "user",
                journalEntries: {
                  __typename: "JournalEntriesConnection",
                  pageInfo: {
                    __typename: "PageInfo",
                    hasNextPage: true,
                    hasPreviousPage: true,
                    startCursor: after,
                    endCursor: before,
                  },
                  nodes: events.filter(
                    (e) => new Date(e.start) >= start! && new Date(e.start) < end!,
                  ),
                },
              },
            },
          });
          observer.complete();
        }),
    ),
  });

const openingDays = { after: "2026-12-8", before: "2026-12-11" };

/** Opens the diary's days, then loads the 4 days before them like scrolling up does */
const openAndLoadEarlierDays = async (client: ReturnType<typeof makeClient>) => {
  const observable = client.watchQuery({
    query: UserJournalEntriesDocument,
    variables: openingDays,
  });
  const subscription = observable.subscribe(() => {});
  await observable.refetch();

  const { data: page } = await client.query({
    query: UserJournalEntriesDocument,
    variables: { after: "2026-12-4", before: "2026-12-8", includeSpanning: false },
    fetchPolicy: "no-cache",
  });
  client.cache.updateQuery(
    { query: UserJournalEntriesDocument, variables: openingDays },
    (previous) =>
      previous?.user && page?.user
        ? {
            user: {
              ...previous.user,
              journalEntries: {
                ...previous.user.journalEntries,
                pageInfo: {
                  ...previous.user.journalEntries.pageInfo,
                  startCursor: page.user.journalEntries.pageInfo.startCursor,
                },
                nodes: [
                  ...page.user.journalEntries.nodes,
                  ...previous.user.journalEntries.nodes,
                ],
              },
            },
          }
        : previous,
  );
  return subscription;
};

const cachedEventIds = (client: ReturnType<typeof makeClient>) =>
  client.cache
    .readQuery({ query: UserJournalEntriesDocument, variables: openingDays })
    ?.user?.journalEntries.nodes.map((node) => "id" in node && node.id)
    .sort();

describe("journalEntries cache", () => {
  it("keeps the days loaded while scrolling when a scrape refetches the diary", async () => {
    const client = makeClient(makeEvents());
    const subscription = await openAndLoadEarlierDays(client);

    await client.refetchObservableQueries();

    expect(cachedEventIds(client)).toEqual(
      [4, 5, 6, 7, 8, 9, 10].map((day) => `event-12-${day}`).sort(),
    );
    subscription.unsubscribe();
  });

  it("drops an entry that's gone from the refetched days", async () => {
    const events = makeEvents();
    const client = makeClient(events);
    const subscription = await openAndLoadEarlierDays(client);

    events.splice(
      events.findIndex((e) => e.id === "event-12-9"),
      1,
    );
    await client.refetchObservableQueries();

    expect(cachedEventIds(client)).toEqual(
      [4, 5, 6, 7, 8, 10].map((day) => `event-12-${day}`).sort(),
    );
    subscription.unsubscribe();
  });

  it("loses the days loaded while scrolling without the merging refetch", async () => {
    const client = makeClient(makeEvents(), {});
    const subscription = await openAndLoadEarlierDays(client);

    await client.refetchObservableQueries();

    expect(cachedEventIds(client)).toEqual(
      [8, 9, 10].map((day) => `event-12-${day}`).sort(),
    );
    subscription.unsubscribe();
  });
});
