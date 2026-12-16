import { ObjectId } from "mongodb";
import type { NextRequest } from "next/server";
import { authUser, ensureGoogleAuth } from "../../../auth";
import { Users } from "../../../models/user.server";
import {
  GoogleCalendarError,
  GoogleCalendarEvents,
  listGoogleCalendarEvents,
  toStoredEvent,
} from "../../../sources/googleCalendar.server";
import { DataSource } from "../../../sources/utils";
import { wrapSources } from "../../../sources/utils.server";
import { jsonStreamResponse } from "../scraper-utils";

export const maxDuration = 60;

/** Raise it when toStoredEvent changes, for every event to be stored again */
const SYNC_VERSION = 2;

export const GET = (request: NextRequest) =>
  jsonStreamResponse(async function* () {
    const user = await authUser();
    if (!user) return new Response("Unauthorized", { status: 401 });

    const searchParams = new URLSearchParams(request.nextUrl.searchParams);
    const isForced = searchParams.get("force") === "true";
    // Finding nothing new takes a moment, so a scheduled sync is of all the
    // calendars, rather than each waiting for a turn among the data sources
    if (!isForced) searchParams.delete("userDataSourceId");

    yield* wrapSources(
      user,
      DataSource.GoogleCalendar,
      async function* ({ config: { calendarId, sync }, id }, setUpdated) {
        setUpdated(false);

        if (!calendarId) throw new Error("No calendar chosen");

        await GoogleCalendarEvents.createIndexes([
          { key: { _io_userDataSourceId: 1, id: 1 }, unique: true },
          // For getUserGoogleCalendarEventsBetween
          { key: { _io_userId: 1, _io_start: 1 } },
          { key: { _io_userId: 1, _io_end: 1 } },
          { key: { _io_userId: 1, recurrence: 1 } },
          { key: { _io_userId: 1, recurringEventId: 1 } },
          { key: { _io_userId: 1, id: 1 } },
        ]);

        const { token } = await (
          await ensureGoogleAuth(user.id)
        ).getAccessToken();
        if (!token) throw new Error("Google didn't give an access token");

        const isFullSync =
          isForced ||
          sync?.calendarId !== calendarId ||
          sync.version !== SYNC_VERSION;
        const changes = isFullSync
          ? null
          : await listGoogleCalendarEvents(token, calendarId, sync.token).catch(
              (error: unknown) => {
                // It's too old, so start over
                if (
                  error instanceof GoogleCalendarError &&
                  error.status === 410
                )
                  return null;
                throw error;
              },
            );
        const { events, timeZone, syncToken } =
          changes ?? (await listGoogleCalendarEvents(token, calendarId));
        yield `Fetched ${events.length} ${changes ? "changes" : "events"}`;

        if (!changes) {
          yield await GoogleCalendarEvents.deleteMany({
            _io_userDataSourceId: id,
            id: { $nin: events.map((event) => event.id) },
          });
        }
        if (events.length) {
          yield await GoogleCalendarEvents.bulkWrite(
            events.map((event) =>
              // A cancelled occurrence is kept, as its event still says it is
              event.status === "cancelled" && !event.recurringEventId
                ? {
                    deleteMany: {
                      filter: {
                        _io_userDataSourceId: id,
                        $or: [{ id: event.id }, { recurringEventId: event.id }],
                      },
                    },
                  }
                : {
                    replaceOne: {
                      filter: { _io_userDataSourceId: id, id: event.id },
                      replacement: toStoredEvent(event, {
                        _io_userId: user.id,
                        _io_userDataSourceId: id,
                        _io_timeZone: timeZone,
                      }),
                      upsert: true,
                    },
                  },
            ),
          );
        }

        if (syncToken) {
          await Users.updateOne(
            { _id: new ObjectId(user.id) },
            {
              $set: {
                "dataSources.$[source].config.sync": {
                  calendarId,
                  token: syncToken,
                  version: SYNC_VERSION,
                },
              },
            },
            { arrayFilters: [{ "source.id": id }] },
          );
        }
      },
      searchParams,
    );
  });
