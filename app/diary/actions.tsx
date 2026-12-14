"use server";

import { waitUntil } from "@vercel/functions";
import { ObjectId } from "mongodb";
import { revalidatePath } from "next/cache";
import { v4 as uuid } from "uuid";
import { authUser } from "../../auth";
import { exercisesById } from "../../models/exercises";
import { geocodeLocation } from "../../models/geocode.server";
import {
  timeAfterEvening,
  timeToBedtime,
  timeToMinutes,
} from "../../models/idealSleep";
import {
  type SleepPlanEditData,
  SleepPlanEdits,
} from "../../models/idealSleep.server";
import { type LocationData, toPoint } from "../../models/location";
import { assertUserLocation, Locations } from "../../models/location.server";
import type { ITodoScheduleWithExerciseProgram } from "../../models/user";
import { Users } from "../../models/user.server";
import {
  updateLocationCounts,
  updateWorkoutCounts,
  Workouts,
} from "../../models/workout.server";
import type { DataSource, UserDataSource } from "../../sources/utils";
import { notifyUserDataChanged } from "../../sources/utils.server";
import {
  arrayFromAsyncIterable,
  DEFAULT_TIMEZONE,
  omit,
  pick,
} from "../../utils";
import { materializeIoWorkouts } from "../api/materialize_workouts/materializers";

const emitIoUpdate = (userId: string) =>
  waitUntil(notifyUserDataChanged(userId, "io"));

export async function deleteWorkout(workoutId: string) {
  const user = await authUser();
  if (!user) throw new Error("Unauthorized");

  const result = await Workouts.updateOne(
    { _id: new ObjectId(workoutId), userId: user.id },
    { $set: { deletedAt: new Date() } },
  );

  await arrayFromAsyncIterable(materializeIoWorkouts(user));

  revalidatePath("/diary");

  waitUntil(
    updateWorkoutCounts(user.id).finally(() =>
      notifyUserDataChanged(user.id, "io"),
    ),
  );

  return result.modifiedCount;
}

/**
 * Dates come as ISO strings. A TZDate passed as a Date would arrive as a string
 * anyway, as React only sends a Date as one when it prints in UTC, which a
 * TZDate doesn't, and the types wouldn't show it. Stored as a string, it broke
 * every diary response with the schedule in it, and the pages listing it.
 */
const toDateOrNull = (date: string | null) => (date ? new Date(date) : null);

export async function snoozeUserExerciseSchedule(
  userId: string,
  exerciseScheduleId: string,
  snoozedUntil: string | null,
) {
  const user = await authUser();
  if (!user || user.id !== userId) throw new Error("Unauthorized");

  await Users.updateOne(
    { _id: new ObjectId(user.id) },
    {
      $set: {
        todoSchedules: (user.todoSchedules ?? []).map((s) =>
          s.id === exerciseScheduleId
            ? { ...s, snoozedUntil: toDateOrNull(snoozedUntil) }
            : s,
        ),
      },
    },
  );

  revalidatePath("/diary");

  emitIoUpdate(user.id);

  return (await Users.findOne({
    _id: new ObjectId(user.id),
  }))!.todoSchedules!.find((s) => s.id === exerciseScheduleId);
}

export async function updateUserExerciseSchedule(
  userId: string,
  exerciseScheduleId: ITodoScheduleWithExerciseProgram["id"],
  exerciseSchedule: Omit<ITodoScheduleWithExerciseProgram, "snoozedUntil"> & {
    snoozedUntil: string | null;
  },
) {
  const user = await authUser();
  if (!user || user.id !== userId) throw new Error("Unauthorized");
  const { locationId } = exerciseSchedule;
  if (locationId) await assertUserLocation(user.id, locationId);

  console.log(
    await Users.updateOne(
      { _id: new ObjectId(user.id) },
      {
        $set: {
          "todoSchedules.$[todoSchedule]": {
            ...exerciseSchedule,
            snoozedUntil: toDateOrNull(exerciseSchedule.snoozedUntil),
            locationId: locationId || null,
            // Moved from the diary, which the form doesn't know about
            nextSetLocation:
              user.todoSchedules?.find(({ id }) => id === exerciseScheduleId)
                ?.nextSetLocation ?? null,
          },
        },
      },
      { arrayFilters: [{ "todoSchedule.id": exerciseScheduleId }] },
    ),
  );

  emitIoUpdate(user.id);

  return (await Users.findOne({
    _id: new ObjectId(user.id),
  }))!.todoSchedules!.find((s) => s.id === exerciseScheduleId)!;
}

export async function createUserExerciseSchedule(
  userId: string,
  exerciseId: number,
) {
  const user = await authUser();
  if (!user || user.id !== userId) throw new Error("Unauthorized");

  const exercise = exercisesById.get(exerciseId);
  if (!exercise) throw new Error(`Exercise with ID ${exerciseId} not found`);

  const exerciseSchedule: ITodoScheduleWithExerciseProgram = {
    id: uuid(),
    name: exercise.name,
    exerciseProgram: {
      exerciseId,
      increment: null,
      workingSets: null,
      workingReps: null,
      deloadFactor: null,
      baseWeight: null,
    },
    frequency: { days: 7 },
    enabled: true,
    snoozedUntil: null,
  };

  await Users.updateOne(
    { _id: new ObjectId(user.id) },
    { $push: { todoSchedules: exerciseSchedule } },
  );

  emitIoUpdate(user.id);

  return exerciseSchedule;
}

export async function createUserDataSource<
  S extends DataSource,
  DS extends Extract<UserDataSource, { source: S }>,
>(
  userId: string,
  source: S,
  dataSource: Pick<DS, "config" | "name" | "source">,
) {
  const user = await authUser();
  if (!user || user.id !== userId) throw new Error("Unauthorized");

  const newDataSource = {
    ...dataSource,
    id: uuid(),
    updatedAt: new Date(),
    createdAt: new Date(),
    lastMaterializedAt: null,
    lastAttemptedAt: null,
    lastSuccessfulAt: null,
    lastSuccessfulRuntime: null,
    lastResult: null,
    lastFailedAt: null,
    lastFailedRuntime: null,
    lastError: null,
  };

  await Users.updateOne(
    { _id: new ObjectId(user.id) },
    { $push: { dataSources: newDataSource as UserDataSource } },
  );

  emitIoUpdate(user.id);

  return newDataSource;
}

/**
 * Saves the fields edited in a data source's form, and only those. The rest of
 * the form is the source as the page last loaded it, so writing it back would
 * undo what scrapes saved since, like refreshed tokens.
 */
export async function updateUserDataSource(
  userId: string,
  dataSourceId: string,
  changes: {
    name?: string;
    paused?: boolean;
    config?: Record<string, unknown>;
  },
) {
  const user = await authUser();
  if (!user || user.id !== userId) throw new Error("Unauthorized");

  const $set: Record<string, unknown> = {
    "dataSources.$[source].updatedAt": new Date(),
  };
  if (changes.name !== undefined) {
    $set["dataSources.$[source].name"] = changes.name;
  }
  if (changes.paused !== undefined) {
    $set["dataSources.$[source].paused"] = changes.paused;
  }
  for (const [key, value] of Object.entries(changes.config ?? {})) {
    // A field's name, not a path or an operator
    if (!/^\w+$/.test(key)) throw new Error(`Invalid config field: ${key}`);
    $set[`dataSources.$[source].config.${key}`] = value;
  }

  await Users.updateOne(
    { _id: new ObjectId(user.id) },
    { $set },
    { arrayFilters: [{ "source.id": dataSourceId }] },
  );

  emitIoUpdate(user.id);

  return (await Users.findOne({
    _id: new ObjectId(user.id),
  }))!.dataSources!.find((source) => source.id === dataSourceId)!;
}

export async function updateLocation(
  userId: string,
  locationId: string,
  location: LocationData,
) {
  const user = await authUser();
  if (!user || user.id !== userId) throw new Error("Unauthorized");

  await Locations.updateOne(
    { _id: new ObjectId(locationId), userId },
    {
      $set: {
        ...omit(location, "updatedAt", "createdAt"),
        updatedAt: new Date(),
      },
    },
  );

  const newLocation = await Locations.findOne({
    _id: new ObjectId(locationId),
    userId,
  });

  if (!newLocation) {
    throw new Error("idk");
  }

  await updateLocationCounts(userId);

  emitIoUpdate(user.id);

  return { ...omit(newLocation, "_id"), id: newLocation._id.toString() };
}

/** Makes events at the address show as at the location, which is created if it's new */
export async function addAddressToLocation(
  userId: string,
  locationName: string,
  address: string,
) {
  const user = await authUser();
  if (!user || user.id !== userId) throw new Error("Unauthorized");

  const name = locationName.trim();
  // Known addresses are edited as one per line
  const knownAddress = address.trim().split("\n")[0]!.trim();
  if (!name || !knownAddress) throw new Error("Missing name or address");

  const now = new Date();
  // Ignores case, so that "home" doesn't become a second "Home"
  const collation = { locale: "en", strength: 2 };
  await Locations.updateOne(
    { userId, name },
    {
      $addToSet: { knownAddresses: knownAddress },
      $set: { updatedAt: now },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true, collation },
  );
  const location = await Locations.findOne({ userId, name }, { collation });

  if (location && !location.point) {
    // The location is saved whether or not it can be found on the map
    const found = await geocodeLocation(location).catch((error: unknown) => {
      console.error("Failed to look up location:", error);
      return null;
    });
    if (found) {
      await Locations.updateOne(
        { _id: location._id },
        { $set: { point: toPoint(found) } },
      );
    }
  }

  emitIoUpdate(user.id);
}

/** Where OpenStreetMap thinks a location is, for checking before saving */
export async function lookUpLocation(
  userId: string,
  location: Pick<LocationData, "name" | "knownAddresses">,
) {
  const user = await authUser();
  if (!user || user.id !== userId) throw new Error("Unauthorized");

  const found = await geocodeLocation(location);

  return found && pick(found, "latitude", "longitude", "label");
}

/** The midnight starting an evening's date, like 2026-12-14, in the user's time zone */
function toEvening(evening: string, user: { timeZone?: string | null }) {
  if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(evening)) {
    throw new Error("Invalid evening");
  }
  return timeAfterEvening(evening, 0, user.timeZone || DEFAULT_TIMEZONE);
}

/** Updates a night's edit, which is only kept while it changes anything */
async function updateSleepPlanEdit(
  edit: { userId: string; evening: Date },
  update: { $set?: Partial<SleepPlanEditData>; $unset?: Record<string, ""> },
) {
  const now = new Date();
  await SleepPlanEdits.updateOne(
    edit,
    {
      ...update,
      $set: { ...update.$set, updatedAt: now },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );
  await SleepPlanEdits.deleteMany({
    ...edit,
    startedAt: { $exists: false },
    endedAt: { $exists: false },
    locationId: { $exists: false },
    address: { $exists: false },
  });
}

/**
 * Edits when the night after an evening, like 2026-12-14, starts or ends, to
 * a time of day, or back to the ideal time when there's no time. A start
 * before noon is after midnight, and an end is the morning after.
 */
export async function editSleepPlanTime(
  evening: string,
  field: "startedAt" | "endedAt",
  time: string | null,
) {
  const user = await authUser();
  if (!user) throw new Error("Unauthorized");
  if (field !== "startedAt" && field !== "endedAt") {
    throw new Error("Invalid field");
  }

  const edit = { userId: user.id, evening: toEvening(evening, user) };
  if (time === null) {
    await updateSleepPlanEdit(edit, { $unset: { [field]: "" } });
  } else {
    const timeOfDay = timeToMinutes(time);
    if (timeOfDay === undefined) throw new Error("Invalid time");
    const minutes =
      field === "startedAt"
        ? timeToBedtime(time)!
        : // The morning after
          timeOfDay + 24 * 60;

    await updateSleepPlanEdit(edit, {
      $set: {
        [field]: timeAfterEvening(
          evening,
          minutes,
          user.timeZone || DEFAULT_TIMEZONE,
        ),
      },
    });
  }

  emitIoUpdate(user.id);
}

/**
 * Edits where the night after an evening, like 2026-12-14, is slept, at a
 * location or an address that isn't one, or home again when it's neither
 */
export async function editSleepPlanLocation(
  evening: string,
  place: { locationId: string } | { address: string } | null,
) {
  const user = await authUser();
  if (!user) throw new Error("Unauthorized");

  const edit = { userId: user.id, evening: toEvening(evening, user) };
  if (place === null) {
    await updateSleepPlanEdit(edit, {
      $unset: { locationId: "", address: "" },
    });
  } else if ("locationId" in place) {
    await assertUserLocation(user.id, place.locationId);

    await updateSleepPlanEdit(edit, {
      $set: { locationId: place.locationId },
      $unset: { address: "" },
    });
  } else {
    if (typeof place.address !== "string" || !place.address.trim()) {
      throw new Error("Invalid address");
    }

    await updateSleepPlanEdit(edit, {
      $set: { address: place.address.trim() },
      $unset: { locationId: "" },
    });
  }

  emitIoUpdate(user.id);
}
