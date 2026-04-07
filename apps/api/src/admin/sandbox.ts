import { Hono } from "hono";
import { requireRole, getUserContext } from "../auth";
import { requireDatabase } from "../db";
import { hashPassword, createJWT, createRefreshToken } from "../security";
import { setAuthCookies } from "../cookies";

type SandboxEnv = {
  JWT_SECRET?: string;
  DB?: D1Database;
};

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

export const sandboxRouter = new Hono<{ Bindings: SandboxEnv; Variables: Variables }>();

/* ------------------------------------------------------------------ */
/*  POST /admin/sandbox — Create a sandbox seller account              */
/* ------------------------------------------------------------------ */
sandboxRouter.post("/admin/sandbox", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const body = await context.req.json<{
    name: string;
    email: string;
    password: string;
    storeSlug: string;
  }>();

  if (!body.name || !body.email || !body.password || !body.storeSlug) {
    return context.json({ error: "name, email, password, and storeSlug are required." }, 400);
  }

  const id = crypto.randomUUID();
  const passwordHash = await hashPassword(body.password);
  const now = new Date().toISOString();

  try {
    // Create seller with is_sandbox = true
    // kyc_status CHECK constraint only allows: pending, approved, rejected
    await database
      .prepare(
        `INSERT INTO sellers (id, email, name, store_slug, password_hash, role, is_sandbox, kyc_status, is_email_verified, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, 'seller', TRUE, 'approved', TRUE, ?6)`
      )
      .bind(id, body.email.toLowerCase().trim(), body.name, body.storeSlug.toLowerCase().trim(), passwordHash, now)
      .run();

    // Create subscription (Pro plan for demo)
    await database
      .prepare(
        `INSERT OR IGNORE INTO seller_subscriptions (seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit, current_period_end)
         VALUES (?1, 'pro', 'active', 'monthly', 299, 500, datetime('now', '+1 year'))`
      )
      .bind(id)
      .run();

    // Create balance
    await database
      .prepare(
        `INSERT OR IGNORE INTO seller_balances (seller_id, available_amount, pending_amount)
         VALUES (?1, 0, 0)`
      )
      .bind(id)
      .run();

    // Create storefront settings with proper defaults
    const defaultMenu = JSON.stringify({ items: [{ label: "Home", url: "/" }, { label: "Products", url: "/products" }, { label: "Track Order", url: "/track" }] });
    const defaultBanner = JSON.stringify({ headline: body.name, subheadline: "Welcome to our store" });
    const defaultProducts = JSON.stringify({ title: "Our Products", columns: 3 });
    const defaultFooter = JSON.stringify({ text: `\u00A9 ${new Date().getFullYear()} ${body.name}` });
    await database
      .prepare(
        `INSERT OR IGNORE INTO storefront_settings (seller_id, menu_json, banner_json, products_json, footer_json)
         VALUES (?1, ?2, ?3, ?4, ?5)`
      )
      .bind(id, defaultMenu, defaultBanner, defaultProducts, defaultFooter)
      .run();

    // Create sandbox overrides with default fake data matching /seller/analytics response
    const defaultAnalytics = {
      totalRevenue: 18650,
      totalEarnings: 8715,
      totalOrders: 47,
      totalProducts: 12,
      averageOrderValue: 396.81,
      conversionRate: 2.4,
      topProducts: [
        { name: "Badass Bikers Tee", sales: 18, revenue: 5580 },
        { name: "Forex Robot Tee", sales: 12, revenue: 4440 },
        { name: "Sunset Vibes", sales: 9, revenue: 2790 },
      ],
      revenueOverTime: [
        { date: "2026-03-28", revenue: 1240, orders: 4 },
        { date: "2026-03-29", revenue: 2100, orders: 6 },
        { date: "2026-03-30", revenue: 1860, orders: 5 },
        { date: "2026-03-31", revenue: 3200, orders: 9 },
        { date: "2026-04-01", revenue: 2450, orders: 7 },
        { date: "2026-04-02", revenue: 4100, orders: 10 },
        { date: "2026-04-03", revenue: 3700, orders: 6 },
      ],
      ordersByStatus: [
        { status: "paid", count: 12 },
        { status: "processing", count: 8 },
        { status: "shipped", count: 15 },
        { status: "delivered", count: 10 },
        { status: "cancelled", count: 2 },
      ],
    };

    const defaultFinances = {
      availableBalance: 4250,
      pendingBalance: 1380,
      totalWithdrawn: 3085,
      lifetimeEarnings: 8715,
    };

    await database
      .prepare(
        `INSERT OR IGNORE INTO sandbox_overrides (seller_id, analytics_json, finances_json)
         VALUES (?1, ?2, ?3)`
      )
      .bind(id, JSON.stringify(defaultAnalytics), JSON.stringify(defaultFinances))
      .run();

    return context.json({
      ok: true,
      seller: { id, name: body.name, email: body.email, storeSlug: body.storeSlug },
    }, 201);
  } catch (err: unknown) {
    if (err instanceof Error && err.message?.includes("UNIQUE constraint")) {
      return context.json({ error: "Email or store slug already exists." }, 409);
    }
    console.error("Failed to create sandbox seller:", err);
    return context.json({ error: "Failed to create sandbox seller." }, 500);
  }
});

/* ------------------------------------------------------------------ */
/*  GET /admin/sandbox — List all sandbox sellers                      */
/* ------------------------------------------------------------------ */
sandboxRouter.get("/admin/sandbox", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const result = await database
    .prepare(
      `SELECT s.id, s.name, s.email, s.store_slug, s.kyc_status, s.created_at,
              so.analytics_json, so.finances_json
       FROM sellers s
       LEFT JOIN sandbox_overrides so ON so.seller_id = s.id
       WHERE s.is_sandbox = TRUE
       ORDER BY s.created_at DESC`
    )
    .all();

  return context.json({ sellers: result.results || [] });
});

/* ------------------------------------------------------------------ */
/*  GET /admin/sandbox/:sellerId — Get sandbox overrides               */
/* ------------------------------------------------------------------ */
sandboxRouter.get("/admin/sandbox/:sellerId", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("sellerId");

  const seller = await database
    .prepare("SELECT id, name, email, store_slug, is_sandbox FROM sellers WHERE id = ?1")
    .bind(sellerId)
    .first();
  if (!seller) return context.json({ error: "Seller not found." }, 404);

  const overrides = await database
    .prepare("SELECT analytics_json, finances_json FROM sandbox_overrides WHERE seller_id = ?1")
    .bind(sellerId)
    .first<Record<string, unknown>>();

  let analytics = {};
  let finances = {};
  try {
    if (overrides?.analytics_json) analytics = JSON.parse(String(overrides.analytics_json));
    if (overrides?.finances_json) finances = JSON.parse(String(overrides.finances_json));
  } catch { /* ignore parse errors */ }

  return context.json({ seller, analytics, finances });
});

/* ------------------------------------------------------------------ */
/*  PUT /admin/sandbox/:sellerId — Update sandbox overrides            */
/* ------------------------------------------------------------------ */
sandboxRouter.put("/admin/sandbox/:sellerId", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("sellerId");
  const body = await context.req.json<{
    analytics?: Record<string, unknown>;
    finances?: Record<string, unknown>;
  }>();

  // Verify seller is sandbox
  const seller = await database
    .prepare("SELECT id, is_sandbox FROM sellers WHERE id = ?1")
    .bind(sellerId)
    .first<Record<string, unknown>>();
  if (!seller) return context.json({ error: "Seller not found." }, 404);
  if (!seller.is_sandbox) return context.json({ error: "Seller is not a sandbox account." }, 400);

  // Update sandbox overrides
  await database
    .prepare(
      `INSERT INTO sandbox_overrides (seller_id, analytics_json, finances_json, updated_at)
       VALUES (?1, ?2, ?3, CURRENT_TIMESTAMP)
       ON CONFLICT(seller_id) DO UPDATE SET
         analytics_json = ?2,
         finances_json = ?3,
         updated_at = CURRENT_TIMESTAMP`
    )
    .bind(sellerId, JSON.stringify(body.analytics || {}), JSON.stringify(body.finances || {}))
    .run();

  // Also update seller_balances to match finance overrides
  if (body.finances) {
    const f = body.finances as Record<string, number>;
    if (f.availableBalance !== undefined || f.pendingBalance !== undefined) {
      await database
        .prepare(
          `UPDATE seller_balances SET
            available_amount = COALESCE(?2, available_amount),
            pending_amount = COALESCE(?3, pending_amount),
            updated_at = CURRENT_TIMESTAMP
          WHERE seller_id = ?1`
        )
        .bind(sellerId, f.availableBalance ?? null, f.pendingBalance ?? null)
        .run();
    }
  }

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  PUT /admin/sandbox/:sellerId/toggle — Enable/disable sandbox mode  */
/* ------------------------------------------------------------------ */
sandboxRouter.put("/admin/sandbox/:sellerId/toggle", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("sellerId");
  const body = await context.req.json<{ enabled: boolean }>();

  await database
    .prepare("UPDATE sellers SET is_sandbox = ?1 WHERE id = ?2")
    .bind(body.enabled ? 1 : 0, sellerId)
    .run();

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  POST /admin/sandbox/:sellerId/impersonate — Quick login as seller  */
/* ------------------------------------------------------------------ */
sandboxRouter.post("/admin/sandbox/:sellerId/impersonate", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("sellerId");
  const seller = await database
    .prepare("SELECT id, email, name, store_slug, is_sandbox FROM sellers WHERE id = ?1")
    .bind(sellerId)
    .first<Record<string, unknown>>();

  if (!seller) return context.json({ error: "Seller not found." }, 404);
  if (!seller.is_sandbox) return context.json({ error: "Can only impersonate sandbox sellers." }, 403);

  const jwtSecret = context.env.JWT_SECRET;
  if (!jwtSecret) return context.json({ error: "Server misconfiguration." }, 500);

  const token = await createJWT(
    { sub: String(seller.id), role: "seller", email: String(seller.email), name: String(seller.name || ""), storeSlug: String(seller.store_slug || "") },
    jwtSecret,
  );
  const refreshToken = await createRefreshToken({ sub: String(seller.id), role: "seller" }, jwtSecret);

  // Set auth cookies so the seller dashboard auto-authenticates
  setAuthCookies(context, token, refreshToken);

  return context.json({
    token,
    refreshToken,
    user: {
      id: String(seller.id),
      email: String(seller.email),
      role: "seller",
      name: String(seller.name || ""),
      storeSlug: String(seller.store_slug || ""),
      isEmailVerified: true,
      isSandbox: true,
    },
  });
});

/* ------------------------------------------------------------------ */
/*  DELETE /admin/sandbox/:sellerId — Delete sandbox seller            */
/* ------------------------------------------------------------------ */
sandboxRouter.delete("/admin/sandbox/:sellerId", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("sellerId");
  const seller = await database.prepare("SELECT is_sandbox FROM sellers WHERE id = ?1").bind(sellerId).first<Record<string, unknown>>();
  if (!seller?.is_sandbox) return context.json({ error: "Can only delete sandbox sellers." }, 403);

  await database.batch([
    database.prepare("DELETE FROM sandbox_overrides WHERE seller_id = ?1").bind(sellerId),
    database.prepare("DELETE FROM seller_subscriptions WHERE seller_id = ?1").bind(sellerId),
    database.prepare("DELETE FROM seller_balances WHERE seller_id = ?1").bind(sellerId),
    database.prepare("DELETE FROM storefront_settings WHERE seller_id = ?1").bind(sellerId),
    database.prepare("DELETE FROM products WHERE seller_id = ?1").bind(sellerId),
    database.prepare("DELETE FROM sellers WHERE id = ?1").bind(sellerId),
  ]);

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  POST /admin/sandbox/:sellerId/duplicate — Clone sandbox seller     */
/* ------------------------------------------------------------------ */
sandboxRouter.post("/admin/sandbox/:sellerId/duplicate", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("sellerId");
  const seller = await database.prepare("SELECT name, email, store_slug, password_hash, is_sandbox FROM sellers WHERE id = ?1").bind(sellerId).first<Record<string, unknown>>();
  if (!seller?.is_sandbox) return context.json({ error: "Can only duplicate sandbox sellers." }, 403);

  const newId = crypto.randomUUID();
  const suffix = Date.now().toString(36).slice(-4);
  const newSlug = `${String(seller.store_slug)}-${suffix}`;
  const newEmail = String(seller.email).replace("@", `+${suffix}@`);

  const defaultMenu = JSON.stringify({ items: [{ label: "Home", url: "/" }, { label: "Products", url: "/products" }, { label: "Track Order", url: "/track" }] });
  const defaultBanner = JSON.stringify({ headline: String(seller.name), subheadline: "Welcome to our store" });
  const defaultProducts = JSON.stringify({ title: "Our Products", columns: 3 });
  const defaultFooter = JSON.stringify({ text: `\u00A9 ${new Date().getFullYear()} ${String(seller.name)}` });

  // Copy overrides
  const overrides = await database.prepare("SELECT analytics_json, finances_json FROM sandbox_overrides WHERE seller_id = ?1").bind(sellerId).first<Record<string, unknown>>();

  await database.batch([
    database.prepare(
      `INSERT INTO sellers (id, email, name, store_slug, password_hash, role, is_sandbox, kyc_status, is_email_verified, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, 'seller', TRUE, 'approved', TRUE, datetime('now'))`
    ).bind(newId, newEmail, String(seller.name), newSlug, String(seller.password_hash)),
    database.prepare(
      `INSERT OR IGNORE INTO seller_subscriptions (seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit, current_period_end)
       VALUES (?1, 'pro', 'active', 'monthly', 299, 500, datetime('now', '+1 year'))`
    ).bind(newId),
    database.prepare("INSERT OR IGNORE INTO seller_balances (seller_id, available_amount, pending_amount) VALUES (?1, 0, 0)").bind(newId),
    database.prepare("INSERT OR IGNORE INTO storefront_settings (seller_id, menu_json, banner_json, products_json, footer_json) VALUES (?1, ?2, ?3, ?4, ?5)")
      .bind(newId, defaultMenu, defaultBanner, defaultProducts, defaultFooter),
    database.prepare("INSERT OR IGNORE INTO sandbox_overrides (seller_id, analytics_json, finances_json) VALUES (?1, ?2, ?3)")
      .bind(newId, overrides?.analytics_json ? String(overrides.analytics_json) : "{}", overrides?.finances_json ? String(overrides.finances_json) : "{}"),
  ]);

  return context.json({ ok: true, seller: { id: newId, name: String(seller.name), email: newEmail, storeSlug: newSlug } }, 201);
});
