import { User } from "better-auth/types";
import type { Duration } from "../sources/fitocracy";
import type { UserDataSource } from "../sources/utils";
import type { SleepSchedule } from "./goalSleep";

export interface IUser extends User {
  timeZone?: string | null;
  todoSchedules?: ITodoSchedule[];
  dataSources?: UserDataSource[];
  sleepSchedule?: SleepSchedule | null;
  /** The events they count down to, by the ids getUserEvent takes */
  countdowns?: {
    eventId: string;
    /** What its chip shows instead of the usual one, an emoji or up to four letters */
    emoji?: string | null;
  }[];
}

export interface ITodoSchedule {
  id: string;
  name: string;
  exerciseProgram?: {
    exerciseId: number;
    increment?: number | null;
    workingSets?: number | null;
    workingReps?: number | null;
    deloadFactor?: number | null;
    baseWeight?: number | null;
  } | null;
  frequency: Duration;
  enabled: boolean;
  snoozedUntil?: Date | null;
  /** Where its todos or sets are done, unless the set that's due is moved */
  locationId?: string | null;
  /** Where the set that's due is done instead, until it's been done */
  nextSetLocation?: {
    locationId: string;
    /** When the workout it's due after was, which tells it from later ones */
    lastWorkedOutAt: Date | null;
  } | null;
}
export type ITodoScheduleWithExerciseProgram = Omit<
  ITodoSchedule,
  "exerciseProgram"
> & {
  exerciseProgram: NonNullable<ITodoSchedule["exerciseProgram"]>;
};
