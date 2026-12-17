import { DataSource } from "./dataSource";
import type { UserDataSource } from "./utils";

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

/** How far back scrapes count towards how often a data source changes */
export const SCRAPE_HISTORY_MS = 14 * 24 * HOUR_MS;
export const MIN_SCRAPE_INTERVAL_MS = 5 * MINUTE_MS;
// So a source that rarely changes, like parcel tracking, shows a change the
// same day
const MAX_SCRAPE_INTERVAL_MS = 6 * HOUR_MS;
/** How many times a source is scraped for each time it's expected to have changed */
export const SCRAPES_PER_CHANGE = 3;

/**
 * Longer shortest waits for sources whose changes say little about how up to
 * date they need to be. The weather forecast is new on nearly every scrape, but
 * one a few hours old does fine.
 */
const MIN_SCRAPE_INTERVAL_MS_BY_SOURCE: Partial<Record<DataSource, number>> = {
  [DataSource.Tomorrow]: 3 * HOUR_MS,
};

export interface ScrapeRecord {
  attemptedAt: Date;
  success: boolean | null;
  updatedDatabase: boolean | null;
  forced?: boolean;
}

/**
 * What a data source's scrapes in the last SCRAPE_HISTORY_MS, newest first, say
 * about it, and how long to wait between its scheduled scrapes.
 *
 * A source is scraped SCRAPES_PER_CHANGE times for each time it's expected to
 * have changed: the scrapes that updated the database plus the ones forced in
 * the app, as forcing one says new data was expected. Each failure in a row
 * since the last success doubles the wait.
 */
export function getScrapeStats(
  scrapes: ScrapeRecord[],
  minInterval = MIN_SCRAPE_INTERVAL_MS,
) {
  const updates = scrapes.filter((scrape) => scrape.updatedDatabase).length;
  const forced = scrapes.filter((scrape) => scrape.forced).length;
  // Half a change on top, so a source that never changes is still scraped
  const changes = updates + forced + 0.5;
  const firstSuccess = scrapes.findIndex((scrape) => scrape.success === true);
  const failuresInARow = firstSuccess === -1 ? scrapes.length : firstSuccess;

  const interval = Math.min(
    MAX_SCRAPE_INTERVAL_MS,
    Math.max(
      minInterval,
      (SCRAPE_HISTORY_MS / changes / SCRAPES_PER_CHANGE) * 2 ** failuresInARow,
    ),
  );

  return {
    scrapes: scrapes.length,
    updates,
    forced,
    failuresInARow,
    minInterval,
    interval,
  };
}

/** A data source's scrape stats, and when it's next due a scheduled scrape */
export function getDataSourceSchedule(
  dataSource: Pick<UserDataSource, "source" | "lastAttemptedAt">,
  scrapes: ScrapeRecord[],
) {
  const stats = getScrapeStats(
    scrapes,
    MIN_SCRAPE_INTERVAL_MS_BY_SOURCE[dataSource.source],
  );
  return {
    ...stats,
    nextScrapeAt: dataSource.lastAttemptedAt
      ? new Date(
          new Date(dataSource.lastAttemptedAt).getTime() + stats.interval,
        )
      : null,
  };
}

/** Whether a data source has done nothing but fail for over a day, so it won't fix itself */
export const isDataSourceBroken = ({
  paused,
  createdAt,
  lastSuccessfulAt,
  lastFailedAt,
}: Pick<
  UserDataSource,
  "paused" | "createdAt" | "lastSuccessfulAt" | "lastFailedAt"
>) =>
  !paused &&
  lastFailedAt !== null &&
  // They're strings in the session
  new Date(lastFailedAt).getTime() -
    new Date(lastSuccessfulAt ?? createdAt).getTime() >
    24 * HOUR_MS;

export type DataSourceSchedule = ReturnType<typeof getDataSourceSchedule>;

/**
 * The data source that has been due a scrape the longest, or none if none is,
 * and when the next one is due.
 */
export function pickDataSourceToScrape<T extends UserDataSource>(
  dataSources: T[],
  scrapesByDataSourceId: Map<string, ScrapeRecord[]>,
  now: Date,
) {
  let first: { dataSource: T; dueAt: Date } | null = null;

  for (const dataSource of dataSources) {
    const { nextScrapeAt } = getDataSourceSchedule(
      dataSource,
      scrapesByDataSourceId.get(dataSource.id) ?? [],
    );
    // One never attempted, such as one just added, goes first
    const dueAt = nextScrapeAt ?? new Date(0);
    if (!first || dueAt < first.dueAt) first = { dataSource, dueAt };
  }

  return {
    dataSource: first && first.dueAt <= now ? first.dataSource : null,
    nextDueAt: first?.dueAt ?? null,
  };
}
