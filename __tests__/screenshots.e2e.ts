import { expect, type Page, test } from "@playwright/test";
import { writeFile } from "fs/promises";
import { screenshotsTime } from "../playwright.config";
import {
  achievementId,
  at,
  gymId,
  invitationId,
  seed,
  todaysWorkoutId,
  todayString,
  tripId,
} from "./screenshots.seed";

// The README shows these, see .github/workflows/playwright.yml
const desktop = { width: 1440, height: 900 };
const tablet = { width: 768, height: 1024 };
const phone = { width: 414, height: 736 };

const workoutPath = `/diary/${todayString}/workout/${todaysWorkoutId}`;
const waitForEntries = (page: Page) =>
  page.getByText("Buy chalk").first().waitFor();
const scrollToNextSets = (page: Page) =>
  page.getByText("Future Sets:").scrollIntoViewIfNeeded();
const edit = (name: string) => (page: Page) =>
  page
    .getByText(name)
    .locator("xpath=preceding::button[contains(., '✍')][1]")
    .click();

/** As it's outlined, for being opened without a click */
const unfocus = (page: Page) =>
  page.evaluate(() => (document.activeElement as HTMLElement).blur());
const waitFor = (text: string) => async (page: Page) => {
  await waitForEntries(page);
  await page.getByRole("dialog").getByText(text).first().waitFor();
  await unfocus(page);
};
const fillInEvent = async (page: Page) => {
  await waitForEntries(page);
  await page.getByLabel("Title").fill("Picnic 🧺");
  await page.getByLabel("Place").fill("The park");
  await page
    .getByLabel("Notes")
    .fill("Everyone brings **something**:\n\n- bread\n- fruit");
  await unfocus(page);
};

type Screenshot = [
  name: string,
  path: string,
  viewport: { width: number; height: number },
  prepare?: (page: Page) => Promise<void>,
];
const screenshots: Screenshot[] = [
  ["diary-desktop", "/diary", desktop, waitForEntries],
  ["diary-tablet", "/diary", tablet, waitForEntries],
  ["diary-phone", "/diary", phone, waitForEntries],
  ["exercise", "/diary/exercises/2001", tablet],
  ["location", `/diary/locations/${gymId}`, tablet],
  ["workout", workoutPath, phone],
  ["next-sets", workoutPath, phone, scrollToNextSets],
  ["workout-schedules", "/user/goals", phone],
  ["sources", "/user/sources", phone],
  ["source-token", "/user/sources", phone, edit("Kilter Board")],
  ["source-geohash", "/user/sources", phone, edit("Home")],
];

const entryPath = (type: string, id: string | number) =>
  `/diary/entries/${type}:${id}`;
const entryScreenshots: Screenshot[] = [
  [
    "entry-event",
    entryPath("Event", invitationId),
    phone,
    waitFor("All of the new problems"),
  ],
  ["entry-new-event", entryPath("NewEvent", +at(2, 12)), phone, fillInEvent],
  ["entry-trip", entryPath("Trip", tripId), phone, waitFor("Roskilde")],
  ["entry-sleep", entryPath("Sleep", 0), phone, waitFor("slept")],
  [
    "entry-achievement",
    entryPath("Achievement", achievementId),
    phone,
    waitFor("Crux Quest"),
  ],
];

for (const isForEntries of [false, true]) {
  test.describe(isForEntries ? "entries" : "pages", () => {
    let cookie: string;
    test.beforeAll(async () => {
      cookie = await seed({ isForEntries });
    });

    for (const [name, path, viewport, prepare] of isForEntries
      ? entryScreenshots
      : screenshots) {
      test(name, async ({ page, context, baseURL }) => {
        await context.addCookies([
          { name: "better-auth.session_token", value: cookie, url: baseURL },
        ]);
        // Made up, like the rest, and it doesn't take Steam to be up
        await page.route(/_next\/image\?.*steamstatic/, (route) =>
          route.fulfill({
            contentType: "image/svg+xml",
            body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#1b4965" /><text x="32" y="46" font-size="40" text-anchor="middle">${route.request().url().includes("achievement") ? "🏔️" : "🎮"}</text></svg>`,
          }),
        );
        await page.clock.setFixedTime(screenshotsTime);
        await page.setViewportSize(viewport);
        await page.goto(path);
        // Not just for the network to be idle, as it also is before the page's
        // scripts have run, so the diary was still loading. The weight at the top
        // is on every page, and comes with the first that they load.
        await page.getByText("71.9").first().waitFor();
        await prepare?.(page);
        let screenshot: Buffer | undefined;
        await expect(async () => {
          await expect(
            page.locator(".animate-spin", { hasText: "⏳" }),
          ).toBeHidden();
          const previous = screenshot;
          screenshot = await page.screenshot({ animations: "disabled" });
          expect(previous?.equals(screenshot), "has stopped changing").toBe(
            true,
          );
        }).toPass();
        await writeFile(`screenshots/${name}.png`, screenshot!);
      });
    }
  });
}
