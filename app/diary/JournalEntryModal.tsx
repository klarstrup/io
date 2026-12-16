"use client";
import { gql } from "@apollo/client";
import { useQuery } from "@apollo/client/react";
import {
  faExternalLink,
  type IconDefinition,
} from "@fortawesome/free-solid-svg-icons";
import {
  differenceInMinutes,
  intervalToDuration,
  roundToNearestMinutes,
} from "date-fns";
import { Fragment, use, useRef, useState } from "react";
import { FontAwesomeIcon } from "../../components/FontAwesomeIcon";
import SourceWidget from "../../components/SourceWidget";
import { JournalEntryDocument } from "../../graphql.generated/graphql";
import { useCurrentTime } from "../../hooks";
import { formatShortDuration } from "../../models/workout";
import { DataSource } from "../../sources/dataSource";
import { DEFAULT_TIMEZONE } from "../../utils";
import { getEventIcon } from "./DiaryAgendaDayEvent";
import { getTripIcon } from "./DiaryAgendaDayTrip";
import { getStationName } from "./diaryUtils";
import {
  AllowCalendarEditing,
  EventForm,
  getEventTimeZone,
  type PopupEvent,
} from "./EventForm";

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
      canEditCalendars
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
          # All that the diary has of them, which shares the trip in the cache
          legs {
            start
            end
            from
            to
            fromLatitude
            fromLongitude
            toLatitude
            toLongitude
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
          seriesId
          guests {
            name
            response
            isSelf
          }
          isOrganizer
          version
        }
      }
    }
  }
`;

const formatTime = (date: Date, timeZone: string) =>
  date.toLocaleTimeString("en-DK", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });

/**
 * What every entry's popup has: its icon and title, when it was, what else
 * there is to it, and where it came from, to refresh from there
 */
function EntryPopup({
  icon,
  title,
  start,
  end,
  isAllDay,
  timeZone,
  timeNote,
  children,
  sources,
}: {
  icon: IconDefinition;
  title: React.ReactNode;
  start: Date;
  end: Date;
  isAllDay?: boolean;
  timeZone: string;
  timeNote?: React.ReactNode;
  children?: React.ReactNode;
  sources: React.ReactNode;
}) {
  const formatDay = (date: Date) =>
    date.toLocaleDateString("en-DK", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone,
    });
  // Events are stored a millisecond before they end
  const roundedEnd = isAllDay
    ? end
    : roundToNearestMinutes(end, { roundingMethod: "ceil" });
  const isOneDay = formatDay(start) === formatDay(roundedEnd);

  return (
    <div className="flex max-w-xl flex-col gap-2">
      <h2 className="flex items-baseline gap-2 text-xl font-semibold">
        <FontAwesomeIcon icon={icon} className="text-base" />
        {title}
      </h2>
      <div className="text-sm text-stone-600 tabular-nums">
        {isAllDay
          ? `${isOneDay ? formatDay(start) : `${formatDay(start)} – ${formatDay(roundedEnd)}`} · all day`
          : isOneDay
            ? `${formatDay(start)} · ${formatTime(start, timeZone)}–${formatTime(roundedEnd, timeZone)} · ${formatShortDuration(intervalToDuration({ start, end: roundedEnd }))}`
            : `${formatDay(start)} ${formatTime(start, timeZone)} – ${formatDay(roundedEnd)} ${formatTime(roundedEnd, timeZone)}`}
        {timeNote}
      </div>
      {children}
      <div
        className="mt-2 grid max-w-full gap-2 border-t border-black/10 pt-3"
        style={{
          gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
        }}
      >
        {sources}
      </div>
    </div>
  );
}

const guestResponses: Record<string, string> = {
  accepted: "✅",
  tentative: "🤷",
  declined: "❌",
};

/** An event, to see and to change */
function EventPopup({
  event,
  timeZone,
  canEditCalendars,
}: {
  event: PopupEvent;
  timeZone: string | null | undefined;
  canEditCalendars: boolean;
}) {
  const now = useCurrentTime();
  const ref = useRef<HTMLDivElement>(null);
  const [isEditing, setIsEditing] = useState(false);
  const close = () => ref.current?.closest("dialog")?.close();

  if (isEditing && event.version) {
    return (
      <div ref={ref} className="w-full max-w-xl">
        <EventForm
          event={event}
          timeZone={timeZone}
          onDone={(result) => {
            if (result === "changed") close();
            setIsEditing(false);
          }}
        />
      </div>
    );
  }

  const isAllDay = event.datetype === "date";
  return (
    <div ref={ref}>
      <EntryPopup
        icon={getEventIcon(event, event.end < now)}
        title={
          <>
            {event.summary}
            {event.version && canEditCalendars ? (
              <button
                type="button"
                title="Edit"
                aria-label="Edit"
                onClick={() => setIsEditing(true)}
                className="cursor-pointer text-base"
              >
                ✏️
              </button>
            ) : null}
          </>
        }
        start={event.start}
        end={event.end}
        isAllDay={isAllDay}
        timeZone={getEventTimeZone(event, timeZone)}
        timeNote={
          event.transparency === "TRANSPARENT" ? (
            <span className="text-stone-400"> · free</span>
          ) : null
        }
        sources={
          <SourceWidget
            dataSource={DataSource.ICal}
            // Every calendar, for an event from before it was stored
            userDataSourceIds={event.dataSourceIds}
          />
        }
      >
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
        {event.guests?.some(({ isSelf }) => !isSelf) ? (
          <ul className="flex flex-wrap gap-x-3 text-sm">
            {event.guests.map(({ name, response, isSelf }) => (
              <li key={name} className={isSelf ? "text-stone-400" : undefined}>
                {guestResponses[response] ?? "❔"} {name}
              </li>
            ))}
          </ul>
        ) : null}
        {event.description?.trim() ? (
          <EventDescription description={event.description.trim()} />
        ) : null}
        {event.version && !canEditCalendars ? <AllowCalendarEditing /> : null}
      </EntryPopup>
    </div>
  );
}

export default function JournalEntryModal({
  params,
}: {
  params: Promise<{ entryId: string[] }>;
}) {
  const [entityType, entityId] = decodeURIComponent(
    use(params).entryId.join("/"),
  ).split(":");

  const { data, loading } = useQuery(JournalEntryDocument, {
    variables: { type: entityType!, id: entityId! },
    // An event can have been changed since it was last opened
    fetchPolicy: "cache-and-network",
  });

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

  if (entityType === "Trip" || entityType === "Event") {
    const entry = data?.user?.journalEntry;
    const timeZone = data?.user?.timeZone || DEFAULT_TIMEZONE;

    if (entry?.__typename === "Trip") {
      return (
        <EntryPopup
          icon={getTripIcon(entry.legs)}
          title={
            entry.legs.length
              ? `${getStationName(entry.legs[0]!.from)} → ${getStationName(entry.legs.at(-1)!.to)}`
              : "Trip"
          }
          start={entry.start}
          end={entry.end}
          timeZone={timeZone}
          sources={<SourceWidget dataSource={DataSource.DSB} />}
        >
          <ol className="flex flex-col gap-1 text-sm">
            {entry.legs.map((leg, index) => {
              const previousLeg = entry.legs[index - 1];
              return (
                // eslint-disable-next-line @eslint-react/no-array-index-key
                <Fragment key={index}>
                  {previousLeg ? (
                    <li className="pl-10 text-xs text-stone-400">
                      change {differenceInMinutes(leg.start, previousLeg.end)}m
                    </li>
                  ) : null}
                  <li className="flex items-center gap-2">
                    <span
                      className="w-8 shrink-0 rounded-sm px-0.5 text-center text-xs font-bold text-gray-500"
                      style={{
                        color: leg.badgeTextColor,
                        backgroundColor: leg.badgeColor,
                      }}
                    >
                      {leg.badgeText}
                    </span>
                    <span className="tabular-nums">
                      {formatTime(leg.start, timeZone)}
                    </span>
                    {getStationName(leg.from)} →
                    <span className="tabular-nums">
                      {formatTime(leg.end, timeZone)}
                    </span>
                    {getStationName(leg.to)}
                  </li>
                </Fragment>
              );
            })}
          </ol>
        </EntryPopup>
      );
    }

    if (entry?.__typename === "Event") {
      return (
        <EventPopup
          event={entry}
          timeZone={data?.user?.timeZone}
          canEditCalendars={Boolean(data?.user?.canEditCalendars)}
        />
      );
    }

    return loading ? (
      <div>Loading...</div>
    ) : (
      <div>This isn&apos;t in your diary anymore</div>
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
