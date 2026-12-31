"use client";
import Form from "next/form";
import {
  type ExerciseHistoryTimeframe,
  PRType,
  timeframeNames,
} from "../../../../lib";

const selectClassName = "border-b-2 border-gray-200 focus:border-gray-500";

/** Which of an exercise's workouts are listed, changed as soon as one is picked */
export function DiaryExerciseFilters({
  exerciseId,
  prType,
  timeframe,
  locationId,
  locations,
  mergeWorkouts,
}: {
  exerciseId: number;
  prType?: PRType;
  timeframe: ExerciseHistoryTimeframe;
  locationId?: string;
  /** Where it's been done */
  locations: { id: string; name: string }[];
  mergeWorkouts?: boolean;
}) {
  return (
    <Form
      action={`/diary/exercises/${exerciseId}`}
      replace
      onChange={(event) => event.currentTarget.requestSubmit()}
      className="flex flex-wrap items-center gap-x-3 gap-y-1"
    >
      <select
        className={selectClassName}
        name="prType"
        defaultValue={prType || ""}
      >
        <option value="">All workouts</option>
        <option value={PRType.AllTime}>All Time PR workouts</option>
        <option value={PRType.OneYear}>Year PR workouts</option>
        <option value={PRType.ThreeMonths}>3 Month PR workouts</option>
      </select>
      <select
        // For it to follow the link to all of them
        key={timeframe}
        className={selectClassName}
        name="timeframe"
        defaultValue={timeframe}
      >
        {Object.entries(timeframeNames).map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
      {locations.length > 1 ? (
        <select
          className={selectClassName + " max-w-40"}
          name="locationId"
          defaultValue={locationId || ""}
        >
          <option value="">All locations</option>
          {locations.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      ) : null}
      <label className="cursor-pointer">
        <input
          type="checkbox"
          name="mergeWorkouts"
          value="true"
          defaultChecked={mergeWorkouts}
        />{" "}
        Merge workouts
      </label>
    </Form>
  );
}
