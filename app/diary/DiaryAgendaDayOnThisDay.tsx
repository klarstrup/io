"use client";
import { gql } from "@apollo/client";
import { skipToken, useQuery } from "@apollo/client/react";
import { faClockRotateLeft } from "@fortawesome/free-solid-svg-icons";
import Link from "next/link";
import { FontAwesomeIcon } from "../../components/FontAwesomeIcon";
import { OnThisDayDocument } from "../../graphql.generated/graphql";
import { exercisesById } from "../../models/exercises";
import { getExerciseIcon } from "../../models/workout";
import { uniqueBy } from "../../utils";

// eslint-disable-next-line @typescript-eslint/no-unused-expressions
gql`
  query OnThisDay($date: String!) {
    user {
      id
      onThisDay(date: $date) {
        date
        years {
          date
          exerciseIds
          events
        }
      }
    }
  }
`;

/**
 * What was on a day's date in the years before it, each opening its day. A
 * strip as the foot of the day's box, in the color of the days that were, when
 * there's anything.
 */
export function DiaryAgendaDayOnThisDay({ date }: { date: string }) {
  const variables = { date };
  // Shown from what's saved, which no refresh of the diary asks for again, as
  // none changes what was
  const { data } = useQuery(OnThisDayDocument, {
    variables,
    fetchPolicy: "cache-only",
  });
  // And asked for until it's there, once a day
  useQuery(OnThisDayDocument, data ? skipToken : { variables });
  const years = data?.user?.onThisDay?.years;
  if (!years?.length) return null;

  return (
    <div
      title="On this day"
      className={
        // The foot of the day's box, which is square above it: as wide, an
        // all-day event's gap under it, with the corners the box has, above
        // its glow. Its ends are borders, for what's in it not to scroll into
        // the corners. A swipe along it ends at its ends, where it would go on
        // along the days.
        "on-this-day relative z-5 mx-auto -mt-px mb-1 flex w-full max-w-lg shrink-0 scrollbar-none items-baseline overflow-x-auto overscroll-x-contain rounded-b-lg border-x-8 border-transparent bg-green-50/90 py-0.5 text-xs whitespace-nowrap xl:max-w-none"
      }
    >
      <FontAwesomeIcon
        icon={faClockRotateLeft}
        className="shrink-0 self-center opacity-50"
      />
      {years.map(({ date, exerciseIds, events }) => {
        const exercises = uniqueBy(
          exerciseIds.flatMap((id) => {
            const exercise = exercisesById.get(id);
            return exercise ? [getExerciseIcon(exercise) ?? exercise.name] : [];
          }),
          (exercise) => exercise,
        );
        // Those with an icon, as the calendar has them, then what has a name
        const icons = exercises.filter((exercise) =>
          /\p{Extended_Pictographic}/u.test(exercise),
        );

        return (
          <Link
            key={date}
            prefetch={false}
            href={`/diary/${date}`}
            // A line between one year and the next
            className="shrink-0 border-black/15 px-2 not-first-of-type:border-l"
          >
            <span className="font-bold tabular-nums">{date.slice(0, 4)}</span>{" "}
            {icons.join("")}{" "}
            {[
              ...exercises.filter((exercise) => !icons.includes(exercise)),
              ...events,
            ].join(", ")}
          </Link>
        );
      })}
    </div>
  );
}
