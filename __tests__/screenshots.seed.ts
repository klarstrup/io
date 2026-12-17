import { TZDate } from "@date-fns/tz";
import {
  addDays,
  addMinutes,
  differenceInSeconds,
  startOfDay,
  subMonths,
  subQuarters,
} from "date-fns";
import { createHmac } from "crypto";
import { MongoClient, ObjectId } from "mongodb";
import {
  SCREENSHOTS_MONGODB_URI,
  screenshotsTime,
  webServerEnv,
} from "../playwright.config";
import { SendType, Unit } from "../models/exercises.types";
import { WorkoutSource } from "../models/workout";
import { DataSource } from "../sources/dataSource";
import { dateToString, encodeGeohash } from "../utils";

const timeZone = "Europe/Copenhagen";
const geohash = encodeGeohash(55.676, 12.568, 6);
const userId = new ObjectId();
const _io_userId = userId.toString();

const today = startOfDay(new TZDate(screenshotsTime, timeZone));
export const todayString = dateToString(today);
/** A time on the day so many days from today */
export const at = (day: number, hour: number, minute = 0) =>
  new Date(+addMinutes(addDays(today, day), hour * 60 + minute));

const stamps = (date: Date) => ({ createdAt: date, updatedAt: date });

const circuits = (
  [
    ["Green", "green", 3],
    ["Yellow", "yellow", 4.33],
    ["Orange", "orange", 5.33],
    ["Blue", "blue", 5.67],
    ["Purple", "purple", 6.33],
    ["Red", "red", 6.67],
    ["Black", "black", 7],
  ] as const
).map(([name, holdColor, gradeEstimate]) => ({
  id: name,
  name,
  holdColor,
  gradeEstimate,
  ...stamps(at(-90, 12)),
}));
const locations = (
  [
    [
      "Boulder Barn",
      ["Boulder Barn, Climbing Street 1", "Climbing Street 1, Sampleville"],
      [12.625, 55.66],
      circuits,
    ],
    ["Beta Cave", ["Beta Cave, Crux Lane 7"], [12.51, 55.7], circuits],
    ["Iron Temple", ["Iron Temple, Barbell Road 45"], [12.54, 55.69]],
    ["Example HQ", ["Example HQ, Office Square 2"], [12.59, 55.69]],
    ["Old Quarry 🧗", [], [12.35, 55.72]],
    ["The Basement", ["The Basement"]],
  ] as const
).map(([name, knownAddresses, coordinates, boulderCircuits]) => ({
  _id: new ObjectId(),
  userId: _io_userId,
  name,
  knownAddresses,
  point: coordinates && { type: "Point", coordinates },
  boulderCircuits,
  ...stamps(at(-90, 12)),
}));
const [boulderBarn, betaCave, ironTemple] = locations;

type Exercise = [exerciseId: number, sets: object[]];
const inputSets = (
  exerciseId: number,
  ...inputs: [value: number, unit: Unit | null][][]
): Exercise => [
  exerciseId,
  inputs.map((set) => ({
    inputs: set.map(([value, unit]) => ({ value, unit })),
  })),
];
const lift = (exerciseId: number, reps: number, weights: number[]) =>
  inputSets(
    exerciseId,
    ...weights.map((kg): [number, Unit][] => [
      [kg, Unit.Kg],
      [reps, Unit.Reps],
    ]),
  );
const pullUps = (reps: number, sets: number) =>
  inputSets(
    288,
    ...Array.from({ length: sets }, (): [number, Unit][] => [
      [reps, Unit.Reps],
    ]),
  );
/** Climbs in order of difficulty, so the session at `seed` is the same each time */
const bouldering = (seed: number): Exercise => [
  2001,
  Array.from({ length: 11 + ((seed * 5) % 9) }, (_, i) => {
    const color = Math.min(6, Math.floor(i / 3) + (seed % 2));
    const sendType =
      color < 3 || (i + seed) % 4 === 0
        ? SendType.Flash
        : color > 4 && (i + seed) % 3
          ? SendType.Attempt
          : SendType.Top;
    return {
      inputs: [
        { unit: Unit.FrenchRounded, value: null },
        { unit: null, value: null },
        { unit: null, value: sendType },
      ],
      meta: {
        boulderCircuitId: circuits[color]!.id,
        attemptCount: String(sendType === SendType.Flash ? 1 : 2 + (i % 3)),
      },
    };
  }).reverse(),
];

const workout = (
  workedOutAt: Date,
  location: (typeof locations)[number] | undefined,
  ...exercises: Exercise[]
) => ({
  _id: new ObjectId(),
  userId: _io_userId,
  workedOutAt,
  locationId: location?._id.toString(),
  source: WorkoutSource.Self,
  ...stamps(workedOutAt),
  exercises: exercises.map(([exerciseId, sets]) => ({
    id: new ObjectId().toString(),
    exerciseId,
    sets: sets.map((set) => ({
      id: new ObjectId().toString(),
      ...stamps(workedOutAt),
      ...set,
    })),
  })),
});
const workouts = Array.from({ length: 12 }, (_, week) => {
  const load = 12 - week;
  return [
    workout(
      at(-week * 7 - 1, 18),
      ironTemple,
      lift(2, 5, [40, 60, 70 + load * 2.5, 70 + load * 2.5, 70 + load * 2.5]),
      lift(181, 8, [10, 12 + load / 2, 12 + load / 2, 12 + load / 2]),
      pullUps(5 + Math.floor(load / 3), 3),
    ),
    workout(at(-week * 7 - 3, 17), boulderBarn, bouldering(week)),
    workout(
      at(-week * 7 - 5, 18),
      ironTemple,
      lift(3, 5, [60, 80, 90 + load * 5, 90 + load * 5]),
      lift(183, 5, [20, 30 + load, 30 + load, 30 + load]),
    ),
    workout(at(-week * 7 - 6, 17), betaCave, bouldering(week + 3)),
  ];
}).flat();
const todaysWorkout = workout(
  at(0, 7),
  boulderBarn,
  lift(2, 5, [40, 60, 80, 102.5, 102.5, 102.5]),
  bouldering(4),
);
workouts.push(todaysWorkout);
export const todaysWorkoutId = todaysWorkout._id.toString();
/** Like updateExerciseCounts makes them, for how well exercise goals are kept to */
const exerciseCounts = [2, 3, 181, 183, 288, 2001].map((exerciseId) => {
  const dates = workouts
    .filter(({ exercises }) =>
      exercises.some((exercise) => exercise.exerciseId === exerciseId),
    )
    .map(({ workedOutAt }) => workedOutAt);
  const countSince = (since: Date) =>
    dates.filter((date) => date >= since).length;
  return {
    userId: _io_userId,
    exerciseId,
    exerciseCount: dates.length,
    workedOutAt: new Date(Math.max(...dates.map(Number))),
    monthlyCount: countSince(subMonths(screenshotsTime, 1)),
    quarterlyCount: countSince(subQuarters(screenshotsTime, 1)),
  };
});
export const gymId = ironTemple!._id.toString();

const schedule = (
  exerciseId: number,
  name: string,
  days: number,
  baseWeight: number,
) => ({
  id: name,
  name,
  exerciseProgram: {
    exerciseId,
    increment: 2.5,
    workingSets: 3,
    workingReps: 5,
    deloadFactor: 0.9,
    baseWeight,
  },
  frequency: { days },
  enabled: true,
  snoozedUntil: null,
});

const dataSource = (
  source: DataSource,
  name: string,
  config: object,
  index: number,
) => ({
  id: String(index),
  source,
  name,
  config,
  ...stamps(at(-90, 12)),
  lastAttemptedAt: at(0, 13, index * 7),
  lastSuccessfulAt: at(0, 13, index * 7),
  lastSuccessfulRuntime: 300 + index * 270,
  lastResult: "success",
});
const dataSources = [
  dataSource(
    DataSource.ICal,
    "Work",
    { url: "https://calendar.example.com/work.ics" },
    0,
  ),
  dataSource(
    DataSource.ICal,
    "Friends",
    { url: "https://calendar.example.com/friends.ics" },
    1,
  ),
  dataSource(DataSource.Tomorrow, "Home", { geohash }, 2),
  dataSource(
    DataSource.KilterBoard,
    "Kilter Board",
    { token: "0123456789abcdef0123456789abcdef", user_id: "12345" },
    3,
  ),
  dataSource(
    DataSource.Withings,
    "Withings",
    { accessTokenResponse: { userid: 1 } },
    4,
  ),
];

const event = (
  summary: string,
  start: Date,
  end: Date,
  location?: string,
  datetype = "date-time",
) => ({
  _io_userId,
  _io_source: DataSource.ICal,
  uid: summary + start.toJSON(),
  type: "VEVENT",
  datetype,
  summary,
  location,
  start,
  end,
  dtstamp: start,
  created: start,
  lastmodified: start,
  params: [],
});
const todo = (
  summary: string,
  dates: { due?: Date; completed?: Date } = {},
) => ({
  _io_userId,
  _io_source: WorkoutSource.Self,
  uid: summary,
  type: "VTODO",
  summary,
  created: at(-3, 12),
  dtstamp: at(-3, 12),
  lastmodified: at(-3, 12),
  params: [],
  ...dates,
});
const icalEvents = [
  event("Climbing weekend 🧗", at(1, 0), at(2, 0), undefined, "date"),
  event("Standup", at(-1, 9, 30), at(-1, 10), "Example HQ, Office Square 2"),
  event("Band practice 🥁", at(-1, 20), at(-1, 22), "The Basement"),
  event("Standup", at(0, 9, 30), at(0, 10), "Example HQ, Office Square 2"),
  event("Lunch with Robin", at(0, 12), at(0, 13), "Café Example"),
  event("Dentist", at(0, 16), at(0, 16, 45), "Molar Street 32"),
  event("Standup", at(1, 9, 30), at(1, 10), "Example HQ, Office Square 2"),
  event("Concert: The Placeholders", at(1, 20), at(1, 23), "Sample Hall"),
  event("Board games 🎲", at(2, 18), at(2, 22), "Alex's place"),
  todo("Buy chalk", { due: at(0, 17, 30) }),
  todo("Book train tickets", { due: at(1, 12) }),
  todo("Fix the bike 🚲"),
  todo("Reply to grandma"),
];

/** Done about every gap of days, since before the quarter */
const todoGoals = (
  [
    ["Water the plants 🪴", 4, 4.4, 0, 11],
    ["Practice the drums 🥁", 2, 2.7, 1, 17],
    ["Call grandma", 7, 7, 3, 19],
    ["Vacuum", 7, 9.5, 5, 13],
    ["Change the sheets", 14, 17, 9, 12],
  ] as const
).map(([name, days, gap, lastDoneDaysAgo, hour]) => {
  const doneAt: Date[] = [];
  for (let daysAgo: number = lastDoneDaysAgo; daysAgo < 100; daysAgo += gap) {
    doneAt.push(at(-Math.round(daysAgo), hour));
  }
  return {
    schedule: {
      id: name,
      name,
      frequency: { days },
      enabled: true,
      snoozedUntil: null,
    },
    todos: doneAt.map((completed) => ({
      ...todo(name, { completed }),
      uid: name + completed.toJSON(),
      _io_todoScheduleId: name,
    })),
  };
});

/** By the weekday of the evening, from Sunday, and later before the weekend */
const bedtimes = [23.5, 23.5, 23.5, 23.5, 23.5, 24.5, 24.5].map(
  (hours) => hours * 60,
);
// Since before the quarter, and closer to the bedtimes in the last month
const sleeps = Array.from({ length: 100 }, (_, i) => {
  const bedtime = bedtimes[addDays(today, -i - 1).getDay()]!;
  const startedAt = at(
    -i - 1,
    0,
    bedtime - 20 + ((i * 8) % 35) + (i > 30 ? 25 : 0),
  );
  const endedAt = at(-i, 0, bedtime - 16 * 60 - 55 + ((i * 17) % 70));
  return {
    _withings_userId: 1,
    _io_userId,
    id: i,
    hash_deviceid: "device",
    startedAt,
    endedAt,
    data: {
      sleep_latency: (10 + ((i * 3) % 11)) * 60,
      total_sleep_time: differenceInSeconds(endedAt, startedAt) - 25 * 60,
    },
  };
});
const measureGroups = Array.from({ length: 30 }, (_, i) => ({
  _withings_userId: 1,
  _io_userId,
  grpid: i,
  createdAt: at(-i, 7),
  measuredAt: at(-i, 7),
  measures: [
    { type: 1, value: 71800 + i * 40 + ((i * 130) % 300), unit: -3 },
    { type: 6, value: 14200 + i * 20, unit: -3 },
  ],
}));
const weather = Array.from({ length: 24 * 6 }, (_, hour) => {
  const daylight = Math.sin((((hour % 24) - 9) / 24) * 2 * Math.PI);
  return {
    _io_geohash: geohash,
    _io_point: { type: "Point", coordinates: [12.568, 55.676] },
    startTime: at(-2, hour),
    values: {
      weatherCode: [1000, 1100, 1101, 1102, 4000, 1001][
        Math.floor(hour / 4) % 6
      ],
      temperatureApparent: 16 + 5 * daylight,
      humidity: 65 - 15 * daylight,
      windSpeed: 4 + 2 * daylight,
      windGust: 7,
      cloudCover: 40,
      precipitationIntensity: Math.floor(hour / 4) % 6 === 4 ? 0.6 : 0,
      precipitationProbability: Math.floor(hour / 4) % 6 === 4 ? 60 : 5,
      precipitationType: 1,
    },
  };
});

// For the entries' own pages. Not for the others, as the list of sources shows
// the first few of them.
const entrySources = [
  dataSource(
    DataSource.GoogleCalendar,
    "Sam’s calendar",
    { sync: { isWritable: true } },
    5,
  ),
  dataSource(DataSource.DSB, "DSB", {}, 6),
  dataSource(
    DataSource.Steam,
    "Steam",
    { steamid: "1", profile_url: "example" },
    7,
  ),
];
export const invitationId = "invitation";
const invitation = {
  _io_userId,
  _io_userDataSourceId: entrySources[0]!.id,
  _io_timeZone: timeZone,
  _io_isWritable: true,
  _io_start: at(1, 17),
  _io_end: new Date(+at(1, 19) - 1),
  id: invitationId,
  iCalUID: invitationId,
  etag: "1",
  status: "confirmed",
  summary: "Climbing with Alex",
  location: "Boulder Barn, Climbing Street 1",
  description:
    '<p>There’s a new set! We’ll start with the <b>yellow</b> ones.</p><ul><li>chalk</li><li>shoes</li></ul><a href="https://example.com/new-set">All of the new problems</a>',
  start: { dateTime: at(1, 17).toJSON() },
  end: { dateTime: at(1, 19).toJSON() },
  organizer: { self: false },
  guestsCanModify: true,
  attendees: [
    {
      email: "alex@example.com",
      displayName: "Alex",
      responseStatus: "accepted",
    },
    {
      email: "robin@example.com",
      displayName: "Robin",
      responseStatus: "tentative",
    },
    {
      email: "sam@example.com",
      displayName: "Sam",
      responseStatus: "accepted",
      self: true,
    },
  ],
};

const stations = {
  "Nørreport St.": { latitude: 55.683, longitude: 12.572 },
  "København H": { latitude: 55.673, longitude: 12.565 },
  "Roskilde St.": { latitude: 55.639, longitude: 12.088 },
};
const tripLeg = (
  from: keyof typeof stations,
  to: keyof typeof stations,
  departureTime: Date,
  arrivalTime: Date,
  meansOfTransportation: string,
  longBadgeText: string,
  colorCode: string,
) => ({
  startDateTime: departureTime,
  endDateTime: arrivalTime,
  stops: [
    {
      location: { name: from, coordinate: stations[from] },
      plannedTimeAndTrackInfo: { departureTime },
    },
    {
      location: { name: to, coordinate: stations[to] },
      plannedTimeAndTrackInfo: { arrivalTime },
    },
  ],
  transports: [
    {
      meansOfTransportation,
      badge: { longBadgeText, colorCode, badgeTextColor: "#ffffff" },
    },
  ],
});
export const tripId = "trip";
const trip = {
  _io_userId,
  checkInId: tripId,
  productSummary: {
    trips: [
      {
        tripLegs: [
          tripLeg(
            "Nørreport St.",
            "København H",
            at(0, 7, 52),
            at(0, 7, 57),
            "S_TRAIN",
            "B",
            "#4faf46",
          ),
          tripLeg(
            "København H",
            "Roskilde St.",
            at(0, 8, 6),
            at(0, 8, 28),
            "REGIONAL_TRAIN",
            "RE",
            "#4b9560",
          ),
        ],
      },
    ],
  },
};

const achievementKey = { appid: 3527290, internal_key: 265 };
export const achievementId = "3527290-265-1";

/**
 * Fills the screenshots' own database with a made up user's data, and returns
 * the session cookie that signs in as them
 */
export async function seed({ isForEntries }: { isForEntries: boolean }) {
  const client = new MongoClient(`mongodb://${SCREENSHOTS_MONGODB_URI}`);
  const db = client.db();
  await db.dropDatabase();

  const token = new ObjectId().toString();
  for (const [collection, documents] of Object.entries({
    users: [
      {
        _id: userId,
        name: "Sam Ample",
        email: "sam@example.com",
        emailVerified: true,
        timeZone,
        dataSources: isForEntries
          ? [...dataSources, ...entrySources]
          : dataSources,
        todoSchedules: [
          schedule(288, "Pull-Up", 4, 0),
          schedule(2, "Barbell Squat", 7, 60),
          schedule(181, "Arnold Dumbbell Press", 5, 10),
          schedule(3, "Barbell Deadlift", 7, 80),
          ...todoGoals.map((goal) => goal.schedule),
        ],
        sleepSchedule: {
          bedtimes,
          sleepMinutes: 8 * 60,
          getReadyMinutes: 90,
        },
        ...stamps(screenshotsTime),
      },
    ],
    sessions: [
      {
        token,
        userId,
        expiresAt: addDays(screenshotsTime, 1),
        ...stamps(screenshotsTime),
      },
    ],
    locations,
    workouts,
    materialized_workouts_view: workouts.map(({ _id, ...workout }) => ({
      ...workout,
      id: _id.toString(),
    })),
    workout_exercises_view: exerciseCounts,
    ical_events: [...icalEvents, ...todoGoals.flatMap(({ todos }) => todos)],
    withings_sleep_summary_series: sleeps,
    withings_measure_groups: measureGroups,
    tomorrow_intervals: weather,
    ...(isForEntries && {
      // Without a token, so Google isn't asked for anything
      accounts: [
        {
          userId,
          providerId: "google",
          scope: "https://www.googleapis.com/auth/calendar.events",
        },
      ],
      google_calendar_events: [invitation],
      dsb_product_summaries: [trip],
      steam_user_achievements: [
        { ...achievementKey, steamid: "1", unlocked_at: at(-1, 22, 41) },
      ],
      steam_app_achievements: [
        {
          ...achievementKey,
          name: "Bouldering Badge",
          description: "Place 10 pitons.",
          icon_achieved: "e09d312cab58be2b5765a63772f77fe19f5d0c77.jpg",
          globalpercentage: 12.2,
        },
      ],
      steam_store_items: [
        {
          appid: 3527290,
          name: "PEAK",
          community_icon: "b3a992fd5991bd2f4c956d58e062b0ce2988d6cd",
        },
      ],
    }),
  })) {
    await db.collection(collection).insertMany(documents);
  }
  await client.close();

  const signature = createHmac("sha256", webServerEnv.JWT_SECRET)
    .update(token)
    .digest("base64");
  return encodeURIComponent(`${token}.${signature}`);
}
