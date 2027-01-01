import { tz } from "@date-fns/tz";
import { gmail } from "@googleapis/gmail";
import { makeExecutableSchema } from "@graphql-tools/schema";
import { waitUntil } from "@vercel/functions";
import {
  addHours,
  addWeeks,
  differenceInHours,
  isValid,
  max,
  startOfDay,
  subDays,
} from "date-fns";
import {
  type DocumentNode,
  GraphQLScalarType,
  Kind,
  type OperationDefinitionNode,
  print,
} from "graphql";
import gql from "graphql-tag";
import GraphQLJSON, { GraphQLJSONObject } from "graphql-type-json";
import { ObjectId } from "mongodb";
import { publishToUser } from "./ably.server";
import { materializeIoWorkouts } from "./app/api/materialize_workouts/materializers";
import { isValidJournalEntryType } from "./app/diary/diaryUtils";
import { authUser, ensureGoogleAuth } from "./auth";
import type {
  GQCompleteTodoSchedulePayload,
  GQCreateTodoPayload,
  GQExerciseInfo,
  GQExerciseSchedule,
  GQFloatTimeSeriesEntry,
  GQFoodEntry,
  GQGoalSet,
  GQResolvers,
  GQResolversParentTypes,
  GQSleep,
  GQSnoozeExerciseSchedulePayload,
  GQSnoozeTodoSchedulePayload,
  GQUnsnoozeExerciseSchedulePayload,
  GQSetNextSetLocationPayload,
  GQSetTodoScheduleLocationPayload,
  GQTodoInput,
  GQUpdateTodoPayload,
  GQWorkout,
  GQWorkoutExercise,
  GQWorkoutSet,
  GQWorkoutSetInput,
  GQWorkoutSetMeta,
} from "./graphql.generated/graphql";
import type { MongoVTodo } from "./lib";
import { getUserEventsBetween } from "./models/event.server";
import { exercisesById } from "./models/exercises";
import { exerciseInstructions } from "./models/exercises.instructions";
import { AssistType, Unit } from "./models/exercises.types";
import {
  assertUserLocation,
  ensureLocation,
  Locations,
} from "./models/location.server";
import { getSleepSchedule } from "./models/goalSleep";
import { getUserNightCounts } from "./models/goalSleep.server";
import { getGoalTodos } from "./models/todoSchedules.server";
import type { ITodoScheduleWithExerciseProgram, IUser } from "./models/user";
import {
  getUserCountdownEvents,
  getUserOnThisDay,
  getUserSearchResults,
  getUserJournalEntries,
  getUserJournalEntry,
  Users,
} from "./models/user.server";
import {
  isClimbingExercise,
  type WorkoutData,
  WorkoutSource,
} from "./models/workout";
import {
  getExerciseSetPRs,
  getNextSets,
  MaterializedWorkoutsView,
  type NextSetResult,
  updateWorkoutCounts,
  WorkoutExercisesView,
  WorkoutLocationsView,
  Workouts,
} from "./models/workout.server";
import {
  canEditGoogleCalendars,
  createEvent,
  deleteEvent,
  respondToEvent,
  updateEvent,
} from "./sources/googleCalendarEditing.server";
import { getUserIcalTodosBetween, IcalEvents } from "./sources/ical.server";
import { MyFitnessPalFoodEntries } from "./sources/myfitnesspal.server";
import { OpenBankingAccounts } from "./sources/openbanking.server";
import { getClosestTomorrowInterval } from "./sources/tomorrow.server";
import { getSourceUrl } from "./sources/sourceUrl";
import { DataSource } from "./sources/utils";
import { notifyUserDataChanged } from "./sources/utils.server";
import { Withings } from "./sources/withings";
import {
  getUserWithingsSleepSummarySeriesBetween,
  WithingsMeasureGroup,
  WithingsSleepSummarySeries,
} from "./sources/withings.server";
import {
  dayStartHour,
  endOfDayButItRespectsDayStartHour,
  omitUndefined,
  pick,
  rangeToQuery,
  stringToDate,
} from "./utils";

/**
 * The share of the waking hours in a two-week interval that have a calendar
 * event in them, counting each hour an event takes up any of once
 */
async function getBusynessFraction(
  user: IUser,
  interval: { start: Date; end: Date },
) {
  const events = await getUserEventsBetween(user, interval);
  if (!events.length) return null;
  const hour = 60 * 60 * 1000;
  const hoursWithEvents = new Set(
    events
      // Usually all-day events are more abstract, i.e. a holiday, a birthday, etc... so we exclude them from the busyness calculation since they don't necessarily reflect actual busy time slots in the calendar
      .filter((event) => event.datetype === "date-time")
      // Also exclude events that are longer than 24 hours, since they are likely not reflecting actual busy time slots in the calendar
      .filter(
        (event) =>
          differenceInHours(new Date(event.end), new Date(event.start)) < 24,
      )
      // Transparent events are usually events that the user has marked as "free" in their calendar, so we also exclude them from the busyness calculation since they don't reflect busy time slots in the calendar
      .filter((event) => event.transparency !== "TRANSPARENT")
      .flatMap((event) => {
        const start = Math.max(+new Date(event.start), +interval.start);
        const end = Math.min(+new Date(event.end), +interval.end);
        const hours: number[] = [];
        for (let h = Math.floor(start / hour); h * hour < end; h++) {
          hours.push(h);
        }
        return hours;
      }),
  );
  const totalHours = 2 * 7 * (24 - getSleepSchedule(user).sleepMinutes / 60); // Total hours in two weeks, subtracting goal sleep hours
  return hoursWithEvents.size / totalHours;
}

/** Sends the update without keeping the mutation waiting for it */
const emitGraphQLUpdate = (
  userId: string,
  graphQlResponse: {
    query?: OperationDefinitionNode;
    fragment: DocumentNode;
    data: unknown;
  },
) => {
  const message = JSON.stringify({
    query:
      graphQlResponse.query &&
      print({ kind: Kind.DOCUMENT, definitions: [graphQlResponse.query] }),
    fragment: print(graphQlResponse.fragment),
    data: graphQlResponse.data,
  });

  waitUntil(publishToUser(userId, { data: message }));
};

const emitTodoDeleted = (userId: string, id: string) =>
  emitGraphQLUpdate(userId, {
    fragment: gql`
      fragment DeletedTodo on Todo {
        id
      }
    `,
    data: { deleteTodo: id },
  });

/** Counts the saved workout before open pages refresh, without keeping the mutation waiting for it */
const updateCountsAndNotify = (userId: string) =>
  waitUntil(
    updateWorkoutCounts(userId).finally(() =>
      notifyUserDataChanged(userId, "io"),
    ),
  );

const dateScalar = new GraphQLScalarType({
  name: "Date",
  description: "Date custom scalar type",
  coerceOutputValue(value) {
    // Convert outgoing Date to integer for JSON
    if (value instanceof Date) return value.toISOString();

    throw Error("GraphQL Date Scalar serializer expected a `Date` object");
  },
  coerceInputValue(value) {
    // Convert incoming integer to Date
    let date: Date | null = null;
    if (typeof value === "number") date = new Date(value);
    if (typeof value === "string") date = new Date(value);
    // SchemaLink can pass in a Date object directly
    if (value instanceof Date) date = value;

    if (date && isValid(date)) return date;

    throw new Error(
      "GraphQL Date Scalar parser expected a `number` or `string` representing a valid date",
    );
  },
  coerceInputLiteral(ast) {
    // Convert hard-coded AST string to integer and then to Date
    let date: Date | null = null;
    if (ast.kind === Kind.INT) date = new Date(parseInt(ast.value, 10));
    if (ast.kind === Kind.STRING) date = new Date(ast.value);

    if (date && isValid(date)) return date;

    // Invalid hard-coded value (not an integer)
    return null;
  },
});

/** A todo's edited fields as they're stored, once its location is checked */
const toTodoFields = async (userId: string, data: GQTodoInput) => {
  const { locationId } = data;
  if (locationId) await assertUserLocation(userId, locationId);
  return {
    ...pick(data, "summary", "due", "completed"),
    ...(locationId === undefined ? undefined : { _io_locationId: locationId }),
  };
};

/** Without the fields given as null, as if they weren't given */
const omitNull = <T extends object>(fields: T) =>
  Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== null),
  ) as { [K in keyof T]: Exclude<T[K], null> };

export const resolvers: GQResolvers<
  { user: NonNullable<Awaited<ReturnType<typeof authUser>>> | null } | undefined
> = {
  Date: dateScalar,
  JSON: GraphQLJSON,
  JSONObject: GraphQLJSONObject,
  Query: {
    hello: () => "worlasdd",
    user: async (_parent, _args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      return {
        ...user,
        __typename: "User",
        // zzz
        journalEntries:
          undefined as unknown as GQResolversParentTypes["JournalEntriesConnection"],
        // With the defaults for what isn't set
        sleepSchedule: {
          ...getSleepSchedule(user),
          __typename: "SleepSchedule",
        },
        dataSources: user.dataSources?.map((dataSource) => ({
          ...dataSource,
          config: JSON.stringify(dataSource.config),
          url: getSourceUrl(dataSource),
          __typename: "UserDataSource",
        })),
        exerciseSchedules:
          user.todoSchedules
            ?.filter(
              (schedule): schedule is ITodoScheduleWithExerciseProgram =>
                schedule.exerciseProgram !== undefined,
            )
            ?.map(
              (schedule) =>
                ({
                  ...schedule,
                  ...schedule.exerciseProgram,
                  __typename: "ExerciseSchedule",
                  frequency: { ...schedule.frequency, __typename: "Duration" },
                  // This will be resolved in the WorkoutExercise.exerciseInfo resolver, I don't know how to make the type system understand that
                  exerciseInfo: undefined as unknown as GQExerciseInfo,
                }) satisfies GQExerciseSchedule,
            ) || null,
        todoSchedules: user.todoSchedules
          ?.filter((schedule) => !schedule.exerciseProgram)
          .map((schedule) => ({
            ...schedule,
            __typename: "TodoSchedule",
            frequency: { ...schedule.frequency, __typename: "Duration" },
          })),
      };
    },
  },
  User: {
    dataSources: ({ dataSources = null }, { source }) =>
      source && dataSources
        ? dataSources.filter((dataSource) => dataSource.source === source)
        : dataSources,
    weather: async (_parent, args, context) => {
      const user = context?.user ?? (await authUser());
      const geohash =
        args.geohash ??
        user?.dataSources?.find(
          (dataSource) => dataSource.source === DataSource.Tomorrow,
        )?.config.geohash ??
        "u4pruyd";

      const interval = await getClosestTomorrowInterval(args.at, geohash);
      if (!interval) return null;

      return {
        __typename: "Weather",
        startTime: interval.startTime,
        ...pick(
          interval.values,
          "weatherCode",
          "temperatureApparent",
          "precipitationIntensity",
          "precipitationProbability",
          "precipitationType",
          "cloudCover",
          "humidity",
          "windSpeed",
          "windGust",
        ),
      };
    },
    journalEntry: async (_parent, args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      return getUserJournalEntry(user, args.type, args.id);
    },
    journalEntries: async (_parent, args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      let after = args.after ? stringToDate(args.after) : undefined;
      let before = args.before ? stringToDate(args.before) : undefined;

      if (args.on) {
        const on = addHours(stringToDate(args.on), dayStartHour);
        after = startOfDay(on);
        before = endOfDayButItRespectsDayStartHour(on);
      }

      if (!before || !after) {
        throw new Error(
          "Both 'before' and 'after' arguments must be provided, or the 'on' argument must be provided.",
        );
      }

      const types = args.types ?? (args.type == null ? null : [args.type]);
      if (types && !types.every(isValidJournalEntryType)) {
        throw new Error(`Invalid journal entry type: ${types.join(", ")}`);
      }

      const { entries, hasNextPage, hasPreviousPage } = getUserJournalEntries(
        user,
        after,
        before,
        types,
        { includeSpanning: args.includeSpanning ?? true },
      );

      return {
        __typename: "JournalEntriesConnection",
        nodes: entries,
        pageInfo: {
          __typename: "PageInfo",
          hasNextPage: args.before && hasNextPage ? true : false,
          hasPreviousPage: args.after && hasPreviousPage ? true : false,
          startCursor: args.after,
          endCursor: args.before,
        },
      };
    },
    availableBalance: async (_parent, _args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) return null;

      const openbankingDataSource = user.dataSources
        ?.filter((dataSource) => dataSource.paused !== true)
        .find((dataSource) => dataSource.source === DataSource.OpenBanking);
      if (!openbankingDataSource) return null;

      const openbankingAccounts = await OpenBankingAccounts.find({
        _io_userId: user.id,
      }).toArray();

      // Could probably do this in the database with an aggregation, but since we expect there to be very few Spiir account groups per user, it's probably not worth the added complexity
      const rawBalance = openbankingAccounts.reduce(
        (totalBalance, account) =>
          (totalBalance +=
            Number(
              account.balances.find((balance) => balance.type === "FWAV")
                ?.amount,
            ) || 0),
        0,
      );

      return Math.min(
        rawBalance - (openbankingDataSource.config.balanceCutoff ?? 0),
        openbankingDataSource.config.balanceDisplayCeiling ?? Infinity,
      );
    },
    weight: async (_parent, _args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) return null;

      // For now, we only support Withings weight data, so we look for a Withings data source and query the weight entries from there
      const withingsDataSource = user.dataSources?.find(
        (dataSource) => dataSource.source === DataSource.Withings,
      );

      const withingsUserId =
        withingsDataSource?.config?.accessTokenResponse?.userid;
      if (!withingsUserId) return null;

      const latestWeightMeasure = (
        await WithingsMeasureGroup.findOne(
          {
            // Sometimes the token response has this as a string, sometimes as a number, so we convert it to a number here to be safe
            _withings_userId: Number(withingsUserId),
            measures: { $elemMatch: { type: Withings.MeasureType.Weight } },
          },
          { sort: { createdAt: -1 }, projection: { measures: 1 } },
        )
      )?.measures.find(
        (measure) => measure.type === Withings.MeasureType.Weight,
      );

      return latestWeightMeasure
        ? latestWeightMeasure.value * 10 ** latestWeightMeasure.unit
        : null;
    },
    weightTimeSeries: async (_parent, _args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) return null;

      const withingsDataSource = user.dataSources?.find(
        (dataSource) => dataSource.source === DataSource.Withings,
      );
      const withingsUserId =
        withingsDataSource?.config?.accessTokenResponse?.userid;
      if (!withingsUserId) return null;

      const weightMeasureGroups = await WithingsMeasureGroup.find(
        {
          _withings_userId: Number(withingsUserId),
          measures: { $elemMatch: { type: Withings.MeasureType.Weight } },
        },
        {
          sort: { measuredAt: -1 },
          limit: 14,
          projection: { measures: 1, measuredAt: 1 },
        },
      ).toArray();

      return weightMeasureGroups
        .map((group) => {
          const weightMeasure = group.measures.find(
            (m) => m.type === Withings.MeasureType.Weight,
          );
          if (!weightMeasure) return null;
          return {
            timestamp: group.measuredAt,
            value: weightMeasure.value * 10 ** weightMeasure.unit,
            __typename: "FloatTimeSeriesEntry",
          } satisfies GQFloatTimeSeriesEntry;
        })
        .filter(Boolean);
    },
    fatRatio: async (_parent, _args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) return null;

      const withingsDataSource = user.dataSources?.find(
        (dataSource) => dataSource.source === DataSource.Withings,
      );
      const withingsUserId =
        withingsDataSource?.config?.accessTokenResponse?.userid;

      if (!withingsUserId) return null;

      const latestBodyFatMeasure = (
        await WithingsMeasureGroup.findOne(
          {
            _withings_userId: Number(withingsUserId),
            measures: {
              $elemMatch: { type: Withings.MeasureType.FatRatio },
            },
          },
          { sort: { createdAt: -1 } },
        )
      )?.measures.find(
        (measure) => measure.type === Withings.MeasureType.FatRatio,
      );
      return latestBodyFatMeasure
        ? latestBodyFatMeasure.value * 10 ** latestBodyFatMeasure.unit
        : null;
    },
    fatRatioTimeSeries: async (_parent, _args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) return null;
      const withingsDataSource = user.dataSources?.find(
        (dataSource) => dataSource.source === DataSource.Withings,
      );
      const withingsUserId =
        withingsDataSource?.config?.accessTokenResponse?.userid;
      if (!withingsUserId) return null;
      const bodyFatMeasureGroups = await WithingsMeasureGroup.find(
        {
          _withings_userId: Number(withingsUserId),
          measures: {
            $elemMatch: { type: Withings.MeasureType.FatRatio },
          },
        },
        {
          sort: { measuredAt: -1 },
          limit: 14,
          projection: { measures: 1, measuredAt: 1 },
        },
      ).toArray();
      return bodyFatMeasureGroups
        .map((group) => {
          const bodyFatMeasure = group.measures.find(
            (m) => m.type === Withings.MeasureType.FatRatio,
          );
          if (!bodyFatMeasure) return null;
          return {
            timestamp: group.measuredAt,
            value: bodyFatMeasure.value * 10 ** bodyFatMeasure.unit,
            __typename: "FloatTimeSeriesEntry",
          } satisfies GQFloatTimeSeriesEntry;
        })
        .filter(Boolean);
    },
    sleepDebt: async (_parent, _args, context) => {
      const user = context?.user ?? (await authUser());

      if (!user) return null;

      const withingsUserId = user.dataSources?.find(
        (dataSource) => dataSource.source === DataSource.Withings,
      )?.config?.accessTokenResponse?.userid;
      if (!withingsUserId) return null;

      const sleepEntries = await WithingsSleepSummarySeries.find(
        {
          _withings_userId: Number(withingsUserId),
          endedAt: { $gte: addWeeks(new Date(), -1) }, // Past week
        },
        { projection: { data: 1 } },
      ).toArray();

      const totalSleepTime = sleepEntries.reduce(
        (total, entry) => total + entry.data.total_sleep_time,
        0,
      );

      const goalSleepTime =
        getSleepSchedule(user).sleepMinutes * 60 * sleepEntries.length;

      return totalSleepTime - goalSleepTime;
    },
    sleepDebtFraction: async (_parent, _args, context) => {
      const user = context?.user ?? (await authUser());

      if (!user) return null;

      const withingsUserId = user.dataSources?.find(
        (dataSource) => dataSource.source === DataSource.Withings,
      )?.config?.accessTokenResponse?.userid;
      if (!withingsUserId) return null;

      const sleepEntries = await WithingsSleepSummarySeries.find(
        {
          _withings_userId: Number(withingsUserId),
          endedAt: { $gte: addWeeks(new Date(), -2) }, // Past week
        },
        { sort: { endedAt: -1 }, limit: 7, projection: { data: 1 } },
      ).toArray();

      const totalSleepTime = sleepEntries.reduce(
        (total, entry) => total + entry.data.total_sleep_time,
        0,
      );

      const goalSleepTime =
        getSleepSchedule(user).sleepMinutes * 60 * sleepEntries.length;

      return totalSleepTime / goalSleepTime;
    },
    sleepDebtFractionTimeSeries: async (_parent, _args, context) => {
      const user = context?.user ?? (await authUser());

      if (!user) return null;

      const withingsUserId = user.dataSources?.find(
        (dataSource) => dataSource.source === DataSource.Withings,
      )?.config?.accessTokenResponse?.userid;
      if (!withingsUserId) return null;

      const sleepEntries = (
        await WithingsSleepSummarySeries.find(
          {
            _withings_userId: Number(withingsUserId),
            endedAt: { $gte: addWeeks(new Date(), -4) },
          },
          {
            sort: { startedAt: -1 },
            limit: 28,
            projection: { data: 1, endedAt: 1 },
          },
        ).toArray()
      ).reverse();

      const sleepDebtFractionTimeSeries: GQFloatTimeSeriesEntry[] = [];
      for (let i = 6; i < sleepEntries.length; i++) {
        const windowEntries = sleepEntries.slice(i - 6, i + 1); // 7-day window

        const totalSleepTime = windowEntries.reduce(
          (total, entry) => total + entry.data.total_sleep_time,
          0,
        );

        const goalSleepTime =
          getSleepSchedule(user).sleepMinutes * 60 * windowEntries.length;

        sleepDebtFractionTimeSeries.push({
          timestamp: windowEntries[windowEntries.length - 1]!.endedAt,
          value: totalSleepTime / goalSleepTime,
          __typename: "FloatTimeSeriesEntry",
        });
      }
      return sleepDebtFractionTimeSeries.slice(-11);
    },
    pastBusynessFraction: async (_parent, _args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) return null;
      const now = new Date();
      return getBusynessFraction(user, {
        start: addWeeks(now, -2),
        end: now,
      });
    },
    futureBusynessFraction: async (_parent, _args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) return null;
      const now = new Date();
      return getBusynessFraction(user, {
        start: now,
        end: addWeeks(now, 2),
      });
    },
    locations: async (parent) => {
      if (!parent.id) return [];

      const [locations, visits, nightCounts] = await Promise.all([
        Locations.find(
          { userId: parent.id },
          {
            projection: {
              id: 1,
              userId: 1,
              name: 1,
              createdAt: 1,
              updatedAt: 1,
              isFavorite: 1,
              knownAddresses: 1,
              point: 1,
              boulderCircuits: 1,
            },
          },
        ).toArray(),
        WorkoutLocationsView.find(
          { userId: parent.id },
          { projection: { _id: 1, visitCount: 1, mostRecentVisit: 1 } },
        ).toArray(),
        getUserNightCounts(parent.id),
      ]);
      const visitsByLocationId = new Map(
        visits.map((visit) => [visit._id.locationId, visit]),
      );

      return locations.map((location) => {
        const id = String(location._id);
        const visit = visitsByLocationId.get(id);

        return {
          ...location,
          latitude: location.point?.coordinates[1],
          longitude: location.point?.coordinates[0],
          boulderCircuits: location.boulderCircuits?.map((circuit) => ({
            ...circuit,
            __typename: "BoulderCircuit",
          })),
          visitCount: visit?.visitCount,
          mostRecentVisit: visit?.mostRecentVisit,
          nightCount: nightCounts.get(id),
          __typename: "Location",
          id,
        };
      });
    },
    todos: async function* (_parent, args, context) {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      for await (const todo of getUserIcalTodosBetween(user, args.interval)) {
        yield {
          ...todo,
          id: todo.uid,
          todoScheduleId: todo._io_todoScheduleId,
          locationId: todo._io_locationId,
          __typename: "Todo",
        };
      }
    },
    events: async (_parent, args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      return (await getUserEventsBetween(user, args.interval)).map((event) => ({
        ...event,
        __typename: "Event",
      }));
    },
    countdownEvents: async (_parent, _args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      return getUserCountdownEvents(user);
    },
    onThisDay: async (_parent, { date }, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      return getUserOnThisDay(user, date);
    },
    search: async (_parent, { text }, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      return getUserSearchResults(user, text);
    },
    canEditCalendars: async (_parent, _args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      return canEditGoogleCalendars(user.id);
    },
    inboxEmailCount: async (_parent, _args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      const oAuth2Client = await ensureGoogleAuth(user.id);

      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-ignore-error: The types for the gmail API are not correct, the auth property should be of type OAuth2Client, but it is typed as string | OAuth2Client | JWT | Compute | UserRefreshClient
      const gm = gmail({ version: "v1", auth: oAuth2Client });

      const { data } = await gm.users.threads.list({
        userId: "me",
        q: "in:inbox",
      });

      return data.resultSizeEstimate ?? null;
    },

    sleeps: async function* (_parent, args, context) {
      const user = context?.user ?? (await authUser());
      if (!user) return;

      for await (const sleep of getUserWithingsSleepSummarySeriesBetween(
        user,
        args.interval,
      )) {
        yield {
          ...sleep,
          deviceId: sleep.hash_deviceid,
          id: String(sleep.id),
          totalSleepTime: sleep.data.total_sleep_time,
          __typename: "Sleep",
        } satisfies GQSleep;
      }
    },
    foodEntries: async (_parent, args, context) => {
      const user = context?.user ?? (await authUser());
      const foodEntries: GQFoodEntry[] = [];

      if (!user) return foodEntries;

      for (const dataSource of user.dataSources || []) {
        if (dataSource.source !== DataSource.MyFitnessPal) continue;
        for await (const document of MyFitnessPalFoodEntries.find(
          {
            user_id: dataSource.config.userId,
            datetime: rangeToQuery(args.interval.start, args.interval.end),
          },
          {
            projection: {
              id: 1,
              meal_name: 1,
              food: 1,
              serving_size: 1,
              nutritional_contents: 1,
              datetime: 1,
            },
          },
        )) {
          foodEntries.push({
            ...document,
            mealName: document.meal_name,
            food: {
              ...document.food,
              __typename: "Food",
              servingSizes: document.food.serving_sizes.map((servingSize) => ({
                ...servingSize,
                __typename: "ServingSize",
                nutritionMultiplier: servingSize.nutrition_multiplier,
              })),
            },
            servingSize: {
              ...document.serving_size,
              __typename: "ServingSize",
              nutritionMultiplier: document.serving_size.nutrition_multiplier,
            },
            nutritionalContents: {
              __typename: "NutritionalContents",
              ...document.nutritional_contents,
              energy: {
                __typename: "CaloriesUnit",
                ...document.nutritional_contents.energy,
              },
            },
            __typename: "FoodEntry",
          });
        }
      }

      return foodEntries;
    },
    exerciseStats: async (parent) => {
      const exerciseStats = await WorkoutExercisesView.find({
        userId: parent.id,
        deletedAt: { $exists: false },
      }).toArray();

      return exerciseStats.map((exerciseStat) => ({
        id: `${exerciseStat.userId}-${exerciseStat.exerciseId}`,
        ...exerciseStat,
        __typename: "ExerciseStat",
      }));
    },
    workout: async (parent, args) => {
      const workout = await MaterializedWorkoutsView.findOne({
        userId: parent.id,
        id: args.id,
        deletedAt: { $exists: false },
      });

      if (!workout) return null;

      return {
        ...workout,
        location: undefined,
        exercises: workout.exercises.map(
          (exercise) =>
            ({
              ...exercise,
              __typename: "WorkoutExercise",
              // This will be resolved in the WorkoutExercise.exerciseInfo resolver, I don't know how to make the type system understand that
              exerciseInfo: undefined as unknown as GQExerciseInfo,
              sets: exercise.sets.map(
                (set) =>
                  ({
                    ...set,
                    __typename: "WorkoutSet",
                    inputs: set.inputs.map(
                      (input) =>
                        ({
                          ...input,
                          __typename: "WorkoutSetInput",
                        }) satisfies GQWorkoutSetInput,
                    ),
                    meta:
                      set.meta &&
                      Object.entries(set.meta || {}).map(
                        ([key, value]) =>
                          ({
                            key,
                            value: String(value),
                            __typename: "WorkoutSetMeta",
                          }) satisfies GQWorkoutSetMeta,
                      ),
                  }) satisfies GQWorkoutSet,
              ),
            }) satisfies GQWorkoutExercise,
        ),
        // The _id field of the MaterializedWorkoutsView is different from the Workouts document _ID
        id: workout.id || workout._id.toString(),
        __typename: "Workout",
      } satisfies GQWorkout;
    },
    workouts: async function* (parent, { interval }) {
      for await (const workout of MaterializedWorkoutsView.find({
        userId: parent.id,
        $or: [
          { workedOutAt: rangeToQuery(interval.start, interval.end) },
          // All-Day workouts are stored with workedOutAt at UTC 00:00 of the day
          { workedOutAt: startOfDay(interval.start, { in: tz("UTC") }) },
        ],
        deletedAt: { $exists: false },
      })) {
        yield {
          ...workout,
          location: undefined,
          exercises: workout.exercises.map(
            (exercise) =>
              ({
                ...exercise,
                __typename: "WorkoutExercise",
                // This will be resolved in the WorkoutExercise.exerciseInfo resolver, I don't know how to make the type system understand that
                exerciseInfo: undefined as unknown as GQExerciseInfo,
                sets: exercise.sets.map(
                  (set) =>
                    ({
                      ...set,
                      __typename: "WorkoutSet",
                      inputs: set.inputs.map(
                        (input) =>
                          ({
                            ...input,
                            __typename: "WorkoutSetInput",
                          }) satisfies GQWorkoutSetInput,
                      ),
                      meta:
                        set.meta &&
                        Object.entries(set.meta || {}).map(
                          ([key, value]) =>
                            ({
                              key,
                              value: String(value),
                              __typename: "WorkoutSetMeta",
                            }) satisfies GQWorkoutSetMeta,
                        ),
                    }) satisfies GQWorkoutSet,
                ),
              }) satisfies GQWorkoutExercise,
          ),
          // The _id field of the MaterializedWorkoutsView is different from the Workouts document _ID
          id: workout.id || workout._id.toString(),
          __typename: "Workout",
        } satisfies GQWorkout;
      }
    },
    nextSets: async function* (parent, args, context) {
      const user = context?.user ?? (await authUser());
      if (!user) return;
      const userExerciseSchedules = user.todoSchedules?.filter(
        (schedule): schedule is ITodoScheduleWithExerciseProgram =>
          Boolean(schedule.exerciseProgram),
      );
      const exerciseSchedules = userExerciseSchedules?.filter(
        (s) =>
          s.enabled &&
          (args.exerciseIds
            ? args.exerciseIds.includes(s.exerciseProgram.exerciseId)
            : true),
      );
      if (!exerciseSchedules?.length) return;

      for await (const nextSet of getNextSets(user.id, exerciseSchedules, {
        asOf: args.asOf,
      })) {
        yield {
          ...nextSet,
          __typename: "GoalSet",
          nextWorkingSetInputs: nextSet.nextWorkingSetInputs?.map((input) => ({
            ...input,
            __typename: "WorkoutSetInput",
          })),
          effortChange: nextSet.effortChange && {
            ...nextSet.effortChange,
            __typename: "WorkoutSetInput",
          },
          exerciseSchedule: {
            ...nextSet.exerciseSchedule,
            ...nextSet.exerciseSchedule.exerciseProgram,
            __typename: "ExerciseSchedule",
            frequency: {
              ...nextSet.exerciseSchedule.frequency,
              __typename: "Duration",
            },
            // This will be resolved in the WorkoutExercise.exerciseInfo resolver, I don't know how to make the type system understand that
            exerciseInfo: undefined as unknown as GQExerciseInfo,
          },
        } satisfies GQGoalSet;
      }
    },
  },
  Mutation: {
    createTodo: async (_parent, args, context, info) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      const insertResult = await IcalEvents.insertOne({
        uid: args.input.id ?? new ObjectId().toString(),
        type: "VTODO",
        created: new Date(),
        dtstamp: new Date(),
        lastmodified: new Date(),
        params: [],
        _io_source: WorkoutSource.Self,
        _io_userId: user.id,
        ...(await toTodoFields(user.id, args.input.data)),
      });

      const newTodo = await IcalEvents.findOne<MongoVTodo>({
        _id: insertResult.insertedId,
      });

      if (!newTodo) throw new Error("Failed to create todo");

      const result = {
        __typename: "CreateTodoPayload",
        todo: {
          __typename: "Todo",
          id: newTodo.uid,
          locationId: newTodo._io_locationId,
          ...newTodo,
        },
      } satisfies GQCreateTodoPayload;

      emitGraphQLUpdate(user.id, {
        query: info.operation,
        fragment: gql`
          fragment NewTodo on Todo {
            id
            created
            summary
            due
            completed
            locationId
          }
        `,
        data: result.todo,
      });

      return result;
    },
    updateTodo: async (_parent, args, context, info) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      const todo = await IcalEvents.findOne<MongoVTodo>({
        uid: args.input.id,
        _io_userId: user.id,
      });

      if (!todo) throw new Error("Todo not found");

      // Unticked, a goal's todo isn't left over, as the goal itself is due again
      const { summary, due, completed } = args.input.data;
      if (
        todo._io_todoScheduleId &&
        todo.completed &&
        completed === null &&
        !due &&
        summary == null
      ) {
        await IcalEvents.deleteMany({ uid: todo.uid, _io_userId: user.id });
        emitTodoDeleted(user.id, todo.uid);
        waitUntil(notifyUserDataChanged(user.id, "io"));

        return { __typename: "UpdateTodoPayload", todo: null };
      }

      const updateResult = await IcalEvents.updateOne(
        { uid: args.input.id, _io_userId: user.id },
        { $set: await toTodoFields(user.id, args.input.data) },
      );

      if (updateResult.matchedCount === 0) {
        throw new Error("Failed to update todo");
      }

      const updatedTodo = await IcalEvents.findOne<MongoVTodo>({
        uid: args.input.id,
        _io_userId: user.id,
      });

      if (!updatedTodo) {
        throw new Error("Todo not found after update");
      }

      const result = {
        __typename: "UpdateTodoPayload",
        todo: {
          __typename: "Todo",
          id: updatedTodo.uid,
          todoScheduleId: updatedTodo._io_todoScheduleId,
          locationId: updatedTodo._io_locationId,
          ...updatedTodo,
        },
      } satisfies GQUpdateTodoPayload;

      emitGraphQLUpdate(user.id, {
        query: info.operation,
        fragment: gql`
          fragment UpdatedTodo on Todo {
            id
            created
            summary
            due
            completed
            locationId
          }
        `,
        data: result.todo,
      });
      // When its goal is due next may have changed
      if (todo._io_todoScheduleId) {
        waitUntil(notifyUserDataChanged(user.id, "io"));
      }

      return result;
    },
    deleteTodo: async (_parent, args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      const todo = await IcalEvents.findOne<MongoVTodo>({
        uid: args.id,
        _io_userId: user.id,
      });
      const result = await IcalEvents.deleteMany({
        uid: args.id,
        _io_userId: user.id,
      });

      if (result.deletedCount === 0) throw new Error("Failed to delete todo");

      emitTodoDeleted(user.id, args.id);
      // When its goal is due next may have changed
      if (todo?._io_todoScheduleId) {
        waitUntil(notifyUserDataChanged(user.id, "io"));
      }

      return args.id;
    },
    createEvent: async (_parent, args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      return createEvent(user, {
        ...args.input,
        data: omitNull(args.input.data),
      });
    },
    updateEvent: async (_parent, args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      const event = await updateEvent(user, {
        ...args.input,
        data: omitNull(args.input.data),
      });

      return {
        __typename: "UpdateEventPayload",
        event: event && { ...event, __typename: "Event" },
      };
    },
    deleteEvent: async (_parent, args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      await deleteEvent(user, args.input);

      return args.input.id;
    },
    respondToEvent: async (_parent, args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      const event = await respondToEvent(user, args.input);

      return {
        __typename: "UpdateEventPayload",
        event: event && { ...event, __typename: "Event" },
      };
    },
    setEventCountdown: async (_parent, args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      const { id, isCountedDown, emoji } = args.input;
      const _id = new ObjectId(user.id);
      if (isCountedDown) {
        // Unless it is already
        await Users.updateOne(
          { _id, "countdowns.eventId": { $ne: id } },
          { $push: { countdowns: { eventId: id } } },
        );
        if (emoji !== undefined) {
          await Users.updateOne(
            { _id, "countdowns.eventId": id },
            { $set: { "countdowns.$.emoji": emoji } },
          );
        }
      } else {
        await Users.updateOne(
          { _id },
          { $pull: { countdowns: { eventId: id } } },
        );
      }

      waitUntil(notifyUserDataChanged(user.id, "io"));

      // Only for its countdownEvents, as they are now
      return {
        __typename: "User",
        id: user.id,
      } as GQResolversParentTypes["User"];
    },
    completeTodoSchedule: async (_parent, args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      const { todoScheduleId, todoId, completedAt } = args.input;
      const updatedUser = await Users.findOneAndUpdate(
        {
          _id: new ObjectId(user.id),
          todoSchedules: {
            $elemMatch: { id: todoScheduleId, exerciseProgram: null },
          },
        },
        { $set: { "todoSchedules.$.snoozedUntil": null } },
        { returnDocument: "after" },
      );
      const todoSchedule = updatedUser?.todoSchedules?.find(
        (s) => s.id === todoScheduleId,
      );
      if (!todoSchedule) throw new Error("Todo schedule not found");

      const todo = (await IcalEvents.findOneAndUpdate(
        { uid: todoId, _io_userId: user.id },
        {
          $setOnInsert: {
            type: "VTODO",
            summary: todoSchedule.name,
            completed: completedAt,
            created: new Date(),
            dtstamp: new Date(),
            lastmodified: new Date(),
            params: [],
            _io_source: WorkoutSource.Self,
            _io_todoScheduleId: todoScheduleId,
            _io_locationId: todoSchedule.locationId ?? null,
          },
        },
        { upsert: true, returnDocument: "after" },
      )) as MongoVTodo | null;
      if (!todo) throw new Error("Failed to create todo");

      const [goalTodo] = await getGoalTodos(user.id, [todoSchedule]);

      waitUntil(notifyUserDataChanged(user.id, "io"));

      return {
        __typename: "CompleteTodoSchedulePayload",
        todo: {
          __typename: "Todo",
          id: todo.uid,
          todoScheduleId,
          locationId: todo._io_locationId,
          ...todo,
        },
        goalTodo,
      } satisfies GQCompleteTodoSchedulePayload;
    },
    snoozeTodoSchedule: async (_parent, args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      const { todoScheduleId, snoozedUntil, undoneTodoId } = args.input;
      const updatedUser = await Users.findOneAndUpdate(
        {
          _id: new ObjectId(user.id),
          todoSchedules: {
            $elemMatch: {
              id: todoScheduleId,
              exerciseProgram: null,
              enabled: true,
            },
          },
        },
        {
          $set: {
            "todoSchedules.$.snoozedUntil":
              snoozedUntil && max([snoozedUntil, new Date()]),
          },
        },
        { returnDocument: "after" },
      );
      const todoSchedule = updatedUser?.todoSchedules?.find(
        (s) => s.id === todoScheduleId,
      );
      if (!todoSchedule) throw new Error("Todo schedule not found");

      if (undoneTodoId) {
        const { deletedCount } = await IcalEvents.deleteMany({
          uid: undoneTodoId,
          _io_userId: user.id,
          _io_todoScheduleId: todoScheduleId,
        });
        if (deletedCount) emitTodoDeleted(user.id, undoneTodoId);
      }

      const [goalTodo] = await getGoalTodos(user.id, [todoSchedule]);

      waitUntil(notifyUserDataChanged(user.id, "io"));

      return {
        __typename: "SnoozeTodoSchedulePayload",
        goalTodo,
      } satisfies GQSnoozeTodoSchedulePayload;
    },
    setTodoScheduleLocation: async (_parent, args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      const { todoScheduleId, locationId } = args.input;
      if (locationId) await assertUserLocation(user.id, locationId);

      const updatedUser = await Users.findOneAndUpdate(
        {
          _id: new ObjectId(user.id),
          todoSchedules: {
            $elemMatch: { id: todoScheduleId, exerciseProgram: null },
          },
        },
        { $set: { "todoSchedules.$.locationId": locationId ?? null } },
        { returnDocument: "after" },
      );
      const todoSchedule = updatedUser?.todoSchedules?.find(
        (s) => s.id === todoScheduleId,
      );
      if (!todoSchedule) throw new Error("Todo schedule not found");

      const [goalTodo] = await getGoalTodos(user.id, [todoSchedule]);

      waitUntil(notifyUserDataChanged(user.id, "io"));

      return {
        __typename: "SetTodoScheduleLocationPayload",
        goalTodo,
      } satisfies GQSetTodoScheduleLocationPayload;
    },
    snoozeExerciseSchedule: async (_parent, args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      const exerciseScheduleId = args.input.exerciseScheduleId;
      const snoozedUntil =
        args.input.snoozedUntil && max([args.input.snoozedUntil, new Date()]);

      const updateResult = await Users.updateOne(
        { _id: new ObjectId(user.id) },
        {
          $set: {
            todoSchedules: (user.todoSchedules ?? []).map((s) =>
              s.id === exerciseScheduleId ? { ...s, snoozedUntil } : s,
            ),
          },
        },
      );

      if (updateResult.matchedCount === 0) {
        throw new Error("Failed to snooze exercise schedule");
      }

      const updatedExerciseSchedule = (await Users.findOne({
        _id: new ObjectId(user.id),
      }))!.todoSchedules!.find((s) => s.id === exerciseScheduleId);

      waitUntil(notifyUserDataChanged(user.id, "io"));

      return {
        __typename: "SnoozeExerciseSchedulePayload",
        exerciseSchedule: {
          ...updatedExerciseSchedule!,
          ...updatedExerciseSchedule!.exerciseProgram!,
          __typename: "ExerciseSchedule",
          frequency: {
            ...updatedExerciseSchedule!.frequency,
            __typename: "Duration",
          },
          // This will be resolved in the WorkoutExercise.exerciseInfo resolver, I don't know how to make the type system understand that
          exerciseInfo: undefined as unknown as GQExerciseInfo,
        },
      } satisfies GQSnoozeExerciseSchedulePayload;
    },
    unsnoozeExerciseSchedule: async (_parent, args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      const exerciseScheduleId = args.input.exerciseScheduleId;

      const updateResult = await Users.updateOne(
        { _id: new ObjectId(user.id) },
        {
          $set: {
            todoSchedules: (user.todoSchedules ?? []).map((s) =>
              s.id === exerciseScheduleId ? { ...s, snoozedUntil: null } : s,
            ),
          },
        },
      );

      if (updateResult.matchedCount === 0) {
        throw new Error("Failed to unsnooze exercise schedule");
      }

      const updatedExerciseSchedule = (await Users.findOne({
        _id: new ObjectId(user.id),
      }))!.todoSchedules!.find((s) => s.id === exerciseScheduleId);

      waitUntil(notifyUserDataChanged(user.id, "io"));

      return {
        __typename: "UnsnoozeExerciseSchedulePayload",
        exerciseSchedule: {
          ...updatedExerciseSchedule!,
          ...updatedExerciseSchedule!.exerciseProgram!,
          __typename: "ExerciseSchedule",
          frequency: {
            ...updatedExerciseSchedule!.frequency,
            __typename: "Duration",
          },
          // This will be resolved in the WorkoutExercise.exerciseInfo resolver, I don't know how to make the type system understand that
          exerciseInfo: undefined as unknown as GQExerciseInfo,
        },
      } satisfies GQUnsnoozeExerciseSchedulePayload;
    },
    setNextSetLocation: async (_parent, args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      const { exerciseScheduleId, locationId } = args.input;
      const exerciseSchedule = user.todoSchedules?.find(
        (schedule): schedule is ITodoScheduleWithExerciseProgram =>
          schedule.id === exerciseScheduleId &&
          Boolean(schedule.exerciseProgram),
      );
      if (!exerciseSchedule) throw new Error("Exercise schedule not found");
      if (locationId) await assertUserLocation(user.id, locationId);

      let nextSet: NextSetResult | undefined;
      for await (const set of getNextSets(user.id, [exerciseSchedule])) {
        nextSet = set;
      }
      if (!nextSet) throw new Error("No set is due");

      await Users.updateOne(
        { _id: new ObjectId(user.id) },
        {
          $set: {
            "todoSchedules.$[todoSchedule].nextSetLocation":
              locationId &&
              locationId !==
                (exerciseSchedule.locationId ?? nextSet.usualLocationId)
                ? {
                    locationId,
                    // Tells the set that's due now from the ones after it
                    lastWorkedOutAt: nextSet.lastWorkedOutAt,
                  }
                : null,
          },
        },
        { arrayFilters: [{ "todoSchedule.id": exerciseScheduleId }] },
      );

      const updatedExerciseSchedule = (await Users.findOne({
        _id: new ObjectId(user.id),
      }))!.todoSchedules!.find((s) => s.id === exerciseScheduleId);

      waitUntil(notifyUserDataChanged(user.id, "io"));

      return {
        __typename: "SetNextSetLocationPayload",
        exerciseSchedule: {
          ...updatedExerciseSchedule!,
          ...updatedExerciseSchedule!.exerciseProgram!,
          __typename: "ExerciseSchedule",
          frequency: {
            ...updatedExerciseSchedule!.frequency,
            __typename: "Duration",
          },
          // This will be resolved in the WorkoutExercise.exerciseInfo resolver, I don't know how to make the type system understand that
          exerciseInfo: undefined as unknown as GQExerciseInfo,
        },
      } satisfies GQSetNextSetLocationPayload;
    },
    createWorkout: async (_parent, args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      const workoutData = args.input.data;

      // Check if locationId is provided and if no such location exists with that
      // locationId as its name or its _id, create it with that as the name and
      // use it as the locationId in the workout document
      const locationId = workoutData.locationId
        ? await ensureLocation(user.id, workoutData.locationId)
        : undefined;

      const insertResult = await Workouts.insertOne({
        userId: user.id,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...workoutData,
        locationId,
        workedOutAt: new Date(workoutData.workedOutAt),
        source: workoutData.source as unknown as WorkoutData["source"],
        exercises: workoutData.exercises?.map((exercise) => ({
          ...omitUndefined(exercise),
          id: new ObjectId().toString(),
          sets: exercise.sets.map((set) => ({
            ...omitUndefined(set),
            id: new ObjectId().toString(),
            inputs: set.inputs.map((input) => ({
              ...omitUndefined(input),
              value: input.value ?? NaN,
              unit: input.unit as unknown as Unit,
              assistType: input.assistType as unknown as AssistType,
            })),
            meta:
              set.meta &&
              set.meta.reduce((acc, { key, value }) => {
                acc[key] = value;
                return acc;
              }, {}),
          })),
        })),
      } satisfies Omit<WorkoutData, "id">);

      if (!insertResult.insertedId) {
        throw new Error("Failed to create workout");
      }

      const newWorkout = await Workouts.findOne({
        _id: insertResult.insertedId,
      });

      if (!newWorkout) {
        throw new Error("Failed to retrieve newly created workout");
      }

      for await (const _ of materializeIoWorkouts(
        user,
        String(insertResult.insertedId),
      )) {
      }

      const createdWorkout = await MaterializedWorkoutsView.findOne({
        id: newWorkout._id.toString(),
        userId: user.id,
      });

      if (!createdWorkout) {
        throw new Error("Workout not found after creation");
      }

      // Unsnooze any exercise schedule that includes any of the exercises in the updated workout, since the user just did a workout that includes those exercises so they probably want to see the next sets for those exercises in their schedule again. Unless it's an older workout, which they didn't just do
      const exerciseIdsInWorkout =
        createdWorkout.workedOutAt > subDays(new Date(), 1)
          ? createdWorkout.exercises.map((exercise) => exercise.exerciseId)
          : [];
      const userDoc = await Users.findOne({ _id: new ObjectId(user.id) });
      let actuallyUnsnoozedAnySchedules = false;
      const updatedTodoSchedules = userDoc?.todoSchedules?.map((schedule) => {
        if (
          schedule.exerciseProgram &&
          exerciseIdsInWorkout.includes(schedule.exerciseProgram.exerciseId)
        ) {
          actuallyUnsnoozedAnySchedules = true;
          return { ...schedule, snoozedUntil: null };
        }
        return schedule;
      });
      if (updatedTodoSchedules && actuallyUnsnoozedAnySchedules) {
        await Users.updateOne(
          { _id: new ObjectId(user.id) },
          { $set: { todoSchedules: updatedTodoSchedules } },
        );
      }

      updateCountsAndNotify(user.id);

      return {
        __typename: "UpdateWorkoutPayload",
        workout: {
          __typename: "Workout",
          ...createdWorkout,
          location: undefined,
          locationId,
          exercises: createdWorkout.exercises.map(
            (exercise) =>
              ({
                ...exercise,
                __typename: "WorkoutExercise",
                exerciseInfo: undefined as unknown as GQExerciseInfo,
                sets: exercise.sets.map(
                  (set) =>
                    ({
                      ...set,
                      __typename: "WorkoutSet",
                      inputs: set.inputs.map(
                        (input) =>
                          ({
                            ...input,
                            __typename: "WorkoutSetInput",
                          }) satisfies GQWorkoutSetInput,
                      ),
                      meta:
                        set.meta &&
                        Object.entries(set.meta || {}).map(
                          ([key, value]) =>
                            ({
                              key,
                              value: String(value),
                              __typename: "WorkoutSetMeta",
                            }) satisfies GQWorkoutSetMeta,
                        ),
                    }) satisfies GQWorkoutSet,
                ),
              }) satisfies GQWorkoutExercise,
          ),
          id: createdWorkout.id || createdWorkout._id.toString(),
        },
      };
    },
    updateWorkout: async (_parent, args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      const workoutId = args.input.id;

      if (!workoutId) {
        throw new Error("workoutId is required");
      }

      const inputData = omitUndefined(args.input.data);

      // Check if locationId is provided and if no such location exists with that
      // locationId as its name or its _id, create it with that as the name and
      // use it as the locationId in the workout document
      const locationId = inputData.locationId
        ? await ensureLocation(user.id, inputData.locationId)
        : undefined;

      const updateResult = await Workouts.updateOne(
        { _id: new ObjectId(workoutId), userId: user.id },
        {
          $set: {
            ...inputData,
            locationId,
            updatedAt: new Date(),
            workedOutAt: inputData.workedOutAt
              ? new Date(inputData.workedOutAt)
              : undefined,
            source: inputData.source as unknown as WorkoutData["source"],
            exercises: inputData.exercises?.map((exercise) => ({
              ...omitUndefined(exercise),
              id: exercise.id ?? new ObjectId().toString(),
              sets: exercise.sets.map((set) => ({
                ...omitUndefined(set),
                id: set.id ?? new ObjectId().toString(),
                inputs: set.inputs.map((input) => ({
                  ...omitUndefined(input),
                  value: input.value ?? NaN,
                  unit: input.unit as unknown as Unit,
                  assistType: input.assistType as unknown as AssistType,
                })),
                meta:
                  set.meta &&
                  set.meta.reduce((acc, { key, value }) => {
                    acc[key] = value;
                    return acc;
                  }, {}),
              })),
            })),
          } satisfies Partial<Omit<WorkoutData, "createdAt" | "userId">>,
        },
      );

      if (updateResult.matchedCount === 0) {
        throw new Error("Failed to update workout");
      }

      for await (const _ of materializeIoWorkouts(user, workoutId)) {
      }

      const updatedWorkout = await MaterializedWorkoutsView.findOne({
        id: workoutId,
        userId: user.id,
      });

      if (!updatedWorkout) {
        throw new Error("Workout not found after update");
      }

      // Unsnooze any exercise schedule that includes any of the exercises in the updated workout, since the user just did a workout that includes those exercises so they probably want to see the next sets for those exercises in their schedule again. Unless it's an older workout, which they didn't just do
      const exerciseIdsInWorkout =
        updatedWorkout.workedOutAt > subDays(new Date(), 1)
          ? updatedWorkout.exercises.map((exercise) => exercise.exerciseId)
          : [];
      const userDoc = await Users.findOne({ _id: new ObjectId(user.id) });
      let actuallyUnsnoozedAnySchedules = false;
      const updatedTodoSchedules = userDoc?.todoSchedules?.map((schedule) => {
        if (
          schedule.exerciseProgram &&
          exerciseIdsInWorkout.includes(schedule.exerciseProgram.exerciseId)
        ) {
          actuallyUnsnoozedAnySchedules = true;
          return { ...schedule, snoozedUntil: null };
        }
        return schedule;
      });
      if (updatedTodoSchedules && actuallyUnsnoozedAnySchedules) {
        await Users.updateOne(
          { _id: new ObjectId(user.id) },
          { $set: { todoSchedules: updatedTodoSchedules } },
        );
      }

      updateCountsAndNotify(user.id);

      return {
        __typename: "UpdateWorkoutPayload",
        workout: {
          __typename: "Workout",
          ...updatedWorkout,
          location: undefined,
          locationId,
          exercises: updatedWorkout.exercises.map(
            (exercise) =>
              ({
                ...exercise,
                __typename: "WorkoutExercise",
                exerciseInfo: undefined as unknown as GQExerciseInfo,
                sets: exercise.sets.map(
                  (set) =>
                    ({
                      ...set,
                      __typename: "WorkoutSet",
                      inputs: set.inputs.map(
                        (input) =>
                          ({
                            ...input,
                            __typename: "WorkoutSetInput",
                          }) satisfies GQWorkoutSetInput,
                      ),
                      meta:
                        set.meta &&
                        Object.entries(set.meta || {}).map(
                          ([key, value]) =>
                            ({
                              key,
                              value: String(value),
                              __typename: "WorkoutSetMeta",
                            }) satisfies GQWorkoutSetMeta,
                        ),
                    }) satisfies GQWorkoutSet,
                ),
              }) satisfies GQWorkoutExercise,
          ),
          id: updatedWorkout.id || updatedWorkout._id.toString(),
        },
      };
    },
    updateWorkoutWorkedOutAt: async (_parent, args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      const workoutId = args.input.id;
      const workedOutAt = args.input.data.workedOutAt;

      if (!workoutId || !workedOutAt) {
        throw new Error("workoutId and workedOutAt are required");
      }

      const updateResult = await Workouts.updateOne(
        { _id: new ObjectId(workoutId), userId: user.id },
        // WorkoutForm starts over from the saved workout when updatedAt changes
        { $set: { workedOutAt, updatedAt: new Date() } },
      );

      if (updateResult.matchedCount === 0) {
        throw new Error("Failed to update workout");
      }

      for await (const _ of materializeIoWorkouts(user, workoutId)) {
      }

      const updatedWorkout = await MaterializedWorkoutsView.findOne({
        id: workoutId,
        userId: user.id,
      });

      if (!updatedWorkout) {
        throw new Error("Workout not found after update");
      }

      updateCountsAndNotify(user.id);

      return {
        __typename: "UpdateWorkoutPayload",
        workout: {
          __typename: "Workout",
          ...updatedWorkout,
          location: undefined,
          exercises: updatedWorkout.exercises.map(
            (exercise) =>
              ({
                ...exercise,
                __typename: "WorkoutExercise",
                exerciseInfo: undefined as unknown as GQExerciseInfo,
                sets: exercise.sets.map(
                  (set) =>
                    ({
                      ...set,
                      __typename: "WorkoutSet",
                      inputs: set.inputs.map(
                        (input) =>
                          ({
                            ...input,
                            __typename: "WorkoutSetInput",
                          }) satisfies GQWorkoutSetInput,
                      ),
                      meta:
                        set.meta &&
                        Object.entries(set.meta || {}).map(
                          ([key, value]) =>
                            ({
                              key,
                              value: String(value),
                              __typename: "WorkoutSetMeta",
                            }) satisfies GQWorkoutSetMeta,
                        ),
                    }) satisfies GQWorkoutSet,
                ),
              }) satisfies GQWorkoutExercise,
          ),
          id: updatedWorkout.id || updatedWorkout._id.toString(),
        },
      };
    },
  },
  BoulderCircuit: {
    gradeEstimate: (parent) =>
      typeof parent.gradeEstimate === "number" &&
      !Number.isNaN(parent.gradeEstimate)
        ? parent.gradeEstimate
        : null,
    gradeRange: (parent) =>
      parent.gradeRange?.map((v) =>
        typeof v === "number" && !Number.isNaN(v) ? v : null,
      ) || null,
  },
  Workout: {
    location: async (parent) => {
      if (!parent.locationId) return null;

      const location = await Locations.findOne({
        _id: new ObjectId(parent.locationId),
      });

      if (!location) return null;

      return {
        ...location,
        boulderCircuits: location.boulderCircuits?.map((circuit) => ({
          ...circuit,
          __typename: "BoulderCircuit",
        })),
        __typename: "Location",
        id: String(location._id),
      };
    },
  },
  WorkoutExercise: {
    exerciseInfo(parent) {
      const exerciseInfo = exercisesById.get(parent.exerciseId);

      if (!exerciseInfo) {
        throw new Error(
          `Exercise info not found for exercise ID ${parent.exerciseId}`,
        );
      }

      return {
        ...exerciseInfo,
        isHidden: exerciseInfo.is_hidden,
        __typename: "ExerciseInfo",
        inputs: exerciseInfo.inputs.map((input) => ({
          ...input,
          options: input.options?.map((option) => ({
            ...option,
            __typename: "WorkoutSetInputOption",
          })),
          __typename: "ExerciseInfoInput",
        })),
        instructions: [
          {
            value: exerciseInstructions[exerciseInfo.id] ?? "",
            __typename: "ExerciseInfoInstruction",
          },
        ],
        tags: exerciseInfo.tags?.map((tag) => ({
          ...tag,
          __typename: "ExerciseInfoTag",
        })),
      } satisfies GQExerciseInfo;
    },
    setPRs: async (parent, _args, context) => {
      if (isClimbingExercise(parent.exerciseId)) return null;

      const user = context?.user ?? (await authUser());
      if (!user) return null;

      const setPRs = await getExerciseSetPRs(user, parent.exerciseId);

      return (
        setPRs.get(parent.id)?.map((PRs) => ({
          ...PRs,
          __typename: "WorkoutSetPRs",
        })) ?? null
      );
    },
  },
  WorkoutSetInput: {
    value: (parent) =>
      typeof parent.value === "number" && !Number.isNaN(parent.value)
        ? parent.value
        : null,
  },
  ExerciseSchedule: {
    exerciseInfo(parent) {
      const exerciseInfo = exercisesById.get(parent.exerciseId);

      if (!exerciseInfo) {
        throw new Error(
          `Exercise info not found for exercise ID ${parent.exerciseId}`,
        );
      }

      return {
        ...exerciseInfo,
        isHidden: exerciseInfo.is_hidden,
        __typename: "ExerciseInfo",
        inputs: exerciseInfo.inputs.map((input) => ({
          ...input,
          options: input.options?.map((option) => ({
            ...option,
            __typename: "WorkoutSetInputOption",
          })),
          __typename: "ExerciseInfoInput",
        })),
        instructions: [
          {
            value: exerciseInstructions[exerciseInfo.id] ?? "",
            __typename: "ExerciseInfoInstruction",
          },
        ],
        tags: exerciseInfo.tags?.map((tag) => ({
          ...tag,
          __typename: "ExerciseInfoTag",
        })),
      } satisfies GQExerciseInfo;
    },
    nextSet: async (parent, _args, context) => {
      const user = context?.user ?? (await authUser());
      if (!user) throw new Error("Unauthorized");

      if (!parent.enabled) return null;

      const exerciseSchedule = (await Users.findOne({
        _id: new ObjectId(user.id),
      }))!
        .todoSchedules!.filter(
          (schedule): schedule is ITodoScheduleWithExerciseProgram =>
            Boolean(schedule.exerciseProgram),
        )
        .find((s) => s.id === parent.id);

      if (!exerciseSchedule) throw new Error("Exercise schedule not found");

      for await (const nextSet of getNextSets(user.id, [exerciseSchedule])) {
        return {
          ...nextSet,
          __typename: "GoalSet",
          nextWorkingSetInputs: nextSet.nextWorkingSetInputs?.map((input) => ({
            ...input,
            __typename: "WorkoutSetInput",
          })),
          effortChange: nextSet.effortChange && {
            ...nextSet.effortChange,
            __typename: "WorkoutSetInput",
          },
          exerciseSchedule: {
            ...nextSet.exerciseSchedule,
            ...nextSet.exerciseSchedule.exerciseProgram,
            __typename: "ExerciseSchedule",
            frequency: {
              ...nextSet.exerciseSchedule.frequency,
              __typename: "Duration",
            },
            // This will be resolved in the WorkoutExercise.exerciseInfo resolver, I don't know how to make the type system understand that
            exerciseInfo: undefined as unknown as GQExerciseInfo,
          },
        } satisfies GQGoalSet;
      }

      return null;
    },
  },
};

export const typeDefs = gql`
  scalar Date
  scalar JSON
  scalar JSONObject

  type Query {
    hello: String
    user: User
  }

  input TodoInput {
    summary: String
    due: Date
    completed: Date
    locationId: String
  }

  input CreateTodoInput {
    "The id it gets, for it to be changed before it's been created"
    id: ID
    data: TodoInput!
  }

  type CreateTodoPayload {
    todo: Todo
  }

  input UpdateTodoInput {
    id: ID!
    data: TodoInput!
  }

  type UpdateTodoPayload {
    "None if it was a goal's and got unticked, which deletes it"
    todo: Todo
  }

  input SnoozeExerciseScheduleInput {
    exerciseScheduleId: ID!
    snoozedUntil: Date
  }
  input UnsnoozeExerciseScheduleInput {
    exerciseScheduleId: ID!
  }
  type SnoozeExerciseSchedulePayload {
    exerciseSchedule: ExerciseSchedule
  }
  type UnsnoozeExerciseSchedulePayload {
    exerciseSchedule: ExerciseSchedule
  }
  input SetTodoScheduleLocationInput {
    todoScheduleId: ID!
    "Anywhere when left out"
    locationId: String
  }
  type SetTodoScheduleLocationPayload {
    "When it's next due, unless it's turned off"
    goalTodo: GoalTodo
  }

  input SetNextSetLocationInput {
    exerciseScheduleId: ID!
    "Where the set that's due is done instead; none, or where it'd be done anyway, undoes that"
    locationId: String
  }
  type SetNextSetLocationPayload {
    exerciseSchedule: ExerciseSchedule
  }

  input CompleteTodoScheduleInput {
    todoScheduleId: ID!
    "The id its completed todo gets, so that sending it again doesn't make another"
    todoId: ID!
    completedAt: Date!
  }
  type CompleteTodoSchedulePayload {
    todo: Todo!
    "When it's next due, unless it's turned off"
    goalTodo: GoalTodo
  }
  input SnoozeTodoScheduleInput {
    todoScheduleId: ID!
    "None unsnoozes it"
    snoozedUntil: Date
    "A done todo of it to delete, for when it's snoozed instead of done"
    undoneTodoId: ID
  }
  type SnoozeTodoSchedulePayload {
    goalTodo: GoalTodo
  }

  input UpdateWorkoutWorkedOutAtInput {
    id: ID!
    data: UpdateWorkoutWorkedOutAtDataInput!
  }
  input UpdateWorkoutWorkedOutAtDataInput {
    workedOutAt: Date!
  }

  type UpdateWorkoutPayload {
    workout: Workout
  }

  input UpdateWorkoutInput {
    id: ID!
    data: UpdateWorkoutDataInput!
  }

  input UpdateWorkoutDataInput {
    workedOutAt: Date
    locationId: String
    source: String
    exercises: [UpdateWorkoutDataExercisesInput!]!
  }
  input UpdateWorkoutDataExercisesInput {
    id: ID!
    exerciseId: Int!
    displayName: String
    comment: String
    sets: [UpdateWorkoutDataWorkoutSetInput!]!
  }

  input UpdateWorkoutDataWorkoutSetInput {
    id: ID!
    createdAt: Date
    updatedAt: Date
    inputs: [UpdateWorkoutDataWorkoutSetInputInput!]!
    meta: [UpdateWorkoutDataWorkoutSetMetaInput!]
    comment: String
  }
  input UpdateWorkoutDataWorkoutSetMetaInput {
    key: String!
    value: String!
  }
  input UpdateWorkoutDataWorkoutSetInputInput {
    unit: String
    value: Float
    # "weighted" or "assisted"
    assistType: String
  }

  input CreateWorkoutInput {
    data: CreateWorkoutDataInput!
  }

  input CreateWorkoutDataInput {
    workedOutAt: Date!
    locationId: String
    source: String
    exercises: [CreateWorkoutDataExercisesInput!]!
  }
  input CreateWorkoutDataExercisesInput {
    id: ID!
    exerciseId: Int!
    displayName: String
    comment: String
    sets: [CreateWorkoutDataWorkoutSetInput!]!
  }

  input CreateWorkoutDataWorkoutSetInput {
    id: ID!
    createdAt: Date
    updatedAt: Date
    inputs: [CreateWorkoutDataWorkoutSetInputInput!]!
    meta: [CreateWorkoutDataWorkoutSetMetaInput!]
    comment: String
  }
  input CreateWorkoutDataWorkoutSetMetaInput {
    key: String!
    value: String!
  }
  input CreateWorkoutDataWorkoutSetInputInput {
    unit: String
    value: Float
    # "weighted" or "assisted"
    assistType: String
  }

  type Mutation {
    createTodo(input: CreateTodoInput!): CreateTodoPayload
    updateTodo(input: UpdateTodoInput!): UpdateTodoPayload
    deleteTodo(id: String!): String

    createEvent(input: CreateEventInput!): String
    updateEvent(input: UpdateEventInput!): UpdateEventPayload
    deleteEvent(input: DeleteEventInput!): String
    respondToEvent(input: RespondToEventInput!): UpdateEventPayload
    "Starts or stops counting down to an event, and answers with the user for their countdownEvents"
    setEventCountdown(input: SetEventCountdownInput!): User

    snoozeExerciseSchedule(
      input: SnoozeExerciseScheduleInput!
    ): SnoozeExerciseSchedulePayload
    unsnoozeExerciseSchedule(
      input: UnsnoozeExerciseScheduleInput!
    ): UnsnoozeExerciseSchedulePayload
    setTodoScheduleLocation(
      input: SetTodoScheduleLocationInput!
    ): SetTodoScheduleLocationPayload
    setNextSetLocation(
      input: SetNextSetLocationInput!
    ): SetNextSetLocationPayload

    completeTodoSchedule(
      input: CompleteTodoScheduleInput!
    ): CompleteTodoSchedulePayload
    snoozeTodoSchedule(
      input: SnoozeTodoScheduleInput!
    ): SnoozeTodoSchedulePayload

    createWorkout(input: CreateWorkoutInput!): UpdateWorkoutPayload
    updateWorkout(input: UpdateWorkoutInput!): UpdateWorkoutPayload
    updateWorkoutWorkedOutAt(
      input: UpdateWorkoutWorkedOutAtInput!
    ): UpdateWorkoutPayload
  }

  "What isn't given is left as it is"
  input EventInput {
    summary: String
    location: String
    description: String
    "TRANSPARENT or OPAQUE"
    transparency: String
    "Like 2026-12-16T09:00, or 2026-12-16 for an all-day event"
    start: String
    "The last day itself, for an all-day event"
    end: String
    "That the times are in, the user's if it isn't given"
    timeZone: String
  }
  "Which occurrences of a repeating event a change is for"
  enum EventScope {
    ONE
    "It and those after it"
    FOLLOWING
    ALL
  }
  input CreateEventInput {
    "The calendar to make it in"
    dataSourceId: ID!
    "How it repeats, like FREQ=WEEKLY;INTERVAL=2"
    recurrence: String
    data: EventInput!
  }
  input UpdateEventInput {
    id: ID!
    "The event's, for a change made elsewhere since not to be lost"
    version: String!
    "Only itself if it isn't given"
    scope: EventScope
    "Whether to email the guests about it"
    isTellingGuests: Boolean
    data: EventInput!
  }
  input DeleteEventInput {
    id: ID!
    version: String!
    scope: EventScope
    isTellingGuests: Boolean
  }
  input RespondToEventInput {
    id: ID!
    "accepted, tentative or declined"
    response: String!
    isSeries: Boolean
  }
  input SetEventCountdownInput {
    id: ID!
    isCountedDown: Boolean!
    "What its chip shows, an emoji or up to four letters, null for the usual one. Left as it is when not given."
    emoji: String
  }
  type UpdateEventPayload {
    "None if it's declined, or its occurrences have other ids now"
    event: Event
  }

  input IntervalInput {
    start: Date!
    end: Date!
  }

  type FloatTimeSeriesEntry {
    timestamp: Date!
    value: Float!
  }

  interface JournalEntry {
    id: ID!
  }

  union JournalEntryUnion =
    | Todo
    | Event
    | Workout
    | Sleep
    | GoalSet
    | GoalTodo
    | Trip
    | Meal
    | Delivery
    | Achievement

  type PageInfo {
    hasNextPage: Boolean!
    hasPreviousPage: Boolean!
    startCursor: String
    endCursor: String
  }

  type JournalEntriesConnection {
    nodes: [JournalEntryUnion!]!
    pageInfo: PageInfo!
  }

  type User {
    id: ID!
    name: String!
    email: String
    image: String
    emailVerified: Boolean
    timeZone: String
    locations: [Location!]
    journalEntry(type: String!, id: ID!): JournalEntryUnion
    journalEntries(
      after: String
      before: String
      on: String
      type: String
      "Only entries of these types"
      types: [String!]
      """
      Include entries spanning the whole range (ongoing events, overdue open todos).
      Set to false when paginating into a range adjacent to an already fetched one.
      """
      includeSpanning: Boolean = true
    ): JournalEntriesConnection!
    todos(interval: IntervalInput): [Todo!]
    events(interval: IntervalInput!): [Event!]
    "Their events to come that they count down to, soonest first"
    countdownEvents: [Event!]
    "Their events and todos with this in their name"
    search(text: String!): SearchResults
    "What they did on a day's date in the years before it, the day as YYYY-MM-DD"
    onThisDay(date: String!): OnThisDay
    workouts(interval: IntervalInput!): [Workout!]
    workout(id: ID!): Workout
    nextSets(exerciseIds: [Int!], asOf: Date): [GoalSet!]
    exerciseSchedules: [ExerciseSchedule!]
    "Those without an exercise"
    todoSchedules: [TodoSchedule!]
    exerciseStats: [ExerciseStat!]
    foodEntries(interval: IntervalInput!): [FoodEntry!]
    sleeps(interval: IntervalInput!): [Sleep!]
    weight: Float
    weightTimeSeries: [FloatTimeSeriesEntry!]
    fatRatio: Float
    fatRatioTimeSeries: [FloatTimeSeriesEntry!]
    sleepSchedule: SleepSchedule!
    sleepDebt: Float
    sleepDebtFraction: Float
    sleepDebtFractionTimeSeries: [FloatTimeSeriesEntry!]
    availableBalance: Float
    pastBusynessFraction: Float
    futureBusynessFraction: Float
    inboxEmailCount: Int
    "All of them, or just those of one kind"
    dataSources(source: String): [UserDataSource!]
    "Whether io has been allowed to change what's in their Google calendars"
    canEditCalendars: Boolean
    trips: [Trip!]
    """
    The weather closest in time to \`at\` (within a few hours), near \`geohash\`,
    or the location of the user's weather data source
    """
    weather(at: Date!, geohash: String): Weather
  }

  type Weather {
    startTime: Date!
    weatherCode: Int
    temperatureApparent: Float
    precipitationIntensity: Float
    precipitationProbability: Float
    precipitationType: Int
    cloudCover: Float
    humidity: Float
    windSpeed: Float
    windGust: Float
  }

  type UserDataSource {
    id: ID!
    name: String!
    paused: Boolean
    createdAt: Date!
    updatedAt: Date!
    lastAttemptedAt: Date
    lastSyncedAt: Date
    lastSuccessfulAt: Date
    lastSuccessfulRuntime: Float
    lastResult: String
    lastFailedAt: Date
    lastFailedRuntime: Float
    lastError: String
    source: String!
    # Pass this around as JSON because doing a Record in GraphQL is painful
    config: JSON
    "The user's own page at the source, or its closest when it has none"
    url: String
  }

  type Sleep implements JournalEntry {
    id: ID!
    deviceId: String
    startedAt: Date!
    endedAt: Date!
    totalSleepTime: Float!
    "Why a goal sleep's bedtime is earlier than usual"
    plan: SleepPlan
    "A goal sleep's ideal bedtime, when it's been moved by hand"
    idealStartedAt: Date
    "A goal sleep's ideal wake-up, when it's been moved by hand"
    idealEndedAt: Date
    "Where a goal sleep is slept, when it's not at home"
    locationId: String
    "Where a goal sleep is slept, when it's an address that isn't a location"
    address: String
  }

  "When to go to bed and for how long, for the goal nights"
  type SleepSchedule {
    "By the weekday of the evening, 0 being Sunday, in minutes after the evening's midnight"
    bedtimes: [Int!]!
    sleepMinutes: Int!
    getReadyMinutes: Int!
  }

  "What has to be set off for in the morning after a goal sleep"
  type SleepPlan {
    summary: String!
    start: Date!
    travelSeconds: Float!
    getReadySeconds: Float!
    "The location it's at, when it's at one"
    placeLocationId: String
    "The address it's at, when that isn't a location's"
    address: String
    "The location the way there starts from: home, or where the night's slept. None when there's no way there, or it couldn't be planned, like from somewhere not on the map, and is guessed."
    originLocationId: String
  }

  type Meal implements JournalEntry {
    id: ID!
    type: String
    mealName: String
    location: String
    datetime: Date!
    foodEntries: [FoodEntry!]!
    url: String
  }

  type Delivery implements JournalEntry {
    id: ID!
    status: String!
    from: String!
    timestamp: Date!
    url: String
  }

  type Achievement implements JournalEntry {
    id: ID!
    name: String!
    gameName: String!
    description: String
    icon: String!
    gameIcon: String!
    unlockedAt: Date!
    globalPercentage: Float
    url: String
  }

  type FoodEntry {
    id: ID!
    type: String
    datetime: Date!
    nutritionalContents: NutritionalContents
    mealName: String
    food: Food!
    servings: Float
    servingSize: ServingSize
  }

  type Food {
    id: ID!
    description: String!
    servingSizes: [ServingSize!]
  }

  type ServingSize {
    unit: String!
    value: Float!
    nutritionMultiplier: Float!
  }

  type NutritionalContents {
    energy: CaloriesUnit!
    protein: Float
  }

  type CaloriesUnit {
    unit: String!
    value: Float!
  }

  type Duration {
    years: Float
    months: Float
    weeks: Float
    days: Float
    hours: Float
    minutes: Float
    seconds: Float
  }

  type Trip implements JournalEntry {
    id: ID!
    start: Date!
    end: Date!
    legs: [TripLeg!]!
  }

  type TripLeg {
    start: Date!
    end: Date!
    from: String!
    to: String!
    "Where the station it starts from is"
    fromLatitude: Float!
    fromLongitude: Float!
    "Where the station it ends at is"
    toLatitude: Float!
    toLongitude: Float!
    mode: String!
    badgeColor: String!
    badgeTextColor: String!
    badgeText: String!
  }

  type ExerciseSchedule {
    id: ID!
    exerciseId: Int!
    exerciseInfo: ExerciseInfo!
    enabled: Boolean!
    frequency: Duration!
    increment: Float
    workingSets: Int
    workingReps: Int
    deloadFactor: Float
    baseWeight: Float
    snoozedUntil: Date
    "Where its sets are done, unless the one that's due is moved"
    locationId: String
    nextSet: GoalSet
  }

  type GoalSet implements JournalEntry {
    # This is just the schedule entry ID prefixed with "next-", so normalizing works
    id: ID!
    lastWorkedOutAt: Date
    dueOn: Date!
    exerciseId: Int!
    successful: Boolean
    nextWorkingSets: Int
    nextWorkingSetInputs: [WorkoutSetInput!]
    "How much its effort is up or down from the last attempt's"
    effortChange: WorkoutSetInput
    "Where it's done, if anywhere in particular"
    locationId: String
    "Where the exercise has been done most often lately"
    usualLocationId: String
    exerciseSchedule: ExerciseSchedule!
  }

  type TodoSchedule {
    id: ID!
    name: String!
    enabled: Boolean!
    frequency: Duration!
    snoozedUntil: Date
    "Where its todos are done, if anywhere in particular"
    locationId: String
  }

  type GoalTodo implements JournalEntry {
    # This is just the schedule's ID prefixed with "goal-", so normalizing works
    id: ID!
    lastDoneAt: Date
    dueOn: Date!
    todoSchedule: TodoSchedule!
  }

  type Todo implements JournalEntry {
    id: ID!
    created: Date
    summary: String
    due: Date
    completed: Date
    "The goal it was done for"
    todoScheduleId: ID
    "Where it's done, if anywhere in particular"
    locationId: String
  }

  type Event implements JournalEntry {
    id: ID!
    created: Date
    summary: String
    start: Date!
    end: Date!
    due: Date
    datetype: String!
    location: String
    url: String
    transparency: String # "TRANSPARENT" or "OPAQUE" if the event is marked as free or busy respectively
    description: String
    "The user data sources it was scraped from, more than one when it's in several calendars"
    dataSourceIds: [ID!]
    "The repeating event it's an occurrence of, if it is"
    seriesId: ID
    guests: [EventGuest!]
    "Whether it's the user's own, rather than an invitation"
    isOrganizer: Boolean
    "To change it with, null if the user can't"
    version: String
    "The user's answer to the invitation it is, if it can be answered: needsAction, accepted, tentative or declined"
    response: String
    "What its chip shows when it's one of the user's countdownEvents, where alone it's known"
    countdownEmoji: String
  }

  """
  All the events by a name. Without an id, for the cache to not keep every one
  that's found.
  """
  type SearchEvent {
    "Of the next there is, or else of the last there was, as are its times"
    eventId: ID!
    summary: String!
    location: String
    start: Date!
    end: Date!
    "How many there are by the name"
    count: Int!
  }

  type SearchResults {
    "What was searched for, as the cache only keeps the latest"
    text: String!
    "Those to come first, the soonest at the top, then those that were, the latest at the top"
    events: [SearchEvent!]!
    "Those still to do first, the soonest due at the top, then those done, the latest at the top"
    todos: [Todo!]!
  }

  "What was on a day's date in a year before it"
  type OnThisDayYear {
    "The day it was then, as YYYY-MM-DD"
    date: String!
    "Of its workouts"
    exerciseIds: [Int!]!
    "The names of its events that don't repeat"
    events: [String!]!
  }

  type OnThisDay {
    "The day it's of, as the cache only keeps the latest"
    date: String!
    "Those there's anything from, the latest first"
    years: [OnThisDayYear!]!
  }

  type EventGuest {
    name: String!
    "needsAction, accepted, tentative or declined"
    response: String!
    isSelf: Boolean!
  }

  type Location {
    id: ID!
    userId: ID!
    name: String!
    createdAt: Date!
    updatedAt: Date!
    isFavorite: Boolean
    knownAddresses: [String!]
    latitude: Float
    longitude: Float
    boulderCircuits: [BoulderCircuit!]
    visitCount: Int
    mostRecentVisit: Date
    "How many nights have been slept here, as edited by hand"
    nightCount: Int
  }

  type BoulderCircuit {
    id: ID!
    name: String!
    createdAt: Date!
    updatedAt: Date!
    deletedAt: Date
    description: String
    holdColor: String
    holdColorSecondary: String
    labelColor: String
    gradeEstimate: Float
    gradeRange: [Float]
    hasZones: Boolean
  }

  type Workout implements JournalEntry {
    id: ID!
    workedOutAt: Date!
    materializedAt: Date
    createdAt: Date!
    updatedAt: Date!
    locationId: String
    source: String
    exercises: [WorkoutExercise!]!
    location: Location
  }

  type WorkoutExercise {
    id: ID!
    exerciseId: Int!
    exerciseInfo: ExerciseInfo!
    sets: [WorkoutSet!]!
    displayName: String
    comment: String
    "Which PRs every one of the sets was when it was done, unless it's climbing"
    setPRs: [WorkoutSetPRs!]
  }

  type WorkoutSetPRs {
    allTimePR: Boolean!
    oneYearPR: Boolean!
    threeMonthPR: Boolean!
  }

  type ExerciseStat {
    id: ID!
    exerciseId: Int!
    # totalVolume: Float
    # totalReps: Float
    # totalSets: Float
    # maxWeight: Float
    # maxReps: Float
    # maxSets: Float
    workedOutAt: Date!
    exerciseCount: Int!
    monthlyCount: Int!
    quarterlyCount: Int!
  }

  type ExerciseInfo {
    id: Int!
    name: String!
    aliases: [String!]!
    inputs: [ExerciseInfoInput!]!
    instructions: [ExerciseInfoInstruction!]
    isHidden: Boolean!
    tags: [ExerciseInfoTag!]
  }

  type ExerciseInfoInput {
    # populate this when migrating workoutform to use ExerciseInfo instead of ExerciseData
    type: String!
    options: [WorkoutSetInputOption!]
  }

  type ExerciseInfoInstruction {
    value: String!
  }

  type ExerciseInfoTag {
    name: String!
    type: String!
  }

  type WorkoutSet {
    id: ID!
    createdAt: Date
    updatedAt: Date
    inputs: [WorkoutSetInput!]!
    meta: [WorkoutSetMeta!]
    comment: String
  }

  type WorkoutSetMeta {
    key: String!
    value: String!
  }

  type WorkoutSetInput {
    unit: String
    value: Float
    # "weighted" or "assisted"
    assistType: String
  }

  type WorkoutSetInputOption {
    value: String
  }
`;

export const schema = makeExecutableSchema({ typeDefs, resolvers });
