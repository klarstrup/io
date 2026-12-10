import type {
  ApolloClient,
  FieldFunctionOptions,
  TypePolicies,
} from "@apollo/client";
import { addDays, isDate, max, min } from "date-fns";
import type { GQJournalEntriesConnection } from "./graphql.generated/graphql";
import { dateToString, stringToDate, uniqueBy } from "./utils";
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
  }
  return start && end ? { start, end } : null;
};

/**
 * The part of a fetched range whose entries the response certainly has all of.
 * The server makes the range from the day strings in its own time zone and
 * pads it, so a day in from each end it's covered in any time zone.
 */
const getCertainlyFetchedInterval = (args: Record<string, unknown> | null) =>
  typeof args?.after === "string" && typeof args.before === "string"
    ? {
        start: addDays(stringToDate(args.after), 1),
        end: stringToDate(args.before),
      }
    : null;

export const typePolicies: TypePolicies = {
  Todo: {
    fields: {
      created: { read: readDate },
      due: { read: readDate },
      completed: { read: readDate },
    },
  },
  Trip: {
    fields: {
      start: { read: readDate },
      end: { read: readDate },
    },
  },
  TripLeg: {
    fields: {
      start: { read: readDate },
      end: { read: readDate },
      badgeColor: { read: (v: unknown) => (typeof v === "string" ? v : null) },
      badgeTextColor: {
        read: (v: unknown) => (typeof v === "string" ? v : null),
      },
      badgeText: { read: (v: unknown) => (typeof v === "string" ? v : null) },
    },
  },
  Event: {
    fields: {
      created: { read: readDate },
      start: { read: readDate },
      end: { read: readDate },
      due: { read: readDate },
    },
  },
  Workout: {
    fields: {
      workedOutAt: { read: readDate },
      createdAt: { read: readDate },
      updatedAt: { read: readDate },
      materializedAt: { read: readDate },
    },
  },
  WorkoutExercise: {
    fields: {
      id: { read: (v: unknown) => (typeof v === "string" ? v : null) },
      // Caches from before it was added lack it, and the diary's dates are only
      // parsed if the cache has everything
      setPRs: { read: (v: unknown) => v ?? null },
    },
  },
  WorkoutSet: {
    fields: {
      id: { read: (v: unknown) => (typeof v === "string" ? v : null) },
      createdAt: { read: readDate },
      updatedAt: { read: readDate },
    },
  },
  Location: {
    fields: {
      createdAt: { read: readDate },
      updatedAt: { read: readDate },
    },
  },
  BoulderCircuit: {
    fields: {
      createdAt: { read: readDate },
      updatedAt: { read: readDate },
    },
  },
  ExerciseSchedule: {
    fields: {
      snoozedUntil: { read: readDate },
    },
  },
  NextSet: {
    fields: {
      lastWorkedOutAt: { read: readDate },
      dueOn: { read: readDate },
    },
  },
  Sleep: {
    fields: {
      startedAt: { read: readDate },
      endedAt: { read: readDate },
    },
  },
  Meal: {
    fields: {
      datetime: { read: readDate },
      location: { read: (v: unknown) => (typeof v === "string" ? v : null) },
    },
  },
  Delivery: {
    fields: {
      timestamp: { read: readDate },
    },
  },
  Achievement: {
    fields: {
      unlockedAt: { read: readDate },
    },
  },
  FoodEntry: {
    fields: {
      datetime: { read: readDate },
    },
  },
  FloatTimeSeriesEntry: {
    fields: { timestamp: { read: readDate } },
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
      journalEntries: {
        keyArgs: ["on", "type"],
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
                  interval.end <= fetchedInterval.end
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
