import { expect, type Page, test } from "@playwright/test";
import { writeFile } from "fs/promises";
import { screenshotsTime } from "../playwright.config";
import { gymId, seed, todaysWorkoutId, todayString } from "./screenshots.seed";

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

const screenshots: [
  name: string,
  path: string,
  viewport: { width: number; height: number },
  prepare?: (page: Page) => Promise<void>,
][] = [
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

let cookie: string;
test.beforeAll(async () => {
  cookie = await seed();
});

for (const [name, path, viewport, prepare] of screenshots) {
  test(name, async ({ page, context, baseURL }) => {
    await context.addCookies([
      { name: "better-auth.session_token", value: cookie, url: baseURL },
    ]);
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
      expect(previous?.equals(screenshot), "has stopped changing").toBe(true);
    }).toPass();
    await writeFile(`screenshots/${name}.png`, screenshot!);
  });
}
