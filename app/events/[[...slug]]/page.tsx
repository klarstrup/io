import {
  differenceInMilliseconds,
  isAfter,
  isBefore,
  isWithinInterval,
  subMonths,
} from "date-fns";
import { io } from "next/cache";
import { Suspense } from "react";
import LoadMore from "../../../components/LoadMore";
import type { EventEntry } from "../../../lib";
import { Users } from "../../../models/user.server";
import { getIoClimbAlongCompetitionEventEntries } from "../../../sources/climbalong";
import { getIoOnsightCompetitionEventEntries } from "../../../sources/onsight";
import { getSongkickEvents } from "../../../sources/songkick";
import { getSportsTimingEventEntries } from "../../../sources/sportstiming";
import { getTopLoggerCompEventEntries } from "../../../sources/toplogger";
import { DataSource } from "../../../sources/utils";
import { isNonEmptyArray } from "../../../utils";
import type { DateRange } from "../../../utils.server";
import { TimelineEventsList } from "./TimelineEventsList";

const monthsPerPage = 3;

export default async function Home(props: {
  params: Promise<{ slug?: string[] }>;
}) {
  const { slug: [disciplinesString] = [] } = await props.params;

  const disciplines: string[] | undefined =
    (disciplinesString !== "index" && disciplinesString?.split("+")) ||
    undefined;
  // Render per request: the page shows the last few months up to now
  await io();
  const from = subMonths(new Date(), monthsPerPage);
  const to = undefined;
  const events = await getData(disciplines, { from, to });

  const initialCursor = JSON.stringify({
    disciplines,
    from: subMonths(from, monthsPerPage),
    to: from,
  });

  return (
    <div>
      <section id="timeline">
        <LoadMore loadMoreAction={loadMoreData} initialCursor={initialCursor}>
          <Suspense>
            <TimelineEventsList
              events={events}
              disciplines={disciplines}
              from={from}
              to={to}
            />
          </Suspense>
        </LoadMore>
      </section>
    </div>
  );
}

async function loadMoreData(cursor: string) {
  "use server";

  const {
    disciplines,
    from: fromString,
    to: toString,
  } = JSON.parse(cursor) as {
    disciplines?: string[];
    from: string;
    to: string;
  };
  const from = new Date(fromString);
  const to = new Date(toString);

  const isAtLimit = isAfter(new Date(2013, 9), to);

  if (isAtLimit) return [null, null] as const;

  const events = await getData(disciplines, { from, to });

  return [
    <Suspense key={JSON.stringify({ disciplines, from, to })}>
      <TimelineEventsList
        from={from}
        to={to}
        disciplines={disciplines}
        events={events}
      />
    </Suspense>,
    JSON.stringify({
      disciplines,
      from: subMonths(from, monthsPerPage),
      to: from,
    }),
  ] as const;
}

const getData = async (
  disciplines: string[] | undefined,
  { from, to }: DateRange,
) => {
  const user = await Users.findOne();
  const dataSources = user?.dataSources ?? [];
  const includesDiscipline = (discipline: EventEntry["discipline"]) =>
    !isNonEmptyArray(disciplines) || disciplines.includes(discipline);

  const eventsPromises: Promise<EventEntry[]>[] = [];

  if (includesDiscipline("bouldering")) {
    for (const { source, config } of dataSources) {
      if (source === DataSource.ClimbAlong) {
        eventsPromises.push(
          getIoClimbAlongCompetitionEventEntries(config.userId, { from, to }),
        );
      } else if (source === DataSource.TopLogger) {
        eventsPromises.push(
          getTopLoggerCompEventEntries(config.graphQLId, { from, to }),
        );
      } else if (source === DataSource.Onsight) {
        eventsPromises.push(
          getIoOnsightCompetitionEventEntries(config.username, { from, to }),
        );
      }
    }
  }

  if (includesDiscipline("running")) {
    for (const { source, config } of dataSources) {
      if (source === DataSource.Sportstiming) {
        eventsPromises.push(
          getSportsTimingEventEntries(config.name, { from, to }),
        );
      }
    }
  }

  if (includesDiscipline("metal")) {
    eventsPromises.push(getSongkickEvents(dataSources, { from, to }));
  }

  return (await Promise.all(eventsPromises))
    .flat()
    .filter((event) => {
      const eventCenter = new Date(
        (event.start.getTime() + event.end.getTime()) / 2,
      );

      if (from && to) {
        return isWithinInterval(eventCenter, { start: from, end: to });
      }

      if (from && isBefore(eventCenter, from)) return false;

      if (to && isAfter(eventCenter, to)) return false;

      return true;
    })
    .sort((a, b) => differenceInMilliseconds(b.start, a.start));
};
