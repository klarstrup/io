import { type Page, test } from "@playwright/test";
import { screenshotsTime } from "../playwright.config";
import { gymId, seed, todaysWorkoutId, todayString } from "./screenshots.seed";

// The README shows these, see .github/workflows/playwright.yml
const desktop = { width: 1440, height: 900 };
const tablet = { width: 768, height: 1024 };
const phone = { width: 414, height: 736 };

const workoutPath = `/diary/${todayString}/workout/${todaysWorkoutId}`;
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
  ["diary-desktop", "/diary", desktop],
  ["diary-tablet", "/diary", tablet],
  ["diary-phone", "/diary", phone],
  ["exercise", "/diary/exercises/2001", tablet],
  ["location", `/diary/locations/${gymId}`, tablet],
  ["workout", workoutPath, phone],
  ["next-sets", workoutPath, phone, scrollToNextSets],
  ["workout-schedules", "/user/workout-schedules", phone],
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
    await page.goto(path, { waitUntil: "networkidle" });
    await prepare?.(page);
    await page.screenshot({
      path: `screenshots/${name}.png`,
      animations: "disabled",
    });
  });
}
