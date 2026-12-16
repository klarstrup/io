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
import { getIoClimbAlongCompetitionEventEntries } from "../../sources/climbalong";
import { getSongkickEvents } from "../../sources/songkick";
import { getSportsTimingEventEntries } from "../../sources/sportstiming";
import { getTopLoggerCompEventEntries } from "../../sources/toplogger";
import { DataSource } from "../../sources/utils";
import { HOUR_IN_SECONDS } from "../../utils";

export const maxDuration = 45;

export async function GET() {
  await connection();

  const user = await Users.findOne();

  const dataSources = user?.dataSources ?? [];

  const eventsPromises: Promise<EventEntry[]>[] = [
    getSongkickEvents(dataSources),
  ];
  for (const { source, config } of dataSources) {
    if (source === DataSource.ClimbAlong) {
      eventsPromises.push(
        getIoClimbAlongCompetitionEventEntries(config.userId),
      );
    } else if (source === DataSource.TopLogger) {
      eventsPromises.push(getTopLoggerCompEventEntries(config.graphQLId));
    } else if (source === DataSource.Sportstiming) {
      eventsPromises.push(getSportsTimingEventEntries(config.name));
    }
  }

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
