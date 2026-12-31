"use server";

import { waitUntil } from "@vercel/functions";
import { subMonths } from "date-fns";
import { ObjectId } from "mongodb";
import { refresh, revalidatePath } from "next/cache";
import { v4 as uuid } from "uuid";
import { authUser, ensureGoogleAuth } from "../../auth";
import { exercisesById } from "../../models/exercises";
import { SendType } from "../../models/exercises.types";
import { geocodeLocation } from "../../models/geocode.server";
import {
  parseSleepSchedule,
  sleepPlanTimeToDate,
  timeAfterEvening,
} from "../../models/goalSleep";
import {
  type SleepPlanEditData,
  SleepPlanEdits,
} from "../../models/goalSleep.server";
import { type LocationData, toPoint } from "../../models/location";
import { assertUserLocation, Locations } from "../../models/location.server";
import { getTodoMatchKey } from "../../models/todoSchedules";
import {
  getGoalTodos,
  linkPastTodosToSchedule,
} from "../../models/todoSchedules.server";
import type {
  ITodoSchedule,
  ITodoScheduleWithExerciseProgram,
  IUser,
} from "../../models/user";
import { Users } from "../../models/user.server";
import {
  estimateGradeFromSends,
  getSetGrade,
  getSetMeta,
  isClimbingExercise,
} from "../../models/workout";
import {
  MaterializedWorkoutsView,
  updateLocationCounts,
  updateWorkoutCounts,
  Workouts,
} from "../../models/workout.server";
import { fetchGoogleCalendar } from "../../sources/googleCalendar.server";
import { IcalEvents } from "../../sources/ical.server";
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

  await arrayFromAsyncIterable(materializeIoWorkouts(user, workoutId));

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

/** What's wrong with a todo goal's name and frequency, or what they are */
const parseTodoSchedule = (
  user: IUser,
  data: { name: string; frequencyDays: number },
  /** The goal being edited, whose name is its own to keep */
  todoScheduleId?: string,
) => {
  const name = data.name.trim();
  if (!name) return { error: "It needs a name" };
  const days = data.frequencyDays;
  if (!(days > 0)) return { error: "It needs a frequency" };
  const matchKey = getTodoMatchKey(name);
  const existing = user.todoSchedules?.find(
    (s) =>
      !s.exerciseProgram &&
      s.id !== todoScheduleId &&
      (s.name === name || (matchKey && getTodoMatchKey(s.name) === matchKey)),
  );
  if (existing)
    return { error: `There's already a goal for "${existing.name}"` };
  return { name, frequency: { days } };
};

// These return what's wrong, as Next hides the messages of errors they throw

export async function createUserTodoSchedule(
  userId: string,
  data: { name: string; frequencyDays: number },
) {
  const user = await authUser();
  if (!user || user.id !== userId) throw new Error("Unauthorized");

  const parsed = parseTodoSchedule(user, data);
  if (parsed.error !== undefined) return { error: parsed.error };

  const todoSchedule: ITodoSchedule = {
    ...parsed,
    id: uuid(),
    enabled: true,
    snoozedUntil: null,
  };
  await Users.updateOne(
    { _id: new ObjectId(user.id) },
    { $push: { todoSchedules: todoSchedule } },
  );
  await linkPastTodosToSchedule(user.id, todoSchedule);

  emitIoUpdate(user.id);

  return { id: todoSchedule.id };
}

export async function updateUserTodoSchedule(
  userId: string,
  todoScheduleId: string,
  data: {
    name: string;
    frequencyDays: number;
    enabled: boolean;
    snoozedUntil: string | null;
    /** Left as it is when undefined, and anywhere when empty */
    locationId?: string;
  },
) {
  const user = await authUser();
  if (!user || user.id !== userId) throw new Error("Unauthorized");

  const parsed = parseTodoSchedule(user, data, todoScheduleId);
  if (parsed.error !== undefined) return { error: parsed.error };
  if (data.locationId) await assertUserLocation(user.id, data.locationId);

  const updatedUser = await Users.findOneAndUpdate(
    {
      _id: new ObjectId(user.id),
      todoSchedules: {
        $elemMatch: { id: todoScheduleId, exerciseProgram: null },
      },
    },
    {
      $set: {
        "todoSchedules.$.name": parsed.name,
        "todoSchedules.$.frequency": parsed.frequency,
        "todoSchedules.$.enabled": data.enabled,
        "todoSchedules.$.snoozedUntil": toDateOrNull(data.snoozedUntil),
        ...(data.locationId === undefined
          ? undefined
          : { "todoSchedules.$.locationId": data.locationId || null }),
      },
    },
    { returnDocument: "after" },
  );
  const todoSchedule = updatedUser?.todoSchedules?.find(
    (s) => s.id === todoScheduleId,
  );
  if (!todoSchedule) return { error: "It's been deleted" };

  emitIoUpdate(user.id);

  const [goalTodo] = await getGoalTodos(user.id, [todoSchedule]);
  return {
    ...parsed,
    snoozedUntil: todoSchedule.snoozedUntil ?? null,
    locationId: todoSchedule.locationId ?? null,
    /** When it's next due, unless it's turned off */
    dueOn: goalTodo?.dueOn ?? null,
  };
}

/** The default one when empty */
export async function updateUserTimeZone(name: string) {
  const user = await authUser();
  if (!user) throw new Error("Unauthorized");

  const timeZone = name.trim() || null;
  if (timeZone) {
    try {
      new Date().toLocaleString("da-DK", { timeZone });
    } catch {
      return {
        error: `There’s no time zone “${timeZone}”, they’re like Europe/Copenhagen`,
      };
    }
  }

  await Users.updateOne({ _id: new ObjectId(user.id) }, { $set: { timeZone } });

  refresh();
  return { error: null };
}

/** Throws if the form has something its inputs don't allow */
export async function updateUserSleepSchedule(formData: FormData) {
  const user = await authUser();
  if (!user) throw new Error("Unauthorized");

  await Users.updateOne(
    { _id: new ObjectId(user.id) },
    { $set: { sleepSchedule: parseSleepSchedule(formData) } },
  );

  // The goal sleeps in open diaries change with it
  emitIoUpdate(user.id);
}

export async function deleteUserTodoSchedule(
  userId: string,
  todoScheduleId: string,
) {
  const user = await authUser();
  if (!user || user.id !== userId) throw new Error("Unauthorized");

  await Users.updateOne(
    { _id: new ObjectId(user.id) },
    {
      $pull: { todoSchedules: { id: todoScheduleId, exerciseProgram: null } },
    },
  );
  // They stay in the diary, and are its history again if it's made again
  await IcalEvents.updateMany(
    { _io_userId: user.id, _io_todoScheduleId: todoScheduleId },
    { $unset: { _io_todoScheduleId: "" } },
  );

  emitIoUpdate(user.id);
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

/** The calendars in the user's Google Calendar, to choose one to sync */
export async function getGoogleCalendars() {
  const user = await authUser();
  if (!user) throw new Error("Unauthorized");

  const { token } = await (await ensureGoogleAuth(user.id)).getAccessToken();
  const { items } = await fetchGoogleCalendar<{
    items: { id: string; summary: string; summaryOverride?: string }[];
  }>(token!, "users/me/calendarList", { maxResults: "250" });

  return items.map(({ id, summary, summaryOverride }) => ({
    id,
    name: summaryOverride ?? summary,
  }));
}

/**
 * What grade each circuit of a location seems to be, from how many of its
 * problems the user sent, against what they've sent at the other locations in
 * the past half year
 */
export async function suggestBoulderCircuitGrades(
  userId: string,
  locationId: string,
) {
  const user = await authUser();
  if (!user || user.id !== userId) throw new Error("Unauthorized");

  const [locations, workouts] = await Promise.all([
    Locations.find(
      { userId },
      { projection: { boulderCircuits: 1 } },
    ).toArray(),
    MaterializedWorkoutsView.find(
      { userId, "exercises.exerciseId": 2001, deletedAt: { $exists: false } },
      { projection: { workedOutAt: 1, locationId: 1, exercises: 1 } },
    ).toArray(),
  ]);
  const problems = workouts.flatMap((workout) => {
    const boulderCircuits = locations.find(
      (location) => String(location._id) === workout.locationId,
    )?.boulderCircuits;
    return workout.exercises
      .filter((exercise) => isClimbingExercise(exercise.exerciseId))
      .flatMap((exercise) => exercise.sets)
      .filter((set) => set.inputs[2] && set.inputs[2].value !== SendType.Repeat)
      .map((set) => ({
        workout,
        boulderCircuitId: getSetMeta(set, "boulderCircuitId"),
        grade: getSetGrade(set, boulderCircuits),
        sent:
          set.inputs[2]!.value === SendType.Flash ||
          set.inputs[2]!.value === SendType.Top,
      }));
  });
  const halfAYearAgo = subMonths(new Date(), 6);
  const elsewhere = problems.flatMap(({ workout, grade, sent }) =>
    grade &&
    workout.locationId !== locationId &&
    workout.workedOutAt >= halfAYearAgo
      ? { grade, sent }
      : [],
  );

  return (
    locations.find((location) => String(location._id) === locationId)
      ?.boulderCircuits ?? []
  ).flatMap(({ id }) => {
    const tried = problems.filter(
      ({ workout, boulderCircuitId }) =>
        workout.locationId === locationId && boulderCircuitId === id,
    );
    const sent = tried.filter((problem) => problem.sent).length;
    const suggestion =
      tried.length && estimateGradeFromSends(elsewhere, sent, tried.length);
    return suggestion ? { id, sent, tried: tried.length, ...suggestion } : [];
  });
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
  /** Whether the location is there now, and not just was */
  isCurrent: boolean,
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
  const before = await Locations.findOne({ userId, name }, { collation });
  // The first known address is the current one
  const others = (before?.knownAddresses ?? []).filter(
    (other) => other !== knownAddress,
  );
  const knownAddresses =
    isCurrent || !others.length
      ? [knownAddress, ...others]
      : [...others, knownAddress];
  await Locations.updateOne(
    { userId, name },
    {
      $set: { knownAddresses, updatedAt: now },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true, collation },
  );

  if (!before?.point || knownAddresses[0] !== before.knownAddresses?.[0]) {
    // The location is saved whether or not it can be found on the map
    const found = await geocodeLocation({ name, knownAddresses }).catch(
      (error: unknown) => {
        console.error("Failed to look up location:", error);
        return null;
      },
    );
    if (found) {
      await Locations.updateOne(
        { userId, name },
        { $set: { point: toPoint(found) } },
        { collation },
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
 * Edits when the night after an evening, like 2026-12-14, starts or ends or
 * both, to a time of day, or back to the ideal time when it's null. A start
 * before noon is after midnight, and an end is the morning after.
 */
export async function editSleepPlanTimes(
  evening: string,
  times: { startedAt?: string | null; endedAt?: string | null },
) {
  const user = await authUser();
  if (!user) throw new Error("Unauthorized");

  const $set: Partial<SleepPlanEditData> = {};
  const $unset: Record<string, ""> = {};
  for (const field of ["startedAt", "endedAt"] as const) {
    const time = times[field];
    if (time === undefined) continue;
    if (time === null) {
      $unset[field] = "";
      continue;
    }
    const date = sleepPlanTimeToDate(
      evening,
      field,
      time,
      user.timeZone || DEFAULT_TIMEZONE,
    );
    if (!date) throw new Error("Invalid time");
    $set[field] = date;
  }

  await updateSleepPlanEdit(
    { userId: user.id, evening: toEvening(evening, user) },
    Object.keys($unset).length ? { $set, $unset } : { $set },
  );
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
