import { defineConfig, devices } from "@playwright/test";
import { SITE, TMDB, DATABASE, DIRECT, SECURE_SITE } from "./e2e/addresses";

/**
 * The browser tests. They press through the built site with made-up titles, a pretend
 * TMDB and a database on the same computer, and never reach the live site.
 */
export default defineConfig({
  testDir: "e2e",
  // The answers of the server are slowed down for one test at a time
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: { trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "computer", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 1000 }, baseURL: SITE } },
    { name: "android", use: { ...devices["Pixel 7"], baseURL: SITE } },
    // Only the pages, to see how they fit
    {
      name: "tablet",
      testMatch: "pages.spec.ts",
      use: { ...devices["Desktop Chrome"], viewport: { width: 820, height: 1180 }, hasTouch: true, baseURL: SITE },
    },
    {
      name: "wide",
      testMatch: "pages.spec.ts",
      use: { ...devices["Desktop Chrome"], viewport: { width: 2560, height: 1300 }, baseURL: SITE },
    },
    // Safari only keeps the sign-in with https. The certificate is made for the test.
    // With a service worker the test could not answer for TMDB's pictures there
    { name: "iphone", use: { ...devices["iPhone 15"], baseURL: SECURE_SITE, ignoreHTTPSErrors: true, serviceWorkers: "block" } },
  ],
  webServer: [
    { command: "node --no-warnings=ExperimentalWarning e2e/server/tmdb.ts", url: `${TMDB}/ready` },
    { command: "node --no-warnings=ExperimentalWarning e2e/server/between.ts", url: `${SITE}/__ready` },
    {
      command: `npx next start -H 127.0.0.1 -p ${new URL(DIRECT).port}`,
      url: DIRECT,
      env: {
        MONGODB_URI: DATABASE.uri,
        MONGODB_DB_NAME: DATABASE.name,
        TMDB_API_URL: `${TMDB}/3`,
        APP_URL: SITE,
        // Made up, and only good for this test
        MASTER_ENCRYPTION_KEY: "0123456789abcdef".repeat(4),
        SESSION_SECRET: "a-made-up-secret-for-the-browser-tests",
        CRON_SECRET: "a-made-up-secret-for-the-browser-tests",
        BREVO_API_KEY: "",
      },
    },
  ],
});
