import { describe, expect, test } from "bun:test";
import { DataSource } from "../sources/dataSource";
import {
  getDataSourceSchedule,
  getScrapeStats,
  isDataSourceBroken,
  MIN_SCRAPE_INTERVAL_MS,
  pickDataSourceToScrape,
  type ScrapeRecord,
} from "../sources/scrapeSchedule";
import type { UserDataSource } from "../sources/utils";

const HOUR_MS = 60 * 60 * 1000;
const now = new Date("2026-12-08T12:00:00Z");

const scrapes = (
  count: number,
  scrape: Partial<ScrapeRecord> = {},
): ScrapeRecord[] =>
  Array.from({ length: count }, (_, i) => ({
    attemptedAt: new Date(now.getTime() - (i + 1) * HOUR_MS),
    success: true,
    updatedDatabase: false,
    ...scrape,
  }));

describe("getScrapeStats", () => {
  test("a source that never changes is scraped every 6 hours", () => {
    expect(getScrapeStats([]).interval).toBe(6 * HOUR_MS);
    expect(getScrapeStats(scrapes(90)).interval).toBe(6 * HOUR_MS);
  });

  test("a source is scraped three times per change", () => {
    // 27.5 changes in 14 days is one every ~12.2 hours
    expect(
      getScrapeStats(scrapes(27, { updatedDatabase: true })).interval / HOUR_MS,
    ).toBeCloseTo(4.07, 1);
  });

  test("a source that changes all the time is scraped as often as allowed", () => {
    expect(
      getScrapeStats(scrapes(10000, { updatedDatabase: true })).interval,
    ).toBe(MIN_SCRAPE_INTERVAL_MS);
  });

  test("forcing a scrape counts as a change, and twice if it found one", () => {
    const unforced = getScrapeStats(
      scrapes(10, { updatedDatabase: true }),
    ).interval;
    const forcedNothingNew = getScrapeStats([
      ...scrapes(10, { updatedDatabase: true }),
      ...scrapes(10, { forced: true }),
    ]).interval;
    const forcedNew = getScrapeStats(
      scrapes(10, { updatedDatabase: true, forced: true }),
    ).interval;
    expect(forcedNothingNew).toBeLessThan(unforced);
    expect(forcedNew).toBe(forcedNothingNew);
  });

  test("each failure in a row doubles the wait", () => {
    const ok = scrapes(100, { updatedDatabase: true });
    const failed = { ...ok[0]!, success: false, updatedDatabase: false };
    expect(getScrapeStats([failed, failed, ...ok]).interval).toBeCloseTo(
      getScrapeStats(ok).interval * 4,
    );
    expect(getScrapeStats(scrapes(5, { success: false })).interval).toBe(
      6 * HOUR_MS,
    );
  });
});

describe("getDataSourceSchedule", () => {
  test("the weather is scraped at most every 3 hours, however often it changes", () => {
    const busy = scrapes(10000, { updatedDatabase: true });
    expect(
      getDataSourceSchedule(
        { source: DataSource.Tomorrow, lastAttemptedAt: now },
        busy,
      ).interval,
    ).toBe(3 * HOUR_MS);
    expect(
      getDataSourceSchedule(
        { source: DataSource.ICal, lastAttemptedAt: now },
        busy,
      ).interval,
    ).toBe(MIN_SCRAPE_INTERVAL_MS);
  });

  test("the next scrape is due an interval after the last attempt", () => {
    const lastAttemptedAt = new Date(now.getTime() - HOUR_MS);
    expect(
      getDataSourceSchedule({ source: DataSource.ICal, lastAttemptedAt }, [])
        .nextScrapeAt,
    ).toEqual(new Date(lastAttemptedAt.getTime() + 6 * HOUR_MS));
  });
});

describe("pickDataSourceToScrape", () => {
  const dataSource = (id: string, hoursAgo: number | null) =>
    ({
      id,
      lastAttemptedAt:
        hoursAgo === null ? null : new Date(now.getTime() - hoursAgo * HOUR_MS),
    }) as UserDataSource;

  test("a source never scraped goes first", () => {
    expect(
      pickDataSourceToScrape(
        [dataSource("a", 100), dataSource("b", null)],
        new Map(),
        now,
      ).dataSource?.id,
    ).toBe("b");
  });

  test("picks the source that has been due the longest", () => {
    const busy = scrapes(200, { updatedDatabase: true });
    expect(
      pickDataSourceToScrape(
        // The busy source, at a ~35 minute interval, has been due for about an
        // hour and a half, the quiet one, at 6 hours, for 2 hours
        [dataSource("busy", 2), dataSource("quiet", 8)],
        new Map([["busy", busy]]),
        now,
      ).dataSource?.id,
    ).toBe("quiet");
  });

  test("picks nothing before a source is due, and says when one is", () => {
    const { dataSource: picked, nextDueAt } = pickDataSourceToScrape(
      [dataSource("quiet", 2), dataSource("other", 5)],
      new Map(),
      now,
    );
    expect(picked).toBeNull();
    expect(nextDueAt).toEqual(new Date(now.getTime() + HOUR_MS));
  });
});

describe("isDataSourceBroken", () => {
  const hoursAgo = (hours: number) => new Date(now.getTime() - hours * HOUR_MS);
  const createdAt = hoursAgo(1000);

  test("one that's been failing for over a day is", () => {
    expect(
      isDataSourceBroken({
        createdAt,
        lastSuccessfulAt: hoursAgo(30),
        lastFailedAt: hoursAgo(5),
      }),
    ).toBe(true);
    // The session has its dates as strings
    expect(
      isDataSourceBroken({
        createdAt,
        lastSuccessfulAt: hoursAgo(30).toISOString() as unknown as Date,
        lastFailedAt: hoursAgo(5).toISOString() as unknown as Date,
      }),
    ).toBe(true);
  });

  test("one that failed, but worked within the day before that, isn't", () => {
    expect(
      isDataSourceBroken({
        createdAt,
        lastSuccessfulAt: hoursAgo(20),
        lastFailedAt: hoursAgo(1),
      }),
    ).toBe(false);
  });

  test("one that's worked since it failed isn't", () => {
    expect(
      isDataSourceBroken({
        createdAt,
        lastSuccessfulAt: hoursAgo(1),
        lastFailedAt: hoursAgo(30),
      }),
    ).toBe(false);
    expect(
      isDataSourceBroken({
        createdAt,
        lastSuccessfulAt: now,
        lastFailedAt: null,
      }),
    ).toBe(false);
  });

  test("one that's never worked is, a day after it was added", () => {
    expect(
      isDataSourceBroken({
        createdAt,
        lastSuccessfulAt: null,
        lastFailedAt: now,
      }),
    ).toBe(true);
    expect(
      isDataSourceBroken({
        createdAt: hoursAgo(2),
        lastSuccessfulAt: null,
        lastFailedAt: now,
      }),
    ).toBe(false);
    expect(
      isDataSourceBroken({
        createdAt,
        lastSuccessfulAt: null,
        lastFailedAt: null,
      }),
    ).toBe(false);
  });

  test("a paused one isn't", () => {
    expect(
      isDataSourceBroken({
        createdAt,
        lastSuccessfulAt: null,
        lastFailedAt: now,
        paused: true,
      }),
    ).toBe(false);
  });
});
