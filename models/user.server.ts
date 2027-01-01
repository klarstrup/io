import { tz, TZDate } from "@date-fns/tz";
import { waitUntil } from "@vercel/functions";
import { Account } from "better-auth/types";
import {
  addDays,
  addWeeks,
  addYears,
  areIntervalsOverlapping,
  format,
  getDay,
  type Interval,
  isAfter,
  isBefore,
  isWithinInterval,
  setHours,
  startOfDay,
} from "date-fns";
import { ObjectId } from "mongodb";
import { JournalEntryType, journalEntryTypes } from "../app/diary/diaryUtils";
import { auth } from "../auth";
import type {
  GQAchievement,
  GQEvent,
  GQExerciseInfo,
  GQGoalSet,
  GQJournalEntryUnion,
  GQMeal,
  GQTodo,
  GQTrip,
  GQWorkout,
  GQWorkoutExercise,
  GQWorkoutSet,
  GQWorkoutSetInput,
  GQWorkoutSetMeta,
} from "../graphql.generated/graphql";
import type { DSB } from "../sources/dsb";
import { DSBProductSummaries } from "../sources/dsb.server";
import {
  getUserIcalTodosBetween,
  type IcalBetweenOptions,
} from "../sources/ical.server";
import { MeyersMenus } from "../sources/meyers.server";
import { PostNordShipmentInformation } from "../sources/postnord.server";
import type { Steam } from "../sources/steam";
import {
  SteamAppAchievements,
  SteamStoreItems,
  SteamUserAchievements,
} from "../sources/steam.server";
import { DataSource } from "../sources/utils";
import { WithingsSleepSummarySeries } from "../sources/withings.server";
import {
  dateToString,
  dayStartHour,
  DEFAULT_TIMEZONE,
  endOfDayButItRespectsDayStartHour,
  mergeGenerators,
  pick,
  rangeToQuery,
  unique,
  uniqueBy,
} from "../utils";
import { proxyCollection } from "../utils.server";
import { getEventDays, getEventsByName } from "./event";
import { getUserEvent, getUserEventsBetween } from "./event.server";
import { getUserSleepsBetween, toSleep } from "./goalSleep.server";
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

/** A user's Steam achievement, with what it and its game are called */
const toAchievement = async (
  {
    appid,
    internal_key,
    steamid,
    unlocked_at,
  }: Steam.MongoSteamUserAchievement,
  profileUrl: string | undefined,
) => {
  const [steamAchievement, steamStoreItem] = await Promise.all([
    SteamAppAchievements.findOne({ appid, internal_key }),
    SteamStoreItems.findOne({ appid }),
  ]);
  if (!steamAchievement || !steamStoreItem) {
    console.warn(
      `Missing ${steamAchievement ? "steamStoreItem" : "steamAchievement"} for achievement: ${internal_key} in app: ${appid}`,
    );
    return null;
  }

  return {
    id: `${appid}-${internal_key}-${steamid}`,
    gameName: steamStoreItem.name,
    name: steamAchievement.name,
    description: steamAchievement.description,
    unlockedAt: unlocked_at,
    globalPercentage: steamAchievement.globalpercentage,
    gameIcon: `https://shared.fastly.steamstatic.com/community_assets/images/apps/${steamStoreItem.appid}/${steamStoreItem.community_icon}.jpg`,
    /*
    gameBanner: `https://shared.fastly.steamstatic.com/store_item_assets/${steamStoreItem.asset_url_format.replace(
      "${FILENAME}",
      steamStoreItem.library_capsule,
    )}`,
    */
    icon: `https://shared.akamai.steamstatic.com/community_assets/images/apps/${appid}/${steamAchievement.icon_achieved}`,
    url: profileUrl
      ? `https://steamcommunity.com/id/${profileUrl}/achievements/${appid}`
      : null,
    __typename: "Achievement",
  } satisfies GQAchievement;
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
      const event = await getUserEvent(user, id);
      return event && ({ ...event, __typename: "Event" } satisfies GQEvent);
    case "Trip": {
      const productSummary = await DSBProductSummaries.findOne(
        { _io_userId: user.id, checkInId: id },
        { projection: { productSummary: 1, checkInId: 1 } },
      );
      return productSummary && toTrip(productSummary);
    }
    case "Sleep": {
      const sleep = await WithingsSleepSummarySeries.findOne({
        _io_userId: user.id,
        id: Number(id),
      });
      return sleep && toSleep(sleep);
    }
    case "Achievement": {
      const [appid, internal_key, steamid] = id.split("-");
      const config = user.dataSources
        ?.filter((ds) => ds.source === "steam")
        .find((ds) => ds.config.steamid === steamid)?.config;
      const achievement =
        config &&
        (await SteamUserAchievements.findOne({
          appid: Number(appid),
          internal_key: Number(internal_key),
          steamid,
        }));
      return achievement
        ? toAchievement(achievement, config.profile_url)
        : null;
    }
    case "Meal":
    case "Workout":
    default:
      return null;
  }
};

/**
 * The events a user counts down to that haven't started, soonest first. They're
 * read anew, as `user` is from before the change that asks for them.
 */
export const getUserCountdownEvents = async (user: IUser) => {
  const _id = new ObjectId(user.id);
  const countdowns =
    (await Users.findOne({ _id }, { projection: { countdowns: 1 } }))
      ?.countdowns ?? [];
  const now = new Date();
  const events = (
    await Promise.all(
      countdowns.map(async ({ eventId, emoji }) => {
        const event = await getUserEvent(user, eventId);
        return (
          event &&
          ({
            ...event,
            countdownEmoji: emoji ?? null,
            __typename: "Event",
          } satisfies GQEvent)
        );
      }),
    )
  ).filter((event) => event !== null);

  // Those that have started are forgotten, as there's no switch left to do
  // that with. Not those that aren't found, which an event can be for a moment
  // while its calendar is synced.
  const startedIds = events
    .filter((event) => event.start <= now)
    .map((event) => event.id);
  if (startedIds.length) {
    waitUntil(
      Users.updateOne(
        { _id },
        { $pull: { countdowns: { eventId: { $in: startedIds } } } },
      ),
    );
  }

  return events
    .filter((event) => event.start > now)
    .sort((a, b) => a.start.getTime() - b.start.getTime());
};

/**
 * What the user did on a day's date in the years before it: the exercises of
 * its workouts and the events that don't repeat, for the years with any
 */
export const getUserOnThisDay = async (user: IUser, date: string) => {
  const [year, month, day] = date.split("-").map(Number);
  const timeZone = user.timeZone || DEFAULT_TIMEZONE;
  const days = Array.from({ length: 20 }, (_, i) => {
    const start = new TZDate(
      year! - 1 - i,
      month! - 1,
      day!,
      dayStartHour,
      timeZone,
    );
    return {
      date: dateToString(start),
      key: format(start, "yyyy-MM-dd"),
      // To the same time the day after where the user is, however long it is
      interval: { start: new Date(start), end: new Date(addDays(start, 1)) },
      // All-Day workouts are stored with workedOutAt at UTC 00:00 of the day
      allDay: new Date(Date.UTC(year! - 1 - i, month! - 1, day)),
      // A 29th of February isn't in most years
      isThen: start.getDate() === day,
    };
  }).filter(({ isThen }) => isThen);

  const [workouts, events] = await Promise.all([
    MaterializedWorkoutsView.find(
      {
        userId: user.id,
        $or: days.flatMap(({ interval, allDay }) => [
          { workedOutAt: { $gte: interval.start, $lt: interval.end } },
          { workedOutAt: allDay },
        ]),
        deletedAt: { $exists: false },
      },
      { projection: { workedOutAt: 1, exercises: 1 } },
    ).toArray(),
    // Every year's in one lookup of each calendar, without what's there every
    // week or every year
    getUserEventsBetween(
      user,
      { start: days.at(-1)!.interval.start, end: days[0]!.interval.end },
      { unrepeatedIn: days.map(({ interval }) => interval) },
    ),
  ]);

  return {
    __typename: "OnThisDay" as const,
    date,
    years: days
      .map(({ date, key, interval, allDay }) => ({
        __typename: "OnThisDayYear" as const,
        date,
        exerciseIds: unique(
          workouts
            .filter(
              ({ workedOutAt }) =>
                (workedOutAt >= interval.start && workedOutAt < interval.end) ||
                workedOutAt.getTime() === allDay.getTime(),
            )
            .flatMap(({ exercises }) =>
              exercises.map(({ exerciseId }) => exerciseId),
            ),
        ),
        // Those of this year's day. Not what has no name, nor what's the day
        // before's or after's and only in the day's night. Each name once,
        // without the spaces some have around them.
        events: unique(
          events
            .filter((event) => {
              const { first, last } = getEventDays(event, timeZone);
              return (
                areIntervalsOverlapping(event, interval) &&
                event.summary?.trim() &&
                first <= key &&
                key <= last
              );
            })
            .map(({ summary }) => summary.trim()),
        ),
      }))
      .filter(({ exerciseIds, events }) => exerciseIds.length || events.length),
  };
};

/**
 * The user's events and todos with a text in their name, the 50 first of each.
 * Events by the same name are one. Todos still to do are first, the soonest
 * due at the top, then those done, the latest at the top.
 */
export const getUserSearchResults = async (user: IUser, text: string) => {
  const now = new Date();
  const ever = { start: new Date(0), end: addYears(now, 1) };
  const [events, undatedTodos, datedTodos] = await Promise.all([
    getUserEventsBetween(user, ever, { text }),
    // Which no interval has
    Array.fromAsync(getUserIcalTodosBetween(user, null, { text })),
    Array.fromAsync(getUserIcalTodosBetween(user, ever, { text })),
  ]);

  return {
    __typename: "SearchResults" as const,
    text,
    events: getEventsByName(
      // An occurrence can have another name than what it's one of, or none
      events.filter(({ summary }) =>
        summary?.toLowerCase().includes(text.toLowerCase()),
      ),
      now,
    )
      .slice(0, 50)
      .map(({ event, count }) => ({
        ...pick(event, "summary", "start", "end", "location"),
        eventId: event.id,
        count,
        __typename: "SearchEvent" as const,
      })),
    todos: uniqueBy([...undatedTodos, ...datedTodos], ({ uid }) => uid)
      .sort((a, b) =>
        a.completed && b.completed
          ? b.completed.getTime() - a.completed.getTime()
          : a.completed || b.completed
            ? Number(Boolean(a.completed)) - Number(Boolean(b.completed))
            : (a.due?.getTime() ?? Infinity) - (b.due?.getTime() ?? Infinity),
      )
      .slice(0, 50)
      .map((todo) => ({
        ...todo,
        id: todo.uid,
        todoScheduleId: todo._io_todoScheduleId,
        locationId: todo._io_locationId,
        __typename: "Todo" as const,
      })),
  };
};

export const getUserJournalEntries = (
  user: IUser,
  fromDay: Date,
  toDay: Date,
  typeFilter?: JournalEntryType[] | null,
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
  const generators: AsyncGenerator<GQJournalEntryUnion>[] = [];

  const userId = user.id;

  // Looked up once for the diary and for the nights' plans, which are for the
  // mornings up to two days after the interval
  let events: ReturnType<typeof getUserEventsBetween> | undefined;
  const getEvents = () =>
    (events ??= getUserEventsBetween(
      user,
      { start: interval.start, end: addDays(interval.end, 3) },
      { includeSpanning },
    ));

  for (const type of journalEntryTypes) {
    if (typeFilter && !typeFilter.includes(type)) continue;

    switch (type) {
      case "Todo":
        hasNextPage = true;
        hasPreviousPage = true;
        generators.push(
          (async function* () {
            for await (const todo of getUserIcalTodosBetween(user, interval, {
              includeSpanning,
            })) {
              yield {
                ...todo,
                id: todo.uid,
                todoScheduleId: todo._io_todoScheduleId,
                locationId: todo._io_locationId,
                __typename: "Todo",
              } satisfies GQTodo;
            }
          })(),
        );
        break;
      case "Event":
        hasNextPage = true;
        hasPreviousPage = true;
        generators.push(
          (async function* () {
            for (const event of await getEvents()) {
              // Not what's only there for the mornings after the interval,
              // or spans the interval by ending in those
              if (
                event.start > interval.end ||
                (!includeSpanning &&
                  event.start < interval.start &&
                  event.end > interval.end)
              ) {
                continue;
              }
              yield { ...event, __typename: "Event" } satisfies GQEvent;
            }
          })(),
        );
        break;
      case "Workout":
        hasPreviousPage = true; // Workouts are only in the past
        generators.push(
          (async function* () {
            for await (const workout of MaterializedWorkoutsView.find({
              userId,
              $or: [
                { workedOutAt: intervalQuery },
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
          })(),
        );
        break;
      case "Sleep":
        hasPreviousPage = true;
        hasNextPage = true; // The goal sleeps of the nights to come
        generators.push(
          (async function* () {
            yield* await getUserSleepsBetween(user, interval, now, getEvents);
          })(),
        );
        break;
      case "GoalSet":
        hasNextPage = true; // Next sets are only in the future
        generators.push(
          (async function* () {
            for await (const nextSet of getNextSets(
              userId,
              (user.todoSchedules || []).filter(
                (schedule): schedule is ITodoScheduleWithExerciseProgram =>
                  Boolean(schedule.exerciseProgram),
              ),
              { interval },
            )) {
              yield {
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
              } satisfies GQGoalSet;
            }
          })(),
        );
        break;
      case "GoalTodo":
        hasNextPage = true; // Goal todos are only in the future
        generators.push(
          (async function* () {
            yield* await getGoalTodos(userId, user.todoSchedules ?? [], {
              interval,
            });
          })(),
        );
        break;
      case "Trip":
        if (isBefore(interval.end, new Date(2026, 7))) {
          hasNextPage = true;
          break;
        }

        hasPreviousPage = true; // Trips are only in the past
        if (isAfter(interval.start, now)) break;

        generators.push(
          (async function* () {
            for await (const productSummary of DSBProductSummaries.find(
              {
                _io_userId: userId,
                timestamp: intervalQuery,
                "paymentStatus.state": { $nin: ["ZERO_TRIP"] },
              },
              { projection: { productSummary: 1, timestamp: 1, checkInId: 1 } },
            )) {
              yield toTrip(productSummary);
            }
          })(),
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
        generators.push(
          (async function* () {
            for await (const menu of user?.dataSources?.some(
              (dataSource) =>
                dataSource.source === DataSource.Meyers &&
                dataSource.paused !== true,
            )
              ? MeyersMenus.find(
                  { date_time: intervalQuery, "names.da": "Almanak" },
                  { projection: { date_time: 1, menu_sections: 1 } },
                )
              : []) {
              if (getDay(menu.date_time) === 3) continue; // wfh wednesday, skip

              const datetime = setHours(menu.date_time, 12, {
                in: tz("Europe/Copenhagen"),
              });
              const location =
                "H. C. Andersens Blvd. 11, 1553 København, Denmark";

              // Only had when something's on where it's served, and nothing's
              // on anywhere else. Not counting what's on all day.
              const dayStart = setHours(menu.date_time, dayStartHour, {
                in: tz("Europe/Copenhagen"),
              });
              const during = (await getEvents()).filter(
                (event) =>
                  event.datetype !== "date" &&
                  !(
                    event.start <= dayStart && event.end >= addDays(dayStart, 1)
                  ) &&
                  event.start <= datetime &&
                  event.end >= datetime,
              );
              if (
                !during.length ||
                !during.every((event) => event.location === location)
              ) {
                continue;
              }

              yield {
                __typename: "Meal",
                id: menu._id.toString(),
                datetime,
                type: "LUNCH",
                mealName: "Lunch",
                location,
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
              } satisfies GQMeal;
            }
          })(),
        );
        break;
      case "Delivery":
        hasNextPage = hasPreviousPage = true; // Deliveries can be both in the past and the future
        generators.push(
          (async function* () {
            for await (const postNordShipmentInformation of PostNordShipmentInformation.find(
              { _io_userId: userId },
              { projection: { shipmentId: 1, sender: 1, items: 1 } },
            )) {
              const firstItem = postNordShipmentInformation.items[0];
              if (!firstItem) continue;
              const lastEvent = firstItem.events[firstItem.events.length - 1];
              if (!lastEvent) continue;

              if (!isWithinInterval(lastEvent.eventTime, interval)) continue;

              yield {
                id: postNordShipmentInformation.shipmentId,
                url: `https://tracking.postnord.com/dk/tracking?id=${postNordShipmentInformation.shipmentId}`,
                timestamp: lastEvent.eventTime,
                status: lastEvent.status,
                from: postNordShipmentInformation.sender.name,
                __typename: "Delivery",
              } satisfies GQJournalEntryUnion;
            }
          })(),
        );
        break;
      case "Achievement":
        generators.push(
          ...(user.dataSources || [])
            .filter((ds) => ds.source === "steam")
            .map((ds) => ds.config)
            .filter((config) => config.steamid)
            .map((config) => {
              hasPreviousPage ||= config.created_at
                ? isBefore(config.created_at, interval.start)
                : true;

              return (async function* () {
                for await (const steamUserAchievement of SteamUserAchievements.find(
                  {
                    steamid: { $in: [config.steamid!] },
                    unlocked_at: intervalQuery,
                  },
                )) {
                  const achievement = await toAchievement(
                    steamUserAchievement,
                    config.profile_url,
                  );
                  if (achievement) yield achievement;
                }
              })();
            }),
        );
        break;
    }
  }

  return {
    // As they're found, for what GraphQL looks up for one, like a workout's
    // PRs, to not wait for the others
    entries: mergeGenerators(generators),
    hasNextPage,
    hasPreviousPage,
  };
};
