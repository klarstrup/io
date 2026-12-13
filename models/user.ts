import { User } from "better-auth/types";
import type { Duration } from "../sources/fitocracy";
import type { UserDataSource } from "../sources/utils";
import type { SleepSchedule } from "./idealSleep";

export interface IUser extends User {
  timeZone?: string | null;
  todoSchedules?: ITodoSchedule[];
  dataSources?: UserDataSource[];
  sleepSchedule?: SleepSchedule | null;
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
}
export type ITodoScheduleWithExerciseProgram = Omit<
  ITodoSchedule,
  "exerciseProgram"
> & {
  exerciseProgram: NonNullable<ITodoSchedule["exerciseProgram"]>;
};
