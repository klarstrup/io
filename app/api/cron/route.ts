import { compareAsc } from "date-fns";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { authUser } from "../../../auth";
import { pickDataSourceToScrape } from "../../../sources/scrapeSchedule";
import {
  claimDataSourceScrape,
  getRecentScrapesByDataSourceId,
} from "../../../sources/scrapeSchedule.server";
import { DataSource } from "../../../sources/utils";
import { epoch } from "../../../utils";

export async function GET() {
  await connection();

  const user = await authUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const dataSources = (user.dataSources ?? [])
    .filter((dataSource) => dataSource.paused !== true)
    .filter(
      (dataSource) => dataSource.source !== DataSource.Fitocracy, // Fitocracy is read-only
    )
    .sort((a, b) =>
      compareAsc(a.lastAttemptedAt ?? epoch, b.lastAttemptedAt ?? epoch),
    );

  const mostRecentlyAttempted = dataSources[dataSources.length - 1];

  if (!mostRecentlyAttempted) {
    return Response.json({
      reason: "No data sources to scrape.",
    });
  }

  const now = new Date();
  const mostRecentlyAttemptedAt =
    mostRecentlyAttempted.lastAttemptedAt ?? epoch;
  const timeSinceMostRecentlyAttempted =
    now.getTime() - new Date(mostRecentlyAttemptedAt).getTime();

  // If the most recently attempted scrape was less than 4 minutes ago, skip.
  // Screens poll every 5 minutes, and the scrape a poll starts is recorded a
  // moment after it, so with 5 here a lone screen only scraped every other poll
  if (timeSinceMostRecentlyAttempted < 4 * 60 * 1000) {
    console.log(
      `Skipping /cron scrape because another scrape was attempted less than 4 minutes ago.`,
    );
    return Response.json({
      reason: "Another scrape was attempted less than 4 minutes ago.",
    });
  }

  const scrapesByDataSourceId = await getRecentScrapesByDataSourceId(
    user.id,
    now,
  );

  const { dataSource, nextDueAt } = pickDataSourceToScrape(
    dataSources,
    scrapesByDataSourceId,
    now,
  );

  if (!dataSource) {
    return Response.json({
      reason: "No data source is due for a scrape.",
      nextDueAt,
    });
  }

  if (!process.env.VERCEL) {
    console.log(
      `Skipping /cron /${dataSource.source}_scrape scrape because we are not on Vercel`,
    );
    return Response.json({
      reason: "We are not on Vercel.",
      wouldScrape: { source: dataSource.source, id: dataSource.id },
    });
  }

  // Two screens polling at the same moment both get this far before either
  // scrape is recorded, and would scrape the same source at once. Twin Withings
  // scrapes both refreshed its token, and the one Withings rejected wiped them.
  if (!(await claimDataSourceScrape(user.id, dataSource.id, now))) {
    return Response.json({
      reason: "Another request is scraping it.",
      source: { source: dataSource.source, id: dataSource.id },
    });
  }

  redirect(
    `/api/${dataSource.source}_scrape?userDataSourceId=${dataSource.id}`,
  );
}
