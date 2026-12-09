import { differenceInMilliseconds } from "date-fns";
import {
  ICalCalendar,
  ICalCategory,
  ICalEventBusyStatus,
} from "ical-generator";
import { DateTime } from "luxon";
import { connection, NextResponse } from "next/server";
import type { EventEntry } from "../../lib";
import { Users } from "../../models/user.server";
import {
  Climbalong,
  getIoClimbAlongCompetitionEventEntry,
} from "../../sources/climbalong";
import { ClimbAlongAthletes } from "../../sources/climbalong.server";
import { getSongkickEvents } from "../../sources/songkick";
import { getSportsTimingEventEntries } from "../../sources/sportstiming";
import { getTopLoggerCompEventEntry } from "../../sources/toplogger";
import { TopLoggerGraphQL } from "../../sources/toplogger.server";
import { DataSource } from "../../sources/utils";
import { HOUR_IN_SECONDS } from "../../utils";
import { CompUserScalars } from "../api/toplogger_scrape/fragments";

export const maxDuration = 45;

export async function GET() {
  await connection();

  const user = await Users.findOne();

  const eventsPromises: (Promise<EventEntry[]> | Promise<EventEntry>)[] = [];

  eventsPromises.push(
    ...(user?.dataSources?.some(
      (source) => source.source === DataSource.ClimbAlong,
    )
      ? await ClimbAlongAthletes.find<Climbalong.Athlete>({
          userId: {
            $in: user?.dataSources
              ?.filter((source) => source.source === DataSource.ClimbAlong)
              .map((source) => source.config.userId),
          },
        }).toArray()
      : []
    ).map((athlete) =>
      getIoClimbAlongCompetitionEventEntry(
        athlete.competitionId,
        athlete.athleteId,
      ),
    ),
    ...(user?.dataSources?.some(
      (source) => source.source === DataSource.TopLogger,
    )
      ? await TopLoggerGraphQL.find<CompUserScalars>({
          userId: {
            $in: user?.dataSources
              ?.filter((source) => source.source === DataSource.TopLogger)
              .map((source) => source.config.graphQLId),
          },
          __typename: "CompUser",
        }).toArray()
      : []
    ).map((compUser) =>
      getTopLoggerCompEventEntry(compUser.compId, compUser.userId),
    ),
    ...(user?.dataSources?.some(
      (source) => source.source === DataSource.Sportstiming,
    )
      ? user.dataSources
          .filter((source) => source.source === DataSource.Sportstiming)
          .map((source) => getSportsTimingEventEntries(source.config.name))
      : []),
  );

  eventsPromises.push(getSongkickEvents());

  const events = (await Promise.all(eventsPromises))
    .flat()
    .sort((a, b) => differenceInMilliseconds(b.start, a.start));

  const calendar = new ICalCalendar({
    name: "ioCal",
    // Competitions and gigs change a few times a month
    ttl: HOUR_IN_SECONDS,
    url: "https://io.klarstrup.dk/io.ics",
  });
  for (const event of events) {
    calendar.createEvent({
      id: event.id,
      busystatus: ICalEventBusyStatus.BUSY,
      timezone: "Europe/Copenhagen",
      start: DateTime.fromJSDate(event.start, { zone: "UTC" }).setZone(
        "Europe/Copenhagen",
      ),
      end: DateTime.fromJSDate(event.end, { zone: "UTC" }).setZone(
        "Europe/Copenhagen",
      ),
      summary: event.eventName,
      categories: [
        new ICalCategory({ name: event.discipline }),
        new ICalCategory({ name: event.type }),
      ],
      location: event.location || event.venue,
    });
  }

  return new NextResponse(calendar.toString(), {
    headers: { "Content-Type": "text/calendar" },
  });
}
