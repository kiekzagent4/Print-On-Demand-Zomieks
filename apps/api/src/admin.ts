import { Hono } from "hono";
import { requireRole, getUserContext } from "./auth";
import { requireDatabase } from "./db";
import { checkRateLimit, sanitizeText } from "./security";
import { parsePaginationParams, decodeCursor, buildPaginatedResponse } from "./pagination";
import { kvCacheInvalidate } from "./kv-cache";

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
const MAX_BASE_PRICE_ZAR = 2_000;
const MAX_SHIPPING_ZAR = 1_000;
const MAX_VAT_PERCENT = 25;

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
  const searchQuery = context.req.query("q")?.trim();
  const limit = Math.min(Math.max(Number(context.req.query("limit")) || 50, 1), 200);

  const searchClause = searchQuery ? " AND name LIKE ?" : "";
  let query: string;
  let binds: unknown[];

  if (sellerId && cursor) {
    query = `SELECT id, seller_id, name, base_price, markup, status, created_at, updated_at
             FROM products WHERE seller_id = ?1 AND updated_at < ?2${searchClause}
             ORDER BY updated_at DESC LIMIT ?${searchQuery ? "4" : "3"}`;
    binds = searchQuery ? [sellerId, cursor, `%${searchQuery}%`, limit + 1] : [sellerId, cursor, limit + 1];
  } else if (sellerId) {
    query = `SELECT id, seller_id, name, base_price, markup, status, created_at, updated_at
             FROM products WHERE seller_id = ?1${searchClause}
             ORDER BY updated_at DESC LIMIT ?${searchQuery ? "3" : "2"}`;
    binds = searchQuery ? [sellerId, `%${searchQuery}%`, limit + 1] : [sellerId, limit + 1];
  } else if (cursor) {
    query = `SELECT id, seller_id, name, base_price, markup, status, created_at, updated_at
             FROM products WHERE updated_at < ?1${searchClause}
             ORDER BY updated_at DESC LIMIT ?${searchQuery ? "3" : "2"}`;
    binds = searchQuery ? [cursor, `%${searchQuery}%`, limit + 1] : [cursor, limit + 1];
  } else {
    query = `SELECT id, seller_id, name, base_price, markup, status, created_at, updated_at
             FROM products WHERE 1=1${searchClause}
             ORDER BY updated_at DESC LIMIT ?${searchQuery ? "2" : "1"}`;
    binds = searchQuery ? [`%${searchQuery}%`, limit + 1] : [limit + 1];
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
  if (!(await checkRateLimit(`admin-pricing:${usr.id}`, 30))) {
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

  const rows = await database
    .prepare(`SELECT key, value FROM platform_settings WHERE key IN ('hold_period_days', 'platform_fee_percent', 'withdrawal_min_zar', 'base_price_zar', 'shipping_flat_zar', 'vat_rate_percent')`)
    .all();

  const defaults: Record<string, number> = {
    hold_period_days: 7,
    platform_fee_percent: 15,
    withdrawal_min_zar: 100,
    base_price_zar: 231,
    shipping_flat_zar: 100,
    vat_rate_percent: 15,
  };

  const settings: Record<string, number> = { ...defaults };
  for (const r of (rows.results || []) as { key: string; value: string }[]) {
    settings[r.key] = Number(r.value);
  }

  return context.json({ settings });
});

adminRouter.put("/admin/settings", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  // Rate limit: 20 admin setting changes per minute per user
  const usr = getUserContext(context);
  if (!(await checkRateLimit(`admin-settings:${usr.id}`, 20))) {
    return context.json({ error: "Too many requests. Please wait." }, 429);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const body = await context.req.json<{
    hold_period_days?: number;
    platform_fee_percent?: number;
    withdrawal_min_zar?: number;
    base_price_zar?: number;
    shipping_flat_zar?: number;
    vat_rate_percent?: number;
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
  if (body.base_price_zar !== undefined) {
    if (!Number.isFinite(body.base_price_zar) || body.base_price_zar < 0 || body.base_price_zar > MAX_BASE_PRICE_ZAR) {
      return context.json({ error: `base_price_zar must be between 0 and ${MAX_BASE_PRICE_ZAR}.` }, 400);
    }
  }
  if (body.shipping_flat_zar !== undefined) {
    if (!Number.isFinite(body.shipping_flat_zar) || body.shipping_flat_zar < 0 || body.shipping_flat_zar > MAX_SHIPPING_ZAR) {
      return context.json({ error: `shipping_flat_zar must be between 0 and ${MAX_SHIPPING_ZAR}.` }, 400);
    }
  }
  if (body.vat_rate_percent !== undefined) {
    if (!Number.isFinite(body.vat_rate_percent) || body.vat_rate_percent < 0 || body.vat_rate_percent > MAX_VAT_PERCENT) {
      return context.json({ error: `vat_rate_percent must be between 0 and ${MAX_VAT_PERCENT}.` }, 400);
    }
  }

  const updates: { key: string; value: string }[] = [];
  if (body.hold_period_days !== undefined) updates.push({ key: "hold_period_days", value: String(body.hold_period_days) });
  if (body.platform_fee_percent !== undefined) updates.push({ key: "platform_fee_percent", value: String(body.platform_fee_percent) });
  if (body.withdrawal_min_zar !== undefined) updates.push({ key: "withdrawal_min_zar", value: String(body.withdrawal_min_zar) });
  if (body.base_price_zar !== undefined) updates.push({ key: "base_price_zar", value: String(body.base_price_zar) });
  if (body.shipping_flat_zar !== undefined) updates.push({ key: "shipping_flat_zar", value: String(body.shipping_flat_zar) });
  if (body.vat_rate_percent !== undefined) updates.push({ key: "vat_rate_percent", value: String(body.vat_rate_percent) });

  if (updates.length > 0) {
    // Batch all settings updates in a single D1 round-trip
    await database.batch(
      updates.map((u) =>
        database
          .prepare(`INSERT INTO platform_settings (key, value, updated_at) VALUES (?1, ?2, CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value = ?2, updated_at = CURRENT_TIMESTAMP`)
          .bind(u.key, u.value)
      )
    );
    // Invalidate KV caches that depend on platform settings
    const kv = (context.env as Record<string, unknown>).CONFIG_CACHE as KVNamespace | undefined;
    await kvCacheInvalidate(kv, "pricing-settings");
  }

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
      `SELECT s.id AS seller_id, s.name, s.email, s.store_slug, s.kyc_status, s.created_at,
              k.full_name, k.id_number, k.id_document_key, k.selfie_key, k.rejection_reason,
              k.status AS kyc_profile_status, k.reviewed_at
       FROM sellers s
       LEFT JOIN kyc_profiles k ON k.seller_id = s.id
       ORDER BY s.created_at DESC`
    )
    .all();

  return context.json({ submissions: result.results || [] });
});

adminRouter.put("/admin/kyc/:sellerId", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  // Rate limit: 30 KYC actions per minute per admin
  const usr = getUserContext(context);
  if (!(await checkRateLimit(`admin-kyc:${usr.id}`, 30))) {
    return context.json({ error: "Too many requests. Please wait." }, 429);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = sanitizeText(context.req.param("sellerId"));
  const body = await context.req.json<{ status: string; rejectionReason?: string }>();

  if (!["verified", "rejected", "pending"].includes(body.status)) {
    return context.json({ error: "Invalid status" }, 400);
  }

  await database
    .prepare(`UPDATE sellers SET kyc_status = ?1 WHERE id = ?2`)
    .bind(body.status, sellerId)
    .run();

  // Also update kyc_profiles if exists
  await database
    .prepare(
      `UPDATE kyc_profiles SET status = ?1, rejection_reason = ?3, reviewed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2`
    )
    .bind(body.status, sellerId, body.status === "rejected" ? (body.rejectionReason || null) : null)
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
    } catch (e) {
      console.error("[admin:email-settings] JSON parse failed:", (e as Error)?.message || e);
    }
  }

  return context.json(settings);
});

adminRouter.post("/admin/settings/email", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  // Rate limit: 10 email config changes per minute
  const usr = getUserContext(context);
  if (!(await checkRateLimit(`admin-email-settings:${usr.id}`, 10))) {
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
    } catch (e) {
      console.error("[admin:ozow-settings] JSON parse failed:", (e as Error)?.message || e);
    }
  }

  return context.json(settings);
});

adminRouter.post("/admin/settings/ozow", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  // Rate limit: 10 ozow config changes per minute
  const usr = getUserContext(context);
  if (!(await checkRateLimit(`admin-ozow-settings:${usr.id}`, 10))) {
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

/* ------------------------------------------------------------------ */
/*  Product Templates (admin-managed mockups + safezones)             */
/* ------------------------------------------------------------------ */

/** GET /admin/templates — list all templates with their views and colors */
adminRouter.get("/admin/templates", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const [templatesRes, viewsRes, colorsRes, sizesRes] = await Promise.all([
    database.prepare(`SELECT id, name, description, base_price_zar, created_at FROM product_templates ORDER BY created_at DESC`).all(),
    database.prepare(`SELECT id, template_id, view_name, mockup_url, safezone_json, created_at FROM product_views ORDER BY created_at ASC`).all(),
    database.prepare(`SELECT id, template_id, color_name, hex_code, created_at FROM fabric_palettes ORDER BY created_at ASC`).all(),
    database.prepare(`SELECT id, template_id, size_code, display_name, sort_order FROM template_sizes ORDER BY sort_order ASC`).all(),
  ]);

  const templates = templatesRes.results || [];
  const views = viewsRes.results || [];
  const colors = colorsRes.results || [];
  const sizes = sizesRes.results || [];

  const viewsByTemplate: Record<string, unknown[]> = {};
  for (const v of views) {
    const tid = (v as Record<string, unknown>).template_id as string;
    if (!viewsByTemplate[tid]) viewsByTemplate[tid] = [];
    viewsByTemplate[tid].push(v);
  }

  const colorsByTemplate: Record<string, unknown[]> = {};
  for (const c of colors) {
    const tid = (c as Record<string, unknown>).template_id as string;
    if (!colorsByTemplate[tid]) colorsByTemplate[tid] = [];
    colorsByTemplate[tid].push(c);
  }

  const sizesByTemplate: Record<string, unknown[]> = {};
  for (const s of sizes) {
    const tid = (s as Record<string, unknown>).template_id as string;
    if (!sizesByTemplate[tid]) sizesByTemplate[tid] = [];
    sizesByTemplate[tid].push(s);
  }

  const result = templates.map((t) => {
    const tid = (t as Record<string, unknown>).id as string;
    return { ...(t as object), views: viewsByTemplate[tid] || [], colors: colorsByTemplate[tid] || [], sizes: sizesByTemplate[tid] || [] };
  });

  return context.json({ templates: result });
});

/** POST /admin/templates — create a new product template */
adminRouter.post("/admin/templates", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const usr = getUserContext(context);
  if (!(await checkRateLimit(`admin-templates:${usr.id}`, 30))) {
    return context.json({ error: "Too many requests. Please wait." }, 429);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const body = await context.req.json<{ name?: string; description?: string }>();

  const name = sanitizeText(body.name || "").trim();
  if (!name || name.length < 2) {
    return context.json({ error: "Template name must be at least 2 characters." }, 400);
  }
  if (name.length > 120) {
    return context.json({ error: "Template name must be under 120 characters." }, 400);
  }

  const description = sanitizeText(body.description || "").trim().slice(0, 500);
  const id = crypto.randomUUID();

  await database
    .prepare(`INSERT INTO product_templates (id, name, description) VALUES (?1, ?2, ?3)`)
    .bind(id, name, description || null)
    .run();

  return context.json({ ok: true, id, name, description }, 201);
});

/** DELETE /admin/templates/:id — remove a template (cascade deletes views) */
adminRouter.delete("/admin/templates/:id", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const id = sanitizeText(context.req.param("id"));
  const existing = await database
    .prepare(`SELECT id FROM product_templates WHERE id = ?1`)
    .bind(id)
    .first();

  if (!existing) return context.json({ error: "Template not found." }, 404);

  await database.prepare(`DELETE FROM product_templates WHERE id = ?1`).bind(id).run();

  return context.json({ ok: true });
});

/** POST /admin/templates/:id/views — add a view with mockup_url + safezone */
adminRouter.post("/admin/templates/:id/views", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const usr = getUserContext(context);
  if (!(await checkRateLimit(`admin-template-views:${usr.id}`, 30))) {
    return context.json({ error: "Too many requests. Please wait." }, 429);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const templateId = sanitizeText(context.req.param("id"));
  const template = await database
    .prepare(`SELECT id FROM product_templates WHERE id = ?1`)
    .bind(templateId)
    .first();
  if (!template) return context.json({ error: "Template not found." }, 404);

  const body = await context.req.json<{
    view_name?: string;
    mockup_url?: string;
    safezone?: { x: number; y: number; width: number; height: number };
  }>();

  const viewName = sanitizeText(body.view_name || "front").trim().slice(0, 60) || "front";
  const mockupUrl = sanitizeText(body.mockup_url || "").trim();
  if (!mockupUrl) {
    return context.json({ error: "mockup_url is required." }, 400);
  }

  const sz = body.safezone;
  if (sz) {
    if (
      !Number.isFinite(sz.x) || !Number.isFinite(sz.y) ||
      !Number.isFinite(sz.width) || !Number.isFinite(sz.height) ||
      sz.width <= 0 || sz.height <= 0
    ) {
      return context.json({ error: "safezone must have valid x, y, width, height values." }, 400);
    }
  }

  const safezoneJson = sz ? JSON.stringify(sz) : null;
  const viewId = crypto.randomUUID();

  await database
    .prepare(
      `INSERT INTO product_views (id, template_id, view_name, mockup_url, safezone_json)
       VALUES (?1, ?2, ?3, ?4, ?5)`
    )
    .bind(viewId, templateId, viewName, mockupUrl, safezoneJson)
    .run();

  return context.json({
    ok: true, id: viewId, template_id: templateId,
    view_name: viewName, mockup_url: mockupUrl, safezone: sz || null,
  }, 201);
});

/** DELETE /admin/templates/:id/views/:viewId — remove a view */
adminRouter.delete("/admin/templates/:id/views/:viewId", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const templateId = sanitizeText(context.req.param("id"));
  const viewId = sanitizeText(context.req.param("viewId"));

  const existing = await database
    .prepare(`SELECT id FROM product_views WHERE id = ?1 AND template_id = ?2`)
    .bind(viewId, templateId)
    .first();
  if (!existing) return context.json({ error: "View not found." }, 404);

  await database.prepare(`DELETE FROM product_views WHERE id = ?1`).bind(viewId).run();

  return context.json({ ok: true });
});

/** POST /admin/templates/:id/colors — add a color to a template's fabric palette */
adminRouter.post("/admin/templates/:id/colors", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const usr = getUserContext(context);
  if (!(await checkRateLimit(`admin-template-colors:${usr.id}`, 60))) {
    return context.json({ error: "Too many requests. Please wait." }, 429);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const templateId = sanitizeText(context.req.param("id"));
  const template = await database
    .prepare(`SELECT id FROM product_templates WHERE id = ?1`)
    .bind(templateId)
    .first();
  if (!template) return context.json({ error: "Template not found." }, 404);

  const body = await context.req.json<{ colorName?: string; hexCode?: string }>();

  const colorName = sanitizeText(body.colorName || "").trim();
  if (!colorName || colorName.length < 1) {
    return context.json({ error: "Color name is required." }, 400);
  }
  if (colorName.length > 60) {
    return context.json({ error: "Color name must be under 60 characters." }, 400);
  }

  const hexCode = sanitizeText(body.hexCode || "").trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(hexCode)) {
    return context.json({ error: "hexCode must be a valid 6-digit hex color (e.g. #FF0000)." }, 400);
  }

  const colorId = crypto.randomUUID();
  await database
    .prepare(`INSERT INTO fabric_palettes (id, template_id, color_name, hex_code) VALUES (?1, ?2, ?3, ?4)`)
    .bind(colorId, templateId, colorName, hexCode)
    .run();

  return context.json({ ok: true, id: colorId, template_id: templateId, color_name: colorName, hex_code: hexCode }, 201);
});

/** DELETE /admin/templates/:id/colors/:colorId — remove a color from palette */
adminRouter.delete("/admin/templates/:id/colors/:colorId", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const templateId = sanitizeText(context.req.param("id"));
  const colorId = sanitizeText(context.req.param("colorId"));

  const existing = await database
    .prepare(`SELECT id FROM fabric_palettes WHERE id = ?1 AND template_id = ?2`)
    .bind(colorId, templateId)
    .first();
  if (!existing) return context.json({ error: "Color not found." }, 404);

  await database.prepare(`DELETE FROM fabric_palettes WHERE id = ?1`).bind(colorId).run();

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  Seller Management                                                  */
/* ------------------------------------------------------------------ */

/** GET /admin/sellers — list all sellers with search, sort, pagination */
adminRouter.get("/admin/sellers", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const url = new URL(context.req.url);
  const params = parsePaginationParams(url, 50, 100);
  const search = context.req.query("q")?.trim();
  const cursorValue = params.cursor ? decodeCursor(params.cursor) : null;

  let query = `SELECT s.id, s.name, s.email, s.store_slug, s.kyc_status, s.role, s.created_at,
                      COALESCE(sb.available_amount, 0) AS available_amount,
                      COALESCE(sb.pending_amount, 0) AS pending_amount,
                      (SELECT COUNT(*) FROM products WHERE seller_id = s.id) AS product_count,
                      (SELECT COUNT(*) FROM orders WHERE seller_id = s.id) AS order_count
               FROM sellers s
               LEFT JOIN seller_balances sb ON sb.seller_id = s.id`;

  const conditions: string[] = [];
  const binds: unknown[] = [];
  let bindIdx = 1;

  if (search) {
    conditions.push(`(s.name LIKE ?${bindIdx} OR s.email LIKE ?${bindIdx} OR s.store_slug LIKE ?${bindIdx})`);
    binds.push(`%${search}%`);
    bindIdx++;
  }
  if (cursorValue) {
    conditions.push(`s.created_at < ?${bindIdx}`);
    binds.push(cursorValue);
    bindIdx++;
  }

  if (conditions.length > 0) query += ` WHERE ${conditions.join(" AND ")}`;
  query += ` ORDER BY s.created_at DESC LIMIT ?${bindIdx}`;
  binds.push(params.limit + 1);

  const result = await database.prepare(query).bind(...binds).all();
  const rows = (result.results || []) as Record<string, any>[];
  const paginated = buildPaginatedResponse(rows, params);

  return context.json({ sellers: paginated.data, pagination: paginated.pagination });
});

/** GET /admin/sellers/:id — seller detail with stats */
adminRouter.get("/admin/sellers/:id", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("id");

  const [seller, products, orders, balance] = await Promise.all([
    database.prepare(
      `SELECT id, name, email, store_slug, kyc_status, role, created_at
       FROM sellers WHERE id = ?1`
    ).bind(sellerId).first(),
    database.prepare(
      `SELECT id, name, base_price, markup, status, created_at
       FROM products WHERE seller_id = ?1 ORDER BY created_at DESC LIMIT 20`
    ).bind(sellerId).all(),
    database.prepare(
      `SELECT order_ref, subtotal, platform_fee, seller_amount, status, created_at
       FROM orders WHERE seller_id = ?1 ORDER BY created_at DESC LIMIT 20`
    ).bind(sellerId).all(),
    database.prepare(
      `SELECT available_amount, pending_amount FROM seller_balances WHERE seller_id = ?1`
    ).bind(sellerId).first(),
  ]);

  if (!seller) return context.json({ error: "Seller not found" }, 404);

  return context.json({
    seller,
    products: products.results || [],
    orders: orders.results || [],
    balance: balance || { available_amount: 0, pending_amount: 0 },
  });
});

/** PUT /admin/sellers/:id/suspend — suspend or unsuspend a seller */
adminRouter.put("/admin/sellers/:id/suspend", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("id");
  const body = await context.req.json<{ suspended: boolean }>();

  await database
    .prepare(`UPDATE sellers SET kyc_status = ?1 WHERE id = ?2`)
    .bind(body.suspended ? "suspended" : "pending", sellerId)
    .run();

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Admin: Template sizes CRUD                                          */
/* ------------------------------------------------------------------ */
adminRouter.post("/admin/templates/:id/sizes", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const templateId = sanitizeText(context.req.param("id"));
  const template = await database
    .prepare(`SELECT id FROM product_templates WHERE id = ?1`)
    .bind(templateId)
    .first();
  if (!template) return context.json({ error: "Template not found." }, 404);

  const body = await context.req.json<{ sizeCode?: string; displayName?: string; sortOrder?: number }>();
  const sizeCode = sanitizeText(body.sizeCode || "").trim().toUpperCase();
  const displayName = sanitizeText(body.displayName || sizeCode).trim();

  if (!sizeCode || sizeCode.length < 1 || sizeCode.length > 10) {
    return context.json({ error: "Size code must be 1-10 characters." }, 400);
  }

  const sizeId = crypto.randomUUID();
  await database
    .prepare(`INSERT INTO template_sizes (id, template_id, size_code, display_name, sort_order) VALUES (?1, ?2, ?3, ?4, ?5)`)
    .bind(sizeId, templateId, sizeCode, displayName, body.sortOrder ?? 0)
    .run();

  return context.json({ ok: true, id: sizeId, template_id: templateId, size_code: sizeCode, display_name: displayName }, 201);
});

adminRouter.delete("/admin/templates/:id/sizes/:sizeId", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const templateId = sanitizeText(context.req.param("id"));
  const sizeId = sanitizeText(context.req.param("sizeId"));

  const existing = await database
    .prepare(`SELECT id FROM template_sizes WHERE id = ?1 AND template_id = ?2`)
    .bind(sizeId, templateId)
    .first();
  if (!existing) return context.json({ error: "Size not found." }, 404);

  await database.prepare(`DELETE FROM template_sizes WHERE id = ?1`).bind(sizeId).run();

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Admin: Template base price                                          */
/* ------------------------------------------------------------------ */
adminRouter.put("/admin/templates/:id/price", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const templateId = sanitizeText(context.req.param("id"));
  const body = await context.req.json<{ basePriceZar?: number }>();

  if (typeof body.basePriceZar !== "number" || body.basePriceZar < 0) {
    return context.json({ error: "Base price must be a non-negative number." }, 400);
  }

  await database
    .prepare(`UPDATE product_templates SET base_price_zar = ?1, updated_at = CURRENT_TIMESTAMP WHERE id = ?2`)
    .bind(body.basePriceZar, templateId)
    .run();

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Admin: Authenticated order file download (print-ready filenames)    */
/* ------------------------------------------------------------------ */
const COLOR_NAMES: Record<string, string> = {
  "#FFFFFF": "White", "#1A1A1A": "Black", "#2563EB": "RoyalBlue", "#DC2626": "Red",
  "#16A34A": "Green", "#7C3AED": "Purple", "#F59E0B": "Gold", "#EC4899": "Pink",
  "#6B7280": "Grey", "#0891B2": "Teal", "#F97316": "Orange", "#84CC16": "Lime",
};

function getColorName(hex: string): string {
  return COLOR_NAMES[hex?.toUpperCase()] || hex?.replace("#", "") || "Unknown";
}

adminRouter.get("/admin/orders/:orderId/download/:type", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const orderId = context.req.param("orderId");
  const fileType = context.req.param("type");

  const validTypes = ["print-front", "print-back", "mockup-front", "mockup-back"];
  if (!validTypes.includes(fileType)) {
    return context.json({ error: `Invalid type. Use: ${validTypes.join(", ")}` }, 400);
  }

  const columnMap: Record<string, string> = {
    "print-front": "p.design_image_url",
    "print-back": "p.design_image_url_back",
    "mockup-front": "p.mockup_image_url_front",
    "mockup-back": "p.mockup_image_url_back",
  };

  const order = await database
    .prepare(
      `SELECT o.order_ref, o.product_id, o.tshirt_color, o.tshirt_size, o.quantity,
              o.buyer_name, o.shipping_address,
              p.name AS product_name, ${columnMap[fileType]} AS file_url
       FROM orders o
       JOIN products p ON p.id = o.product_id
       WHERE o.id = ?1`
    )
    .bind(orderId)
    .first<Record<string, unknown>>();

  if (!order || !order.file_url) {
    return context.json({ error: "File not found for this order." }, 404);
  }

  // Print-ready filename: ZOM-REF_Size_Color_side.png
  const colorName = getColorName(String(order.tshirt_color || "#FFFFFF"));
  const size = String(order.tshirt_size || "M");
  const side = fileType.replace("print-", "").replace("mockup-", "");
  const filename = `${order.order_ref}_${size}_${colorName}_${side}.png`;

  return context.json({
    url: String(order.file_url),
    filename,
    orderInfo: {
      orderRef: String(order.order_ref),
      productName: String(order.product_name),
      tshirtColor: String(order.tshirt_color),
      colorName,
      tshirtSize: size,
      quantity: Number(order.quantity),
      buyerName: order.buyer_name ? String(order.buyer_name) : null,
      shippingAddress: order.shipping_address ? String(order.shipping_address) : null,
    },
  });
});

/* ------------------------------------------------------------------ */
/* Admin: Batch download info for multiple orders                      */
/* ------------------------------------------------------------------ */
adminRouter.post("/admin/orders/download-batch", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const body = await context.req.json<{ orderIds: string[] }>();
  if (!body.orderIds || !Array.isArray(body.orderIds) || body.orderIds.length === 0) {
    return context.json({ error: "orderIds array is required." }, 400);
  }
  if (body.orderIds.length > 50) {
    return context.json({ error: "Maximum 50 orders per batch." }, 400);
  }

  const placeholders = body.orderIds.map((_, i) => `?${i + 1}`).join(",");
  const result = await database
    .prepare(
      `SELECT o.id, o.order_ref, o.tshirt_color, o.tshirt_size, o.quantity,
              o.buyer_name, o.buyer_email, o.shipping_address, o.subtotal,
              p.name AS product_name, p.design_image_url, p.design_image_url_back,
              p.mockup_image_url_front, p.mockup_image_url_back
       FROM orders o
       JOIN products p ON p.id = o.product_id
       WHERE o.id IN (${placeholders})`
    )
    .bind(...body.orderIds)
    .all();

  const orders = (result.results || []).map((row: Record<string, unknown>) => {
    const colorName = getColorName(String(row.tshirt_color || "#FFFFFF"));
    const size = String(row.tshirt_size || "M");
    const ref = String(row.order_ref);

    return {
      orderId: String(row.id),
      orderRef: ref,
      productName: String(row.product_name),
      tshirtColor: String(row.tshirt_color),
      colorName,
      tshirtSize: size,
      quantity: Number(row.quantity),
      buyerName: row.buyer_name ? String(row.buyer_name) : null,
      shippingAddress: row.shipping_address ? String(row.shipping_address) : null,
      files: {
        printFront: row.design_image_url ? {
          url: String(row.design_image_url),
          filename: `${ref}_${size}_${colorName}_front.png`,
        } : null,
        printBack: row.design_image_url_back ? {
          url: String(row.design_image_url_back),
          filename: `${ref}_${size}_${colorName}_back.png`,
        } : null,
        mockupFront: row.mockup_image_url_front ? {
          url: String(row.mockup_image_url_front),
          filename: `${ref}_${size}_${colorName}_mockup-front.png`,
        } : null,
        mockupBack: row.mockup_image_url_back ? {
          url: String(row.mockup_image_url_back),
          filename: `${ref}_${size}_${colorName}_mockup-back.png`,
        } : null,
      },
    };
  });

  return context.json({ orders });
});
