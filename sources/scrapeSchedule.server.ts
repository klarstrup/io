import { ObjectId } from "mongodb";
import { Scrapes } from "../models/scrapes.server";
import { Users } from "../models/user.server";
import { SCRAPE_HISTORY_MS, type ScrapeRecord } from "./scrapeSchedule";

/** How long a data source stays claimed by the request that's scraping it */
const SCRAPE_CLAIM_MS = 60 * 1000;

/**
 * Marks a data source as attempted now, unless a scrape of it started less
 * than SCRAPE_CLAIM_MS ago, and says whether it did. It's a single conditional
 * update, so of two requests claiming the same source at once, only one gets it.
 */
export async function claimDataSourceScrape(
  userId: string,
  dataSourceId: string,
  now: Date,
) {
  const { modifiedCount } = await Users.updateOne(
    { _id: new ObjectId(userId) },
    { $set: { "dataSources.$[source].lastAttemptedAt": now } },
    {
      arrayFilters: [
        {
          "source.id": dataSourceId,
          $or: [
            { "source.lastAttemptedAt": null },
            {
              "source.lastAttemptedAt": {
                $lt: new Date(now.getTime() - SCRAPE_CLAIM_MS),
              },
            },
          ],
        },
      ],
    },
  );
  return modifiedCount > 0;
}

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
