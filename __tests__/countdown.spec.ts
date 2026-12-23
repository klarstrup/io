import { InMemoryCache } from "@apollo/client";
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DistanceToNowShort } from "../components/DistanceToNowStrict";
import {
  CountdownEventsDocument,
  GetLatestWeightEntryDocument,
  SetEventCountdownDocument,
} from "../graphql.generated/graphql";
import { possibleTypes, typePolicies } from "../graphql.typePolicies";

const bsCup = {
  __typename: "Event" as const,
  id: "bs-cup",
  summary: "BS Cup 2027",
  start: new Date("2027-04-03T07:00Z"),
  countdownEmoji: "🥋" as string | null,
};

/** A cache with the bar's query in it, as it's answered without countdowns */
const cacheWithBar = () => {
  const cache = new InMemoryCache({ typePolicies, possibleTypes });
  cache.writeQuery({
    query: GetLatestWeightEntryDocument,
    data: {
      user: {
        __typename: "User",
        id: "user-1",
        timeZone: "Europe/Copenhagen",
        weightTimeSeries: null,
        pastBusynessFraction: null,
        futureBusynessFraction: null,
        sleepDebtFractionTimeSeries: null,
        fatRatioTimeSeries: null,
        availableBalance: null,
        withingsSources: [],
        weatherSources: [],
        countdownEvents: [],
      },
    },
  });
  return cache;
};

/** What the switch's answer does to the cache */
const writeSwitch = (cache: InMemoryCache, countdownEvents: (typeof bsCup)[]) =>
  cache.write({
    dataId: "ROOT_MUTATION",
    query: SetEventCountdownDocument,
    variables: { input: { id: "bs-cup", isCountedDown: true } },
    result: {
      setEventCountdown: { __typename: "User", id: "user-1", countdownEvents },
    },
  });

const readBar = (cache: InMemoryCache) =>
  cache.readQuery({ query: GetLatestWeightEntryDocument })?.user
    ?.countdownEvents;

const readSwitch = (cache: InMemoryCache) =>
  cache.readQuery({ query: CountdownEventsDocument })?.user?.countdownEvents;

describe("the bar's countdowns", () => {
  test("tell an event's switch whether it's on, without it asking", () => {
    const cache = cacheWithBar();
    expect(readSwitch(cache)).toEqual([]);

    writeSwitch(cache, [bsCup]);
    expect(readSwitch(cache)).toEqual([bsCup]);
  });

  test("have an event once it's counted down to, without asking again", () => {
    const cache = cacheWithBar();
    writeSwitch(cache, [bsCup]);

    expect(readBar(cache)).toEqual([bsCup]);
  });

  test("have its emoji as soon as another is picked", () => {
    const cache = cacheWithBar();
    writeSwitch(cache, [bsCup]);
    writeSwitch(cache, [{ ...bsCup, countdownEmoji: "🏆" }]);

    expect(readBar(cache)).toEqual([{ ...bsCup, countdownEmoji: "🏆" }]);
    expect(readSwitch(cache)).toEqual([{ ...bsCup, countdownEmoji: "🏆" }]);
  });

  test("lose it once it isn't", () => {
    const cache = cacheWithBar();
    writeSwitch(cache, [bsCup]);
    writeSwitch(cache, []);

    expect(readBar(cache)).toEqual([]);
  });
});

describe("a chip's timer", () => {
  // The bar only looks at what's passed once a minute
  test("is at 0:00 once the time has passed, not a negative time", () => {
    const date = new Date(Date.now() - 5 * 1000);

    expect(
      renderToStaticMarkup(createElement(DistanceToNowShort, { date })),
    ).toEndWith(">0:00</time>");
  });
});
