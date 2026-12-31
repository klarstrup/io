import {
  eachQuarterOfInterval,
  endOfDay,
  endOfWeek,
  min,
  startOfQuarter,
  subQuarters,
} from "date-fns";
import { ObjectId } from "mongodb";
import Grade from "../../../../grades";
import { SendType } from "../../../../models/exercises.types";
import { Locations } from "../../../../models/location.server";
import {
  getSetGrade,
  isClimbingExercise,
  WorkoutExercise,
  WorkoutSource,
} from "../../../../models/workout";
import {
  calculate60dayTop10AverageAttemptGrade,
  calculate60dayTop10AverageFlashGrade,
  calculate60dayTop10AverageSendGrade,
  MaterializedWorkoutsView,
} from "../../../../models/workout.server";
import { getTrendLine, unique, uniqueBy } from "../../../../utils";
import DiaryExerciseGraph from "./DiaryExerciseGraph";

const roundDataToWeeks = false;
export default async function BoulderingGraph({
  userId,
  allWorkoutsOfExercise,
  locationId,
}: {
  userId: string;
  /** The one place to count the workouts at */
  locationId?: string;
  allWorkoutsOfExercise: {
    exercises: WorkoutExercise[];
    userId: string;
    id: string;
    workedOutAt: Date;
    source?: WorkoutSource | undefined | null;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date | undefined | null;
    location?: string | undefined | null;
    locationId?: string | undefined | null;
    materializedAt?: Date | undefined | null;
    _id: ObjectId;
  }[];
}) {
  const uniqueWorkedOutAts = uniqueBy(
    allWorkoutsOfExercise.map((w) =>
      roundDataToWeeks
        ? min([endOfWeek(w.workedOutAt), new Date()])
        : w.workedOutAt,
    ),
    (workedOutAt) => workedOutAt.toISOString(),
  );

  const [locations, workouts] = await Promise.all([
    Locations.find(
      { userId },
      { projection: { boulderCircuits: 1 } },
    ).toArray(),
    MaterializedWorkoutsView.find({
      userId,
      "exercises.exerciseId": 2001,
      deletedAt: { $exists: false },
      ...(locationId && { locationId }),
    }).toArray(),
  ]);

  const top10sendGradeData: { x: Date; y: number }[] = [];
  const top10flashGradeData: { x: Date; y: number }[] = [];
  const top10attemptGradeData: { x: Date; y: number }[] = [];
  for (const workedOutAt of uniqueWorkedOutAts) {
    const x = endOfDay(workedOutAt);

    const sendGrade = calculate60dayTop10AverageSendGrade(
      workouts,
      locations,
      x,
    );
    if (sendGrade) top10sendGradeData.push({ x, y: sendGrade });

    const flashGrade = calculate60dayTop10AverageFlashGrade(
      workouts,
      locations,
      x,
    );
    if (flashGrade) top10flashGradeData.push({ x, y: flashGrade });

    const attemptGrade = calculate60dayTop10AverageAttemptGrade(
      workouts,
      locations,
      x,
    );
    if (attemptGrade) top10attemptGradeData.push({ x, y: attemptGrade });
  }

  if (
    !top10sendGradeData.length &&
    !top10flashGradeData.length &&
    !top10attemptGradeData.length
  ) {
    return null;
  }

  // One day, as at a place visited once, has no trend
  const trendOf = (data: { x: Date; y: number }[]) =>
    data.length > 1 ? getTrendLine(data) : [];
  const top10sendGradeTrend = trendOf(top10sendGradeData);
  const top10flashGradeTrend = trendOf(top10flashGradeData);
  const top10attemptGradeTrend = trendOf(top10attemptGradeData);

  // How many of the problems tried at each grade were sent, by quarter: the top
  // 10 above is only the best of them, and stays up while fewer are sent
  const quarters = eachQuarterOfInterval({
    start: subQuarters(new Date(), 5),
    end: new Date(),
  });
  const problems = workouts
    .filter((workout) => workout.workedOutAt >= quarters[0]!)
    .flatMap((workout) => {
      const boulderCircuits = locations.find(
        (location) => location._id.toString() === workout.locationId,
      )?.boulderCircuits;
      return workout.exercises
        .filter((exercise) => isClimbingExercise(exercise.exerciseId))
        .flatMap((exercise) => exercise.sets)
        .map((set) => ({
          quarter: startOfQuarter(workout.workedOutAt).getTime(),
          grade: getSetGrade(set, boulderCircuits),
          sendType: set.inputs[2]?.value as SendType | undefined,
        }))
        .filter(
          // Not the ones without a grade, or climbed again
          ({ grade, sendType }) =>
            grade && sendType !== undefined && sendType !== SendType.Repeat,
        )
        .map((problem) => ({
          ...problem,
          grade: new Grade(problem.grade!).roundedGrade.value,
        }));
    });
  const grades = unique(problems.map(({ grade }) => grade)).sort(
    (a, b) => a - b,
  );
  // The easiest grades, flashed nearly every time, share the last row
  const hardGradesFrom = grades.findIndex((grade) => {
    const ofGrade = problems.filter((problem) => problem.grade === grade);
    return (
      ofGrade.filter(({ sendType }) => sendType === SendType.Flash).length <
      0.98 * ofGrade.length
    );
  });
  const easyGrades = grades.slice(
    0,
    hardGradesFrom < 0 ? Infinity : hardGradesFrom,
  );
  const rows = [
    ...grades
      .slice(easyGrades.length)
      .reverse()
      .map((grade) => [grade]),
    ...(easyGrades.length ? [easyGrades] : []),
  ];

  return (
    <>
      <DiaryExerciseGraph
        data={[
          {
            id: "Top 10 Send Grade",
            data: top10sendGradeData,
            color: "rgba(255, 128, 0, 1)",
            trend: false,
          },
          {
            id: "Top 10 Send Grade Trend",
            data: top10sendGradeTrend,
            color: "rgba(255, 128, 0, 0.5)",
            trend: true,
          },
          {
            id: "Top 10 Flash Grade",
            data: top10flashGradeData,
            color: "rgba(255, 255, 0, 1)",
            trend: false,
          },
          {
            id: "Top 10 Flash Grade Trend",
            data: top10flashGradeTrend,
            color: "rgba(255, 255, 0, 0.5)",
            trend: true,
          },
          {
            id: "Top 10 Attempt Grade",
            data: top10attemptGradeData,
            color: "rgba(128, 64, 255, 1)",
            trend: false,
          },
          {
            id: "Top 10 Attempt Grade Trend",
            data: top10attemptGradeTrend,
            color: "rgba(128, 64, 255, 0.5)",
            trend: true,
          },
          // The graph can't draw a line without points
        ].filter((serie) => serie.data.length)}
      />
      {problems.length ? (
        <table className="mb-4 w-full table-fixed border-collapse border border-gray-200 text-center text-sm tabular-nums">
          <thead>
            <tr className="border-b-2 border-gray-200">
              <th className="w-10 px-1 text-left font-semibold">Sent</th>
              {quarters.map((quarter) => (
                <th
                  key={quarter.getTime()}
                  className="px-1 font-semibold whitespace-nowrap max-sm:px-0.5"
                >
                  Q{quarter.getMonth() / 3 + 1}{" "}
                  <span className="text-xs font-normal text-gray-500 max-sm:block">
                    {quarter.getFullYear() % 100}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((rowGrades) => (
              <tr key={rowGrades[0]} className="border-t border-gray-100">
                <th className="px-1 text-left font-semibold whitespace-nowrap">
                  {rowGrades.length > 1 ? "≤" : null}
                  {new Grade(rowGrades.at(-1)!).name}
                </th>
                {quarters.map((quarter) => {
                  const tried = problems.filter(
                    (problem) =>
                      problem.quarter === quarter.getTime() &&
                      rowGrades.includes(problem.grade),
                  );
                  const flashed = tried.filter(
                    ({ sendType }) => sendType === SendType.Flash,
                  ).length;
                  const topped = tried.filter(
                    ({ sendType }) => sendType === SendType.Top,
                  ).length;
                  return (
                    <td
                      key={quarter.getTime()}
                      className="px-1 pt-0.5 pb-1 max-sm:px-0.5"
                    >
                      {tried.length ? (
                        <>
                          <div className="flex items-baseline justify-center gap-x-1 max-sm:flex-col max-sm:items-center">
                            {Math.round(
                              (100 * (flashed + topped)) / tried.length,
                            )}
                            %
                            <span className="text-xs text-gray-500">
                              <span className="max-sm:hidden">of </span>
                              {tried.length}
                            </span>
                          </div>
                          {/* In the graph's colors: flashed, then sent later */}
                          <div className="flex h-1.5 bg-gray-200">
                            <div
                              className="bg-[#ff0]"
                              style={{
                                width: `${(100 * flashed) / tried.length}%`,
                              }}
                            />
                            <div
                              className="bg-[#ff8000]"
                              style={{
                                width: `${(100 * topped) / tried.length}%`,
                              }}
                            />
                          </div>
                        </>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </>
  );
}
