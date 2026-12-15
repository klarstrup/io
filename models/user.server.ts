import { tz } from "@date-fns/tz";
import { Account } from "better-auth/types";
import {
  addWeeks,
  endOfDay,
  getDay,
  type Interval,
  isAfter,
  isBefore,
  isWithinInterval,
  setHours,
  startOfDay,
} from "date-fns";
import { JournalEntryType, journalEntryTypes } from "../app/diary/diaryUtils";
import { auth } from "../auth";
import type {
  GQEvent,
  GQExerciseInfo,
  GQJournalEntryUnion,
  GQMeal,
  GQGoalSet,
  GQTodo,
  GQTrip,
  GQWorkout,
  GQWorkoutExercise,
  GQWorkoutSet,
  GQWorkoutSetInput,
  GQWorkoutSetMeta,
} from "../graphql.generated/graphql";
import type { MongoVEvent } from "../lib";
import type { DSB } from "../sources/dsb";
import { DSBProductSummaries } from "../sources/dsb.server";
import {
  getURLsFromString,
  getUserIcalEventsBetween,
  getUserIcalTodosBetween,
  type IcalBetweenOptions,
  IcalEvents,
  isDeclinedByIo,
} from "../sources/ical.server";
import { MeyersMenus } from "../sources/meyers.server";
import { PostNordShipmentInformation } from "../sources/postnord.server";
import {
  SteamAppAchievements,
  SteamStoreItems,
  SteamUserAchievements,
} from "../sources/steam.server";
import { DataSource } from "../sources/utils";
import {
  endOfDayButItRespectsDayStartHour,
  rangeToQuery,
  unique,
} from "../utils";
import { getUserSleepsBetween } from "./goalSleep.server";
import { type ProxyCollection, proxyCollection } from "../utils.server";
import { getGoalTodos } from "./todoSchedules.server";
import type { ITodoScheduleWithExerciseProgram, IUser } from "./user";
import { getNextSets, MaterializedWorkoutsView } from "./workout.server";

export const Users = proxyCollection<IUser>("users");

export const Accounts =
  proxyCollection<Account<(typeof auth)["options"]["account"]>>("accounts");

/** A DSB check-in, as a trip of the legs it was for */
const toTrip = (
  productSummary: Pick<DSB.ProductSummary, "productSummary" | "checkInId">,
) => {
  const tripLegs = productSummary.productSummary.trips.flatMap(
    (trip) => trip.tripLegs,
  );

  const firstLeg = tripLegs[0];
  const firstLegFirstStop = firstLeg?.stops[0];
  const lastLeg = tripLegs[tripLegs.length - 1];
  const lastLegLastStop = lastLeg?.stops[lastLeg.stops.length - 1];
  return {
    __typename: "Trip",
    id: productSummary.checkInId,
    start:
      firstLegFirstStop?.actualTimeAndTrackInfo?.departureTime ||
      firstLegFirstStop?.plannedTimeAndTrackInfo?.departureTime ||
      firstLeg!.startDateTime,
    end:
      lastLegLastStop?.actualTimeAndTrackInfo?.arrivalTime ||
      lastLegLastStop?.plannedTimeAndTrackInfo?.arrivalTime ||
      lastLeg!.endDateTime,
    legs: tripLegs.map((leg) => {
      const firstStop = leg.stops[0]!;
      const lastStop = leg.stops[leg.stops.length - 1]!;
      const transport = leg.transports[0];
      return {
        __typename: "TripLeg",
        start:
          firstStop.actualTimeAndTrackInfo?.departureTime ||
          firstStop.plannedTimeAndTrackInfo?.departureTime ||
          leg.startDateTime,
        end:
          lastStop.actualTimeAndTrackInfo?.arrivalTime ||
          lastStop.plannedTimeAndTrackInfo?.arrivalTime ||
          leg.endDateTime,
        from: firstStop.location.name,
        to: lastStop.location.name,
        fromLatitude: firstStop.location.coordinate.latitude,
        fromLongitude: firstStop.location.coordinate.longitude,
        toLatitude: lastStop.location.coordinate.latitude,
        toLongitude: lastStop.location.coordinate.longitude,
        mode: transport?.meansOfTransportation || "unknown",
        badgeColor: transport?.badge?.colorCode || "",
        badgeTextColor: transport?.badge?.badgeTextColor || "",
        badgeText: transport?.badge?.longBadgeText || "",
      };
    }),
  } satisfies GQTrip;
};

export const getUserJournalEntry = async (
  user: IUser,
  type: string,
  id: string,
) => {
  if (!type || !id) return null;

  switch (type) {
    case "Todo":
    case "Event":
      // The same event can be in several calendars, as when an invite is
      // sent to more than one of them, and the diary shows it once
      const storedEvents = await (IcalEvents as ProxyCollection<MongoVEvent>)
        .find({ _io_userId: user.id, uid: id, type: "VEVENT" })
        .toArray();
      const events = storedEvents.length
        ? storedEvents
        : await getUserIcalEventInstances(user, id);
      const event = events[0];
      if (!event) return null;
      return {
        ...event,
        id: event.uid,
        __typename: "Event",
        dataSourceIds: unique(
          events.flatMap(
            (e: Pick<MongoVEvent, "_io_userDataSourceId">) =>
              e._io_userDataSourceId ?? [],
          ),
        ),
        url:
          typeof event.url === "string"
            ? event.url
            : (event.description &&
                getURLsFromString(event.description)?.[0]) ||
              null,
      } satisfies GQEvent;
    case "Trip": {
      const productSummary = await DSBProductSummaries.findOne(
        { _io_userId: user.id, checkInId: id },
        { projection: { productSummary: 1, checkInId: 1 } },
      );
      return productSummary && toTrip(productSummary);
    }
    case "Meal":
    case "Sleep":
    case "Workout":
    default:
      return null;
  }
};

/**
 * A repeat of an event isn't stored by itself: getUserIcalEventsBetween makes
 * it up, with its start date (in toLocaleDateString's format) in front of the
 * event's uid as its id. Make up that day's events again to find it, in every
 * calendar it's in.
 */
async function getUserIcalEventInstances(user: IUser, id: string) {
  // Which number is which in toLocaleDateString's format, e.g. 11/22/2001
  const exampleDate = new Date(2001, 10, 22).toLocaleDateString();
  const order = exampleDate.match(/\d+/g)!;
  const match = new RegExp(
    `^${exampleDate.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\d+/g, "(\\d+)")}-`,
  ).exec(id);
  if (!match) return [];

  const number = (example: string) => Number(match[order.indexOf(example) + 1]);
  const day = new Date(number("2001"), number("11") - 1, number("22"));
  if (Number.isNaN(day.getTime())) return [];

  return (
    await Array.fromAsync(
      getUserIcalEventsBetween(user, {
        start: startOfDay(day),
        end: endOfDay(day),
      }),
    )
  ).filter((event) => event.uid === id);
}

export const getUserJournalEntries = async (
  user: IUser,
  fromDay: Date,
  toDay: Date,
  typeFilter?: JournalEntryType | null,
  { includeSpanning = true }: IcalBetweenOptions = {},
) => {
  const now = new Date();
  const interval = {
    // Overfetch to midnight to include legacy workouts and all-day events that are stored with start
    start: startOfDay(fromDay),
    end: endOfDayButItRespectsDayStartHour(toDay),
  } satisfies Interval;
  const intervalQuery = rangeToQuery(interval.start, interval.end);

  let hasNextPage = false;
  let hasPreviousPage = false;
  const entries: GQJournalEntryUnion[] = [];
  const promises: Promise<unknown>[] = [];

  const userId = user.id;

  for (const type of journalEntryTypes) {
    if (typeFilter && typeFilter !== type) continue;

    switch (type) {
      case "Todo":
        hasNextPage = true;
        hasPreviousPage = true;
        promises.push(
          Array.fromAsync(
            getUserIcalTodosBetween(user, interval, { includeSpanning }),
            (todo) =>
              entries.push({
                ...todo,
                id: todo.uid,
                todoScheduleId: todo._io_todoScheduleId,
                locationId: todo._io_locationId,
                __typename: "Todo",
              } satisfies GQTodo),
          ),
        );
        break;
      case "Event":
        hasNextPage = true;
        hasPreviousPage = true;
        promises.push(
          Array.fromAsync(
            getUserIcalEventsBetween(user, interval, { includeSpanning }),
            (event) => {
              if (isDeclinedByIo(event)) return;

              return entries.push({
                ...event,
                id: event.uid,
                __typename: "Event",
                dataSourceIds: event._io_userDataSourceId
                  ? [event._io_userDataSourceId]
                  : [],
                url:
                  typeof event.url === "string"
                    ? event.url
                    : (event.description &&
                        getURLsFromString(event.description)?.[0]) ||
                      null,
              } satisfies GQEvent);
            },
          ),
        );
        break;
      case "Workout":
        hasPreviousPage = true; // Workouts are only in the past
        promises.push(
          Array.fromAsync(
            MaterializedWorkoutsView.find({
              userId,
              $or: [
                { workedOutAt: intervalQuery },
                // All-Day workouts are stored with workedOutAt at UTC 00:00 of the day
                { workedOutAt: startOfDay(interval.start, { in: tz("UTC") }) },
              ],
              deletedAt: { $exists: false },
            }),
            (workout) =>
              entries.push({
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
              } satisfies GQWorkout),
          ),
        );
        break;
      case "Sleep":
        hasPreviousPage = true;
        hasNextPage = true; // The goal sleeps of the nights to come
        promises.push(
          getUserSleepsBetween(user, interval, now).then((sleeps) =>
            entries.push(...sleeps),
          ),
        );
        break;
      case "GoalSet":
        hasNextPage = true; // Next sets are only in the future
        promises.push(
          Array.fromAsync(
            getNextSets(
              userId,
              (user.todoSchedules || []).filter(
                (schedule): schedule is ITodoScheduleWithExerciseProgram =>
                  Boolean(schedule.exerciseProgram),
              ),
              { interval },
            ),
            (nextSet) => {
              entries.push({
                ...nextSet,
                __typename: "GoalSet",
                nextWorkingSetInputs: nextSet.nextWorkingSetInputs?.map(
                  (input) => ({
                    ...input,
                    __typename: "WorkoutSetInput",
                  }),
                ),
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
              } satisfies GQGoalSet);
            },
          ),
        );
        break;
      case "GoalTodo":
        hasNextPage = true; // Goal todos are only in the future
        promises.push(
          getGoalTodos(userId, user.todoSchedules ?? [], { interval }).then(
            (goalTodos) => entries.push(...goalTodos),
          ),
        );
        break;
      case "Trip":
        if (isBefore(interval.end, new Date(2026, 7))) {
          hasNextPage = true;
          break;
        }

        hasPreviousPage = true; // Trips are only in the past
        if (isAfter(interval.start, now)) break;

        promises.push(
          Array.fromAsync(
            DSBProductSummaries.find(
              {
                _io_userId: userId,
                timestamp: intervalQuery,
                "paymentStatus.state": { $nin: ["ZERO_TRIP"] },
              },
              { projection: { productSummary: 1, timestamp: 1, checkInId: 1 } },
            ),
            (productSummary) => entries.push(toTrip(productSummary)),
          ),
        );
        break;
      case "Meal":
        if (isAfter(interval.start, addWeeks(now, 2))) {
          hasPreviousPage = true;
          break;
        }
        if (isBefore(interval.end, addWeeks(new Date(2026, 4), 2))) {
          hasNextPage = true;
          break;
        }
        hasPreviousPage = true;
        hasNextPage = true;
        promises.push(
          Array.fromAsync(
            user?.dataSources?.some(
              (dataSource) =>
                dataSource.source === DataSource.Meyers &&
                dataSource.paused !== true,
            )
              ? MeyersMenus.find(
                  { date_time: intervalQuery, "names.da": "Almanak" },
                  { projection: { date_time: 1, menu_sections: 1 } },
                )
              : [],
            (menu) => {
              if (getDay(menu.date_time) === 3) return; // wfh wednesday, skip

              entries.push({
                __typename: "Meal",
                id: menu._id.toString(),
                datetime: setHours(menu.date_time, 12, {
                  in: tz("Europe/Copenhagen"),
                }),
                type: "LUNCH",
                mealName: "Lunch",
                location: "H. C. Andersens Blvd. 11, 1553 København, Denmark",
                foodEntries: unique(
                  menu.menu_sections
                    .filter(
                      (section) =>
                        !section.names.da?.includes("halal") &&
                        !section.names.da?.includes("vegansk") &&
                        !section.names.da?.includes("vegetar") &&
                        (section.names.da?.includes("Varm ret") ||
                          section.names.da?.includes("Delikatesse") ||
                          section.names.da?.includes("Torsdagssødt")),
                    )
                    .flatMap((section) =>
                      section.menu_dishes
                        .map((dish) => {
                          const sectionName = section.names.en || "";
                          const dishName = dish.names.da || "";
                          let prefix = "";

                          const lDish = dishName.toLowerCase();
                          const lSection = sectionName.toLowerCase();
                          if (lSection.includes("hot dish")) {
                            if (lDish.includes("burrito")) {
                              prefix = "🌯";
                            } else if (lDish.includes("burger")) {
                              prefix = "🍔";
                            } else if (lDish.includes("pasta")) {
                              prefix = "🍝";
                            } else if (lDish.includes("pizza")) {
                              prefix = "🍕";
                            } else if (
                              lDish.includes("soup") ||
                              lDish.includes("suppe")
                            ) {
                              prefix = "🍲";
                            } else if (lDish.includes("taco")) {
                              prefix = "🌮";
                            } else if (lDish.includes("pita")) {
                              prefix = "🥙";
                            } else if (
                              lDish.includes("karry") ||
                              lDish.includes("curry") ||
                              lDish.includes("korma") ||
                              lDish.includes("masala")
                            ) {
                              prefix = "🍛";
                            } else {
                              prefix = "🥘";
                            }
                          } else if (lSection.includes("delicacy")) {
                            if (
                              (lDish.includes("salad") ||
                                lDish.includes("salat")) &&
                              !lDish.includes("crab")
                            ) {
                              prefix = "🥗";
                            } else {
                              prefix = "🥪";
                            }
                          } else if (lSection.includes("thursday sweet")) {
                            prefix = "🍰";
                          }

                          return `${prefix} ${dishName || ""}`;
                        })
                        .filter(Boolean)
                        .map((name) =>
                          / - /.test(name)
                            ? name.split(/ - /)[0]
                            : / topped with /.test(name)
                              ? name.split(/ topped with /)[0]
                              : / with /.test(name)
                                ? name.split(/ with /)[0]
                                : / of /.test(name)
                                  ? name.split(/ of /)[0]
                                  : /, /.test(name)
                                    ? name.split(/, /)[0]
                                    : name,
                        ),
                    )
                    .filter(Boolean),
                ).map((dish) => ({
                  id: dish,
                  type: "FOOD_ENTRY",
                  datetime: setHours(menu.date_time, 12, {
                    in: tz("Europe/Copenhagen"),
                  }),
                  nutritionalContents: null,
                  mealName: "Lunch",
                  food: { id: dish, description: dish, __typename: "Food" },
                  servings: null,
                  servingSize: null,
                  __typename: "FoodEntry",
                })),
                url: "https://meyers.dk/frokost/almanak",
              } satisfies GQMeal);
            },
          ),
        );
        break;
      case "Delivery":
        hasNextPage = hasPreviousPage = true; // Deliveries can be both in the past and the future
        promises.push(
          Array.fromAsync(
            PostNordShipmentInformation.find(
              { _io_userId: userId },
              { projection: { shipmentId: 1, sender: 1, items: 1 } },
            ),
            (postNordShipmentInformation) => {
              const firstItem = postNordShipmentInformation.items[0];
              if (!firstItem) return;
              const lastEvent = firstItem.events[firstItem.events.length - 1];
              if (!lastEvent) return;

              if (!isWithinInterval(lastEvent.eventTime, interval)) return;

              entries.push({
                id: postNordShipmentInformation.shipmentId,
                url: `https://tracking.postnord.com/dk/tracking?id=${postNordShipmentInformation.shipmentId}`,
                timestamp: lastEvent.eventTime,
                status: lastEvent.status,
                from: postNordShipmentInformation.sender.name,
                __typename: "Delivery",
              } satisfies GQJournalEntryUnion);
            },
          ),
        );
        break;
      case "Achievement":
        promises.push(
          ...(user.dataSources || [])
            .filter((ds) => ds.source === "steam")
            .map((ds) => ds.config)
            .filter((config) => config.steamid)
            .map((config) => {
              hasPreviousPage ||= config.created_at
                ? isBefore(config.created_at, interval.start)
                : true;

              return Array.fromAsync(
                SteamUserAchievements.find({
                  steamid: { $in: [config.steamid!] },
                  unlocked_at: intervalQuery,
                }),
                async (steamUserAchievement) => {
                  const [steamAchievement, steamStoreItem] = await Promise.all([
                    SteamAppAchievements.findOne({
                      appid: steamUserAchievement.appid,
                      internal_key: steamUserAchievement.internal_key,
                    }),
                    SteamStoreItems.findOne({
                      appid: steamUserAchievement.appid,
                    }),
                  ]);
                  if (!steamAchievement) {
                    console.warn(
                      `Missing steamAchievement for achievement: ${steamUserAchievement.internal_key} in app: ${steamUserAchievement.appid} with internal key: ${steamUserAchievement.internal_key}`,
                    );
                    return;
                  }
                  if (!steamStoreItem) {
                    console.warn(
                      `Missing steamStoreItem for achievement: ${steamUserAchievement.internal_key} in app: ${steamUserAchievement.appid}`,
                    );
                    return;
                  }

                  entries.push({
                    id: `${steamUserAchievement.appid}-${steamUserAchievement.internal_key}-${steamUserAchievement.steamid}`,
                    gameName: steamStoreItem.name,
                    name: steamAchievement.name,
                    description: steamAchievement.description,
                    unlockedAt: steamUserAchievement.unlocked_at,
                    globalPercentage: steamAchievement.globalpercentage,
                    gameIcon: `https://shared.fastly.steamstatic.com/community_assets/images/apps/${steamStoreItem.appid}/${steamStoreItem.community_icon}.jpg`,
                    /*
              gameBanner: `https://shared.fastly.steamstatic.com/store_item_assets/${steamStoreItem.asset_url_format.replace(
                "${FILENAME}",
                steamStoreItem.library_capsule,
              )}`,
              */

                    icon: `https://shared.akamai.steamstatic.com/community_assets/images/apps/${steamUserAchievement.appid}/${steamAchievement.icon_achieved}`,
                    url: `https://steamcommunity.com/id/${config.profile_url}/achievements/${steamUserAchievement.appid}`,
                    __typename: "Achievement",
                  } satisfies GQJournalEntryUnion);
                },
              );
            }),
        );
        break;
    }
  }

  await Promise.all(promises);

  return { entries, hasNextPage, hasPreviousPage };
};
