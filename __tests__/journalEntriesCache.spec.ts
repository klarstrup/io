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

// A meal, a delivery and an achievement on a day
const makeOtherEntries = (day: number) => {
  const at = new Date(Date.UTC(2026, 11, day, 12)).toISOString();
  return [
    {
      __typename: "Meal" as const,
      id: `meal-12-${day}`,
      datetime: at,
      url: null,
      location: null,
      foodEntries: [],
    },
    {
      __typename: "Delivery" as const,
      id: `delivery-12-${day}`,
      timestamp: at,
      status: "DELIVERED",
      from: "Sender",
      url: null,
    },
    {
      __typename: "Achievement" as const,
      id: `achievement-12-${day}`,
      name: "Achievement",
      gameName: "Game",
      description: null,
      icon: null,
      gameIcon: null,
      unlockedAt: at,
      globalPercentage: null,
      url: null,
    },
  ];
};

type Entry =
  | ReturnType<typeof makeEvents>[number]
  | ReturnType<typeof makeOtherEntries>[number];

/** When the server has an entry, as it picks entries for a range by */
const entryTime = (entry: Entry) => {
  switch (entry.__typename) {
    case "Event":
      return new Date(entry.start);
    case "Meal":
      return new Date(entry.datetime);
    case "Delivery":
      return new Date(entry.timestamp);
    case "Achievement":
      return new Date(entry.unlockedAt);
  }
};

/** A client whose server has `entries`, the way the diary's client is set up */
const makeClient = (
  entries: Entry[],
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
                  nodes: entries.filter(
                    (e) => entryTime(e) >= start! && entryTime(e) < end!,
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
const openAndLoadEarlierDays = async (
  client: ReturnType<typeof makeClient>,
) => {
  const observable = client.watchQuery({
    query: UserJournalEntriesDocument,
    variables: openingDays,
  });
  const subscription = observable.subscribe(() => {});
  await observable.refetch();

  const { data: page } = await client.query({
    query: UserJournalEntriesDocument,
    variables: {
      after: "2026-12-4",
      before: "2026-12-8",
      includeSpanning: false,
    },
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

const cachedEntryIds = (client: ReturnType<typeof makeClient>) =>
  client.cache
    .readQuery({ query: UserJournalEntriesDocument, variables: openingDays })
    ?.user?.journalEntries.nodes.flatMap((node) =>
      "id" in node ? [node.id] : [],
    )
    .sort();

describe("journalEntries cache", () => {
  it("keeps the days loaded while scrolling when a scrape refetches the diary", async () => {
    const client = makeClient(makeEvents());
    const subscription = await openAndLoadEarlierDays(client);

    await client.refetchObservableQueries();

    expect(cachedEntryIds(client)).toEqual(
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

    expect(cachedEntryIds(client)).toEqual(
      [4, 5, 6, 7, 8, 10].map((day) => `event-12-${day}`).sort(),
    );
    subscription.unsubscribe();
  });

  it("drops meals, deliveries and achievements that are gone from the refetched days", async () => {
    const entries: Entry[] = [
      ...makeEvents(),
      ...makeOtherEntries(5),
      ...makeOtherEntries(9),
    ];
    const client = makeClient(entries);
    const subscription = await openAndLoadEarlierDays(client);

    // Still there on a refetch while the server has them
    const refetchedDayEntries = makeOtherEntries(9).map((e) => e.id);
    const cachedRefetchedDayEntries = () =>
      cachedEntryIds(client)?.filter((id) => refetchedDayEntries.includes(id));
    expect(cachedRefetchedDayEntries()).toEqual(refetchedDayEntries.sort());
    await client.refetchObservableQueries();
    expect(cachedRefetchedDayEntries()).toEqual(refetchedDayEntries.sort());

    entries.splice(0, entries.length, ...makeEvents(), ...makeOtherEntries(5));
    await client.refetchObservableQueries();

    expect(cachedEntryIds(client)).toEqual(
      [
        ...[4, 5, 6, 7, 8, 9, 10].map((day) => `event-12-${day}`),
        ...makeOtherEntries(5).map((e) => e.id),
      ].sort(),
    );
    subscription.unsubscribe();
  });

  it("loses the days loaded while scrolling without the merging refetch", async () => {
    const client = makeClient(makeEvents(), {});
    const subscription = await openAndLoadEarlierDays(client);

    await client.refetchObservableQueries();

    expect(cachedEntryIds(client)).toEqual(
      [8, 9, 10].map((day) => `event-12-${day}`).sort(),
    );
    subscription.unsubscribe();
  });

  it("reads dates although workouts saved by an earlier version lack PRs", async () => {
    const client = makeClient(makeOtherEntries(9));
    client.cache.restore({
      ROOT_QUERY: { __typename: "Query", user: { __ref: "User:user" } },
      "User:user": {
        __typename: "User",
        id: "user",
        "journalEntries:{}": {
          __typename: "JournalEntriesConnection",
          pageInfo: {
            __typename: "PageInfo",
            hasNextPage: true,
            hasPreviousPage: true,
            startCursor: "2026-12-1",
            endCursor: "2026-12-2",
          },
          nodes: [{ __ref: "Workout:workout" }],
        },
      },
      "Workout:workout": {
        __typename: "Workout",
        id: "workout",
        createdAt: "2026-12-01T12:00:00.000Z",
        updatedAt: "2026-12-01T12:00:00.000Z",
        workedOutAt: "2026-12-01T12:00:00.000Z",
        materializedAt: null,
        locationId: null,
        source: "self",
        exercises: [{ __ref: "WorkoutExercise:exercise" }],
      },
      "WorkoutExercise:exercise": {
        __typename: "WorkoutExercise",
        id: "exercise",
        exerciseId: 2,
        displayName: null,
        comment: null,
        exerciseInfo: {
          __typename: "ExerciseInfo",
          id: 2,
          aliases: [],
          name: "Squat",
          isHidden: false,
          inputs: [],
          instructions: [],
          tags: [],
        },
        sets: [],
      },
    });

    const { data } = await client.query({
      query: UserJournalEntriesDocument,
      variables: openingDays,
      fetchPolicy: "network-only",
    });

    const nodes = data?.user?.journalEntries.nodes;
    expect(nodes?.map((node) => node.__typename)).toContain("Workout");
    expect(
      nodes?.find((node) => node.__typename === "Meal")?.datetime,
    ).toBeInstanceOf(Date);
  });
});
