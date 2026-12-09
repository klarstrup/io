import { ObjectId } from "mongodb";
import PartySocket from "partysocket";
import { sourceToMaterializer } from "../app/api/materialize_workouts/materializers";
import { Scrapes } from "../models/scrapes.server";
import type { IUser } from "../models/user";
import { Users } from "../models/user.server";
import {
  updateExerciseCounts,
  updateLocationCounts,
} from "../models/workout.server";
import { shuffle } from "../utils";
import type { DataSource, UserDataSource } from "./utils";

interface UpdateResult {
  insertedCount?: number;
  modifiedCount?: number;
  upsertedCount?: number;
  deletedCount?: number;
}

export type SetUpdatedFn = (updated: boolean | UpdateResult) => void;

/**
 * Tells the user's open pages that their data changed, so they refresh. Waits
 * for the socket to open: a message sent before then is dropped by close().
 */
export const notifyUserDataChanged = (userId: string, source: string) =>
  new Promise<void>((resolve) => {
    const socket = new PartySocket({
      host: process.env.NEXT_PUBLIC_PARTYKIT_HOST ?? "localhost:1999",
      room: userId,
    });
    const done = () => {
      clearTimeout(timeout);
      socket.close();
      resolve();
    };
    // PartySocket keeps reconnecting, so a server that's down would never settle
    const timeout = setTimeout(() => {
      console.error(`Couldn't notify ${userId} of ${source} changes in time`);
      done();
    }, 5000);
    socket.onopen = () => {
      socket.send(JSON.stringify({ source, scrapedAt: new Date().valueOf() }));
      done();
    };
    socket.onerror = (event) => {
      console.error(event.error);
      done();
    };
  });

// TODO: Allow this to run in parallel for certain data sources, for example iCal feeds, wh
/**
 * Scrapes the user's data sources of a type, or the one the scrape request's
 * `userDataSourceId` names, and logs each scrape in Scrapes. `force=true` marks
 * a scrape someone asked for in the app, rather than a scheduled one.
 */
/**
 * The error with its causes, as fetch throws a bare "fetch failed" with the
 * actual reason, such as a timeout or a DNS failure, in its cause
 */
const errorMessage = (e: unknown): string =>
  e instanceof Error && e.cause !== undefined
    ? `${String(e)} (cause: ${errorMessage(e.cause)})`
    : String(e);

export async function* wrapSources<S extends DataSource, T>(
  user: IUser,
  source: S,
  fn: (
    dataSource: UserDataSource & { source: S },
    setUpdated: SetUpdatedFn,
  ) => AsyncGenerator<T>,
  searchParams?: URLSearchParams,
) {
  const userDataSourceId = searchParams?.get("userDataSourceId");
  const forced = searchParams?.get("force") === "true";

  // Randomize the order of data sources to improve scraping coverage for users with many data sources
  // TODO: Let a source be prioritized, for example if it hasn't been scraped in a while, maybe by URL
  const dataSources = shuffle(
    (user.dataSources ?? [])
      .filter(
        (ds): ds is UserDataSource & { source: S } => ds.source === source,
      )
      .filter((ds) => !userDataSourceId || ds.id === userDataSourceId)
      .filter((dataSource) => dataSource.paused !== true),
  );

  if (userDataSourceId && dataSources.length === 0) {
    throw new Error(
      `No data source found for userDataSourceId ${userDataSourceId} on user ${user.id} with source ${source}`,
    );
  }

  for (const dataSource of dataSources) {
    const scrapeId = new ObjectId().toString();

    const filter = { _id: new ObjectId(user.id) };
    const updateOptions = { arrayFilters: [{ "source.id": dataSource.id }] };

    const attemptedAt = new Date();
    let updatedDatabase: boolean | null = null;
    const handleResult = (result: UpdateResult) => {
      updatedDatabase ||= Boolean(result.modifiedCount);
      updatedDatabase ||= Boolean(result.deletedCount);
      updatedDatabase ||= Boolean(result.insertedCount);
      updatedDatabase ||= Boolean(result.upsertedCount);
    };
    await Users.updateOne(
      filter,
      { $set: { "dataSources.$[source].lastAttemptedAt": attemptedAt } },
      updateOptions,
    );
    await Scrapes.insertOne({
      scrapeId,
      attemptedAt,
      settledAt: null,
      materializedAt: null,
      source: dataSource.source,
      userId: user.id,
      userDataSourceId: dataSource.id,
      forced,
      success: null,
      updatedDatabase,
      error: null,
      runtime: null,
    });
    try {
      for await (const payload of fn(dataSource, (updated): void => {
        if (typeof updated !== "boolean") {
          handleResult(updated);
        } else {
          updatedDatabase ||= updated;
        }
      })) {
        if (payload && typeof payload === "object" && payload !== null) {
          if (
            // Trust that payload is a MongoDB BulkWriteResult or similar if it has any of these properties
            ("insertedCount" in payload &&
              typeof payload.insertedCount === "number" &&
              payload.insertedCount >= 0) ||
            ("modifiedCount" in payload &&
              typeof payload.modifiedCount === "number" &&
              payload.modifiedCount >= 0) ||
            ("upsertedCount" in payload &&
              typeof payload.upsertedCount === "number" &&
              payload.upsertedCount >= 0) ||
            ("deletedCount" in payload &&
              typeof payload.deletedCount === "number" &&
              payload.deletedCount >= 0)
          ) {
            handleResult(payload as UpdateResult);
          }
        }

        yield payload;
      }

      const successfulAt = new Date();
      await Users.updateOne(
        filter,
        {
          $set: {
            "dataSources.$[source].lastSuccessfulAt": successfulAt,
            "dataSources.$[source].lastSuccessfulRuntime":
              successfulAt.valueOf() - attemptedAt.valueOf(),
            "dataSources.$[source].lastResult": "success",
          },
        },
        updateOptions,
      );
      await Scrapes.updateOne(
        { scrapeId },
        {
          $set: {
            settledAt: successfulAt,
            success: true,
            updatedDatabase,
            runtime: successfulAt.valueOf() - attemptedAt.valueOf(),
          },
        },
      );
    } catch (e) {
      const failedAt = new Date();
      await Users.updateOne(
        filter,
        {
          $set: {
            "dataSources.$[source].lastFailedAt": failedAt,
            "dataSources.$[source].lastFailedRuntime":
              failedAt.valueOf() - attemptedAt.valueOf(),
            "dataSources.$[source].lastError": errorMessage(e),
            "dataSources.$[source].lastResult": "failure",
          },
        },
        updateOptions,
      );
      await Scrapes.updateOne(
        { scrapeId },
        {
          $set: {
            settledAt: failedAt,
            success: false,
            updatedDatabase,
            error: errorMessage(e),
            runtime: failedAt.valueOf() - attemptedAt.valueOf(),
          },
        },
      );
      throw e;
    } finally {
      if (updatedDatabase !== false) {
        const materializer =
          sourceToMaterializer[
            dataSource.source as keyof typeof sourceToMaterializer
          ];
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore - some runtimes think this is too complex
        if (materializer) {
          // eslint-disable-next-line @typescript-eslint/ban-ts-comment
          // @ts-ignore - some runtimes think this is too complex
          yield* materializer?.(user, dataSource, scrapeId);

          const materializedAt = new Date();
          await Promise.all([
            Users.updateOne(
              { _id: new ObjectId(user.id) },
              {
                $set: {
                  "dataSources.$[source].lastMaterializedAt": materializedAt,
                },
              },
              { arrayFilters: [{ "source.id": dataSource.id }] },
            ),
            Scrapes.updateOne({ scrapeId }, { $set: { materializedAt } }),
            updateLocationCounts(user.id),
            updateExerciseCounts(user.id),
          ]);
        }

        await notifyUserDataChanged(user.id, dataSource.source);
      }
    }
  }
}
