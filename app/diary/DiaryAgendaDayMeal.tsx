import { faExternalLink, faUtensils } from "@fortawesome/free-solid-svg-icons";
import { useCurrentTime } from "../../hooks";
import { FontAwesomeIcon } from "../../components/FontAwesomeIcon";
import { GQMeal } from "../../graphql.generated/graphql";
import { cotemporality } from "../../utils";
import { DiaryAgendaDayEntry } from "./DiaryAgendaDayEntry";
import { getJournalEntryPrincipalDate } from "./diaryUtils";

export function DiaryAgendaDayMeal({
  meal,
  cotemporalityOfSurroundingEvent,
  timeZone,
  className,
}: {
  meal: GQMeal;
  cotemporalityOfSurroundingEvent?: ReturnType<typeof cotemporality> | null;
  timeZone: string;
  className?: string;
}) {
  const now = useCurrentTime();
  return (
    <DiaryAgendaDayEntry
      entry={meal}
      date={getJournalEntryPrincipalDate(meal).start}
      userTimeZone={timeZone}
      icon={faUtensils}
      cotemporality={cotemporality(
        { start: meal.datetime, end: meal.datetime },
        now,
      )}
      cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEvent}
      iconClassName="w-10 text-[0.666rem]"
      className={className}
      contentClassName="block text-stone-500 text-xs"
    >
      {meal.foodEntries.map((fe) => fe.food.description).join(", ")}
      &nbsp;
      {meal.url ? (
        <a
          href={meal.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[0.666rem] text-[#edab00] hover:text-[#edab00]/80"
        >
          <FontAwesomeIcon icon={faExternalLink} />
        </a>
      ) : null}
    </DiaryAgendaDayEntry>
  );
}
