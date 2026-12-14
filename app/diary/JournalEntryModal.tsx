"use client";
import { gql } from "@apollo/client";
import { useQuery } from "@apollo/client/react";
import { faExternalLink } from "@fortawesome/free-solid-svg-icons";
import { intervalToDuration, roundToNearestMinutes } from "date-fns";
import { FontAwesomeIcon } from "../../components/FontAwesomeIcon";
import SourceWidget from "../../components/SourceWidget";
import { JournalEntryDocument } from "../../graphql.generated/graphql";
import { useCurrentTime } from "../../hooks";
import { formatShortDuration } from "../../models/workout";
import { DataSource } from "../../sources/dataSource";
import { DEFAULT_TIMEZONE, isUTCMidnight } from "../../utils";
import { getEventIcon } from "./DiaryAgendaDayEvent";

const linkClassName = "text-[#edab00] hover:text-[#edab00]/80";

/**
 * An event's description, as calendars send it: plain text or HTML, with its
 * links, written out or as anchors, to follow. Only text is ever rendered.
 */
function EventDescription({ description }: { description: string }) {
  const parts: (string | { href: string; text: string })[] = [];
  const decodeEntities = (html: string) =>
    html
      .replace(/&nbsp;/gi, " ")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#x([\da-f]+);/gi, (_, hex: string) =>
        String.fromCodePoint(parseInt(hex, 16)),
      )
      .replace(/&#(\d+);/g, (_, decimal: string) =>
        String.fromCodePoint(Number(decimal)),
      )
      .replace(/&amp;/gi, "&");
  const htmlToText = (html: string) =>
    decodeEntities(
      html
        .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/(p|div|li|h\d|tr)>/gi, "\n")
        .replace(/<li\b[^>]*>/gi, "• ")
        // Not <https://…>, which Outlook puts after a link's text
        .replace(/<\/?[a-z][a-z\d]*\b[^>]*>/gi, ""),
    );
  const isSafeHref = (href: string) => /^(https?|mailto|tel):/i.test(href);
  const addText = (text: string) => {
    let last = 0;
    for (const match of text.matchAll(
      /<?((?:https?:\/\/|mailto:)[^\s<>"]*[^\s<>"'.,;:!?)\]])>?/gi,
    )) {
      // Apart from the text it's in brackets after
      parts.push(
        text.slice(last, match.index) + (match[0].startsWith("<") ? " " : ""),
      );
      parts.push({ href: match[1]!, text: match[1]! });
      last = match.index + match[0].length;
    }
    parts.push(text.slice(last));
  };

  if (
    /<\/?(a|br|p|div|span|b|i|u|strong|em|ul|ol|li|html|body)\b[^>]*>/i.test(
      description,
    )
  ) {
    let last = 0;
    for (const match of description.matchAll(
      /<a\b[^>]*?\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi,
    )) {
      addText(htmlToText(description.slice(last, match.index)));
      const href = decodeEntities(match[2]!);
      const text = htmlToText(match[3]!).trim() || href;
      if (isSafeHref(href)) parts.push({ href, text });
      else addText(text);
      last = match.index + match[0].length;
    }
    addText(htmlToText(description.slice(last)));
  } else {
    addText(description);
  }

  return (
    <div className="text-sm [overflow-wrap:anywhere] whitespace-pre-line">
      {parts.map((part, i) =>
        typeof part === "string" ? (
          // Teams and the like pad invites with blank lines
          part.replace(/\n{3,}/g, "\n\n")
        ) : (
          <a
            // The same link can be in it twice, and the parts never move
            // eslint-disable-next-line @eslint-react/no-array-index-key
            key={i}
            href={part.href}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClassName}
          >
            {part.text}
          </a>
        ),
      )}
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-unused-expressions
gql`
  query JournalEntry($type: String!, $id: ID!) {
    user {
      id
      timeZone
      journalEntry(type: $type, id: $id) {
        __typename
        ... on Todo {
          id
          created
          summary
          due
          completed
        }
        ... on Sleep {
          id
          deviceId
          startedAt
          endedAt
          totalSleepTime
        }
        ... on Trip {
          id
          start
          end
          legs {
            start
            end
            from
            to
            mode
            badgeColor
            badgeTextColor
            badgeText
          }
        }
        ... on Event {
          id
          created
          summary
          start
          end
          due
          datetype
          location
          url
          transparency
          description
          dataSourceIds
        }
      }
    }
  }
`;

export default function JournalEntryModal({ entryId }: { entryId: string }) {
  const [entityType, entityId] = entryId.split(":");

  const { data, loading } = useQuery(JournalEntryDocument, {
    variables: { type: entityType!, id: entityId! },
  });
  const now = useCurrentTime();

  if (entityType === "Todo") {
    return (
      <div>
        <h1>Todo Entry</h1>
        <p>Entity ID: {entityId}</p>
      </div>
    );
  }

  if (entityType === "Sleep") {
    return (
      <div>
        <h1>Sleep Entry</h1>
        <p className="break-all">Entity ID: {entityId}</p>
        <SourceWidget dataSource={DataSource.Withings} />
      </div>
    );
  }

  if (entityType === "Trip") {
    return (
      <div>
        <h1>Trip Entry</h1>
        <p className="break-all">Entity ID: {entityId}</p>
        <SourceWidget dataSource={DataSource.DSB} />
      </div>
    );
  }

  if (entityType === "Event") {
    const event =
      data?.user?.journalEntry?.__typename === "Event"
        ? data.user.journalEntry
        : null;
    if (!event) {
      return loading ? (
        <div>Loading...</div>
      ) : (
        <div>This event isn&apos;t in your calendars anymore</div>
      );
    }

    const isAllDay = event.datetype === "date";
    // All-day events are at midnight, in UTC in some calendars
    const timeZone =
      isAllDay && isUTCMidnight(event.start)
        ? "UTC"
        : data?.user?.timeZone || DEFAULT_TIMEZONE;
    const formatDay = (date: Date) =>
      date.toLocaleDateString("en-DK", {
        weekday: "short",
        day: "numeric",
        month: "short",
        timeZone,
      });
    const formatTime = (date: Date) =>
      date.toLocaleTimeString("en-DK", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone,
      });
    // Stored a millisecond before it ends
    const end = isAllDay
      ? event.end
      : roundToNearestMinutes(event.end, { roundingMethod: "ceil" });
    const isOneDay = formatDay(event.start) === formatDay(end);

    return (
      <div className="flex max-w-xl flex-col gap-2">
        <h2 className="flex items-baseline gap-2 text-xl font-semibold">
          <FontAwesomeIcon
            icon={getEventIcon(event, event.end < now)}
            className="text-base"
          />
          {event.summary}
        </h2>
        <div className="text-sm text-stone-600 tabular-nums">
          {isAllDay
            ? `${isOneDay ? formatDay(event.start) : `${formatDay(event.start)} – ${formatDay(end)}`} · all day`
            : isOneDay
              ? `${formatDay(event.start)} · ${formatTime(event.start)}–${formatTime(end)} · ${formatShortDuration(intervalToDuration({ start: event.start, end }))}`
              : `${formatDay(event.start)} ${formatTime(event.start)} – ${formatDay(end)} ${formatTime(end)}`}
          {event.transparency === "TRANSPARENT" ? (
            <span className="text-stone-400"> · free</span>
          ) : null}
        </div>
        {event.location ? (
          <div className="text-sm">📍 {event.location}</div>
        ) : null}
        {/* Unless it's the description's own, linked to there */}
        {event.url && !event.description?.includes(event.url) ? (
          <a
            href={event.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`text-sm ${linkClassName}`}
          >
            <FontAwesomeIcon icon={faExternalLink} /> Open link
          </a>
        ) : null}
        {event.description?.trim() ? (
          <EventDescription description={event.description.trim()} />
        ) : null}
        <div
          className="mt-2 grid max-w-full gap-2 border-t border-black/10 pt-3"
          style={{
            gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
          }}
        >
          <SourceWidget
            dataSource={DataSource.ICal}
            // Every calendar, for an event from before it was stored
            userDataSourceIds={event.dataSourceIds}
          />
        </div>
      </div>
    );
  }

  if (entityType === "Achievement") {
    return (
      <div>
        <h1>Achievement Entry</h1>
        <p className="break-all">Entity ID: {entityId}</p>
        <SourceWidget dataSource={DataSource.Steam} />
      </div>
    );
  }

  return "Unknown Entry Type";
}
