import { expect, test } from "bun:test";
import { getDefaultsForSchema } from "zod-defaults";
import { DataSource } from "../sources/dataSource";
import { getSourceUrl } from "../sources/sourceUrl";
import { dataSources, type UserDataSource } from "../sources/utils";

const getICalUrl = (url: string) =>
  getSourceUrl({ source: DataSource.ICal, config: { url } } as UserDataSource);

test("links a Google Calendar feed to its calendar, without its secret", () => {
  expect(
    getICalUrl(
      "https://calendar.google.com/calendar/ical/abc%40group.calendar.google.com/private-0123/basic.ics",
    ),
  ).toBe(
    "https://calendar.google.com/calendar/embed?src=abc%40group.calendar.google.com",
  );
});

test("links an Outlook feed to its page", () => {
  expect(
    getICalUrl("https://outlook.office365.com/owa/calendar/a/b/calendar.ics"),
  ).toBe("https://outlook.office365.com/owa/calendar/a/b/calendar.html");
});

test("links other feeds to their site instead of downloading them", () => {
  expect(getICalUrl("webcal://example.com/schedule.ics")).toBe(
    "https://example.com",
  );
});

test("doesn't link a feed that isn't filled in", () => {
  expect(getICalUrl("")).toBeNull();
});

test("links a source that was just added to a valid address, or not at all", () => {
  for (const { source, configSchema } of Object.values(dataSources)) {
    const url = getSourceUrl({
      source,
      config: getDefaultsForSchema(configSchema),
    } as unknown as UserDataSource);
    if (url !== null) {
      expect(URL.canParse(url), source).toBe(true);
      expect(url, source).not.toMatch(/undefined|null|NaN/);
    }
  }
});
