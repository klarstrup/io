"use client";
import { useApolloClient, useQuery } from "@apollo/client/react";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { SourceWidgetDocument } from "../graphql.generated/graphql";
import { useNow } from "../hooks";
import { useSession } from "../lib/auth-client";
import { DataSource } from "../sources/dataSource";
import type { UserDataSource } from "../sources/utils";
import { DistanceToNowStrict } from "./DistanceToNowStrict";
import { SourceIcon } from "./SourceIcon";

/** This is for compactly presenting status, timestamp and a refresh button for a data source inside of a popover    */
export default function SourceWidget({
  dataSource,
  userDataSourceIds,
}: {
  dataSource: UserDataSource["source"];
  /** Just these of the user's sources of the kind, paused or not */
  userDataSourceIds?: string[] | null;
}) {
  const [isScraping, setIsScraping] = useState(false);
  const client = useApolloClient();
  const router = useRouter();
  const now = useNow();
  // Has the sources' settings, which the icons' links are made from
  const { data: sessionData } = useSession();

  const { data, refetch } = useQuery(SourceWidgetDocument, {
    // Poll every second while scraping, poll less frequently otherwise - this widget is never permanently anyway
    pollInterval: isScraping ? 1000 : 5000,
  });

  const refreshDataSource = useCallback(
    (source: string, userDataSourceId: string) => {
      setIsScraping(true);
      // The response streams until the scrape is done, while fetch resolves
      // as soon as it starts
      return fetch(
        `/api/${source}_scrape?userDataSourceId=${userDataSourceId}&force=true`,
      )
        .then((response) => response.text())
        .finally(async () => {
          await client.refetchQueries({ include: "all" });
          router.refresh();
          setIsScraping(false);
          await refetch();
        });
    },
    [client, router, refetch],
  );

  if (!data || !data?.user?.dataSources) {
    return <div>Loading...</div>;
  }

  const sources = data.user.dataSources.filter((ds) =>
    userDataSourceIds?.length
      ? userDataSourceIds.includes(ds.id)
      : ds.source === dataSource && ds.paused !== true,
  );

  return sources.map((source) => (
    <div
      key={source.id}
      className="flex flex-1 items-start justify-between gap-1"
    >
      <div className="flex items-stretch">
        <div className="flex gap-2">
          <div
            className={
              "flex h-full flex-col items-center justify-between gap-0.5 rounded-md text-sm"
            }
          >
            <button
              type="button"
              disabled={
                Boolean(
                  source.lastAttemptedAt &&
                  (!source.lastSuccessfulAt ||
                    new Date(source.lastAttemptedAt) >
                      new Date(source.lastSuccessfulAt)) &&
                  (!source.lastFailedAt ||
                    new Date(source.lastAttemptedAt) >
                      new Date(source.lastFailedAt)),
                ) ||
                Boolean(
                  source.lastAttemptedAt &&
                  new Date(source.lastAttemptedAt) >
                    new Date(now.valueOf() - 1000 * 60 * 5),
                ) ||
                source.paused === true ||
                source.source === DataSource.Fitocracy ||
                isScraping
              }
              className="cursor-pointer text-2xl disabled:cursor-not-allowed disabled:opacity-50"
              onClick={() => refreshDataSource(source.source, source.id)}
            >
              🔄
            </button>
          </div>
          <div className="flex flex-1 flex-col justify-between leading-snug">
            <div className="flex items-center gap-1">
              <SourceIcon
                source={source.source as DataSource}
                userDataSource={sessionData?.user?.dataSources?.find(
                  ({ id }) => id === source.id,
                )}
              />
              <div className="min-w-0 wrap-anywhere">
                {source.name !== source.source ? (
                  <small className="block">{source.source}</small>
                ) : null}
                <div className="text-sm font-semibold">{source.name}</div>
              </div>
            </div>
            <div className="whitespace-nowrap">
              {source.paused === true ||
              source.source === DataSource.Fitocracy ? (
                <>
                  <small>Paused</small>{" "}
                  <span title="This data source is paused and will not be automatically fetched.">
                    ⏸️
                  </span>
                </>
              ) : (source.lastAttemptedAt &&
                  (!source.lastSuccessfulAt ||
                    new Date(source.lastAttemptedAt) >
                      new Date(source.lastSuccessfulAt)) &&
                  (!source.lastFailedAt ||
                    new Date(source.lastAttemptedAt) >
                      new Date(source.lastFailedAt))) ||
                isScraping ? (
                <>
                  {source.lastAttemptedAt ? (
                    <small>
                      <DistanceToNowStrict
                        date={new Date(source.lastAttemptedAt)}
                      />
                    </small>
                  ) : null}{" "}
                  <div className="inline-block animate-spin text-lg leading-0">
                    ↻
                  </div>
                </>
              ) : source.lastSuccessfulAt &&
                (!source.lastFailedAt ||
                  new Date(source.lastSuccessfulAt) >
                    new Date(source.lastFailedAt)) ? (
                <>
                  <small>
                    <DistanceToNowStrict
                      date={new Date(source.lastSuccessfulAt)}
                    />
                  </small>{" "}
                  ✅
                </>
              ) : source.lastFailedAt ? (
                <>
                  <small>
                    <DistanceToNowStrict date={new Date(source.lastFailedAt)} />
                  </small>{" "}
                  <span title={source.lastError || "Unknown error"}>⚠️</span>
                </>
              ) : (
                "☑️"
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  ));
}
