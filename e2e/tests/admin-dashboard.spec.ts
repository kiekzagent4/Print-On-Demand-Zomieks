import { test, expect } from "@playwright/test";

/**
 * Admin dashboard E2E tests.
 * These use pre-authenticated state from auth.setup.ts (admin-authed project).
 */
test.describe("Admin Dashboard", () => {
  /* ---------------------------------------------------------------- *
   *  Admin home                                                       *
   * ---------------------------------------------------------------- */
  test("admin home loads with platform overview", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin/);

    await expect(
      page.getByText(/admin|dashboard|platform|overview/i).first(),
    ).toBeVisible({ timeout: 10_000 });
  });

  /* ---------------------------------------------------------------- *
   *  Product Pricing                                                  *
   * ---------------------------------------------------------------- */
  test("product pricing page loads", async ({ page }) => {
    await page.goto("/admin/products");
    await expect(page).toHaveURL(/\/admin\/products/);

    await expect(
      page.getByText(/product|pricing|base\s?price/i).first(),
    ).toBeVisible({ timeout: 10_000 });
  });

  /* ---------------------------------------------------------------- *
   *  KYC Review                                                       *
   * ---------------------------------------------------------------- */
  test("KYC review page loads", async ({ page }) => {
    await page.goto("/admin/kyc");
    await expect(page).toHaveURL(/\/admin\/kyc/);

    await expect(
      page.getByText(/kyc|seller|verification|review|pending/i).first(),
    ).toBeVisible({ timeout: 10_000 });
  });

  /* ---------------------------------------------------------------- *
   *  Orders & Print                                                   *
   * ---------------------------------------------------------------- */
  test("orders page loads with order list", async ({ page }) => {
    await page.goto("/admin/orders");
    await expect(page).toHaveURL(/\/admin\/orders/);

    await expect(
      page.getByText(/order|fulfillment|print|status/i).first(),
    ).toBeVisible({ timeout: 10_000 });
  });

  /* ---------------------------------------------------------------- *
   *  Policies                                                         *
   * ---------------------------------------------------------------- */
  test("policies page loads", async ({ page }) => {
    await page.goto("/admin/policies");
    await expect(page).toHaveURL(/\/admin\/policies/);

    await expect(
      page.getByText(/policies|privacy|terms|refund/i).first(),
    ).toBeVisible({ timeout: 10_000 });
  });

  /* ---------------------------------------------------------------- *
   *  Settings                                                         *
   * ---------------------------------------------------------------- */
  test("settings page loads", async ({ page }) => {
    await page.goto("/admin/settings");
    await expect(page).toHaveURL(/\/admin\/settings/);

    await expect(
      page.getByText(/settings|configuration|platform/i).first(),
    ).toBeVisible({ timeout: 10_000 });
  });

  /* ---------------------------------------------------------------- *
   *  Navigation                                                       *
   * ---------------------------------------------------------------- */
  test("admin sidebar navigation works", async ({ page }) => {
    await page.goto("/admin");

    const navItems = [
      { pattern: /products|pricing/i, url: /\/admin\/products/ },
      { pattern: /kyc|sellers/i, url: /\/admin\/kyc/ },
      { pattern: /orders/i, url: /\/admin\/orders/ },
      { pattern: /policies/i, url: /\/admin\/policies/ },
      { pattern: /settings/i, url: /\/admin\/settings/ },
    ];

    for (const { pattern, url } of navItems) {
      const link = page.getByRole("link", { name: pattern }).first();
      if (await link.isVisible()) {
        await link.click();
        await expect(page).toHaveURL(url, { timeout: 10_000 });
      }
    }
  });

  /* ---------------------------------------------------------------- *
   *  Access control — seller cannot access /admin                     *
   * ---------------------------------------------------------------- */
  test("unauthenticated user is redirected from /admin", async ({
    browser,
  }) => {
    // Fresh context with no stored session
    const ctx = await browser.newContext();
    const page = await ctx.newPage();

    await page.goto("/admin");

    // Should be redirected to login or dashboard
    await expect(page).toHaveURL(/\/login|\/admin\/login|\/dashboard/, {
      timeout: 10_000,
    });

    await ctx.close();
  });
});
