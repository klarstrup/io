import { DataSource } from "../sources/utils";
import { proxyCollection } from "../utils.server";

interface MongoScrape {
  scrapeId: string;
  attemptedAt: Date;
  settledAt: Date | null;
  materializedAt: Date | null;
  source: DataSource;
  userId: string;
  userDataSourceId: string;
  /** Asked for in the app rather than scheduled. Missing on scrapes before Dec 2026. */
  forced?: boolean;
  success: boolean | null;
  updatedDatabase: boolean | null;
  error?: string | null;
  runtime: number | null;
}

export const Scrapes = proxyCollection<MongoScrape>("scrapes");
