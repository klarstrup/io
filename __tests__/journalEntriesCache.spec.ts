import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import { afterEach, describe, expect, it, setSystemTime } from "bun:test";
import { Observable } from "rxjs";
import {
  GetWorkoutDocument,
  JournalEntryDocument,
  UserJournalEntriesDocument,
  UserLocationsDocumentDocument,
} from "../graphql.generated/graphql";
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
      description: null,
      dataSourceIds: [],
      seriesId: null,
      guests: [],
      isOrganizer: false,
      version: null,
      response: null,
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

const makeSleep = (day: number) => ({
  __typename: "Sleep" as const,
  id: `sleep-12-${day}`,
  startedAt: new Date(Date.UTC(2026, 11, day, 22)).toISOString(),
  endedAt: new Date(Date.UTC(2026, 11, day + 1, 6)).toISOString(),
  totalSleepTime: 27000,
  deviceId: null,
  idealStartedAt: null,
  idealEndedAt: null,
  locationId: null,
  address: null,
  plan: null,
});

const makeWorkout = (day: number) => {
  const at = new Date(Date.UTC(2026, 11, day, 12)).toISOString();
  return {
    __typename: "Workout" as const,
    id: `workout-12-${day}`,
    createdAt: at,
    updatedAt: at,
    workedOutAt: at,
    materializedAt: null,
    locationId: null,
    location: null,
    source: "self",
    exercises: [],
  };
};

const makeGoalSet = (id: string, dueOn: Date) => ({
  __typename: "GoalSet" as const,
  id,
  lastWorkedOutAt: null,
  dueOn: dueOn.toISOString(),
  exerciseId: 2010,
  successful: null,
  nextWorkingSets: null,
  nextWorkingSetInputs: null,
  effortChange: null,
  locationId: null,
  usualLocationId: null,
  exerciseSchedule: {
    __typename: "ExerciseSchedule" as const,
    id: `schedule-${id}`,
    exerciseId: 2010,
    exerciseInfo: {
      __typename: "ExerciseInfo" as const,
      id: 2010,
      aliases: [],
      name: "Knuckle Plank",
      isHidden: false,
      inputs: [],
      tags: [],
    },
    enabled: true,
    frequency: {
      __typename: "Duration" as const,
      years: null,
      months: null,
      weeks: null,
      days: 3.5,
      hours: null,
      minutes: null,
      seconds: null,
    },
    increment: null,
    workingSets: null,
    workingReps: null,
    deloadFactor: null,
    baseWeight: null,
    snoozedUntil: null,
    locationId: null,
  },
});

type Entry =
  | ReturnType<typeof makeGoalSet>
  | ReturnType<typeof makeEvents>[number]
  | ReturnType<typeof makeOtherEntries>[number]
  | ReturnType<typeof makeSleep>
  | ReturnType<typeof makeWorkout>;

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
    case "Sleep":
      return new Date(entry.startedAt);
    case "Workout":
      return new Date(entry.workedOutAt);
    case "GoalSet":
      return new Date(entry.dueOn);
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

/** Loads 4 days before the opening ones, like scrolling up in the diary does */
const loadEarlierDays = async (client: ReturnType<typeof makeClient>) => {
  const pageQuery = {
    query: UserJournalEntriesDocument,
    variables: {
      after: "2026-12-4",
      before: "2026-12-8",
      includeSpanning: false,
    },
  };
  const { data: page } = await client.query({
    ...pageQuery,
    fetchPolicy: "no-cache",
  });
  client.cache.writeQuery({ ...pageQuery, data: page! });
};

const openAndLoadEarlierDays = async (
  client: ReturnType<typeof makeClient>,
) => {
  const observable = client.watchQuery({
    query: UserJournalEntriesDocument,
    variables: openingDays,
  });
  const subscription = observable.subscribe(() => {});
  await observable.refetch();
  await loadEarlierDays(client);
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
  afterEach(() => {
    setSystemTime();
  });

  it("has all of an entry that the diary has for its popup", async () => {
    const client = makeClient([
      ...makeEvents(),
      ...makeOtherEntries(9),
      makeSleep(9),
    ]);
    await client.query({
      query: UserJournalEntriesDocument,
      variables: openingDays,
    });
    client.writeQuery({
      query: UserLocationsDocumentDocument,
      data: {
        user: {
          __typename: "User",
          id: "user",
          timeZone: "Europe/Copenhagen",
          canEditCalendars: true,
          locations: [],
        },
      },
    });
    const toQuery = (id: string, type = "Event") => ({
      query: JournalEntryDocument,
      variables: { type, id },
    });
    const getUser = (id: string, type?: string) =>
      client.readQuery(toQuery(id, type))?.user;

    const user = getUser("event-12-9");
    expect(user?.journalEntry).toMatchObject({ summary: "Event on 12-9" });
    expect(getUser("sleep-12-9", "Sleep")?.journalEntry).toMatchObject({
      totalSleepTime: 27000,
    });
    expect(
      getUser("achievement-12-9", "Achievement")?.journalEntry,
    ).toMatchObject({ gameName: "Game" });
    expect(getUser("event-12-30")).toBeUndefined();
    expect(getUser("1797458400000", "NewEvent")?.journalEntry).toBeNull();

    // That it's gone goes before what the diary still has of it
    client.writeQuery({
      ...toQuery("event-12-9"),
      data: { user: { ...user!, journalEntry: null } },
    });
    expect(getUser("event-12-9")?.journalEntry).toBeNull();
  });

  it("has all of a workout that the diary has for its form", async () => {
    const client = makeClient([makeWorkout(9)]);
    await client.query({
      query: UserJournalEntriesDocument,
      variables: openingDays,
    });
    const getWorkout = (id: string) =>
      client.readQuery({ query: GetWorkoutDocument, variables: { id } })?.user
        ?.workout;

    expect(getWorkout("workout-12-9")).toMatchObject({ source: "self" });
    expect(getWorkout("workout-12-30")).toBeUndefined();
  });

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

  it("drops entries that are gone from the days loaded while scrolling", async () => {
    const entries: Entry[] = [
      ...makeEvents(),
      ...[4, 7].flatMap(makeOtherEntries),
    ];
    const client = makeClient(entries);
    const subscription = await openAndLoadEarlierDays(client);
    expect(cachedEntryIds(client)).toHaveLength(7 + 6);

    // Its first and last days included, but not the ones after it
    entries.splice(0, entries.length);
    await loadEarlierDays(client);

    expect(cachedEntryIds(client)).toEqual(
      [8, 9, 10].map((day) => `event-12-${day}`).sort(),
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

  it("drops a goal set once it's been done", async () => {
    const entries: Entry[] = [
      makeGoalSet("next-done", new Date("2026-12-09T09:00:00Z")),
      makeGoalSet("next-remaining", new Date("2026-12-09T09:00:00Z")),
    ];
    const client = makeClient(entries);
    setSystemTime(new Date("2026-12-09T09:00:00Z"));
    const subscription = client
      .watchQuery({
        query: UserJournalEntriesDocument,
        variables: openingDays,
      })
      .subscribe(() => {});
    await client.refetchObservableQueries();
    expect(cachedEntryIds(client)).toEqual(["next-done", "next-remaining"]);

    // Loading days in the past doesn't return goal sets, but they're still due
    await client.query({
      query: UserJournalEntriesDocument,
      variables: { after: "2026-12-1", before: "2026-12-8" },
      fetchPolicy: "network-only",
    });
    expect(cachedEntryIds(client)).toEqual(["next-done", "next-remaining"]);

    // The done one is next due after the refetched days
    setSystemTime(new Date("2026-12-10T09:00:00Z"));
    entries.splice(
      0,
      entries.length,
      makeGoalSet("next-done", new Date("2026-12-13T21:00:00Z")),
      makeGoalSet("next-remaining", new Date("2026-12-10T09:00:00Z")),
    );
    await client.refetchObservableQueries();

    expect(cachedEntryIds(client)).toEqual(["next-remaining"]);
    subscription.unsubscribe();
  });

  it("drops a goal set from before the refetched days", async () => {
    const entries: Entry[] = [
      makeGoalSet("next-done", new Date("2026-12-05T09:00:00Z")),
    ];
    const client = makeClient(entries);
    await client.query({
      query: UserJournalEntriesDocument,
      variables: { after: "2026-12-4", before: "2026-12-7" },
    });
    expect(cachedEntryIds(client)).toEqual(["next-done"]);

    setSystemTime(new Date("2026-12-09T09:00:00Z"));
    entries.splice(0, entries.length);
    await client.query({
      query: UserJournalEntriesDocument,
      variables: openingDays,
      fetchPolicy: "network-only",
    });

    expect(cachedEntryIds(client)).toEqual([]);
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
});
