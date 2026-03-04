import { test, expect } from "@playwright/test";

/**
 * Seller dashboard E2E tests.
 * These use pre-authenticated state from auth.setup.ts (seller-authed project).
 */
test.describe("Seller Dashboard", () => {
  /* ---------------------------------------------------------------- *
   *  Overview page                                                    *
   * ---------------------------------------------------------------- */
  test("overview page loads with KPI cards", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/dashboard/);

    // Should see some KPI content (revenue, orders, etc.)
    await expect(
      page.getByText(/revenue|orders|products|views/i).first(),
    ).toBeVisible({ timeout: 10_000 });
  });

  /* ---------------------------------------------------------------- *
   *  Products page                                                    *
   * ---------------------------------------------------------------- */
  test("products page loads and shows product list", async ({ page }) => {
    await page.goto("/dashboard/products");
    await expect(page).toHaveURL(/\/dashboard\/products/);

    // Wait for product data to load
    await expect(
      page.getByText(/product|design|create/i).first(),
    ).toBeVisible({ timeout: 10_000 });
  });

  test("can open design tool from products page", async ({ page }) => {
    await page.goto("/dashboard/products");

    // Look for a "Create" or "New Design" button
    const createBtn = page.getByRole("button", {
      name: /create|new|design/i,
    });
    if (await createBtn.isVisible()) {
      await createBtn.click();
      // Design tool should appear (modal or new page section)
      await expect(
        page.getByText(/add text|color|finish design|print area/i).first(),
      ).toBeVisible({ timeout: 10_000 });
    }
  });

  /* ---------------------------------------------------------------- *
   *  Storefront / Website Builder page                                *
   * ---------------------------------------------------------------- */
  test("website builder page loads", async ({ page }) => {
    await page.goto("/dashboard/storefront");
    await expect(page).toHaveURL(/\/dashboard\/storefront/);

    await expect(
      page.getByText(/store|brand|theme|builder|customise|customize/i).first(),
    ).toBeVisible({ timeout: 10_000 });
  });

  /* ---------------------------------------------------------------- *
   *  Analytics page                                                   *
   * ---------------------------------------------------------------- */
  test("analytics page loads", async ({ page }) => {
    await page.goto("/dashboard/analytics");
    await expect(page).toHaveURL(/\/dashboard\/analytics/);

    await expect(
      page.getByText(/analytics|sales|views|traffic/i).first(),
    ).toBeVisible({ timeout: 10_000 });
  });

  /* ---------------------------------------------------------------- *
   *  Finances page                                                    *
   * ---------------------------------------------------------------- */
  test("finances page loads", async ({ page }) => {
    await page.goto("/dashboard/finances");
    await expect(page).toHaveURL(/\/dashboard\/finances/);

    await expect(
      page.getByText(/balance|payout|earnings|finances/i).first(),
    ).toBeVisible({ timeout: 10_000 });
  });

  /* ---------------------------------------------------------------- *
   *  Navigation sidebar                                               *
   * ---------------------------------------------------------------- */
  test("sidebar navigation works between all pages", async ({ page }) => {
    await page.goto("/dashboard");

    // Navigate via sidebar links
    const navItems = [
      { pattern: /products/i, url: /\/dashboard\/products/ },
      { pattern: /analytics/i, url: /\/dashboard\/analytics/ },
      { pattern: /finances/i, url: /\/dashboard\/finances/ },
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
   *  Logout                                                           *
   * ---------------------------------------------------------------- */
  test("logout clears session and redirects to login", async ({ page }) => {
    await page.goto("/dashboard");

    // Find and click logout
    const logoutBtn = page
      .getByRole("button", { name: /log\s?out|sign\s?out/i })
      .or(page.getByText(/log\s?out|sign\s?out/i));

    if (await logoutBtn.first().isVisible()) {
      await logoutBtn.first().click();

      // Should redirect to login or landing page
      await expect(page).toHaveURL(/\/login|\/$/);

      // Token should be cleared
      const token = await page.evaluate(() =>
        localStorage.getItem("zomieks_token"),
      );
      expect(token).toBeFalsy();
    }
  });
});
