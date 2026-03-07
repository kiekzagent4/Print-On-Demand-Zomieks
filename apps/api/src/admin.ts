import { Hono } from "hono";
import { requireRole, getUserContext } from "./auth";
import { requireDatabase } from "./db";
import { checkRateLimit, sanitizeText } from "./security";

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

export const adminRouter = new Hono<{ Variables: Variables }>();

/* Validation bounds for platform settings */
const MAX_HOLD_PERIOD_DAYS = 90;
const MAX_PLATFORM_FEE_PERCENT = 50;
const MAX_WITHDRAWAL_ZAR = 10_000;

adminRouter.get("/admin/products", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  // P12: Cursor-based pagination for admin products
  const sellerId = context.req.query("sellerId");
  const cursor = context.req.query("cursor");
  const limit = Math.min(Math.max(Number(context.req.query("limit")) || 50, 1), 200);

  let query: string;
  let binds: unknown[];

  if (sellerId && cursor) {
    query = `SELECT id, seller_id, name, base_price, markup, status, created_at, updated_at
             FROM products WHERE seller_id = ?1 AND updated_at < ?2
             ORDER BY updated_at DESC LIMIT ?3`;
    binds = [sellerId, cursor, limit + 1];
  } else if (sellerId) {
    query = `SELECT id, seller_id, name, base_price, markup, status, created_at, updated_at
             FROM products WHERE seller_id = ?1
             ORDER BY updated_at DESC LIMIT ?2`;
    binds = [sellerId, limit + 1];
  } else if (cursor) {
    query = `SELECT id, seller_id, name, base_price, markup, status, created_at, updated_at
             FROM products WHERE updated_at < ?1
             ORDER BY updated_at DESC LIMIT ?2`;
    binds = [cursor, limit + 1];
  } else {
    query = `SELECT id, seller_id, name, base_price, markup, status, created_at, updated_at
             FROM products ORDER BY updated_at DESC LIMIT ?1`;
    binds = [limit + 1];
  }

  const result = await database.prepare(query).bind(...binds).all();
  const rows = result.results || [];
  const hasMore = rows.length > limit;
  const products = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? String((products[products.length - 1] as Record<string, unknown>).updated_at) : null;

  return context.json({ products, nextCursor });
});

adminRouter.patch("/admin/products/:id/pricing", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  // Rate limit: 30 pricing changes per minute per admin
  const usr = getUserContext(context);
  if (!checkRateLimit(`admin-pricing:${usr.id}`, 30)) {
    return context.json({ error: "Too many requests. Please wait." }, 429);
  }

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const id = sanitizeText(context.req.param("id"));
  const payload = (await context.req.json()) as {
    basePrice?: number;
    markup?: number;
  };

  // Validate pricing inputs
  if (payload.basePrice !== undefined && (!Number.isFinite(payload.basePrice) || payload.basePrice < 0)) {
    return context.json({ error: "basePrice must be a non-negative number." }, 400);
  }
  if (payload.markup !== undefined && (!Number.isFinite(payload.markup) || payload.markup < 0)) {
    return context.json({ error: "markup must be a non-negative number." }, 400);
  }

  const existing = await database
    .prepare(
      `
      SELECT id, base_price, markup
      FROM products
      WHERE id = ?1
      `
    )
    .bind(id)
    .first<Record<string, unknown>>();

  if (!existing) {
    return context.json({ error: "Product not found." }, 404);
  }

  const nextBase = payload.basePrice ?? Number(existing.base_price);
  const nextMarkup = payload.markup ?? Number(existing.markup);

  await database
    .prepare(
      `
      UPDATE products
      SET base_price = ?1,
          markup = ?2,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?3
      `
    )
    .bind(nextBase, nextMarkup, id)
    .run();

  return context.json({ ok: true, id, basePrice: nextBase, markup: nextMarkup });
});

/* ------------------------------------------------------------------ */
/*  Platform Settings                                                 */
/* ------------------------------------------------------------------ */
adminRouter.get("/admin/settings", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const row = await database
    .prepare(`SELECT * FROM platform_settings WHERE id = 'default'`)
    .first();

  return context.json({
    settings: row || {
      hold_period_days: 7,
      platform_fee_percent: 15,
      withdrawal_min_zar: 100,
    },
  });
});

adminRouter.put("/admin/settings", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  // Rate limit: 20 admin setting changes per minute per user
  const usr = getUserContext(context);
  if (!checkRateLimit(`admin-settings:${usr.id}`, 20)) {
    return context.json({ error: "Too many requests. Please wait." }, 429);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const body = await context.req.json<{
    hold_period_days?: number;
    platform_fee_percent?: number;
    withdrawal_min_zar?: number;
  }>();

  // Input validation — enforce safe numeric bounds
  if (body.hold_period_days !== undefined) {
    if (!Number.isFinite(body.hold_period_days) || body.hold_period_days < 0 || body.hold_period_days > MAX_HOLD_PERIOD_DAYS) {
      return context.json({ error: `hold_period_days must be between 0 and ${MAX_HOLD_PERIOD_DAYS}.` }, 400);
    }
  }
  if (body.platform_fee_percent !== undefined) {
    if (!Number.isFinite(body.platform_fee_percent) || body.platform_fee_percent < 0 || body.platform_fee_percent > MAX_PLATFORM_FEE_PERCENT) {
      return context.json({ error: `platform_fee_percent must be between 0 and ${MAX_PLATFORM_FEE_PERCENT}.` }, 400);
    }
  }
  if (body.withdrawal_min_zar !== undefined) {
    if (!Number.isFinite(body.withdrawal_min_zar) || body.withdrawal_min_zar < 0 || body.withdrawal_min_zar > MAX_WITHDRAWAL_ZAR) {
      return context.json({ error: `withdrawal_min_zar must be between 0 and ${MAX_WITHDRAWAL_ZAR}.` }, 400);
    }
  }

  await database
    .prepare(
      `UPDATE platform_settings
       SET hold_period_days = COALESCE(?1, hold_period_days),
           platform_fee_percent = COALESCE(?2, platform_fee_percent),
           withdrawal_min_zar = COALESCE(?3, withdrawal_min_zar)
       WHERE id = 'default'`
    )
    .bind(
      body.hold_period_days ?? null,
      body.platform_fee_percent ?? null,
      body.withdrawal_min_zar ?? null,
    )
    .run();

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  KYC Management                                                    */
/* ------------------------------------------------------------------ */
adminRouter.get("/admin/kyc", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const result = await database
    .prepare(
      `SELECT id AS seller_id, name, email, store_slug, kyc_status, created_at
       FROM sellers
       ORDER BY created_at DESC`
    )
    .all();

  return context.json({ submissions: result.results || [] });
});

adminRouter.put("/admin/kyc/:sellerId", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  // Rate limit: 30 KYC actions per minute per admin
  const usr = getUserContext(context);
  if (!checkRateLimit(`admin-kyc:${usr.id}`, 30)) {
    return context.json({ error: "Too many requests. Please wait." }, 429);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = sanitizeText(context.req.param("sellerId"));
  const body = await context.req.json<{ status: string }>();

  if (!["verified", "rejected", "pending"].includes(body.status)) {
    return context.json({ error: "Invalid status" }, 400);
  }

  await database
    .prepare(`UPDATE sellers SET kyc_status = ?1 WHERE id = ?2`)
    .bind(body.status, sellerId)
    .run();

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  Platform Policies (admin-managed)                                 */
/* ------------------------------------------------------------------ */
adminRouter.get("/admin/policies", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const row = await database
    .prepare(`SELECT privacy_policy, terms_conditions, refund_policy, updated_at FROM platform_policies WHERE id = 'default'`)
    .first();

  return context.json({
    policies: row || { privacy_policy: "", terms_conditions: "", refund_policy: "" },
  });
});

adminRouter.put("/admin/policies", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const body = await context.req.json<{
    privacy_policy?: string;
    terms_conditions?: string;
    refund_policy?: string;
  }>();

  await database
    .prepare(
      `UPDATE platform_policies
       SET privacy_policy = COALESCE(?1, privacy_policy),
           terms_conditions = COALESCE(?2, terms_conditions),
           refund_policy = COALESCE(?3, refund_policy),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = 'default'`
    )
    .bind(
      body.privacy_policy ?? null,
      body.terms_conditions ?? null,
      body.refund_policy ?? null,
    )
    .run();

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  Email Settings                                                    */
/* ------------------------------------------------------------------ */
adminRouter.get("/admin/settings/email", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const row = await database
    .prepare(`SELECT value FROM sys_settings WHERE key = 'smtp_config'`)
    .first();

  let settings = { smtp_host: "", smtp_port: "", smtp_user: "", smtp_pass: "" };
  if (row && row.value) {
    try {
      settings = JSON.parse(row.value as string);
    } catch (e) {}
  }

  return context.json(settings);
});

adminRouter.post("/admin/settings/email", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  // Rate limit: 10 email config changes per minute
  const usr = getUserContext(context);
  if (!checkRateLimit(`admin-email-settings:${usr.id}`, 10)) {
    return context.json({ error: "Too many requests. Please wait." }, 429);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const body = await context.req.json<{
    smtp_host?: string;
    smtp_port?: string;
    smtp_user?: string;
    smtp_pass?: string;
  }>();

  const value = JSON.stringify({
    smtp_host: body.smtp_host || "",
    smtp_port: body.smtp_port || "",
    smtp_user: body.smtp_user || "",
    smtp_pass: body.smtp_pass || "",
  });

  await database
    .prepare(
      `INSERT INTO sys_settings (key, value) VALUES ('smtp_config', ?1)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`
    )
    .bind(value)
    .run();

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  Ozow Settings                                                     */
/* ------------------------------------------------------------------ */
adminRouter.get("/admin/settings/ozow", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const row = await database
    .prepare(`SELECT value FROM sys_settings WHERE key = 'ozow_config'`)
    .first();

  let settings = { ozow_site_code: "", ozow_private_key: "", ozow_api_key: "", ozow_is_test: true };
  if (row && row.value) {
    try {
      settings = JSON.parse(row.value as string);
    } catch (e) {}
  }

  return context.json(settings);
});

adminRouter.post("/admin/settings/ozow", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  // Rate limit: 10 ozow config changes per minute
  const usr = getUserContext(context);
  if (!checkRateLimit(`admin-ozow-settings:${usr.id}`, 10)) {
    return context.json({ error: "Too many requests. Please wait." }, 429);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const body = await context.req.json<{
    ozow_site_code?: string;
    ozow_private_key?: string;
    ozow_api_key?: string;
    ozow_is_test?: boolean;
  }>();

  const value = JSON.stringify({
    ozow_site_code: body.ozow_site_code || "",
    ozow_private_key: body.ozow_private_key || "",
    ozow_api_key: body.ozow_api_key || "",
    ozow_is_test: body.ozow_is_test ?? true,
  });

  await database
    .prepare(
      `INSERT INTO sys_settings (key, value) VALUES ('ozow_config', ?1)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`
    )
    .bind(value)
    .run();

  return context.json({ ok: true });
});
