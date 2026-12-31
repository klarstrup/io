import { describe, expect, test } from "bun:test";
import { parse, validate } from "graphql";
import { schema } from "../graphql";
import type { IUser } from "../models/user";
import { getUserJournalEntries } from "../models/user.server";

describe("the diary's entries of some types alone", () => {
  const user = { id: "user" } as IUser;
  const from = new Date(2026, 11, 1);
  const to = new Date(2026, 11, 31);

  test("workouts and what's planned of them go on both ways", () => {
    expect(
      getUserJournalEntries(user, from, to, ["Workout", "GoalSet"]),
    ).toMatchObject({ hasPreviousPage: true, hasNextPage: true });
  });

  test("workouts by themselves have none to come", () => {
    expect(getUserJournalEntries(user, from, to, ["Workout"])).toMatchObject({
      hasPreviousPage: true,
      hasNextPage: false,
    });
  });

  // A deploy is first opened with the page saved from before it, which asks
  // for its entries the way it did
  test("one type is still asked for as a string", () => {
    expect(
      validate(
        schema,
        parse(`
          query ($type: String) {
            user {
              journalEntries(type: $type) {
                nodes {
                  __typename
                }
              }
            }
          }
        `),
      ),
    ).toEqual([]);
  });
});
