import { test, expect } from "@playwright/test";

/**
 * Public pages E2E tests — no authentication required.
 */
test.describe("Public Pages", () => {
  /* ---------------------------------------------------------------- *
   *  Landing page                                                     *
   * ---------------------------------------------------------------- */
  test("landing page loads with hero content", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL("/");

    // Should render some landing page content
    await expect(
      page.getByText(/zomieks|start selling|print.on.demand|create/i).first(),
    ).toBeVisible({ timeout: 10_000 });
  });

  test("landing page has login and register links", async ({ page }) => {
    await page.goto("/");

    const loginLink = page.getByRole("link", { name: /login|sign\s?in/i }).first();
    const registerLink = page
      .getByRole("link", { name: /register|sign\s?up|get started/i })
      .first();

    // At least one should be visible
    const hasLogin = await loginLink.isVisible().catch(() => false);
    const hasRegister = await registerLink.isVisible().catch(() => false);
    expect(hasLogin || hasRegister).toBeTruthy();
  });

  /* ---------------------------------------------------------------- *
   *  Registration page                                                *
   * ---------------------------------------------------------------- */
  test("register page shows form", async ({ page }) => {
    await page.goto("/register");
    await expect(page).toHaveURL(/\/register/);

    // Should show registration form fields
    await expect(
      page.getByText(/create.*account|register|sign\s?up/i).first(),
    ).toBeVisible({ timeout: 10_000 });
  });

  /* ---------------------------------------------------------------- *
   *  Track order page                                                 *
   * ---------------------------------------------------------------- */
  test("track order page loads", async ({ page }) => {
    await page.goto("/track-order");
    await expect(page).toHaveURL(/\/track-order/);

    await expect(
      page.getByText(/track|order|status/i).first(),
    ).toBeVisible({ timeout: 10_000 });
  });

  /* ---------------------------------------------------------------- *
   *  Policy pages                                                     *
   * ---------------------------------------------------------------- */
  test.describe("Policy pages", () => {
    const policies = ["privacy", "terms", "refund", "shipping"];

    for (const type of policies) {
      test(`${type} policy page loads`, async ({ page }) => {
        await page.goto(`/policies/${type}`);

        // Should either show content or a meaningful fallback
        await expect(
          page
            .getByText(new RegExp(type, "i"))
            .or(page.getByText(/policy|coming soon|not found/i))
            .first(),
        ).toBeVisible({ timeout: 10_000 });
      });
    }
  });

  /* ---------------------------------------------------------------- *
   *  404 / catch-all                                                  *
   * ---------------------------------------------------------------- */
  test("unknown route redirects to landing", async ({ page }) => {
    await page.goto("/some-random-nonexistent-page");

    // Catch-all route should redirect to /
    await expect(page).toHaveURL("/");
  });

  /* ---------------------------------------------------------------- *
   *  Protected routes redirect when unauthenticated                   *
   * ---------------------------------------------------------------- */
  test("unauthenticated user cannot access /dashboard", async ({ page }) => {
    await page.goto("/dashboard");

    // Should redirect to login
    await expect(page).toHaveURL(/\/login/, { timeout: 10_000 });
  });

  test("unauthenticated user cannot access /dashboard/products", async ({
    page,
  }) => {
    await page.goto("/dashboard/products");

    await expect(page).toHaveURL(/\/login/, { timeout: 10_000 });
  });
});
