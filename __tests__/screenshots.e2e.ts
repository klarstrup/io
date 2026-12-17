import { expect, type Page, test } from "@playwright/test";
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
// With room for every section of a page, or the bar at the top covers some of it
const tallPhone = { ...phone, height: 2000 };
const tallTablet = { ...tablet, height: 2000 };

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
const waitForAchievement = async (page: Page) => {
  await waitFor("PEAK")(page);
  for (const image of await page.getByRole("dialog").locator("img").all()) {
    await expect(image).not.toHaveJSProperty("naturalWidth", 0);
  }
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
/** The section with the heading, and a little of what's around it */
const getSectionClip = async (page: Page, heading: string) => {
  const box = await page
    .locator(".gap-6 > *", {
      has: page.getByRole("heading", { name: heading }),
    })
    .boundingBox();
  const margin = 4;
  return {
    x: box!.x - margin,
    y: box!.y - margin,
    width: box!.width + 2 * margin,
    height: box!.height + 2 * margin,
  };
};

type Screenshot = [
  name: string,
  path: string,
  viewport: { width: number; height: number },
  prepare?: (page: Page) => Promise<void>,
  /** The heading of the section to take it of, instead of all that's in view */
  section?: string,
];
const screenshots: Screenshot[] = [
  ["diary-desktop", "/diary", desktop, waitForEntries],
  ["diary-tablet", "/diary", tablet, waitForEntries],
  ["diary-phone", "/diary", phone, waitForEntries],
  ["exercise", "/diary/exercises/2001", tablet],
  ["location", `/diary/locations/${gymId}`, tablet],
  ["workout", workoutPath, phone],
  ["next-sets", workoutPath, phone, scrollToNextSets],
  ["sleep-goal", "/user/goals", tallPhone, undefined, "Sleep Goal"],
  ["todo-goals", "/user/goals", tallPhone, undefined, "Todo Goals"],
  ["workout-schedules", "/user/goals", tallTablet, undefined, "Exercise Goals"],
  ["sources", "/user/sources", phone],
  ["source-token", "/user/sources", phone, edit("Kilter Board")],
  ["source-geohash", "/user/sources", phone, edit("Home")],
  ["locations", "/user/locations", phone],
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
    waitForAchievement,
  ],
];

for (const isForEntries of [false, true]) {
  test.describe(isForEntries ? "entries" : "pages", () => {
    let cookie: string;
    test.beforeAll(async () => {
      cookie = await seed({ isForEntries });
    });

    for (const [name, path, viewport, prepare, section] of isForEntries
      ? entryScreenshots
      : screenshots) {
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
          screenshot = await page.screenshot({
            animations: "disabled",
            clip: section ? await getSectionClip(page, section) : undefined,
          });
          expect(previous?.equals(screenshot), "has stopped changing").toBe(
            true,
          );
        }).toPass();
        expect(screenshot).toMatchSnapshot(`${name}.png`);
      });
    }
  });
}
