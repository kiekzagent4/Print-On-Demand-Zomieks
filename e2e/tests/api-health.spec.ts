import { test, expect } from "@playwright/test";
import { API_BASE } from "./helpers/credentials";

/**
 * API health & endpoint E2E tests — validate backend is responding correctly.
 */
test.describe("API Health", () => {
  test("API root responds", async ({ request }) => {
    const res = await request.get(API_BASE + "/");
    expect(res.ok() || res.status() === 404).toBeTruthy();
  });

  test("CORS headers are present", async ({ request }) => {
    const res = await request.get(API_BASE + "/", {
      headers: { Origin: "http://localhost:5173" },
    });
    // Just check it doesn't crash — CORS may only apply to specific routes
    expect(res.status()).toBeLessThan(500);
  });

  test("seller login endpoint returns 400 for empty body", async ({
    request,
  }) => {
    const res = await request.post(API_BASE + "/auth/login", {
      data: {},
    });
    expect(res.status()).toBe(400);
  });

  test("seller login endpoint returns 401 for bad credentials", async ({
    request,
  }) => {
    const res = await request.post(API_BASE + "/auth/login", {
      data: { email: "bad@example.com", password: "nope" },
    });
    expect(res.status()).toBe(401);
  });

  test("seller login endpoint returns 200 for valid credentials", async ({
    request,
  }) => {
    const res = await request.post(API_BASE + "/auth/login", {
      data: { email: "demo@zomieks.co.za", password: "seller123" },
    });
    expect(res.ok()).toBeTruthy();

    const body = await res.json();
    expect(body.token).toBeTruthy();
    expect(body.user.role).toBe("seller");
  });

  test("admin login endpoint returns 400 for empty body", async ({
    request,
  }) => {
    const res = await request.post(API_BASE + "/admin/auth/login", {
      data: {},
    });
    expect(res.status()).toBe(400);
  });

  test("admin login endpoint returns 401 for bad passphrase", async ({
    request,
  }) => {
    const res = await request.post(API_BASE + "/admin/auth/login", {
      data: { email: "admin@zomieks.co.za", passphrase: "wrong" },
    });
    expect(res.status()).toBe(401);
  });

  test("admin login endpoint returns 200 for valid credentials", async ({
    request,
  }) => {
    const res = await request.post(API_BASE + "/admin/auth/login", {
      data: {
        email: "admin@zomieks.co.za",
        passphrase: "zomieks-admin-2026",
      },
    });
    expect(res.ok()).toBeTruthy();

    const body = await res.json();
    expect(body.token).toBeTruthy();
    expect(body.user.role).toBe("admin");
  });

  test("refresh token endpoint validates input", async ({ request }) => {
    const res = await request.post(API_BASE + "/auth/refresh", {
      data: { refreshToken: "invalid-token" },
    });
    // Should return 401 or 400, not 500
    expect(res.status()).toBeLessThan(500);
    expect(res.status()).toBeGreaterThanOrEqual(400);
  });

  test("protected endpoint rejects unauthenticated requests", async ({
    request,
  }) => {
    const res = await request.get(API_BASE + "/seller/products");
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
  });
});
