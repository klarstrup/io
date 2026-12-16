import type { DateType, Transparency } from "../vendor/ical";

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
}
