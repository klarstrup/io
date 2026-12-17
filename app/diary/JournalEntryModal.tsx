"use client";
import { gql } from "@apollo/client";
import { useApolloClient, useMutation, useQuery } from "@apollo/client/react";
import {
  faBed,
  faExternalLink,
  faTrophy,
  type IconDefinition,
} from "@fortawesome/free-solid-svg-icons";
import {
  addHours,
  differenceInMinutes,
  intervalToDuration,
  roundToNearestMinutes,
} from "date-fns";
import Image from "next/image";
import { Fragment, use, useRef, useState } from "react";
import { CouldntLoad } from "../../components/CouldntLoad";
import { FontAwesomeIcon } from "../../components/FontAwesomeIcon";
import SourceWidget from "../../components/SourceWidget";
import {
  JournalEntryDocument,
  RespondToEventDocument,
} from "../../graphql.generated/graphql";
import { useCurrentTime } from "../../hooks";
import { formatShortDuration } from "../../models/workout";
import { DataSource } from "../../sources/dataSource";
import { DEFAULT_TIMEZONE } from "../../utils";
import { getEventIcon } from "./DiaryAgendaDayEvent";
import { getTripIcon } from "./DiaryAgendaDayTrip";
import { getStationName, REFRESH_DIARY_EVENT } from "./diaryUtils";
import { EventDescription, linkClassName } from "./EventDescription";
import {
  AllowCalendarEditing,
  EventForm,
  getEventTimeZone,
  type PopupEvent,
  removeEventFromCache,
  useEventError,
} from "./EventForm";
import { useRepeatingEventDialog } from "./RepeatingEventDialog";

// eslint-disable-next-line @typescript-eslint/no-unused-expressions
gql`
  mutation RespondToEvent($input: RespondToEventInput!) {
    respondToEvent(input: $input) {
      event {
        id
        created
        summary
        start
        end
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
        response
      }
    }
  }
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
        ... on Achievement {
          id
          name
          gameName
          description
          icon
          gameIcon
          unlockedAt
          globalPercentage
          url
        }
        ... on Trip {
          id
          start
          end
          # As the diary has them, which shares the trip in the cache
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
          response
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
  /** Unless it was just at one time */
  end?: Date;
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
  const roundedEnd = !end
    ? start
    : isAllDay
      ? end
      : roundToNearestMinutes(end, { roundingMethod: "ceil" });
  const isOneDay = formatDay(start) === formatDay(roundedEnd);

  return (
    <div className="flex flex-col gap-2">
      <h2 className="flex items-baseline gap-2 text-xl font-semibold">
        <FontAwesomeIcon icon={icon} className="text-base" />
        {title}
      </h2>
      <div className="text-sm text-stone-600 tabular-nums">
        {isAllDay
          ? `${isOneDay ? formatDay(start) : `${formatDay(start)} – ${formatDay(roundedEnd)}`} · all day`
          : !end
            ? `${formatDay(start)} · ${formatTime(start, timeZone)}`
            : isOneDay
              ? `${formatDay(start)} · ${formatTime(start, timeZone)}–${formatTime(roundedEnd, timeZone)} · ${formatShortDuration(intervalToDuration({ start, end: roundedEnd }))}`
              : [start, roundedEnd].map((date, index) => (
                  // To break between them, rather than within either
                  <Fragment key={+date}>
                    {index ? " – " : null}
                    <span className="whitespace-nowrap">
                      {formatDay(date)} {formatTime(date, timeZone)}
                    </span>
                  </Fragment>
                ))}
        {timeNote}
      </div>
      {children}
      <div
        className="mt-2 grid max-w-full gap-2 border-t border-black/10 pt-3"
        style={{
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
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

const answers = [
  ["accepted", "Yes"],
  ["tentative", "Maybe"],
  ["declined", "No"],
] as const;

/** Answers the invitation that an event is */
function EventResponse({
  event,
  onDeclined,
}: {
  event: PopupEvent;
  onDeclined: () => void;
}) {
  const client = useApolloClient();
  const [respondToEvent, { loading }] = useMutation(RespondToEventDocument);
  const { clearError, showError, errorElement } = useEventError();
  const { askScope, scopeDialog } = useRepeatingEventDialog({
    canSplit: false,
  });

  const respond = async (response: string) => {
    const scope = event.seriesId
      ? await askScope(
          "There are several events in this series. Which is your answer for?",
        )
      : "ONE";
    if (!scope) return;
    clearError();
    const isSeries = scope === "ALL";
    try {
      await respondToEvent({
        variables: { input: { id: event.id, response, isSeries } },
      });
      window.dispatchEvent(
        new CustomEvent(REFRESH_DIARY_EVENT, {
          detail: isSeries ? "all" : undefined,
        }),
      );
      if (response === "declined") {
        onDeclined();
        removeEventFromCache(client.cache, event.id);
      }
    } catch (error) {
      await showError(error);
    }
  };

  return (
    <div className="flex flex-col gap-1 text-sm">
      <div className="flex items-center gap-2">
        Going?
        {answers.map(([response, label]) => (
          <button
            key={response}
            type="button"
            disabled={loading}
            aria-pressed={event.response === response}
            onClick={() => respond(response)}
            className={`cursor-pointer rounded-xl px-3 py-1.5 text-base leading-none font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${
              event.response === response
                ? "bg-[#ff0]"
                : "bg-stone-100 hover:bg-stone-200"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {errorElement}
      {scopeDialog}
    </div>
  );
}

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
      <div ref={ref} className="w-xl max-w-full">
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
        {event.response && canEditCalendars ? (
          <EventResponse event={event} onDeclined={close} />
        ) : null}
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
        {(event.version || event.response) && !canEditCalendars ? (
          <AllowCalendarEditing />
        ) : null}
      </EntryPopup>
    </div>
  );
}

/** An event to make */
function NewEventPopup({
  start,
  timeZone,
}: {
  start: Date;
  timeZone: string | null | undefined;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Next.js keeps it for when it's opened again, which is for another one
  const [key, setKey] = useState(0);
  return (
    <div ref={ref} className="w-xl max-w-full">
      <EventForm
        key={key}
        event={{ start, end: addHours(start, 1), datetype: "date-time" }}
        timeZone={timeZone}
        onDone={() => {
          ref.current?.closest("dialog")?.close();
          setKey(key + 1);
        }}
      />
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

  const { data, loading, error, refetch } = useQuery(JournalEntryDocument, {
    variables: { type: entityType!, id: entityId! },
    // An event can have been changed since it was last opened
    fetchPolicy: "cache-and-network",
  });

  if (entityType === "NewEvent") {
    if (!data?.user) {
      return loading ? (
        <div>Loading...</div>
      ) : (
        <CouldntLoad onRetry={refetch} />
      );
    }
    return data.user.canEditCalendars ? (
      <NewEventPopup
        start={new Date(Number(entityId))}
        timeZone={data.user.timeZone}
      />
    ) : (
      <AllowCalendarEditing />
    );
  }

  if (entityType === "Todo") {
    return (
      <div>
        <h1>Todo Entry</h1>
        <p>Entity ID: {entityId}</p>
      </div>
    );
  }

  if (["Trip", "Event", "Sleep", "Achievement"].includes(entityType!)) {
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
                  <li className="flex items-baseline gap-2">
                    <span
                      className="w-8 shrink-0 rounded-sm px-0.5 text-center text-xs font-bold text-gray-500"
                      style={{
                        color: leg.badgeTextColor,
                        backgroundColor: leg.badgeColor,
                      }}
                    >
                      {leg.badgeText}
                    </span>
                    {/* Below each other where they don't fit beside */}
                    <div className="flex flex-wrap gap-x-2 tabular-nums">
                      <span>
                        {formatTime(leg.start, timeZone)}{" "}
                        {getStationName(leg.from)} →
                      </span>
                      <span>
                        {formatTime(leg.end, timeZone)} {getStationName(leg.to)}
                      </span>
                    </div>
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

    if (entry?.__typename === "Sleep") {
      return (
        <EntryPopup
          icon={faBed}
          title="Sleep"
          start={entry.startedAt}
          end={entry.endedAt}
          timeZone={timeZone}
          sources={<SourceWidget dataSource={DataSource.Withings} />}
        >
          <div className="text-sm">
            {formatShortDuration(
              intervalToDuration({
                start: 0,
                end: entry.totalSleepTime * 1000,
              }),
            )}{" "}
            slept
          </div>
        </EntryPopup>
      );
    }

    if (entry?.__typename === "Achievement") {
      return (
        <EntryPopup
          icon={faTrophy}
          title={entry.name}
          start={entry.unlockedAt}
          timeZone={timeZone}
          sources={<SourceWidget dataSource={DataSource.Steam} />}
        >
          <div className="flex items-center gap-3 text-sm">
            <Image
              src={entry.icon}
              alt=""
              width={64}
              height={64}
              className="shrink-0 rounded-sm"
            />
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-1 font-semibold">
                <Image
                  src={entry.gameIcon}
                  alt=""
                  width={48}
                  height={48}
                  className="size-4 rounded-sm"
                />
                {entry.gameName}
              </div>
              {entry.description}
              {typeof entry.globalPercentage === "number" ? (
                <span className="text-stone-400">
                  {entry.globalPercentage.toFixed(1)}% of players have it
                </span>
              ) : null}
            </div>
          </div>
          {entry.url ? (
            <a
              href={entry.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`text-sm ${linkClassName}`}
            >
              <FontAwesomeIcon icon={faExternalLink} /> Open on Steam
            </a>
          ) : null}
        </EntryPopup>
      );
    }

    return loading ? (
      <div>Loading...</div>
    ) : error || !data?.user ? (
      <CouldntLoad onRetry={refetch} />
    ) : (
      <div>This isn&apos;t in your diary anymore</div>
    );
  }

  return "Unknown Entry Type";
}
