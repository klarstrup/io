import type {
  ApolloClient,
  FieldFunctionOptions,
  FieldPolicy,
  Reference,
  StoreObject,
  TypePolicies,
} from "@apollo/client";
import { addHours, isDate, max, min } from "date-fns";
import { dateFields } from "./graphql.generated/dateFields";
import type { GQJournalEntriesConnection } from "./graphql.generated/graphql";
import { dateToString, dayStartHour, stringToDate, uniqueBy } from "./utils";
import { journalEntryTypes } from "./app/diary/diaryUtils";

/**
 * Members of the schema's union and interface, so the cache can match
 * `... on Delivery` and the like against them; without it Apollo warns for
 * every fragment that doesn't match an entry's type
 */
export const possibleTypes = {
  JournalEntryUnion: journalEntryTypes,
  JournalEntry: journalEntryTypes,
};

/**
 * A refetch merges into the cache like any other response instead of replacing
 * what's there, so the journalEntries merge below keeps the days loaded while
 * scrolling rather than leaving only the few the query itself asks for
 */
export const defaultOptions = {
  watchQuery: { refetchWritePolicy: "merge" },
} satisfies ApolloClient.DefaultOptions;

const readDate = (d: unknown) =>
  typeof d === "string" || typeof d === "number"
    ? new Date(d)
    : isDate(d)
      ? d
      : null;

type ReadField = FieldFunctionOptions["readField"];

/**
 * When an entry is in the diary, for the types a refetch of a range certainly
 * returns again if they're entirely within it and still exist. Null for other
 * types, whose selection depends on more than that.
 */
const getRefetchableEntryInterval = (node: object, readField: ReadField) => {
  const readTime = (fieldName: string) =>
    readDate(readField(fieldName, node as never));
  let start: Date | null = null;
  let end: Date | null = null;
  switch (readField("__typename", node as never)) {
    case "Event":
      start = readTime("start");
      end = readTime("end");
      break;
    case "Sleep":
      start = readTime("startedAt");
      end = readTime("endedAt");
      break;
    case "Workout":
      start = end = readTime("workedOutAt");
      break;
    case "Todo":
      start = end = readTime("completed") ?? readTime("due");
      break;
    case "Meal":
      start = end = readTime("datetime");
      break;
    case "Delivery":
      start = end = readTime("timestamp");
      break;
    case "Achievement":
      start = end = readTime("unlockedAt");
      break;
    case "GoalSet":
    case "GoalTodo": {
      // An overdue one is due now, the server never has it due earlier
      const dueOn = readTime("dueOn");
      start = end = dueOn && max([dueOn, new Date()]);
      break;
    }
  }
  return start && end ? { start, end } : null;
};

const stringToUTCDate = (date: string) => {
  const local = stringToDate(date);
  return new Date(
    Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()),
  );
};

/**
 * The part of a fetched range whose entries the response certainly has all of.
 * The server's range goes from midnight on `after` until the diary's day starts
 * on `before`, in its time zone: UTC in production, the browser's in development.
 */
const getCertainlyFetchedInterval = (args: Record<string, unknown> | null) =>
  typeof args?.after === "string" && typeof args.before === "string"
    ? {
        start: max([stringToDate(args.after), stringToUTCDate(args.after)]),
        end: addHours(
          min([stringToDate(args.before), stringToUTCDate(args.before)]),
          dayStartHour,
        ),
      }
    : null;

/**
 * A field that keeps one answer, to what was last asked, to not save an answer
 * to everything that ever is. It has none to anything else, which it says back
 * what it's to.
 */
const latestOnly = (argName: string): FieldPolicy<StoreObject> => ({
  keyArgs: false,
  merge: false,
  read: (existing, { args, readField }) =>
    existing && readField(argName, existing) === args?.[argName]
      ? existing
      : undefined,
});

/** The schema's date fields get theirs below */
export const typePolicies: TypePolicies = {
  Todo: {
    fields: {
      // Todos made or changed on another screen arrive without it, and without
      // a location if they don't have one
      todoScheduleId: { read: (id: string | null = null) => id },
      locationId: { read: (id: string | null = null) => id },
    },
  },
  UserDataSource: {
    fields: {
      config: {
        read: (v: unknown) =>
          typeof v === "string" ? (JSON.parse(v) as unknown) : null,
      },
    },
  },
  User: {
    fields: {
      // For the diary's entries to open from what it has of them already
      journalEntry: {
        read: (
          existing: Reference | null | undefined,
          { args, toReference },
        ) => {
          if (existing !== undefined) return existing;
          // One that's still to be made
          if (args?.type === "NewEvent") return null;
          return toReference({
            __typename: args?.type as string,
            id: args?.id as string,
          });
        },
      },
      // And its workouts
      workout: {
        read: (
          existing: Reference | null | undefined,
          { args, toReference },
        ) =>
          existing === undefined
            ? toReference({ __typename: "Workout", id: args?.id as string })
            : existing,
      },
      onThisDay: latestOnly("date"),
      search: latestOnly("text"),
      journalEntries: {
        keyArgs: ["on", "type", "types"],
        merge(
          existing: GQJournalEntriesConnection | undefined,
          incoming: GQJournalEntriesConnection | undefined,
          { args, readField },
        ) {
          if (!existing) return incoming;
          if (!incoming) return existing;
          // A single day is all of its field, so its response is all of it
          if (args?.on) return incoming;

          // Entries the response would have if they still existed, but doesn't,
          // were deleted, moved elsewhere or declined
          const fetchedInterval = getCertainlyFetchedInterval(args);
          const incomingRefs = new Set(
            incoming.nodes.map((node) => "__ref" in node && node.__ref),
          );
          const remainingNodes = fetchedInterval
            ? existing.nodes.filter((node) => {
                if (!("__ref" in node) || incomingRefs.has(node.__ref)) {
                  return true;
                }
                const interval = getRefetchableEntryInterval(node, readField);
                return !(
                  interval &&
                  interval.start >= fetchedInterval.start &&
                  interval.end < fetchedInterval.end
                );
              })
            : existing.nodes;

          const mergedNodes = uniqueBy(
            [...remainingNodes, ...incoming.nodes],
            (node) => "__ref" in node && node.__ref,
          );

          return {
            ...incoming,
            pageInfo: {
              ...incoming.pageInfo,
              hasPreviousPage:
                existing.pageInfo.hasPreviousPage &&
                incoming.pageInfo.hasPreviousPage,
              hasNextPage:
                existing.pageInfo.hasNextPage && incoming.pageInfo.hasNextPage,
              startCursor:
                existing.pageInfo.startCursor || incoming.pageInfo.startCursor
                  ? dateToString(
                      min(
                        [
                          existing.pageInfo.startCursor &&
                            stringToDate(existing.pageInfo.startCursor),
                          incoming.pageInfo.startCursor &&
                            stringToDate(incoming.pageInfo.startCursor),
                        ].filter(Boolean),
                      ),
                    )
                  : existing.pageInfo.startCursor ||
                    incoming.pageInfo.startCursor,
              endCursor:
                existing.pageInfo.endCursor || incoming.pageInfo.endCursor
                  ? dateToString(
                      max(
                        [
                          existing.pageInfo.endCursor &&
                            stringToDate(existing.pageInfo.endCursor),
                          incoming.pageInfo.endCursor &&
                            stringToDate(incoming.pageInfo.endCursor),
                        ].filter(Boolean),
                      ),
                    )
                  : existing.pageInfo.endCursor || incoming.pageInfo.endCursor,
            },
            nodes: mergedNodes,
          } satisfies GQJournalEntriesConnection;
        },
      },
    },
  },
};

for (const [typename, fieldNames] of Object.entries(dateFields)) {
  typePolicies[typename] = {
    ...typePolicies[typename],
    fields: {
      ...Object.fromEntries(
        fieldNames.map((name) => [name, { read: readDate }]),
      ),
      ...typePolicies[typename]?.fields,
    },
  };
}
