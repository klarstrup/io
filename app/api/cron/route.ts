import { compareAsc } from "date-fns";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { authUser } from "../../../auth";
import { Users } from "../../../models/user.server";
import { pickDataSourceToScrape } from "../../../sources/scrapeSchedule";
import { getRecentScrapesByDataSourceId } from "../../../sources/scrapeSchedule.server";
import { DataSource, UserDataSource } from "../../../sources/utils";
import { epoch } from "../../../utils";

export async function GET() {
  await connection();

  const user = await authUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const users = await Users.find({ id: user.id }).toArray();

  const dataSources = users
    .flatMap((user) => user.dataSources)
    .filter((dataSource): dataSource is UserDataSource => Boolean(dataSource))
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

  // If the most recently attempted scrape was less than 5 minutes ago, skip.
  if (timeSinceMostRecentlyAttempted < 5 * 60 * 1000) {
    console.log(
      `Skipping /cron scrape because another scrape was attempted less than 5 minutes ago.`,
    );
    return Response.json({
      reason: "Another scrape was attempted less than 5 minutes ago.",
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

  redirect(
    `/api/${dataSource.source}_scrape?userDataSourceId=${dataSource.id}`,
  );
}
