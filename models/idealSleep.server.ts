import { TZDate } from "@date-fns/tz";
import { addDays, addHours, max, min, startOfDay } from "date-fns";
import {
  getUserIcalEventsBetween,
  isDeclinedByIo,
} from "../sources/ical.server";
import { dateToString, dayStartHour, DEFAULT_TIMEZONE } from "../utils";
import {
  getEarliestDeparture,
  getMorningCommitments,
  type MorningPlan,
} from "./idealSleep";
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

const toCoordinates = ({
  coordinates: [longitude, latitude],
}: {
  coordinates: [number, number];
}): Coordinates => ({ latitude, longitude });

/**
 * What has to be set off for first in the morning after each of the nights
 * that overlap the interval, by the date of the night's evening, and how long
 * it takes to get there from home. Only the nights of the coming week are
 * planned.
 */
export async function getUserMorningPlans(
  user: IUser,
  interval: { start: Date; end: Date },
  now = new Date(),
) {
  const plans = new Map<string, MorningPlan>();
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
  if (!mornings.length) return plans;

  const [events, locations] = await Promise.all([
    Array.fromAsync(
      getUserIcalEventsBetween(user, {
        start: max([mornings[0]!.start, now]),
        end: min([mornings.at(-1)!.end, addDays(now, PLAN_DAYS + 1)]),
      }),
    ),
    Locations.find(
      { userId: user.id, deletedAt: { $exists: false } },
      { projection: { name: 1, knownAddresses: 1, point: 1 } },
    ).toArray(),
  ]);
  const home = locations.find(
    (location) => location.name.toLowerCase() === "home",
  )?.point;

  const travelSecondsTo = async (location: string | undefined, by: Date) => {
    if (!location?.trim() || isOnlineMeetingLocation(location)) return 0;

    const place = findLocationAtAddress(locations, location)?.point;
    if (!place || !home) return UNKNOWN_TRAVEL_SECONDS;

    return (
      (await getTravelSeconds(
        toCoordinates(home),
        toCoordinates(place),
        by,
        timeZone,
      )) ?? UNKNOWN_TRAVEL_SECONDS
    );
  };

  const attending = events.filter((event) => !isDeclinedByIo(event));
  for (const { evening, start, end } of mornings) {
    const candidates: MorningPlan[] = [];
    // One at a time, so that a journey asked about twice is looked up once
    for (const event of getMorningCommitments(attending, { start, end })) {
      candidates.push({
        summary: event.summary || "the first thing",
        start: event.start,
        travelSeconds: await travelSecondsTo(event.location, event.start),
      });
    }

    const plan = getEarliestDeparture(candidates);
    if (plan) plans.set(evening, plan);
  }

  return plans;
}
