import { defineConfig, devices } from "@playwright/test";

/**
 * Zomieks POD — Playwright E2E Configuration
 *
 * Prerequisites:
 *   cd e2e && npm install && npx playwright install --with-deps chromium
 *
 * Run the API + web dev servers BEFORE running tests:
 *   cd apps/api  && npm run dev          # port 8787
 *   cd apps/web  && npm run dev          # port 5173
 *
 * Then: npm test  (or npx playwright test --headed)
 */
export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [["html", { open: "never" }], ["list"]],

  /* Shared settings for all tests */
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://localhost:5173",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    /* Default timeouts */
    actionTimeout: 10_000,
    navigationTimeout: 15_000,
  },

  /* Global test timeout */
  timeout: 30_000,
  expect: { timeout: 5_000 },

  projects: [
    /* ---- Auth setup (stores session for reuse) -------------------- */
    {
      name: "seller-auth-setup",
      testMatch: /.*\.setup\.ts/,
      grep: /@seller-setup/,
    },
    {
      name: "admin-auth-setup",
      testMatch: /.*\.setup\.ts/,
      grep: /@admin-setup/,
    },

    /* ---- Desktop Chrome (unauthenticated tests only) --------------- */
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: /seller-dashboard|admin-dashboard/,
    },

    /* ---- Authenticated seller tests ------------------------------- */
    {
      name: "seller-authed",
      use: {
        ...devices["Desktop Chrome"],
        storageState: "tests/.auth/seller.json",
      },
      dependencies: ["seller-auth-setup"],
      testMatch: /seller-dashboard/,
    },

    /* ---- Authenticated admin tests -------------------------------- */
    {
      name: "admin-authed",
      use: {
        ...devices["Desktop Chrome"],
        storageState: "tests/.auth/admin.json",
      },
      dependencies: ["admin-auth-setup"],
      testMatch: /admin-dashboard/,
    },

    /* ---- Mobile Safari (responsive check) ------------------------- */
    {
      name: "mobile-safari",
      use: { ...devices["iPhone 13"] },
      testIgnore: /dashboard|admin-dashboard/,
    },
  ],

  /* Optionally start the dev servers automatically */
  webServer: process.env.E2E_NO_SERVER
    ? undefined
    : [
        {
          command: "cd ../apps/api && npm run dev",
          url: "http://127.0.0.1:8787",
          reuseExistingServer: !process.env.CI,
          timeout: 30_000,
        },
        {
          command: "cd ../apps/web && npm run dev",
          url: "http://localhost:5173",
          reuseExistingServer: !process.env.CI,
          timeout: 30_000,
        },
      ],
});
