import { Hono } from "hono";
import { requireRole, getUserContext } from "../auth";
import { requireDatabase } from "../db";
import { checkRateLimit, sanitizeText, hashPassword, isValidEmail } from "../security";
import { parsePaginationParams, decodeCursor, buildPaginatedResponse } from "../pagination";

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

export const templatesRouter = new Hono<{ Variables: Variables }>();

/* ------------------------------------------------------------------ */
/*  Product Templates (admin-managed mockups + safezones)             */
/* ------------------------------------------------------------------ */

/** GET /admin/templates — list all templates with their views and colors */
templatesRouter.get("/admin/templates", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const [templatesRes, viewsRes, colorsRes, sizesRes, mockupsRes] = await Promise.all([
    database.prepare(`SELECT id, name, description, base_price_zar, created_at FROM product_templates ORDER BY created_at DESC`).all(),
    database.prepare(`SELECT id, template_id, view_name, mockup_url, safezone_json, created_at FROM product_views ORDER BY created_at ASC`).all(),
    database.prepare(`SELECT id, template_id, color_name, hex_code, created_at FROM fabric_palettes ORDER BY created_at ASC`).all(),
    database.prepare(`SELECT id, template_id, size_code, display_name, sort_order FROM template_sizes ORDER BY sort_order ASC`).all(),
    database.prepare(`SELECT id, template_id, view_name, color_id, mockup_url, created_at FROM template_mockups ORDER BY created_at ASC`).all(),
  ]);

  const templates = templatesRes.results || [];
  const views = viewsRes.results || [];
  const colors = colorsRes.results || [];
  const sizes = sizesRes.results || [];
  const mockups = mockupsRes.results || [];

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

  const mockupsByTemplate: Record<string, unknown[]> = {};
  for (const m of mockups) {
    const tid = (m as Record<string, unknown>).template_id as string;
    if (!mockupsByTemplate[tid]) mockupsByTemplate[tid] = [];
    mockupsByTemplate[tid].push(m);
  }

  const result = templates.map((t) => {
    const tid = (t as Record<string, unknown>).id as string;
    return {
      ...(t as object),
      views: viewsByTemplate[tid] || [],
      colors: colorsByTemplate[tid] || [],
      sizes: sizesByTemplate[tid] || [],
      mockups: mockupsByTemplate[tid] || [],
    };
  });

  return context.json({ templates: result });
});

/** POST /admin/templates — create a new product template */
templatesRouter.post("/admin/templates", async (context) => {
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
templatesRouter.delete("/admin/templates/:id", async (context) => {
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
templatesRouter.post("/admin/templates/:id/views", async (context) => {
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

/** PUT /admin/templates/:id/views/:viewId/safezone — update safezone on a view */
templatesRouter.put("/admin/templates/:id/views/:viewId/safezone", async (context) => {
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

  const body = await context.req.json<{ safezone?: { x: number; y: number; width: number; height: number } }>();
  const sz = body.safezone;
  if (!sz || !Number.isFinite(sz.x) || !Number.isFinite(sz.y) || !Number.isFinite(sz.width) || !Number.isFinite(sz.height) || sz.width <= 0 || sz.height <= 0) {
    return context.json({ error: "safezone must have valid x, y, width, height values." }, 400);
  }

  await database
    .prepare(`UPDATE product_views SET safezone_json = ?1 WHERE id = ?2`)
    .bind(JSON.stringify(sz), viewId)
    .run();

  return context.json({ ok: true });
});

/** DELETE /admin/templates/:id/views/:viewId — remove a view */
templatesRouter.delete("/admin/templates/:id/views/:viewId", async (context) => {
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
templatesRouter.post("/admin/templates/:id/colors", async (context) => {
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
templatesRouter.delete("/admin/templates/:id/colors/:colorId", async (context) => {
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
/*  Template Mockups: per-view × per-color mockup images               */
/* ------------------------------------------------------------------ */

/** POST /admin/templates/:id/mockups — upsert a mockup for a (view_name, color_id) pair */
templatesRouter.post("/admin/templates/:id/mockups", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const usr = getUserContext(context);
  if (!(await checkRateLimit(`admin-template-mockups:${usr.id}`, 60))) {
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
    color_id?: string;
    mockup_url?: string;
  }>();

  const viewName = sanitizeText(body.view_name || "").trim().toLowerCase();
  if (!viewName || !["front", "back"].includes(viewName)) {
    return context.json({ error: "view_name must be 'front' or 'back'." }, 400);
  }

  const colorId = sanitizeText(body.color_id || "").trim();
  if (!colorId) {
    return context.json({ error: "color_id is required." }, 400);
  }

  // Verify color belongs to this template
  const color = await database
    .prepare(`SELECT id FROM fabric_palettes WHERE id = ?1 AND template_id = ?2`)
    .bind(colorId, templateId)
    .first();
  if (!color) return context.json({ error: "Color not found for this template." }, 404);

  const mockupUrl = sanitizeText(body.mockup_url || "").trim();
  if (!mockupUrl) {
    return context.json({ error: "mockup_url is required." }, 400);
  }

  const mockupId = crypto.randomUUID();

  // Upsert: replace if exists for same template + view + color
  await database
    .prepare(
      `INSERT INTO template_mockups (id, template_id, view_name, color_id, mockup_url)
       VALUES (?1, ?2, ?3, ?4, ?5)
       ON CONFLICT(template_id, view_name, color_id)
       DO UPDATE SET mockup_url = excluded.mockup_url, id = excluded.id`
    )
    .bind(mockupId, templateId, viewName, colorId, mockupUrl)
    .run();

  return context.json({
    ok: true, id: mockupId, template_id: templateId,
    view_name: viewName, color_id: colorId, mockup_url: mockupUrl,
  }, 201);
});

/** DELETE /admin/templates/:id/mockups/:mockupId — remove a mockup */
templatesRouter.delete("/admin/templates/:id/mockups/:mockupId", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const templateId = sanitizeText(context.req.param("id"));
  const mockupId = sanitizeText(context.req.param("mockupId"));

  const existing = await database
    .prepare(`SELECT id FROM template_mockups WHERE id = ?1 AND template_id = ?2`)
    .bind(mockupId, templateId)
    .first();
  if (!existing) return context.json({ error: "Mockup not found." }, 404);

  await database.prepare(`DELETE FROM template_mockups WHERE id = ?1`).bind(mockupId).run();

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  Seller Management                                                  */
/* ------------------------------------------------------------------ */

/** GET /admin/sellers — list all sellers with search, sort, pagination */
templatesRouter.get("/admin/sellers", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const url = new URL(context.req.url);
  const params = parsePaginationParams(url, 50, 100);
  const search = context.req.query("q")?.trim();
  const cursorValue = params.cursor ? decodeCursor(params.cursor) : null;

  let query = `SELECT s.id, s.name, s.email, s.store_slug, s.kyc_status, s.role, s.created_at, s.is_email_verified,
                      COALESCE(sb.available_amount, 0) AS available_amount,
                      COALESCE(sb.pending_amount, 0) AS pending_amount,
                      (SELECT COUNT(*) FROM products WHERE seller_id = s.id) AS product_count,
                      (SELECT COUNT(*) FROM orders WHERE seller_id = s.id) AS order_count
               FROM sellers s
               LEFT JOIN seller_balances sb ON sb.seller_id = s.id`;

  const conditions: string[] = ["(s.is_sandbox IS NULL OR s.is_sandbox = 0)"];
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
templatesRouter.get("/admin/sellers/:id", async (context) => {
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
templatesRouter.put("/admin/sellers/:id/suspend", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("id");
  const body = await context.req.json<{ suspended: boolean }>();

  if (typeof body.suspended !== "boolean") {
    return context.json({ error: "suspended must be a boolean" }, 400);
  }

  if (body.suspended) {
    // Save current kyc_status so it can be restored on unsuspend
    const seller = await database.prepare("SELECT kyc_status FROM sellers WHERE id = ?1").bind(sellerId).first<{ kyc_status: string }>();
    const prevStatus = seller?.kyc_status || "pending";
    await database.prepare("INSERT OR REPLACE INTO platform_settings (key, value) VALUES (?1, ?2)")
      .bind(`suspended_prev_kyc:${sellerId}`, prevStatus).run();
    // Set kyc_status to 'rejected' (CHECK constraint doesn't allow 'suspended')
    // and mark as suspended via platform_settings flag
    await database.prepare("UPDATE sellers SET kyc_status = 'rejected', updated_at = CURRENT_TIMESTAMP WHERE id = ?1").bind(sellerId).run();
    await database.prepare("INSERT OR REPLACE INTO platform_settings (key, value) VALUES (?1, ?2)")
      .bind(`is_suspended:${sellerId}`, "true").run();
  } else {
    // Restore previous kyc_status
    const prev = await database.prepare("SELECT value FROM platform_settings WHERE key = ?1")
      .bind(`suspended_prev_kyc:${sellerId}`).first<{ value: string }>();
    const restoreStatus = prev?.value || "pending";
    await database.prepare("UPDATE sellers SET kyc_status = ?1, updated_at = CURRENT_TIMESTAMP WHERE id = ?2").bind(restoreStatus, sellerId).run();
    await database.prepare("DELETE FROM platform_settings WHERE key = ?1").bind(`suspended_prev_kyc:${sellerId}`).run();
    await database.prepare("DELETE FROM platform_settings WHERE key = ?1").bind(`is_suspended:${sellerId}`).run();
  }

  return context.json({ ok: true });
});

/** DELETE /admin/sellers/:id — permanently delete a seller and their data.
 *
 * Many tables reference sellers(id) WITHOUT ON DELETE CASCADE, so deleting
 * from `sellers` last would trip a FK violation whenever any of these tables
 * has a matching row. We explicitly clear every known non-cascade referrer
 * first. Each DELETE is attempted individually and "no such table" errors
 * are swallowed so this also works on dev/sandbox D1 instances where some
 * of these tables (e.g. the retired AI tables dropped by migration 0062)
 * don't exist.
 *
 * Tables handled by cascade (implicit cleanup): products, seller_assets,
 * seller_balances, kyc_profiles, withdrawal_requests, seller_subscriptions,
 * storefront_settings, storefront_templates, notifications, and others.
 */
templatesRouter.delete("/admin/sellers/:id", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const sellerId = context.req.param("id");
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  // Tables with FK → sellers(id) but no ON DELETE CASCADE. Run each in its
  // own statement so one missing table doesn't abort the rest.
  const nonCascadeCleanup = [
    // orders chain — children first so FK cascades on payments/order_events are safe
    "DELETE FROM order_events WHERE order_id IN (SELECT id FROM orders WHERE seller_id = ?1)",
    "DELETE FROM payments WHERE order_id IN (SELECT id FROM orders WHERE seller_id = ?1)",
    "DELETE FROM orders WHERE seller_id = ?1",
    // legacy AI tables (retired; dropped by migration 0062, but may still exist)
    "DELETE FROM ai_generation_log WHERE seller_id = ?1",
    "DELETE FROM seller_ai_credits WHERE seller_id = ?1",
    "DELETE FROM ai_credit_purchases WHERE seller_id = ?1",
    "DELETE FROM ai_favorites WHERE seller_id = ?1",
    // paid template purchases
    "DELETE FROM seller_template_purchases WHERE seller_id = ?1",
    // storefront audit trail
    "DELETE FROM storefront_audit_log WHERE seller_id = ?1",
    // referral commissions (both sides of the relationship)
    "DELETE FROM referral_commissions WHERE referrer_seller_id = ?1 OR referred_seller_id = ?1",
    // design marketplace (seller as vendor + as buyer)
    "DELETE FROM design_marketplace_purchases WHERE buyer_id = ?1",
    "DELETE FROM design_marketplace WHERE seller_id = ?1",
    // platform_settings stores per-seller flags (e.g. is_suspended:{id})
    "DELETE FROM platform_settings WHERE key LIKE '%' || ?1 || '%'",
    // finally the seller row itself
    "DELETE FROM sellers WHERE id = ?1",
  ];

  for (const sql of nonCascadeCleanup) {
    try {
      await database.prepare(sql).bind(sellerId).run();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // "no such table" is expected on environments that have already
      // applied migration 0062 (AI tables dropped) or haven't yet applied
      // later migrations. Anything else is a real error — log and continue
      // so other cleanup runs, then fall through to the final sellers row.
      if (!/no such table/i.test(msg)) {
        console.error(`[admin-delete-seller] ${sellerId} step failed:`, sql, msg);
      }
    }
  }

  return context.json({ ok: true });
});

/* (Removed: PUT /admin/sellers/:id/credits — AI credit balance endpoint;
   AI generation feature retired.) */

/* ------------------------------------------------------------------ */
/* Admin: Seller verify email                                          */
/* ------------------------------------------------------------------ */
templatesRouter.put("/admin/sellers/:id/verify-email", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("id");
  const result = await database
    .prepare("UPDATE sellers SET is_email_verified = 1, email_verification_token = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?1")
    .bind(sellerId)
    .run();
  if (!result.meta.changes) return context.json({ error: "Seller not found." }, 404);

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Admin: Seller KYC quick-action                                      */
/* ------------------------------------------------------------------ */
templatesRouter.put("/admin/sellers/:id/kyc", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("id");
  const body = await context.req.json<{ status?: string; rejectionReason?: string }>().catch(() => ({} as { status?: string; rejectionReason?: string }));
  let status = body.status;
  // Normalize "verified" → "approved" to match DB CHECK constraint
  if (status === "verified") status = "approved";
  if (!status || !["approved", "rejected", "pending"].includes(status)) {
    return context.json({ error: "Status must be approved, rejected, or pending." }, 400);
  }

  const userCtx = getUserContext(context);

  // Get old status for audit
  const seller = await database.prepare("SELECT kyc_status FROM sellers WHERE id = ?1").bind(sellerId).first<Record<string, unknown>>();
  const oldStatus = seller ? String(seller.kyc_status || "pending") : "pending";

  // Update seller status
  await database
    .prepare("UPDATE sellers SET kyc_status = ?1, updated_at = CURRENT_TIMESTAMP WHERE id = ?2")
    .bind(status, sellerId)
    .run();

  // Update kyc_profiles (UPDATE, not INSERT OR REPLACE — preserves uploaded documents)
  await database
    .prepare(
      `UPDATE kyc_profiles SET status = ?1, rejection_reason = ?3, reviewed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2`
    )
    .bind(status, sellerId, status === "rejected" ? (body.rejectionReason || null) : null)
    .run();

  // Log audit history (wrapped in try/catch — table may not exist yet)
  try {
    await database
      .prepare(
        `INSERT INTO kyc_status_history (seller_id, old_status, new_status, changed_by, change_type, rejection_reason, created_at)
         VALUES (?1, ?2, ?3, ?4, 'admin_action', ?5, CURRENT_TIMESTAMP)`
      )
      .bind(sellerId, oldStatus, status, userCtx?.id || "admin", status === "rejected" ? (body.rejectionReason || null) : null)
      .run();
  } catch { /* history table may not exist yet */ }

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Admin: Reset seller password                                        */
/* ------------------------------------------------------------------ */
templatesRouter.put("/admin/sellers/:id/password", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = context.req.param("id");
  const body = await context.req.json<{ password?: string }>().catch(() => ({} as { password?: string }));
  if (!body.password || body.password.length < 8) {
    return context.json({ error: "Password must be at least 8 characters." }, 400);
  }

  const hashed = await hashPassword(body.password);
  await database
    .prepare("UPDATE sellers SET password_hash = ?1, updated_at = CURRENT_TIMESTAMP WHERE id = ?2")
    .bind(hashed, sellerId)
    .run();

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Admin: Create seller manually                                       */
/* ------------------------------------------------------------------ */
const RESERVED_SLUGS = new Set([
  "admin", "api", "pay", "checkout", "store", "stores", "login", "register",
  "dashboard", "settings", "partner", "health", "assets", "static", "www",
  "mail", "support", "help", "billing", "pricing",
]);

templatesRouter.post("/admin/sellers", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const body = await context.req.json<{ name?: string; email?: string; password?: string; storeSlug?: string }>()
    .catch(() => ({} as { name?: string; email?: string; password?: string; storeSlug?: string }));

  const name = (body.name || "").trim();
  const email = (body.email || "").trim().toLowerCase();
  const password = body.password || "";
  const storeSlug = (body.storeSlug || "").trim().toLowerCase().replace(/[^a-z0-9-]/g, "");

  if (!name || name.length < 2) return context.json({ error: "Name is required (min 2 chars)." }, 400);
  if (!email || !isValidEmail(email)) return context.json({ error: "Valid email is required." }, 400);
  if (!password || password.length < 8) return context.json({ error: "Password must be at least 8 characters." }, 400);
  if (!storeSlug || storeSlug.length < 3 || storeSlug.length > 40) return context.json({ error: "Store slug must be 3-40 characters." }, 400);
  if (RESERVED_SLUGS.has(storeSlug)) return context.json({ error: "That store slug is reserved." }, 400);

  // Check uniqueness
  const existing = await database
    .prepare("SELECT id FROM sellers WHERE email = ?1 OR store_slug = ?2")
    .bind(email, storeSlug)
    .first();
  if (existing) return context.json({ error: "Email or store slug already in use." }, 409);

  const sellerId = crypto.randomUUID();
  const hashed = await hashPassword(password);
  const defaultMenu = JSON.stringify({ items: [{ label: "Home", url: "/" }, { label: "Products", url: "/products" }, { label: "Track Order", url: "/track" }] });
  const defaultBanner = JSON.stringify({ headline: name, subheadline: "Welcome to our store" });
  const defaultProducts = JSON.stringify({ title: "Our Products", columns: 3 });
  const defaultFooter = JSON.stringify({ text: `© ${new Date().getFullYear()} ${name}` });

  await database.batch([
    database.prepare(
      `INSERT INTO sellers (id, email, role, name, store_slug, password_hash, is_email_verified, kyc_status, created_at)
       VALUES (?1, ?2, 'seller', ?3, ?4, ?5, 1, 'pending', CURRENT_TIMESTAMP)`
    ).bind(sellerId, email, name, storeSlug, hashed),
    database.prepare(
      `INSERT INTO seller_subscriptions (seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit, current_period_end, created_at, updated_at)
       VALUES (?1, 'free', 'active', 'monthly', 0, 5, datetime('now', '+100 years'), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`
    ).bind(sellerId),
    database.prepare(
      `INSERT OR IGNORE INTO storefront_settings (seller_id, menu_json, banner_json, products_json, footer_json)
       VALUES (?1, ?2, ?3, ?4, ?5)`
    ).bind(sellerId, defaultMenu, defaultBanner, defaultProducts, defaultFooter),
  ]);

  return context.json({ ok: true, seller: { id: sellerId, name, email, storeSlug } }, 201);
});

/* ------------------------------------------------------------------ */
/* Admin: Template sizes CRUD                                          */
/* ------------------------------------------------------------------ */
templatesRouter.post("/admin/templates/:id/sizes", async (context) => {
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

templatesRouter.delete("/admin/templates/:id/sizes/:sizeId", async (context) => {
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
templatesRouter.put("/admin/templates/:id/price", async (context) => {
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

/** #7 — Build filename with quantity: ZOM-REF_Size_Color_xQty_side.png */
function buildFilename(ref: string, size: string, colorName: string, quantity: number, side: string, ext = "png"): string {
  return `${ref}_${size}_${colorName}_x${quantity}_${side}.${ext}`;
}

/** Parse a safezone JSON string from the DB, returning undefined if invalid */
function parseSafezone(json: string | null | undefined): { x: number; y: number; width: number; height: number } | undefined {
  if (!json) return undefined;
  try {
    const sz = JSON.parse(json);
    if (typeof sz.x === "number" && typeof sz.y === "number" && typeof sz.width === "number" && typeof sz.height === "number") {
      return sz as { x: number; y: number; width: number; height: number };
    }
  } catch { /* invalid JSON */ }
  return undefined;
}

/** #10 — Validate design JSON and return warnings */
interface PrintWarning { type: "low_resolution" | "outside_safezone" | "low_contrast" | "small_text"; message: string }

function validateDesignJson(designJsonStr: string | null, tshirtColor: string, side: "front" | "back", customSafezone?: { x: number; y: number; width: number; height: number }): PrintWarning[] {
  if (!designJsonStr) return [];
  const warnings: PrintWarning[] = [];
  try {
    const objects = JSON.parse(designJsonStr);
    if (!Array.isArray(objects) || objects.length === 0) return [];

    const safezone = customSafezone ?? (side === "front"
      ? { x: 170, y: 110, width: 160, height: 226 }
      : { x: 170, y: 130, width: 160, height: 226 });

    for (const obj of objects) {
      if (!obj || obj.visible === false) continue;

      // Check outside safezone
      const objRight = (obj.x || 0) + (obj.width || 0) * (obj.scaleX || 1);
      const objBottom = (obj.y || 0) + (obj.height || 0) * (obj.scaleY || 1);
      if ((obj.x || 0) < safezone.x || (obj.y || 0) < safezone.y ||
          objRight > safezone.x + safezone.width || objBottom > safezone.y + safezone.height) {
        warnings.push({ type: "outside_safezone", message: `Element "${obj.name || obj.type || "object"}" extends beyond the print area and may be cropped.` });
      }

      // Check low resolution for images
      if (obj.type === "image" && obj.naturalWidth && obj.naturalHeight) {
        const printWidth = (obj.width || 100) * (obj.scaleX || 1);
        const dpiMultiplier = 15.5; // 300 DPI mapping
        const effectiveDpi = (obj.naturalWidth / printWidth) * (300 / dpiMultiplier);
        if (effectiveDpi < 150) {
          warnings.push({ type: "low_resolution", message: `Image "${obj.name || "image"}" is ~${Math.round(effectiveDpi)} DPI — may appear blurry when printed (min 150 recommended).` });
        }
      }

      // Check low contrast (text color vs t-shirt color)
      if (obj.type === "text" && obj.fill && tshirtColor) {
        const textHex = String(obj.fill).toUpperCase();
        const shirtHex = tshirtColor.toUpperCase();
        if (textHex === shirtHex) {
          warnings.push({ type: "low_contrast", message: `Text "${(obj.text || "").slice(0, 20)}" color matches t-shirt color — will be invisible when printed.` });
        }
        // Check near-match (both very light or both very dark)
        const lum = (hex: string) => {
          const r = parseInt(hex.slice(1, 3), 16) || 0;
          const g = parseInt(hex.slice(3, 5), 16) || 0;
          const b = parseInt(hex.slice(5, 7), 16) || 0;
          return 0.299 * r + 0.587 * g + 0.114 * b;
        };
        if (Math.abs(lum(textHex) - lum(shirtHex)) < 30) {
          warnings.push({ type: "low_contrast", message: `Text "${(obj.text || "").slice(0, 20)}" has very low contrast against t-shirt color.` });
        }
      }

      // Check small text
      if (obj.type === "text") {
        const effectiveSize = (obj.fontSize || 16) * (obj.scaleY || 1);
        if (effectiveSize < 8) {
          warnings.push({ type: "small_text", message: `Text "${(obj.text || "").slice(0, 20)}" is very small (${Math.round(effectiveSize)}px) — may be illegible when printed.` });
        }
      }
    }
  } catch { /* invalid JSON, skip validation */ }

  // Deduplicate by message
  const seen = new Set<string>();
  return warnings.filter((w) => { if (seen.has(w.message)) return false; seen.add(w.message); return true; });
}

templatesRouter.get("/admin/orders/:orderId/download/:type", async (context) => {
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
              p.name AS product_name, p.design_json, p.design_json_back,
              ${columnMap[fileType]} AS file_url
       FROM orders o
       JOIN products p ON p.id = o.product_id
       WHERE o.id = ?1`
    )
    .bind(orderId)
    .first<Record<string, unknown>>();

  if (!order || !order.file_url) {
    return context.json({ error: "File not found for this order." }, 404);
  }

  const colorName = getColorName(String(order.tshirt_color || "#FFFFFF"));
  const size = String(order.tshirt_size || "M");
  const qty = Number(order.quantity) || 1;
  const side = fileType.replace("print-", "").replace("mockup-", "");
  const filename = buildFilename(String(order.order_ref), size, colorName, qty, side);

  // #8 — Track download
  const userCtx = getUserContext(context);
  await database
    .prepare(`UPDATE orders SET print_downloaded_at = CURRENT_TIMESTAMP, print_downloaded_by = ?1 WHERE id = ?2`)
    .bind(userCtx?.id || "admin", orderId)
    .run();

  return context.json({
    url: String(order.file_url),
    filename,
    orderInfo: {
      orderRef: String(order.order_ref),
      productName: String(order.product_name),
      tshirtColor: String(order.tshirt_color),
      colorName,
      tshirtSize: size,
      quantity: qty,
      buyerName: order.buyer_name ? String(order.buyer_name) : null,
      shippingAddress: order.shipping_address ? String(order.shipping_address) : null,
    },
  });
});

/* ------------------------------------------------------------------ */
/* Admin: Mark order as print-downloaded (called after ZIP download)  */
/* ------------------------------------------------------------------ */
templatesRouter.post("/admin/orders/:orderId/mark-downloaded", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const orderId = context.req.param("orderId");
  const userCtx = getUserContext(context);
  await database
    .prepare(`UPDATE orders SET print_downloaded_at = CURRENT_TIMESTAMP, print_downloaded_by = ?1 WHERE id = ?2`)
    .bind(userCtx?.id || "admin", orderId)
    .run();
  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Admin: Batch download info for multiple orders                      */
/* ------------------------------------------------------------------ */
templatesRouter.post("/admin/orders/download-batch", async (context) => {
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
              p.mockup_image_url_front, p.mockup_image_url_back,
              p.design_json, p.design_json_back,
              pv_front.safezone_json AS front_safezone_json,
              pv_back.safezone_json AS back_safezone_json
       FROM orders o
       JOIN products p ON p.id = o.product_id
       LEFT JOIN product_views pv_front ON pv_front.template_id = p.template_id AND pv_front.view_name = 'front'
       LEFT JOIN product_views pv_back ON pv_back.template_id = p.template_id AND pv_back.view_name = 'back'
       WHERE o.id IN (${placeholders})`
    )
    .bind(...body.orderIds)
    .all();

  // #8 — Track download for all orders in a single batched round-trip.
  // The earlier version awaited one UPDATE per orderId — O(N) D1 trips on
  // every admin print-pack download.
  const userCtx = getUserContext(context);
  const adminId = userCtx?.id || "admin";
  if (body.orderIds.length > 0) {
    await database.batch(
      body.orderIds.map((oid) =>
        database
          .prepare(`UPDATE orders SET print_downloaded_at = CURRENT_TIMESTAMP, print_downloaded_by = ?1 WHERE id = ?2`)
          .bind(adminId, oid),
      ),
    );
  }

  const orders = (result.results || []).map((row: Record<string, unknown>) => {
    const colorName = getColorName(String(row.tshirt_color || "#FFFFFF"));
    const size = String(row.tshirt_size || "M");
    const ref = String(row.order_ref);
    const qty = Number(row.quantity) || 1;
    const tshirtColor = String(row.tshirt_color || "#FFFFFF");

    // #10 — Validation warnings (use template safezone if available)
    const frontSz = parseSafezone(row.front_safezone_json as string | null);
    const backSz = parseSafezone(row.back_safezone_json as string | null);
    const frontWarnings = validateDesignJson(row.design_json as string | null, tshirtColor, "front", frontSz);
    const backWarnings = validateDesignJson(row.design_json_back as string | null, tshirtColor, "back", backSz);

    return {
      orderId: String(row.id),
      orderRef: ref,
      productName: String(row.product_name),
      tshirtColor,
      colorName,
      tshirtSize: size,
      quantity: qty,
      buyerName: row.buyer_name ? String(row.buyer_name) : null,
      buyerEmail: row.buyer_email ? String(row.buyer_email) : null,
      shippingAddress: row.shipping_address ? String(row.shipping_address) : null,
      subtotal: Number(row.subtotal) || 0,
      warnings: [...frontWarnings, ...backWarnings],
      files: {
        printFront: row.design_image_url ? {
          url: String(row.design_image_url),
          filename: buildFilename(ref, size, colorName, qty, "front"),
        } : null,
        printBack: row.design_image_url_back ? {
          url: String(row.design_image_url_back),
          filename: buildFilename(ref, size, colorName, qty, "back"),
        } : null,
        mockupFront: row.mockup_image_url_front ? {
          url: String(row.mockup_image_url_front),
          filename: buildFilename(ref, size, colorName, qty, "mockup-front"),
        } : null,
        mockupBack: row.mockup_image_url_back ? {
          url: String(row.mockup_image_url_back),
          filename: buildFilename(ref, size, colorName, qty, "mockup-back"),
        } : null,
      },
    };
  });

  return context.json({ orders });
});

/* ------------------------------------------------------------------ */
/* Admin: Validate order design (print-readiness check)                */
/* ------------------------------------------------------------------ */
templatesRouter.get("/admin/orders/:orderId/validate", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const orderId = context.req.param("orderId");
  const order = await database
    .prepare(
      `SELECT o.tshirt_color, p.design_json, p.design_json_back,
              p.design_image_url, p.design_image_url_back,
              pv_front.safezone_json AS front_safezone_json,
              pv_back.safezone_json AS back_safezone_json
       FROM orders o
       JOIN products p ON p.id = o.product_id
       LEFT JOIN product_views pv_front ON pv_front.template_id = p.template_id AND pv_front.view_name = 'front'
       LEFT JOIN product_views pv_back ON pv_back.template_id = p.template_id AND pv_back.view_name = 'back'
       WHERE o.id = ?1`
    )
    .bind(orderId)
    .first<Record<string, unknown>>();

  if (!order) return context.json({ error: "Order not found." }, 404);

  const tshirtColor = String(order.tshirt_color || "#FFFFFF");
  const frontSz = parseSafezone(order.front_safezone_json as string | null);
  const backSz = parseSafezone(order.back_safezone_json as string | null);
  const frontWarnings = validateDesignJson(order.design_json as string | null, tshirtColor, "front", frontSz);
  const backWarnings = validateDesignJson(order.design_json_back as string | null, tshirtColor, "back", backSz);
  const hasDesign = !!(order.design_image_url || order.design_image_url_back);

  return context.json({
    valid: hasDesign && frontWarnings.length === 0 && backWarnings.length === 0,
    hasDesign,
    warnings: { front: frontWarnings, back: backWarnings },
  });
});
