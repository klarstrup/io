import { TZDate } from "@date-fns/tz";
import { addHours, differenceInHours, format } from "date-fns";
import { dayStartHour } from "../utils";
import type { DateType, Transparency } from "../vendor/ical";

export interface EventGuest {
  __typename: "EventGuest";
  email: string;
  name: string;
  /** Google's "needsAction", "declined", "tentative" or "accepted" */
  response: string;
  /** Whether it's the user, in any of their calendars */
  isSelf: boolean;
}

/**
 * An event in the user's calendars, or an occurrence of one that repeats,
 * whichever kind of calendar it's from
 */
export interface CalendarEvent {
  /** For an occurrence, its own */
  id: string;
  /** The same in every calendar the event is in */
  uid: string;
  summary: string;
  description: string;
  location: string;
  /** Where it takes place online, or else the most relevant link there is */
  url: string | null;
  start: Date;
  /** Its last millisecond */
  end: Date;
  datetype: DateType;
  transparency: Transparency;
  created?: Date;
  isDeclined: boolean;
  /** The calendars it's in */
  dataSourceIds: string[];
  /** The repeating event it's an occurrence of, if it is */
  seriesId: string | null;
  guests: EventGuest[];
  /** Whether it's the user's own, rather than an invitation */
  isOrganizer: boolean;
  /** Which of the calendars it can be changed in, if any */
  editableIn: string | null;
  /** What's different there after any change to it, null if it can't be */
  version: string | null;
  /** The user's, to someone else's invitation, if it can be answered */
  response: string | null;
}

/**
 * The first and the last of the days an event is on where the user is, as
 * yyyy-MM-dd
 */
export function getEventDays(
  { start, end, datetype }: Pick<CalendarEvent, "start" | "end" | "datetype">,
  timeZone: string,
) {
  const dayKey = (date: Date, hours: number) =>
    format(new TZDate(addHours(date, hours), timeZone), "yyyy-MM-dd");
  // An all-day one is from midnight to midnight where its calendar is, so half
  // a day in is its date anywhere near there
  if (datetype === "date") {
    return { first: dayKey(start, 12), last: dayKey(end, -12) };
  }
  // A night's small hours are the day before's, as in the diary. One that goes
  // on past midnight is on the day it starts, unless it lasts longer than a day.
  const first = dayKey(start, -dayStartHour);
  return {
    first,
    last:
      differenceInHours(end, start) > 24 ? dayKey(end, -dayStartHour) : first,
  };
}

/**
 * Events as a search lists them: those by the same name are one, the next
 * there is or else the last there was, with how many there are. Those to come
 * are first, the soonest at the top, then those that were, the latest at the top.
 */
export function getEventsByName(events: CalendarEvent[], now: Date) {
  const isToCome = ({ end }: CalendarEvent) => end >= now;

  return [
    ...Map.groupBy(events, ({ summary }) =>
      summary.trim().toLowerCase(),
    ).values(),
  ]
    .map((named) => {
      named.sort((a, b) => a.start.getTime() - b.start.getTime());
      return {
        event: named.find(isToCome) ?? named.at(-1)!,
        count: named.length,
      };
    })
    .sort((a, b) =>
      isToCome(a.event) !== isToCome(b.event)
        ? Number(isToCome(b.event)) - Number(isToCome(a.event))
        : (a.event.start.getTime() - b.event.start.getTime()) *
          (isToCome(a.event) ? 1 : -1),
    );
}

// Soonest what an event is, then where or how it's held
const eventEmojis: [emoji: string, words: string][] = [
  ["🎂", "fødselsdag\\p{L}*|birthday|bday"],
  ["💍", "bryllup\\p{L}*|wedding"],
  ["🎆", "nytår\\p{L}*|new year\\p{L}*"],
  ["🎄", "jul|jule\\p{L}+|christmas|xmas"],
  ["🐣", "påske\\p{L}*|easter"],
  ["🥋", "karate\\p{L}*|kyokushin|shinkyokushin|dojo|kumite|kata|judo|bjj"],
  ["🧗", "klatr\\p{L}+|climbing|boulder\\p{L}*"],
  [
    "🏆",
    "cup|\\p{L}*mesterskab\\p{L}*|championships?|turnering|tournament|stævne|konkurrence|competition|dm|em|vm",
  ],
  ["🏃", "\\p{L}*løb|\\p{L}*marathon|race"],
  ["🎪", "\\p{L}*festival\\p{L}*|copenhell"],
  ["🎸", "\\p{L}*koncert\\p{L}*|concert|gig|releasefest|tour"],
  ["🎭", "teater|theatre|theater|opera|ballet|musical"],
  ["🎬", "film|movie|biograf\\p{L}*|bio|cinema|premiere"],
  ["✈️", "fly|flight|flyve\\p{L}*|rejse\\p{L}*|ferie|vacation|holiday|trip"],
  ["🚆", "tog|train"],
  ["🦷", "tandlæge\\p{L}*|dentist"],
  ["🏥", "læge\\p{L}*|doctor|hospital\\p{L}*|operation"],
  ["💇", "frisør|haircut"],
  ["🎓", "eksamen\\p{L}*|exam|dimission|graduation"],
  ["🏠", "flytning|flytte\\p{L}*|moving"],
  ["🏕️", "camping|\\p{L}*lejr|camp"],
  ["🎿", "ski|skiferie"],
  ["🍽️", "middag|dinner|frokost|lunch|brunch"],
  ["🍻", "fest|party|fredagsbar|bar|drinks"],
  ["💼", "møde|meeting|interview|samtale|konference|conference"],
];
const eventEmojiPatterns = eventEmojis.map(
  ([emoji, words]) =>
    // Whole words, of a language with letters that \b doesn't know
    [emoji, new RegExp(`(?<!\\p{L})(?:${words})(?!\\p{L})`, "iu")] as const,
);

/** The emoji an event goes by where there's no room for its name, if its name says what kind it is */
export function getEventEmoji(summary: string | null | undefined) {
  if (!summary) return null;

  return (
    eventEmojiPatterns.find(([, pattern]) => pattern.test(summary))?.[0] ?? null
  );
}
