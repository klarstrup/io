import { defineConfig, devices } from "@playwright/test";

/** A database of their own, as it's emptied before they're taken */
export const SCREENSHOTS_MONGODB_URI = "127.0.0.1:27017/io-screenshots";

// Not the dev server's port, as that has real data
const baseURL = "http://localhost:1338";

/** When they're taken, so they only change when the app does */
export const screenshotsTime = new Date("2026-06-10T14:00+02:00");

export const webServerEnv = {
  // Like where it's deployed
  TZ: "Etc/UTC",
  MONGODB_URI: SCREENSHOTS_MONGODB_URI,
  NEXTAUTH_URL: baseURL,
  JWT_SECRET: "secret_for_tests",
  NODE_OPTIONS: "--import ./__tests__/screenshots.clock.ts",
  SCREENSHOTS_TIME: screenshotsTime.toJSON(),
};

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: "./__tests__",
  testMatch: ["**/*.e2e.ts"],
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: "list",
  // Only replaces the screenshots that look different. Chromium can round the
  // same colors a little differently after a change that isn't visible, and
  // Playwright's own threshold of 0.2 misses visible ones.
  snapshotPathTemplate: "screenshots/{arg}{ext}",
  updateSnapshots: "changed",
  expect: { toMatchSnapshot: { threshold: 0.02 } },
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    timezoneId: "Europe/Copenhagen",
    deviceScaleFactor: 2,
    trace: "on-first-retry",
  },

  webServer: {
    command: "bun run start --port 1338",
    url: baseURL,
    env: webServerEnv,
  },
});
