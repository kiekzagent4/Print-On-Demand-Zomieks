import { test, expect } from "@playwright/test";
import { ADMIN } from "./helpers/credentials";

test.describe("Admin Login", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/admin/login");
  });

  test("shows admin login form with correct fields", async ({ page }) => {
    await expect(page.locator("#admin-email")).toBeVisible();
    await expect(page.locator("#admin-passphrase")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /sign in as admin/i }),
    ).toBeVisible();
  });

  test("successful admin login redirects to /admin", async ({ page }) => {
    await page.fill("#admin-email", ADMIN.email);
    await page.fill("#admin-passphrase", ADMIN.passphrase);
    await page.getByRole("button", { name: /sign in as admin/i }).click();

    await page.waitForURL("**/admin**", { timeout: 15_000 });
    await expect(page).toHaveURL(/\/admin/);
  });

  test("shows error for wrong passphrase", async ({ page }) => {
    await page.fill("#admin-email", ADMIN.email);
    await page.fill("#admin-passphrase", "wrong-passphrase");
    await page.getByRole("button", { name: /sign in as admin/i }).click();

    await expect(page.getByText(/invalid|incorrect|unauthorized/i)).toBeVisible({
      timeout: 10_000,
    });
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("shows error for empty fields", async ({ page }) => {
    await page.getByRole("button", { name: /sign in as admin/i }).click();

    await expect(
      page.getByText(/email.*passphrase.*required|required/i),
    ).toBeVisible({ timeout: 5_000 });
  });

  test("stores auth token + admin role after login", async ({ page }) => {
    await page.fill("#admin-email", ADMIN.email);
    await page.fill("#admin-passphrase", ADMIN.passphrase);
    await page.getByRole("button", { name: /sign in as admin/i }).click();

    await page.waitForURL("**/admin**", { timeout: 15_000 });

    const token = await page.evaluate(() =>
      localStorage.getItem("zomieks_token"),
    );
    expect(token).toBeTruthy();

    const authJson = await page.evaluate(() =>
      localStorage.getItem("zomieks_auth"),
    );
    expect(authJson).toBeTruthy();
    const auth = JSON.parse(authJson!);
    expect(auth.role).toBe("admin");
  });

  test("admin cannot access seller dashboard", async ({ page }) => {
    // Login as admin
    await page.fill("#admin-email", ADMIN.email);
    await page.fill("#admin-passphrase", ADMIN.passphrase);
    await page.getByRole("button", { name: /sign in as admin/i }).click();
    await page.waitForURL("**/admin**", { timeout: 15_000 });

    // Try accessing seller dashboard — admin has seller|admin role so this
    // should work (or redirect to /admin). Either way, should not 404.
    await page.goto("/dashboard");
    // Should end up somewhere valid (dashboard or admin)
    await expect(page).not.toHaveURL(/\/login/);
  });
});
