import { Scrapes } from "../models/scrapes.server";
import { SCRAPE_HISTORY_MS, type ScrapeRecord } from "./scrapeSchedule";

/** The user's scrapes in the last SCRAPE_HISTORY_MS by data source, newest first */
export async function getRecentScrapesByDataSourceId(
  userId: string,
  now: Date,
) {
  await Scrapes.createIndexes([{ key: { userId: 1, attemptedAt: -1 } }]);
  const scrapes = await Scrapes.find(
    {
      userId,
      attemptedAt: { $gte: new Date(now.getTime() - SCRAPE_HISTORY_MS) },
    },
    {
      projection: {
        userDataSourceId: 1,
        attemptedAt: 1,
        success: 1,
        updatedDatabase: 1,
        forced: 1,
      },
      sort: { attemptedAt: -1 },
    },
  ).toArray();

  const scrapesByDataSourceId = new Map<string, ScrapeRecord[]>();
  for (const scrape of scrapes) {
    const dataSourceScrapes =
      scrapesByDataSourceId.get(scrape.userDataSourceId) ?? [];
    dataSourceScrapes.push(scrape);
    scrapesByDataSourceId.set(scrape.userDataSourceId, dataSourceScrapes);
  }
  return scrapesByDataSourceId;
}
