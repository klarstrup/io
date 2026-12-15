import { InMemoryCache } from "@apollo/client";
import { describe, expect, test } from "bun:test";
import gql from "graphql-tag";
import {
  getJournalEntryPrincipalDate,
  getSnoozedExerciseSchedule,
} from "../app/diary/diaryUtils";
import {
  type GQGoalSet,
  SnoozeExerciseScheduleDocument,
  UnsnoozeExerciseScheduleDocument,
} from "../graphql.generated/graphql";
import { possibleTypes, typePolicies } from "../graphql.typePolicies";

// Far ahead, so that being due now doesn't come into it
const dueOn = new Date("2099-01-10T12:00Z");
const later = new Date("2099-01-20T12:00Z");
const earlier = new Date("2099-01-15T12:00Z");

const exerciseSchedule = {
  __typename: "ExerciseSchedule",
  id: "schedule-1",
  exerciseId: 2,
  enabled: true,
  frequency: {
    __typename: "Duration",
    years: null,
    months: null,
    weeks: 1,
    days: null,
    hours: null,
    minutes: null,
    seconds: null,
  },
  increment: 2.5,
  workingSets: 3,
  workingReps: 5,
  deloadFactor: 0.9,
  baseWeight: null,
  snoozedUntil: null,
} as unknown as GQGoalSet["exerciseSchedule"];

const nextSet = {
  __typename: "GoalSet",
  id: "next-set-1",
  lastWorkedOutAt: new Date("2099-01-03T12:00Z"),
  dueOn,
  exerciseId: 2,
  successful: true,
  nextWorkingSets: 3,
  nextWorkingSetInputs: [],
  exerciseSchedule,
} as unknown as GQGoalSet;

/** The set as the diary has it once it's snoozed until then */
const snoozedSet = (until: Date) =>
  ({
    ...nextSet,
    dueOn: until,
    exerciseSchedule: { ...exerciseSchedule, snoozedUntil: until },
  }) as GQGoalSet;

/** What a mutation's optimistic response does to the cache */
const writeSnooze = (cache: InMemoryCache, set: GQGoalSet, until: Date) =>
  cache.write({
    dataId: "ROOT_MUTATION",
    query: SnoozeExerciseScheduleDocument,
    variables: {
      input: { exerciseScheduleId: "schedule-1", snoozedUntil: until },
    },
    result: {
      snoozeExerciseSchedule: {
        __typename: "SnoozeExerciseSchedulePayload",
        // Deep required is a pain to type, as in the app
        exerciseSchedule: getSnoozedExerciseSchedule(
          set,
          until,
          until,
        ) as never,
      },
    },
  });

/** Where the diary puts the set, going by the cache */
const placedAt = (cache: InMemoryCache) => {
  const set = cache.readFragment<GQGoalSet>({
    id: "GoalSet:next-set-1",
    fragment: gql`
      fragment PlacedGoalSet on GoalSet {
        dueOn
        exerciseSchedule {
          id
          snoozedUntil
        }
      }
    `,
  })!;
  return getJournalEntryPrincipalDate({
    ...set,
    __typename: "GoalSet",
    dueOn: new Date(set.dueOn),
    exerciseSchedule: {
      ...set.exerciseSchedule,
      snoozedUntil:
        set.exerciseSchedule.snoozedUntil &&
        new Date(set.exerciseSchedule.snoozedUntil),
    },
  }).start;
};

describe("a snoozed goal set's optimistic response", () => {
  test("moves it later right away", () => {
    const cache = new InMemoryCache({ typePolicies, possibleTypes });
    writeSnooze(cache, nextSet, earlier);
    writeSnooze(cache, snoozedSet(earlier), later);

    expect(placedAt(cache)).toEqual(later);
  });

  test("moves it earlier right away", () => {
    const cache = new InMemoryCache({ typePolicies, possibleTypes });
    writeSnooze(cache, nextSet, later);
    writeSnooze(cache, snoozedSet(later), earlier);

    expect(placedAt(cache)).toEqual(earlier);
  });

  test("moves it back to when it's due right away when it's unsnoozed", () => {
    const cache = new InMemoryCache({ typePolicies, possibleTypes });
    writeSnooze(cache, nextSet, later);
    cache.write({
      dataId: "ROOT_MUTATION",
      query: UnsnoozeExerciseScheduleDocument,
      variables: { input: { exerciseScheduleId: "schedule-1" } },
      result: {
        unsnoozeExerciseSchedule: {
          __typename: "UnsnoozeExerciseSchedulePayload",
          exerciseSchedule: getSnoozedExerciseSchedule(
            snoozedSet(later),
            null,
            dueOn,
          ) as never,
        },
      },
    });

    expect(placedAt(cache)).toEqual(dueOn);
  });
});
