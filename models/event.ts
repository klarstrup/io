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
