import { startOfYear, subMonths, subYears } from "date-fns";
import { ObjectId } from "mongodb";
import Link from "next/link";
import { Suspense } from "react";
import { authUser } from "../../../../auth";
import { ModalNote } from "../../../../components/Modal";
import { SignIn } from "../../../../components/SignIn";
import UserStuffWorkoutSchedulesForm from "../../../../components/UserStuffWorkoutScheduleForm";
import type { GQWorkout } from "../../../../graphql.generated/graphql";
import {
  ExerciseHistoryTimeframe,
  PRType,
  timeframeNames,
} from "../../../../lib";
import { exercisesById } from "../../../../models/exercises";
import { exerciseInstructions } from "../../../../models/exercises.instructions";
import { Locations } from "../../../../models/location.server";
import { isClimbingExercise } from "../../../../models/workout";
import {
  getAllWorkoutExercises,
  getSetPRs,
  MaterializedWorkoutsView,
  mergeWorkoutsOfExercise,
} from "../../../../models/workout.server";
import { linkClassName } from "../../EventDescription";
import WorkoutEntry from "../../WorkoutEntry";
import BoulderingGraph from "./BoulderingGraph";
import { DiaryExerciseFilters } from "./DiaryExerciseFilters";
import DiaryExerciseGraph from "./DiaryExerciseGraph";

export default async function DiaryExercise({
  exerciseId,
  prType,
  mergeWorkouts,
  timeframe = ExerciseHistoryTimeframe.Past3Months,
  locationId,
  scheduleId,
}: {
  exerciseId: number;
  prType?: PRType;
  mergeWorkouts?: boolean;
  timeframe?: ExerciseHistoryTimeframe;
  /** The one place to show the workouts at */
  locationId?: string;
  /** The schedule to start out editing */
  scheduleId?: string;
}) {
  const user = await authUser();
  const exercise = exercisesById.get(exerciseId);

  if (!exercise) return <ModalNote>There’s no such exercise</ModalNote>;

  // Where it's been done, to pick one of them from
  const locations = user
    ? await Locations.find(
        {
          userId: user.id,
          _id: {
            $in: (
              await MaterializedWorkoutsView.distinct("locationId", {
                userId: user.id,
                "exercises.exerciseId": exerciseId,
                deletedAt: { $exists: false },
              })
            )
              .filter((id) => typeof id === "string" && ObjectId.isValid(id))
              .map((id) => new ObjectId(id as string)),
          },
        },
        { projection: { name: 1 }, sort: { name: 1 } },
      ).toArray()
    : [];

  return (
    <>
      <h1 className="text-2xl font-semibold">
        <span className="text-gray-300">Exercise:</span> {exercise.name}
      </h1>
      <p className="text-gray-500">{exerciseInstructions[exerciseId]}</p>
      {user ? (
        <Suspense>
          <UserStuffWorkoutSchedulesForm
            exercisesStats={await getAllWorkoutExercises(user.id)}
            exerciseId={exerciseId}
            user={user}
            editingScheduleId={scheduleId}
          />
        </Suspense>
      ) : null}
      <h2 className="mt-4 text-xl font-semibold">Workouts</h2>
      <DiaryExerciseFilters
        exerciseId={exerciseId}
        prType={prType}
        timeframe={timeframe}
        locationId={locationId}
        locations={locations.map(({ _id, name }) => ({
          id: _id.toString(),
          name,
        }))}
        mergeWorkouts={mergeWorkouts}
      />
      {user ? (
        <Suspense>
          <DiaryExerciseList
            userId={user.id}
            exerciseId={exerciseId}
            prType={prType}
            timeframe={timeframe}
            locationId={locationId}
            mergeWorkouts={mergeWorkouts}
          />
        </Suspense>
      ) : (
        <SignIn />
      )}
    </>
  );
}

async function DiaryExerciseList({
  userId,
  exerciseId,
  prType,
  mergeWorkouts,
  timeframe,
  locationId,
}: {
  userId: string;
  exerciseId: number;
  prType?: PRType;
  mergeWorkouts?: boolean;
  timeframe?: ExerciseHistoryTimeframe;
  locationId?: string;
}) {
  const now = new Date();
  let workedOutAtFilter: Date | undefined;
  if (timeframe === undefined) {
    workedOutAtFilter = undefined;
  } else if (timeframe === ExerciseHistoryTimeframe.ThisYear) {
    workedOutAtFilter = startOfYear(now);
  } else if (timeframe === ExerciseHistoryTimeframe.PastYear) {
    workedOutAtFilter = subYears(now, 1);
  } else if (timeframe === ExerciseHistoryTimeframe.Past6Months) {
    workedOutAtFilter = subMonths(now, 6);
  } else if (timeframe === ExerciseHistoryTimeframe.Past3Months) {
    workedOutAtFilter = subMonths(now, 3);
  } else if (timeframe === ExerciseHistoryTimeframe.PastMonth) {
    workedOutAtFilter = subMonths(now, 1);
  } else if (timeframe === ExerciseHistoryTimeframe.AllTime) {
    workedOutAtFilter = undefined;
  } else {
    timeframe satisfies never;
  }

  const showsPRs = !isClimbingExercise(exerciseId) || Boolean(prType);

  let allWorkoutsOfExercise = userId
    ? (
        await MaterializedWorkoutsView.find(
          {
            userId,
            "exercises.exerciseId": exerciseId,
            deletedAt: { $exists: false },
            // Whether a set is a PR depends on the workouts before it
            ...(workedOutAtFilter && !showsPRs
              ? { workedOutAt: { $gte: workedOutAtFilter } }
              : undefined),
          },
          { sort: { workedOutAt: -1 } },
        ).toArray()
      ).map((workout) => ({
        ...workout,
        exercises: workout.exercises.filter((e) => e.exerciseId === exerciseId),
      }))
    : [];
  const locations = userId
    ? await Locations.find({ userId }, { sort: { name: 1 } }).toArray()
    : [];

  const setPRs = showsPRs
    ? getSetPRs(exerciseId, allWorkoutsOfExercise, locations)
    : null;

  if (workedOutAtFilter) {
    allWorkoutsOfExercise = allWorkoutsOfExercise.filter(
      ({ workedOutAt }) => workedOutAt >= workedOutAtFilter,
    );
  }
  // After the PRs, which are PRs wherever they were set
  if (locationId) {
    allWorkoutsOfExercise = allWorkoutsOfExercise.filter(
      (workout) => workout.locationId === locationId,
    );
  }

  const workoutsExerciseSetPRs: Record<string, Record<PRType, boolean>[][]> =
    {};
  if (setPRs) {
    for (const workout of allWorkoutsOfExercise) {
      workoutsExerciseSetPRs[workout.id] = workout.exercises.map(({ sets }) =>
        sets.map((set) => setPRs.get(set)!),
      );
    }
  }

  const unmergedWorkoutsOfExercise = allWorkoutsOfExercise;
  if (userId && mergeWorkouts && allWorkoutsOfExercise.length) {
    const mergedWorkout = mergeWorkoutsOfExercise(
      allWorkoutsOfExercise,
      userId,
      locations,
    );
    if (setPRs) {
      // In the order that the sets are merged
      workoutsExerciseSetPRs[mergedWorkout.id] = [
        allWorkoutsOfExercise.flatMap(({ id }) =>
          workoutsExerciseSetPRs[id]!.flatMap((PRs) => PRs.toReversed()),
        ),
      ];
    }
    allWorkoutsOfExercise = [mergedWorkout];
  }

  const filteredWorkoutsOfExercise = allWorkoutsOfExercise.filter((workout) => {
    if (!prType) return true;

    const PRs = workoutsExerciseSetPRs?.[workout.id];
    if (!PRs) return false;

    return PRs.some((sets) => sets.some((set) => set[prType]));
  });

  // Otherwise it looks like the exercise has never been done
  const hasWorkoutsOutsideTimeframe =
    workedOutAtFilter &&
    !filteredWorkoutsOfExercise.length &&
    (await MaterializedWorkoutsView.findOne(
      {
        userId,
        "exercises.exerciseId": exerciseId,
        deletedAt: { $exists: false },
        ...(locationId && { locationId }),
      },
      { projection: { _id: 1 } },
    ));

  return (
    <>
      {userId && exerciseId === 2001 ? (
        <Suspense fallback={<DiaryExerciseGraph data={[]} />}>
          <BoulderingGraph
            allWorkoutsOfExercise={unmergedWorkoutsOfExercise}
            userId={userId}
            locationId={locationId}
          />
        </Suspense>
      ) : null}
      <ul
        style={{
          display: "grid",
          gap: "8px 4px",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
        }}
      >
        {filteredWorkoutsOfExercise.length > 0 ? (
          filteredWorkoutsOfExercise.map((workout) => (
            <li key={workout.id} className="min-h-full">
              <WorkoutEntry
                showExerciseName={false}
                exerciseSetPRs={workoutsExerciseSetPRs?.[workout.id]}
                onlyPRs={prType || undefined}
                showDate={!mergeWorkouts}
                workout={workout as unknown as GQWorkout}
                location={locations.find(
                  (loc) => loc._id.toString() === workout.locationId,
                )}
              />
            </li>
          ))
        ) : (
          <li>
            {hasWorkoutsOutsideTimeframe ? (
              <>
                No {prType ? "PRs" : "workouts"}{" "}
                {timeframe === ExerciseHistoryTimeframe.ThisYear
                  ? ""
                  : "in the "}
                {timeframeNames[timeframe!].toLowerCase()}.{" "}
                <Link
                  prefetch={false}
                  replace
                  href={{
                    pathname: `/diary/exercises/${exerciseId}`,
                    query: {
                      timeframe: ExerciseHistoryTimeframe.AllTime,
                      ...(prType && { prType }),
                      ...(locationId && { locationId }),
                      ...(mergeWorkouts && { mergeWorkouts }),
                    },
                  }}
                  className={linkClassName}
                >
                  See all time
                </Link>
              </>
            ) : prType ? (
              "No PRs yet"
            ) : (
              "No workouts yet"
            )}
          </li>
        )}
      </ul>
    </>
  );
}
