import { TZDate } from "@date-fns/tz";
import { addDays, addHours, max, min, startOfDay, subQuarters } from "date-fns";
import type { GQSleep } from "../graphql.generated/graphql";
import { DataSource } from "../sources/utils";
import {
  getUserWithingsSleepSummarySeriesBetween,
  WithingsSleepSummarySeries,
} from "../sources/withings.server";
import type { Withings } from "../sources/withings";
import { dateToString, dayStartHour, DEFAULT_TIMEZONE } from "../utils";
import { proxyCollection } from "../utils.server";
import { getUserEventsBetween } from "./event.server";
import {
  type SleepPlan,
  getGoalSleepsBetween,
  getMorningCommitments,
  getSleepAdherence,
  getSleepSchedule,
  getTypicalFallAsleepSeconds,
  type SleepPlanEdit,
} from "./goalSleep";
import {
  type Coordinates,
  findLocationAtAddress,
  isOnlineMeetingLocation,
} from "./location";
import { Locations } from "./location.server";
import { getTravelSeconds } from "./travel.server";
import type { IUser } from "./user";

/** How far ahead to plan, so the journey planner is only asked about soon */
const PLAN_DAYS = 7;
/** For a place that isn't on the map, or a journey that can't be planned */
const UNKNOWN_TRAVEL_SECONDS = 30 * 60;

export interface SleepPlanEditData extends SleepPlanEdit {
  userId: string;
  createdAt: Date;
  updatedAt: Date;
  /** The midnight starting the night's evening, in the user's time zone */
  evening: Date;
}

export const SleepPlanEdits =
  proxyCollection<SleepPlanEditData>("sleep_plan_edits");

/** How many nights the user has slept at each location, by its id */
export async function getUserNightCounts(userId: string) {
  const counts = await SleepPlanEdits.aggregate<{
    _id: string;
    nights: number;
  }>([
    { $match: { userId, locationId: { $exists: true } } },
    { $group: { _id: "$locationId", nights: { $count: {} } } },
  ]).toArray();
  return new Map(counts.map(({ _id, nights }) => [_id, nights]));
}

const getWithingsUserId = (user: IUser) =>
  user.dataSources?.find(
    (dataSource) => dataSource.source === DataSource.Withings,
  )?.config?.accessTokenResponse?.userid;

/** How long it usually takes the user to fall asleep, going by their latest nights */
export async function getUserFallAsleepSeconds(user: IUser) {
  const withingsUserId = getWithingsUserId(user);
  if (!withingsUserId) return getTypicalFallAsleepSeconds([]);

  const nights = await WithingsSleepSummarySeries.find(
    { _withings_userId: Number(withingsUserId) },
    {
      sort: { endedAt: -1 },
      limit: 30,
      projection: { data: 1 },
    },
  ).toArray();

  return getTypicalFallAsleepSeconds(
    nights
      .map((night) => night.data.sleep_latency)
      .filter((latency) => typeof latency === "number"),
  );
}

/** What the sleep goal's table shows, of the nights that were recorded */
export async function getUserSleepStats(user: IUser) {
  const _withings_userId = Number(getWithingsUserId(user));
  const [fallAsleepSeconds, count, latest, nights] = await Promise.all([
    getUserFallAsleepSeconds(user),
    WithingsSleepSummarySeries.countDocuments({ _withings_userId }),
    WithingsSleepSummarySeries.findOne(
      { _withings_userId },
      { sort: { endedAt: -1 }, projection: { endedAt: 1 } },
    ),
    WithingsSleepSummarySeries.find(
      { _withings_userId, endedAt: { $gte: subQuarters(new Date(), 1) } },
      { projection: { startedAt: 1, endedAt: 1, data: 1 } },
    ).toArray(),
  ]);

  return {
    fallAsleepSeconds,
    total: latest && { lastDoneAt: latest.endedAt, count },
    adherence: getSleepAdherence(
      nights.map(({ startedAt, endedAt, data }) => ({
        startedAt,
        endedAt,
        totalSleepTime: data.total_sleep_time,
      })),
      user.timeZone || DEFAULT_TIMEZONE,
      getSleepSchedule(user),
      fallAsleepSeconds,
    ),
  };
}

const toCoordinates = ({
  coordinates: [longitude, latitude],
}: {
  coordinates: [number, number];
}): Coordinates => ({ latitude, longitude });

/**
 * What has to be set off for first in the morning after each of the nights
 * that overlap the interval, by the date of the night's evening, and how long
 * it takes to get there from home, or from where the night is slept when it's
 * not. Only the nights of the coming week are planned.
 */
export async function getUserSleepPlans(
  user: IUser,
  interval: { start: Date; end: Date },
  now = new Date(),
  // A promise of them, to fetch them while the events and locations are
  sleepPlanEditsPromise:
    | Map<string, SleepPlanEdit>
    | Promise<Map<string, SleepPlanEdit>> = new Map(),
  // Events that hold the mornings', when they're looked up anyway
  getEvents?: () => ReturnType<typeof getUserEventsBetween>,
) {
  const sleepPlans = new Map<string, SleepPlan>();
  const timeZone = user.timeZone || DEFAULT_TIMEZONE;

  // The diary day after each evening, from the nights that overlap the interval
  const mornings: { evening: string; start: Date; end: Date }[] = [];
  for (
    let evening = startOfDay(addDays(new TZDate(interval.start, timeZone), -1));
    evening < interval.end;
    evening = addDays(evening, 1)
  ) {
    const start = addHours(addDays(evening, 1), dayStartHour);
    const end = addDays(start, 1);
    if (end <= now || start > addDays(now, PLAN_DAYS)) continue;
    mornings.push({ evening: dateToString(evening), start, end });
  }
  if (!mornings.length) return sleepPlans;

  const eventsFrom = max([mornings[0]!.start, now]);
  const [events, locations, sleepPlanEdits] = await Promise.all([
    getEvents
      ? getEvents().then((events) =>
          // Not what's over already
          events.filter((event) => event.end >= eventsFrom),
        )
      : getUserEventsBetween(user, {
          start: eventsFrom,
          end: min([mornings.at(-1)!.end, addDays(now, PLAN_DAYS + 1)]),
        }),
    Locations.find(
      { userId: user.id, deletedAt: { $exists: false } },
      { projection: { name: 1, knownAddresses: 1, point: 1 } },
    ).toArray(),
    sleepPlanEditsPromise,
  ]);
  const home = locations.find(
    (location) => location.name.toLowerCase() === "home",
  );

  /** Where an event is, and how long it takes to get there from where the day starts */
  const getWayTo = async (
    location: string | undefined,
    by: Date,
    origin: typeof home,
  ): Promise<
    Pick<
      SleepPlan,
      "travelSeconds" | "placeLocationId" | "address" | "originLocationId"
    >
  > => {
    if (!location?.trim() || isOnlineMeetingLocation(location)) {
      return { travelSeconds: 0 };
    }

    const destination = findLocationAtAddress(locations, location);
    const place = destination
      ? { placeLocationId: String(destination._id) }
      : { address: location.trim() };
    if (destination && destination === origin) {
      return {
        travelSeconds: 0,
        ...place,
        originLocationId: String(origin._id),
      };
    }

    const seconds =
      destination?.point && origin?.point
        ? await getTravelSeconds(
            toCoordinates(origin.point),
            toCoordinates(destination.point),
            by,
            timeZone,
          )
        : null;
    return seconds === null
      ? { travelSeconds: UNKNOWN_TRAVEL_SECONDS, ...place }
      : {
          travelSeconds: seconds,
          ...place,
          originLocationId: String(origin!._id),
        };
  };

  // All the ways there at once: getTravelSeconds looks up a journey asked
  // about twice meanwhile only once
  await Promise.all(
    mornings.map(async ({ evening, start, end }) => {
      const edit = sleepPlanEdits.get(evening);
      // Not on the map when it's an address that isn't a location
      const origin = edit?.address
        ? findLocationAtAddress(locations, edit.address)
        : (locations.find(
            (location) => String(location._id) === edit?.locationId,
          ) ?? home);
      const candidates = await Promise.all(
        getMorningCommitments(events, { start, end }).map(
          async (event): Promise<SleepPlan> => ({
            summary: event.summary || "the first thing",
            start: event.start,
            ...(await getWayTo(event.location, event.start, origin)),
          }),
        ),
      );
      // The one that has to be set off for first, like a later one further
      // away, and of those as early the one that's somewhere, which says more
      let plan: SleepPlan | undefined;
      for (const candidate of candidates) {
        const leaving = +candidate.start - candidate.travelSeconds * 1000;
        const planLeaving = plan && +plan.start - plan.travelSeconds * 1000;
        if (
          !plan ||
          leaving < planLeaving! ||
          (leaving === planLeaving &&
            (candidate.placeLocationId || candidate.address) &&
            !(plan.placeLocationId || plan.address))
        ) {
          plan = candidate;
        }
      }

      if (plan) sleepPlans.set(evening, plan);
    }),
  );

  return sleepPlans;
}

/** A sleep from Withings, as the diary has it */
export const toSleep = (
  sleep: Pick<Withings.SleepSummarySeries, "id" | "hash_deviceid" | "data"> & {
    startedAt: Date;
    endedAt: Date;
  },
) =>
  ({
    id: String(sleep.id),
    deviceId: sleep.hash_deviceid,
    startedAt: sleep.startedAt,
    endedAt: sleep.endedAt,
    totalSleepTime: sleep.data.total_sleep_time,
    __typename: "Sleep",
  }) satisfies GQSleep;

/**
 * The user's sleeps in the interval, and the goal ones of the nights no sleep
 * is in for yet, planned for the mornings after them and as edited by hand
 */
export async function getUserSleepsBetween(
  user: IUser,
  interval: { start: Date; end: Date },
  now = new Date(),
  getEvents?: () => ReturnType<typeof getUserEventsBetween>,
) {
  const timeZone = user.timeZone || DEFAULT_TIMEZONE;
  const sleepPlanEditsPromise = SleepPlanEdits.find({
    userId: user.id,
    // The night before the interval can still be going on at its start
    evening: {
      $gte: startOfDay(addDays(new TZDate(interval.start, timeZone), -1)),
      $lt: interval.end,
    },
  })
    .toArray()
    .then(
      (edits) =>
        // By the date of their evening
        new Map<string, SleepPlanEdit>(
          edits.map(({ evening, startedAt, endedAt, locationId, address }) => [
            dateToString(new TZDate(evening, timeZone)),
            { startedAt, endedAt, locationId, address },
          ]),
        ),
    );
  const [sleeps, fallAsleepSeconds, sleepPlanEdits, sleepPlans] =
    await Promise.all([
      Array.fromAsync(
        getUserWithingsSleepSummarySeriesBetween(user, interval),
        toSleep,
      ),
      getUserFallAsleepSeconds(user),
      sleepPlanEditsPromise,
      // The mornings set off from where the nights are slept
      getUserSleepPlans(user, interval, now, sleepPlanEditsPromise, getEvents),
    ]);

  const goalSleeps = getGoalSleepsBetween(
    interval,
    timeZone,
    now,
    sleepPlans,
    getSleepSchedule(user),
    fallAsleepSeconds,
    sleepPlanEdits,
  );
  return [
    ...sleeps,
    // Not the nights a sleep is in for already
    ...goalSleeps.filter(
      (goalSleep) =>
        !sleeps.some(
          (sleep) =>
            sleep.startedAt < goalSleep.endedAt &&
            sleep.endedAt > goalSleep.startedAt,
        ),
    ),
  ];
}
