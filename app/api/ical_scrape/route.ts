import { createHash } from "crypto";
import { isDate, max, subMilliseconds } from "date-fns";
import type { NextRequest } from "next/server";
import { authUser } from "../../../auth";
import type { IcalIoMeta } from "../../../lib";
import { extractIcalCalendarAndEvents } from "../../../sources/ical";
import { IcalEvents } from "../../../sources/ical.server";
import { DataSource } from "../../../sources/utils";
import { wrapSources } from "../../../sources/utils.server";
import {
  ICAL_PARSER_VERSION,
  parseICS,
  type VEvent,
} from "../../../vendor/ical";
import { fetchText, jsonStreamResponse } from "../scraper-utils";

export const maxDuration = 60;

/** What an event only has in the feed when it's set */
const optionalFields = [
  "summary",
  "description",
  "location",
  "url",
  "geo",
  "transparency",
  "class",
  "status",
  "categories",
  "organizer",
  "attendee",
  "alarms",
  "rrule",
  "recurrenceid",
] satisfies (keyof VEvent)[];

export const GET = (request: NextRequest) =>
  jsonStreamResponse(async function* () {
    const user = await authUser();
    if (!user) return new Response("Unauthorized", { status: 401 });

    const isForced = request.nextUrl.searchParams.get("force") === "true";
    yield* wrapSources(
      user,
      DataSource.ICal,
      async function* ({ config: { url }, id }, setUpdated) {
        setUpdated(false);

        if (!url) throw new Error("No URL provided for iCal data source");

        await IcalEvents.createIndexes([
          { key: { _io_userId: 1, _io_icalUrlHash: 1, uid: 1 }, unique: true },
          { key: { _io_userId: 1, _io_icalUrlHash: 1, lastmodified: -1 } },
          // For getUserIcalEventsBetween's recurrences conditions
          { key: { _io_userId: 1, type: 1, "recurrences.start": 1 } },
          { key: { _io_userId: 1, type: 1, "recurrences.end": 1 } },
        ]);
        const icalUrlHash = createHash("sha256")
          .update(url + user.id)
          .digest("hex");
        const ioIcalMeta: IcalIoMeta = {
          _io_userId: user.id,
          _io_icalUrlHash: icalUrlHash,
          _io_source: DataSource.ICal,
        };
        const now0 = new Date();

        const [ics, existingEventIds, mostRecentlyModifiedEvent] =
          await Promise.all([
            fetchText(url),
            IcalEvents.find(ioIcalMeta, { projection: { uid: 1 } }).toArray(),
            IcalEvents.findOne(ioIcalMeta, {
              sort: { lastmodified: -1 },
              projection: { lastmodified: 1, _io_icalParserVersion: 1 },
            }),
          ]);
        const icalData = parseICS(ics);

        const _io_scrapedAt = new Date();
        const { calendar, events } = extractIcalCalendarAndEvents(icalData);
        yield `Fetched ${events.length} events for icalUrlHash: ${icalUrlHash} in ${((new Date().getTime() - now0.getTime()) / 1000).toFixed(2)} seconds`;

        // This accounts for a situation where we ingest an empty or otherwise malformed iCal feed
        if (existingEventIds.length * 0.25 > events.length) {
          yield `Existing events count(${existingEventIds.length}) is much greater than new events count(${events.length}) for icalUrlHash: ${icalUrlHash}, skipping`;
          return;
        }

        //
        const scrapedUids = new Set(events.map((event) => event.uid));
        const existingUids = new Set(existingEventIds.map(({ uid }) => uid));
        const eventsToDelete = existingEventIds.filter(
          (existingEvent) => !scrapedUids.has(existingEvent.uid),
        );

        yield await IcalEvents.deleteMany({
          ...ioIcalMeta,
          uid: { $in: eventsToDelete.map((event) => event.uid) },
        });

        yield `Most recently modified event for icalUrlHash: ${icalUrlHash} is ${String(mostRecentlyModifiedEvent?.lastmodified) || "none"}`;

        // Events stored by an older parser may have been parsed differently
        const isParsedByOlderParser =
          mostRecentlyModifiedEvent &&
          (mostRecentlyModifiedEvent._io_icalParserVersion ?? 1) <
            ICAL_PARSER_VERSION;

        const eventsUpdatedSinceMostRecentlyModifiedEvent =
          isForced || isParsedByOlderParser
            ? events
            : events.filter(
                (event) =>
                  // Microsoft Exchange never sets the lastmodified property, so this optimization will not work for those feeds. We will always try to upsert all events for those feeds.
                  !mostRecentlyModifiedEvent?.lastmodified ||
                  !event.lastmodified ||
                  // Facebook's lastmodified is when the event was last edited, which can be long before it was added to the feed
                  !existingUids.has(event.uid) ||
                  event.lastmodified > mostRecentlyModifiedEvent.lastmodified,
              );

        if (eventsUpdatedSinceMostRecentlyModifiedEvent.length) {
          yield `Upserting ${eventsUpdatedSinceMostRecentlyModifiedEvent.length} events(of ${events.length} scraped) updated since most recently modified event for icalUrlHash: ${icalUrlHash}`;

          yield await IcalEvents.bulkWrite(
            eventsUpdatedSinceMostRecentlyModifiedEvent.map(
              ({ dtstamp, ...event }) =>
                ({
                  updateOne: {
                    filter: { ...ioIcalMeta, uid: event.uid },
                    update: {
                      $set: {
                        ...event,
                        // iCal DTEND is exclusive, so we subtract 1ms to make it inclusive
                        end: isDate(event.end)
                          ? max([subMilliseconds(event.end, 1), event.start])
                          : event.end,
                        recurrences:
                          event.recurrences &&
                          Object.values(event.recurrences).map(
                            // Copies of the event, with its DTSTAMP too
                            ({ dtstamp: _dtstamp, ...recurrence }) => ({
                              ...recurrence,
                              end: isDate(recurrence.end)
                                ? max([
                                    subMilliseconds(recurrence.end, 1),
                                    recurrence.start,
                                  ])
                                : recurrence.end,
                            }),
                          ),
                        exdate: event.exdate && Object.values(event.exdate),
                        calendar,
                        _io_userDataSourceId: id,
                        ...ioIcalMeta,
                        _io_icalParserVersion: ICAL_PARSER_VERSION,
                      },
                      // Or a repeat or place that was removed would stay
                      $unset: Object.fromEntries(
                        optionalFields
                          .filter((field) => event[field] === undefined)
                          .map((field) => [field, ""]),
                      ),
                      // Only on insert, so rewriting an unchanged event doesn't
                      // count as modifying it, and the scrape as updating.
                      // Outlook feeds set every event's DTSTAMP to when the
                      // feed was made, so it's new on every scrape
                      $setOnInsert: { _io_scrapedAt, dtstamp },
                    },
                    upsert: true,
                  },
                }) as const,
            ),
          );
        } else {
          yield `No events updated since most recently modified event for icalUrlHash: ${icalUrlHash}, skipping insert`;
        }

        yield {
          icalUrlHash,
          fetchedEventsCount: events.length,
          existingEventsCount: existingEventIds.length,
          duration: ((new Date().getTime() - now0.getTime()) / 1000).toFixed(2),
        };
      },
      request.nextUrl.searchParams,
    );
  });
