"use client";

import { useQuery } from "@apollo/client/react";
import { TZDate, tz } from "@date-fns/tz";
import { addDays, differenceInCalendarDays } from "date-fns";
import gql from "graphql-tag";
import Link from "next/link";
import { type SVGProps, useMemo } from "react";
import { DistanceToNowShort } from "../../components/DistanceToNowStrict";
import { Masonry } from "../../components/Masonry";
import {
  GetInboxEmailCountDocument,
  GetLatestWeightEntryDocument,
} from "../../graphql.generated/graphql";
import { useNow } from "../../hooks";
import { useIsSSR } from "../../hooks/useIsSSR";
import { useUserPosition } from "../../hooks/useUserPosition";
import useTrendingNumber from "../../hooks/useTrendingNumber";
import { getEventEmoji } from "../../models/event";
import { useSession } from "../../lib/auth-client";
import {
  decodeGeohash,
  DEFAULT_TIMEZONE,
  getSunrise,
  getSunset,
} from "../../utils";

// eslint-disable-next-line @typescript-eslint/no-unused-expressions
gql`
  query GetLatestWeightEntry {
    user {
      id
      timeZone
      weightTimeSeries {
        timestamp
        value
      }
      pastBusynessFraction
      futureBusynessFraction
      sleepDebtFractionTimeSeries {
        timestamp
        value
      }
      fatRatioTimeSeries {
        timestamp
        value
      }
      availableBalance
      # Just the two that are read here: all of them, with their statuses, are
      # nine tenths of the answer
      withingsSources: dataSources(source: "withings") {
        id
        url
      }
      weatherSources: dataSources(source: "tomorrow") {
        id
        config
      }
      countdownEvents {
        id
        summary
        start
        countdownEmoji
      }
    }
  }
  # By itself, as Gmail is slower to answer than the rest
  query GetInboxEmailCount {
    user {
      id
      inboxEmailCount
    }
  }
`;

function SparkLine({
  data,
  strokeWidth = 1,
  stroke = "transparent",
  fill,
  ...props
}: {
  data: (readonly [number, number])[];
} & SVGProps<SVGSVGElement>) {
  const viewBoxWidth = 64;
  const viewBoxHeight = 24;

  const pathD = useMemo(() => {
    const xOffset = 0;
    const yOffset = viewBoxHeight;
    let minX: number | null = null,
      maxX: number | null = null,
      minY: number | null = null,
      maxY: number | null = null;

    for (const [x, y] of data) {
      if (!minX || x < minX) minX = x;
      if (!maxX || x > maxX) maxX = x;
      if (!minY || y < minY) minY = y;
      if (!maxY || y > maxY) maxY = y;
    }
    const XDelta = maxX! - minX!;
    const YDelta = maxY! - minY!;
    const dataPoints = data
      .map(([x, y]) =>
        [
          "L",
          xOffset + ((x - minX!) / XDelta) * viewBoxWidth,
          yOffset - ((y - minY!) / YDelta) * viewBoxHeight,
        ].join(" "),
      )
      .join(" ");

    return `M 0 ${viewBoxHeight} L 0 ${viewBoxHeight} ${dataPoints} L ${viewBoxWidth} ${viewBoxHeight} Z`;
  }, [data]);

  return (
    <svg
      width="100%"
      height="100%"
      viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
      preserveAspectRatio="none"
      {...props}
    >
      {pathD && (
        <path d={pathD} stroke={stroke} strokeWidth={strokeWidth} fill={fill} />
      )}
    </svg>
  );
}

function BarNumberContainer({
  children,
  className,
  sparklineData,
}: {
  children: React.ReactNode;
  className?: string;
  sparklineData?: { x: number; y: number }[];
}) {
  return (
    <div
      className={`relative flex items-baseline gap-px overflow-hidden rounded-xl border border-[yellow]/25 bg-white/50 py-px pr-1.5 pl-1.5 leading-tight font-semibold tracking-tighter whitespace-nowrap tabular-nums ${className || ""}`}
      style={{
        boxShadow:
          "inset 0 0 8px rgba(0, 0, 0, 0.25), inset 0 0 4px #edab00, inset 0 0 4px #edab00, inset 0 0 1px rgba(0, 0, 0, 1), inset 0 0 0.5px rgba(0, 0, 0, 1)",
      }}
    >
      <span
        style={{
          textShadow:
            "0 0 4px rgba(255, 255, 255, 0.5), 0 0 2px rgba(237, 171, 0, 1), 0 0 2px rgba(237, 171, 0, 1), 0 0 1px rgba(255, 255, 255, 1)",
        }}
      >
        {children}
      </span>
      {sparklineData ? (
        <SparkLine
          data={sparklineData
            .map((point) => [point.x, point.y] as const)
            .sort(([x1], [x2]) => x1 - x2)}
          className="absolute inset-0 -z-10"
        />
      ) : null}
    </div>
  );
}

function BarIcon({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative px-1">
      <span
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
        style={{ filter: "invert(1) blur(1.5px)" }}
      >
        {children}
      </span>
      <span
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
        style={{ filter: "invert(1) blur(3px)" }}
      >
        {children}
      </span>
      <span className="relative">{children}</span>
    </div>
  );
}

export default function DashBar() {
  const isSSR = useIsSSR();
  const { position } = useUserPosition();
  const {
    data: sessionData,
    isPending: sessionPending,
    error: sessionError,
  } = useSession();
  const { data: fetchedData, previousData } = useQuery(
    GetLatestWeightEntryDocument,
    { errorPolicy: "all" },
  );
  // With this error policy, a refetch that fails altogether leaves the query
  // without data, though what it had is still cached
  const data = fetchedData ?? previousData;
  const inbox = useQuery(GetInboxEmailCountDocument, { errorPolicy: "all" });
  const inboxEmailCount = (inbox.data ?? inbox.previousData)?.user
    ?.inboxEmailCount;

  const { value: sleepDebt, slope: sleepDebtSlope } = useTrendingNumber(
    data?.user?.sleepDebtFractionTimeSeries
      ? data.user.sleepDebtFractionTimeSeries.slice(
          -(data.user.sleepDebtFractionTimeSeries.length / 2),
        )
      : [],
  );

  const { value: weight, slope: weightSlope } = useTrendingNumber(
    data?.user?.weightTimeSeries || [],
  );

  const availableBalance = data?.user?.availableBalance;
  const { value: fatRatio, slope: fatRatioSlope } = useTrendingNumber(
    data?.user?.fatRatioTimeSeries || [],
  );

  const timeZone =
    data?.user?.timeZone || sessionData?.user?.timeZone || DEFAULT_TIMEZONE;
  // Which sunrise and sunset are next changes with the time
  const now = useNow(60 * 1000, timeZone);

  const unauthenticated = !sessionData && !sessionPending && !sessionError;

  if (unauthenticated) {
    return <div className="min-h-12.5 min-w-xs" />;
  }

  const tzDate = new TZDate(now, timeZone);

  const [weatherSource] = data?.user?.weatherSources ?? [];
  const userGeohash = (
    weatherSource?.config as { geohash?: string } | null | undefined
  )?.geohash;
  const userLocation =
    position ?? (userGeohash ? decodeGeohash(userGeohash) : null);
  const sunrise =
    userLocation &&
    !isSSR &&
    getSunrise(userLocation.latitude, userLocation.longitude, tzDate);
  const sunset =
    userLocation &&
    !isSSR &&
    getSunset(userLocation.latitude, userLocation.longitude, tzDate);
  const sunriseTomorrow =
    userLocation &&
    !isSSR &&
    getSunrise(
      userLocation.latitude,
      userLocation.longitude,
      addDays(tzDate, 1),
    );

  // Their own page at Withings, which its other pages are beside
  const withingsUrl = data?.user?.withingsSources?.[0]?.url;

  return (
    <Masonry
      rows={2}
      className="min-h-12.5 min-w-xs gap-y-0.5 pr-0.5 select-none"
      rowProps={{ className: "gap-x-1" }}
    >
      {availableBalance != null ? (
        <a
          href="https://open-banking.io/app/accounts/afdbd255-8c4d-4268-b74e-7ae63598a78a"
          target="_blank"
          rel="noopener noreferrer"
          className="flex cursor-pointer! items-center"
        >
          <BarIcon>
            {availableBalance > 5000
              ? "🤑"
              : availableBalance < 1000
                ? "💸"
                : "💰"}
          </BarIcon>
          <BarNumberContainer
            className={
              availableBalance > 5000
                ? "border-green-500/50 bg-green-500/90 text-green-700"
                : availableBalance < 1000
                  ? "border-red-500/25 bg-red-500/50 text-red-700"
                  : ""
            }
          >
            {availableBalance.toLocaleString("da", {
              minimumFractionDigits: 0,
              maximumFractionDigits: 0,
            })}
          </BarNumberContainer>
        </a>
      ) : null}
      {data?.user?.sleepDebtFractionTimeSeries ? (
        <a
          href={withingsUrl ? new URL("sleep", withingsUrl).href : undefined}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center"
        >
          <BarIcon>💤</BarIcon>
          <BarNumberContainer
            sparklineData={data.user.sleepDebtFractionTimeSeries.map(
              (point) => ({
                x: point.timestamp.getTime(),
                y: point.value,
              }),
            )}
          >
            {(sleepDebt * 100).toLocaleString(undefined, {
              minimumFractionDigits: 0,
              maximumFractionDigits: 0,
            })}
            <span
              className={
                "text-[10px] " +
                // positive slope means sleep debt is increasing, negative means it's decreasing
                (sleepDebtSlope > 0
                  ? "text-green-500"
                  : sleepDebtSlope < 0
                    ? "text-red-500"
                    : "text-gray-500")
              }
            >
              %
            </span>
          </BarNumberContainer>
        </a>
      ) : null}
      {inboxEmailCount != undefined ? (
        <a
          href="https://mail.google.com/mail/u/0/#inbox"
          target="_blank"
          rel="noopener noreferrer"
          className="flex cursor-pointer! items-center"
          title={`${inboxEmailCount} emails in inbox`}
        >
          <BarIcon>📧</BarIcon>
          <BarNumberContainer
            className={
              inboxEmailCount === 0
                ? "border-green-500/50 bg-green-500/90 text-green-700"
                : inboxEmailCount > 100
                  ? "border-red-500/25 bg-red-500/50 text-red-700"
                  : ""
            }
          >
            {inboxEmailCount.toLocaleString(undefined, {
              minimumFractionDigits: 0,
              maximumFractionDigits: 0,
            })}
          </BarNumberContainer>
        </a>
      ) : null}
      {data?.user?.pastBusynessFraction != undefined &&
      data?.user?.futureBusynessFraction != undefined ? (
        <a
          className="flex cursor-pointer! items-center"
          href={"https://calendar.google.com/calendar/u/0/r"}
          target="_blank"
          rel="noopener noreferrer"
          title={
            `Past 14 days busyness: ${(
              data.user.pastBusynessFraction * 100
            ).toLocaleString(undefined, {
              minimumFractionDigits: 0,
              maximumFractionDigits: 0,
            })}%\n` +
            `Future 14 days busyness: ${(
              data.user.futureBusynessFraction * 100
            ).toLocaleString(undefined, {
              minimumFractionDigits: 0,
              maximumFractionDigits: 0,
            })}%`
          }
        >
          <BarIcon>🐝</BarIcon>
          <BarNumberContainer>
            {data.user.futureBusynessFraction / data.user.pastBusynessFraction >
            1
              ? "📈"
              : "📉"}
            {(
              (data.user.futureBusynessFraction /
                data.user.pastBusynessFraction) *
              100
            ).toLocaleString(undefined, {
              minimumFractionDigits: 0,
              maximumFractionDigits: 0,
            })}
            <span className="text-[10px]">%</span>
          </BarNumberContainer>
        </a>
      ) : null}
      {sunrise && sunrise > now ? (
        <span className="flex items-center whitespace-nowrap">
          <BarIcon>🌅</BarIcon>
          <BarNumberContainer>
            <DistanceToNowShort date={sunrise} />
          </BarNumberContainer>
        </span>
      ) : sunset && sunset > now ? (
        <span className="flex items-center whitespace-nowrap">
          <BarIcon>🌇</BarIcon>
          <BarNumberContainer>
            <DistanceToNowShort date={sunset} />
          </BarNumberContainer>
        </span>
      ) : sunriseTomorrow ? (
        <span className="flex items-center whitespace-nowrap">
          <BarIcon>🌅</BarIcon>
          <BarNumberContainer>
            <DistanceToNowShort date={sunriseTomorrow} />
          </BarNumberContainer>
        </span>
      ) : null}
      {data?.user?.countdownEvents?.map((event) => {
        // Gone as it starts, also from a page that's been open since before
        if (event.start <= now) return null;

        const days = differenceInCalendarDays(event.start, now, {
          in: tz(timeZone),
        });
        const icon =
          event.countdownEmoji || getEventEmoji(event.summary) || "⏳";
        return (
          <Link
            key={event.id}
            prefetch={false}
            href={`/diary/entries/Event:${event.id}`}
            title={event.summary ?? undefined}
            className="flex cursor-pointer! items-center"
          >
            <BarIcon>
              {/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(
                icon,
              ) ? (
                icon
              ) : (
                // Letters, about as big as an emoji is, in a row no taller
                <span className="block text-lg leading-none font-bold tracking-tight">
                  {icon}
                </span>
              )}
            </BarIcon>
            <BarNumberContainer>
              {days > 0 ? (
                <>
                  {days}
                  <span className="text-[10px]">d</span>
                </>
              ) : (
                <DistanceToNowShort date={event.start} />
              )}
            </BarNumberContainer>
          </Link>
        );
      })}
      {data?.user?.weightTimeSeries ? (
        <a
          href={withingsUrl ? new URL("weight", withingsUrl).href : undefined}
          target="_blank"
          rel="noopener noreferrer"
          className="flex cursor-pointer! items-center"
        >
          <BarIcon>⚖️</BarIcon>
          <BarNumberContainer
            sparklineData={data.user.weightTimeSeries.map((point) => ({
              x: point.timestamp.getTime(),
              y: point.value,
            }))}
          >
            {weight.toLocaleString(undefined, {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            })}
            <span
              className={
                "text-[10px] " +
                // positive slope means weight is increasing, negative means it's decreasing
                (weightSlope > 0
                  ? "text-red-500"
                  : weightSlope < 0
                    ? "text-green-500"
                    : "text-gray-500")
              }
            >
              kg
            </span>
          </BarNumberContainer>
        </a>
      ) : null}
      {data?.user?.fatRatioTimeSeries ? (
        <a
          href={withingsUrl ? new URL("weight", withingsUrl).href : undefined}
          target="_blank"
          rel="noopener noreferrer"
          className="flex cursor-pointer! items-center"
        >
          <BarIcon>🤰</BarIcon>
          <BarNumberContainer
            sparklineData={data.user.fatRatioTimeSeries.map((point) => ({
              x: point.timestamp.getTime(),
              y: point.value,
            }))}
          >
            {fatRatio.toLocaleString(undefined, {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            })}
            <span
              className={
                "text-[10px] " +
                // positive slope means fat ratio is increasing, negative means it's decreasing
                (fatRatioSlope > 0
                  ? "text-red-500"
                  : fatRatioSlope < 0
                    ? "text-green-500"
                    : "text-gray-500")
              }
            >
              %
            </span>
          </BarNumberContainer>
        </a>
      ) : null}
    </Masonry>
  );
}
