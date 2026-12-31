import { ObjectId } from "mongodb";
import { ensureGoogleAuth } from "../auth";
import type { IUser } from "../models/user";
import { Users } from "../models/user.server";
import { DataSource } from "./dataSource";
import {
  GoogleCalendarError,
  GoogleCalendarEvents,
  listGoogleCalendarEvents,
  storeGoogleCalendarEvents,
} from "./googleCalendar.server";
import { wrapSources } from "./utils.server";

/** Raise it when toStoredEvent changes, for every event to be stored again */
const SYNC_VERSION = 3;

/**
 * Gets what changed in the user's Google calendars since the last time, or
 * everything, when it's forced by the scrape request
 */
export function syncGoogleCalendars(
  user: IUser,
  requestParams?: URLSearchParams,
) {
  const searchParams = new URLSearchParams(requestParams);
  const isForced = searchParams.get("force") === "true";
  // Finding nothing new takes a moment, so a scheduled sync is of all the
  // calendars, rather than each waiting for a turn among the data sources
  if (!isForced) searchParams.delete("userDataSourceId");

  return wrapSources(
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
        { key: { _io_userId: 1, _io_originalStart: 1 } },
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
              if (error instanceof GoogleCalendarError && error.status === 410)
                return null;
              throw error;
            },
          );
      const { events, timeZone, isWritable, syncToken } =
        changes ?? (await listGoogleCalendarEvents(token, calendarId));
      yield `Fetched ${events.length} ${changes ? "changes" : "events"}`;

      if (!changes) {
        yield await GoogleCalendarEvents.deleteMany({
          _io_userDataSourceId: id,
          id: { $nin: events.map((event) => event.id) },
        });
      }
      if (events.length) {
        yield await storeGoogleCalendarEvents(events, {
          _io_userId: user.id,
          _io_userDataSourceId: id,
          _io_timeZone: timeZone,
          _io_isWritable: isWritable,
        });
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
                isWritable,
              },
            },
          },
          { arrayFilters: [{ "source.id": id }] },
        );
      }
    },
    searchParams,
  );
}
