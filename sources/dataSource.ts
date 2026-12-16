import type { ExerciseData } from "../models/exercises.types";

export enum DataSource {
  Fitocracy = "fitocracy",
  MyFitnessPal = "myfitnesspal",
  Meyers = "meyers",
  RunDouble = "rundouble",
  TopLogger = "toplogger",
  ICal = "ical",
  GoogleCalendar = "googlecalendar",
  KilterBoard = "kilterboard",
  MoonBoard = "moonboard",
  Tomorrow = "tomorrow",
  Grippy = "grippy",
  Crimpd = "crimpd",
  ClimbAlong = "climbalong",
  Onsight = "onsight",
  Sportstiming = "sportstiming",
  Songkick = "songkick",
  Withings = "withings",
  Spiir = "spiir",
  OpenBanking = "openbanking",
  SnapCalorie = "snapcalorie",
  DSB = "dsb",
  PostNord = "postnord",
  Steam = "steam",
}

export const exerciseIdToDataSourceMapping: Partial<
  Record<ExerciseData["id"], DataSource[]>
> = {
  518: [DataSource.RunDouble, DataSource.Sportstiming],
  1434: [DataSource.Grippy],
  2001: [DataSource.TopLogger, DataSource.ClimbAlong, DataSource.Onsight],
  2003: [DataSource.KilterBoard, DataSource.MoonBoard],
  2006: [DataSource.Grippy],
};
