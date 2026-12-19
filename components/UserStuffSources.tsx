import { authUser } from "../auth";
import { getDataSourceSchedule } from "../sources/scrapeSchedule";
import { getRecentScrapesByDataSourceId } from "../sources/scrapeSchedule.server";
import { dataSources } from "../sources/utils";
import { SignIn } from "./SignIn";
import UserStuffSourcesForm from "./UserStuffSourcesForm";

export default async function UserStuffSources() {
  const user = await authUser();

  if (!user) return <SignIn />;

  const scrapesByDataSourceId = await getRecentScrapesByDataSourceId(
    user.id,
    new Date(),
  );
  const scheduleByDataSourceId = Object.fromEntries(
    (user.dataSources ?? []).map((dataSource) => [
      dataSource.id,
      getDataSourceSchedule(
        dataSource,
        scrapesByDataSourceId.get(dataSource.id) ?? [],
      ),
    ]),
  );

  return (
    <UserStuffSourcesForm
      sourceOptions={Object.values(dataSources).map((ds) => ds.source)}
      userDataSources={user.dataSources ?? []}
      scheduleByDataSourceId={scheduleByDataSourceId}
    />
  );
}
