import { defineConfig, devices } from "@playwright/test";

import { E2E_URL } from "./tests/e2e/support/config";

export default defineConfig({
  testDir: "./tests/e2e",
  // E2E flows share one database (orders, stock, points), so run them one at a time.
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  // A test that needs a second try is a bug, here or in the app.
  retries: 0,
  // Whole journeys, possibly on a slow laptop. Single steps give up sooner.
  timeout: 120_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: E2E_URL,
    locale: "vi-VN",
    timezoneId: "Asia/Ho_Chi_Minh",
    trace: "retain-on-failure",
    actionTimeout: 15_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  // PLAN 12.3: E2E runs against a production build, over a freshly seeded
  // database of its own (scripts/e2e-server.ts).
  webServer: {
    command: "npm run e2e:server",
    url: E2E_URL,
    // Whatever already answers there may have another database behind it.
    reuseExistingServer: false,
    timeout: 300_000,
    stdout: "ignore",
    stderr: "pipe",
  },
});
