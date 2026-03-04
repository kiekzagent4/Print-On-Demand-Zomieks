import { test as setup, expect } from "@playwright/test";
import { SELLER, ADMIN } from "./helpers/credentials";
import path from "node:path";

const SELLER_STORAGE = path.join(__dirname, ".auth/seller.json");
const ADMIN_STORAGE = path.join(__dirname, ".auth/admin.json");

/**
 * Seller auth setup — logs in and persists session for reuse.
 * Tag: @seller-setup
 */
setup("authenticate as seller @seller-setup", async ({ page }) => {
  await page.goto("/login");
  await page.fill("#email", SELLER.email);
  await page.fill("#password", SELLER.password);
  await page.getByRole("button", { name: /sign in/i }).click();

  // Wait for redirect to dashboard
  await page.waitForURL("**/dashboard**", { timeout: 15_000 });
  await expect(page).toHaveURL(/\/dashboard/);

  // Persist the authenticated state
  await page.context().storageState({ path: SELLER_STORAGE });
});

/**
 * Admin auth setup — logs in and persists session for reuse.
 * Tag: @admin-setup
 */
setup("authenticate as admin @admin-setup", async ({ page }) => {
  await page.goto("/admin/login");
  await page.fill("#admin-email", ADMIN.email);
  await page.fill("#admin-passphrase", ADMIN.passphrase);
  await page.getByRole("button", { name: /sign in as admin/i }).click();

  // Wait for redirect to admin dashboard
  await page.waitForURL("**/admin**", { timeout: 15_000 });
  await expect(page).toHaveURL(/\/admin/);

  // Persist the authenticated state
  await page.context().storageState({ path: ADMIN_STORAGE });
});
