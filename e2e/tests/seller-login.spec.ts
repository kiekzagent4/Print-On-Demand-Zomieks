import { test, expect } from "@playwright/test";
import { SELLER, API_BASE } from "./helpers/credentials";

test.describe("Seller Login", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/login");
  });

  test("shows login form with correct fields", async ({ page }) => {
    await expect(page.locator("#email")).toBeVisible();
    await expect(page.locator("#password")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /sign in/i }),
    ).toBeVisible();
  });

  test("successful login redirects to /dashboard", async ({ page }) => {
    await page.fill("#email", SELLER.email);
    await page.fill("#password", SELLER.password);
    await page.getByRole("button", { name: /sign in/i }).click();

    await page.waitForURL("**/dashboard**", { timeout: 15_000 });
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test("shows error for wrong password", async ({ page }) => {
    await page.fill("#email", SELLER.email);
    await page.fill("#password", "wrongpassword");
    await page.getByRole("button", { name: /sign in/i }).click();

    // Should show an error message, NOT redirect
    await expect(page.getByText(/invalid|incorrect|unauthorized/i)).toBeVisible({
      timeout: 10_000,
    });
    await expect(page).toHaveURL(/\/login/);
  });

  test("shows error for empty email", async ({ page }) => {
    await page.fill("#password", "anypassword");
    await page.getByRole("button", { name: /sign in/i }).click();

    await expect(page.getByText(/email.*required/i)).toBeVisible({
      timeout: 5_000,
    });
  });

  test("shows error for non-existent user", async ({ page }) => {
    await page.fill("#email", "nobody@example.com");
    await page.fill("#password", "anypassword");
    await page.getByRole("button", { name: /sign in/i }).click();

    await expect(page.getByText(/invalid|not found|unauthorized/i)).toBeVisible({
      timeout: 10_000,
    });
  });

  test("register link navigates to /register", async ({ page }) => {
    await page.getByText(/create one/i).click();
    await expect(page).toHaveURL(/\/register/);
  });

  test("auth works via cookies after login", async ({ page }) => {
    await page.fill("#email", SELLER.email);
    await page.fill("#password", SELLER.password);
    await page.getByRole("button", { name: /sign in/i }).click();

    await page.waitForURL("**/dashboard**", { timeout: 15_000 });

    // Verify auth works by checking cookies are set (HttpOnly cookies
    // aren't readable from JS, so we verify via an authenticated API call)
    const res = await page.request.get(`${API_BASE}/auth/me`);
    expect(res.ok()).toBeTruthy();
    const data = await res.json();
    expect(data.user).toBeTruthy();
    expect(data.user.role).toBe("seller");
  });
});
