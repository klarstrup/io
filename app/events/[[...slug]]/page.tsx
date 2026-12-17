import {
  differenceInMilliseconds,
  isAfter,
  isBefore,
  isWithinInterval,
  subMonths,
} from "date-fns";
import { io } from "next/cache";
import { Suspense } from "react";
import LoadMore, { LoadingArticle } from "../../../components/LoadMore";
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
const oldest = new Date(2013, 9);

export default async function Home(props: {
  params: Promise<{ slug?: string[] }>;
}) {
  const { slug: [disciplinesString] = [] } = await props.params;

  const disciplines: string[] | undefined =
    (disciplinesString !== "index" &&
      // The + between them comes encoded
      disciplinesString &&
      decodeURIComponent(disciplinesString).split("+")) ||
    undefined;
  // Render per request: the page shows the last few months up to now
  await io();
  const from = subMonths(new Date(), monthsPerPage);
  const to = undefined;
  const events = await getData(disciplines, { from, to });

  const initialCursor = JSON.stringify({
    disciplines,
    to: from,
    isEmpty: !events.length,
  });

  return (
    <div>
      <section id="timeline">
        {/* Around it all, so nothing more is loaded before the first are shown */}
        <Suspense fallback={<LoadingArticle />}>
          <LoadMore loadMoreAction={loadMoreData} initialCursor={initialCursor}>
            <TimelineEventsList
              events={events}
              disciplines={disciplines}
              from={from}
              to={to}
            />
          </LoadMore>
        </Suspense>
      </section>
    </div>
  );
}

async function loadMoreData(cursor: string) {
  "use server";

  const {
    disciplines,
    to: toString,
    isEmpty,
  } = JSON.parse(cursor) as {
    disciplines?: string[];
    to: string;
    /** Nothing has been shown so far */
    isEmpty?: boolean;
  };
  let to = new Date(toString);

  // Go back twice as far each time there's nothing, to get past the empty
  // months in one go
  for (let months = monthsPerPage; !isAfter(oldest, to); months *= 2) {
    const from = subMonths(to, months);
    const events = await getData(disciplines, { from, to });

    if (events.length) {
      return [
        <TimelineEventsList
          key={cursor}
          from={from}
          to={to}
          disciplines={disciplines}
          events={events}
        />,
        JSON.stringify({ disciplines, to: from }),
      ] as const;
    }

    to = from;
  }

  return [
    isEmpty ? (
      <article key={cursor} className="now">
        <div className="content">
          There are <b>no events</b>
        </div>
      </article>
    ) : null,
    null,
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
