import { Hono } from "hono";
import type { Context, Next } from "hono";
import { verifyPassword, createJWT, verifyJWT, type JWTPayload, checkRateLimit } from "./security";
import { requireDatabase } from "./db";
import { setPartnerCookie, clearPartnerCookie, getPartnerTokenFromCookie } from "./cookies";

type PartnerVars = { Variables: { partner: { id: string; email: string; name: string } } };
const partnerAuthRouter = new Hono<PartnerVars>();

/* ------------------------------------------------------------------ */
/* Partner Auth Middleware                                              */
/* ------------------------------------------------------------------ */

export async function requirePartner(c: Context, next: Next) {
  const jwtSecret = (c.env as Record<string, string>).JWT_SECRET;
  if (!jwtSecret) {
    return c.json({ error: "Server misconfiguration: JWT_SECRET is not set." }, 500);
  }

  // Accept token from HttpOnly cookie (preferred) or Authorization header (legacy)
  const authHeader = c.req.header("authorization");
  const token = getPartnerTokenFromCookie(c) || (authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : undefined);
  if (!token) {
    return c.json({ error: "Unauthorized: missing token." }, 401);
  }
  const payload: JWTPayload | null = await verifyJWT(token, jwtSecret);
  if (!payload || payload.role !== "partner") {
    return c.json({ error: "Unauthorized: invalid partner token." }, 401);
  }

  c.set("partner", {
    id: payload.sub,
    email: payload.email,
    name: payload.name,
  });

  await next();
}

/* ------------------------------------------------------------------ */
/* POST /partner/login                                                 */
/* ------------------------------------------------------------------ */

partnerAuthRouter.post("/partner/login", async (c) => {
  // Rate limit partner login: 5 attempts per minute per IP
  const ip = c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for") || "unknown";
  const kv = (c.env as Record<string, unknown>).KV as KVNamespace | undefined;
  const allowed = await checkRateLimit(`partner_login:${ip}`, 5, 60_000, kv);
  if (!allowed) {
    return c.json({ error: "Too many login attempts. Please try again later." }, 429);
  }

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const jwtSecret = (c.env as Record<string, string>).JWT_SECRET;
  if (!jwtSecret) return c.json({ error: "Server misconfiguration." }, 500);

  const body = await c.req.json<{ email?: string; password?: string }>();
  if (!body.email || !body.password) {
    return c.json({ error: "Email and password are required." }, 400);
  }

  const partner = await db
    .prepare("SELECT id, name, email, password_hash, is_active, contract_signed_at FROM printing_partners WHERE email = ?1")
    .bind(body.email.toLowerCase().trim())
    .first<{
      id: string;
      name: string;
      email: string;
      password_hash: string;
      is_active: number;
      contract_signed_at: string | null;
    }>();

  if (!partner) {
    return c.json({ error: "Invalid email or password." }, 401);
  }

  const valid = await verifyPassword(body.password, partner.password_hash);
  if (!valid) {
    return c.json({ error: "Invalid email or password." }, 401);
  }

  if (!partner.is_active) {
    return c.json({ error: "Account is deactivated. Contact support." }, 403);
  }

  const token = await createJWT(
    {
      sub: partner.id,
      role: "partner",
      email: partner.email,
      name: partner.name,
    },
    jwtSecret,
  );

  // Set HttpOnly cookie for secure auth
  setPartnerCookie(c, token);

  return c.json({
    token,
    partner: {
      id: partner.id,
      name: partner.name,
      email: partner.email,
      contractSigned: !!partner.contract_signed_at,
    },
  });
});

/* ------------------------------------------------------------------ */
/* POST /partner/logout                                                */
/* ------------------------------------------------------------------ */

partnerAuthRouter.post("/partner/logout", async (c) => {
  clearPartnerCookie(c);
  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* POST /partner/contract/sign — sign contract + save initial prices    */
/* ------------------------------------------------------------------ */

partnerAuthRouter.post("/partner/contract/sign", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner") as { id: string; email: string; name: string };
  const now = new Date().toISOString();

  const body = await c.req.json<{
    agreedNda?: boolean;
    agreedTerms?: boolean;
    prices?: Array<{ product_type: string; price_zar: number }>;
  }>();

  // Validate prices — at least one must be provided
  const prices = body.prices || [];
  if (prices.length === 0) {
    return c.json({ error: "At least one product price is required to sign the contract." }, 400);
  }

  // Validate each price
  for (const p of prices) {
    if (!p.product_type || typeof p.price_zar !== "number" || p.price_zar <= 0) {
      return c.json({ error: `Invalid price for ${p.product_type || "unknown"}: must be a positive number.` }, 400);
    }
    if (p.price_zar > 10000) {
      return c.json({ error: `Price for ${p.product_type} exceeds maximum (R10,000).` }, 400);
    }
  }

  // Check if already signed — if so, prices can't be reset via this endpoint
  const existing = await db
    .prepare("SELECT contract_signed_at FROM printing_partners WHERE id = ?1")
    .bind(partner.id)
    .first<{ contract_signed_at: string | null }>();

  if (existing?.contract_signed_at) {
    return c.json({ error: "Contract already signed. Use the price update endpoint to adjust prices." }, 400);
  }

  // Sign the contract
  await db
    .prepare(
      `UPDATE printing_partners
       SET contract_signed_at = ?1, nda_signed_at = ?2, contract_version = ?3, updated_at = ?4
       WHERE id = ?5`,
    )
    .bind(now, now, "1.0", now, partner.id)
    .run();

  // Save all prices (upsert)
  for (const p of prices) {
    const priceId = crypto.randomUUID();
    await db
      .prepare("DELETE FROM partner_product_prices WHERE partner_id = ?1 AND product_type = ?2")
      .bind(partner.id, p.product_type)
      .run();
    await db
      .prepare(
        `INSERT INTO partner_product_prices (id, partner_id, product_type, price_zar)
         VALUES (?1, ?2, ?3, ?4)`,
      )
      .bind(priceId, partner.id, p.product_type, Math.round(p.price_zar * 100) / 100)
      .run();
  }

  return c.json({
    ok: true,
    contractSignedAt: now,
    ndaSignedAt: now,
    contractVersion: "1.0",
    pricesSaved: prices.length,
  });
});

/* ------------------------------------------------------------------ */
/* GET /partner/my-prices — get own prices                             */
/* ------------------------------------------------------------------ */

partnerAuthRouter.get("/partner/my-prices", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner") as { id: string };

  const rows = await db
    .prepare("SELECT id, product_type, price_zar, created_at FROM partner_product_prices WHERE partner_id = ?1 ORDER BY product_type")
    .bind(partner.id)
    .all();

  return c.json({
    prices: (rows.results || []).map((r: Record<string, unknown>) => ({
      id: r.id,
      product_type: r.product_type,
      price_zar: Number(r.price_zar),
      created_at: r.created_at,
    })),
  });
});

/* ------------------------------------------------------------------ */
/* POST /partner/prices/update — update prices (decrease only)         */
/* ------------------------------------------------------------------ */

partnerAuthRouter.post("/partner/prices/update", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner") as { id: string };

  // Must have signed contract first
  const partnerRow = await db
    .prepare("SELECT contract_signed_at FROM printing_partners WHERE id = ?1")
    .bind(partner.id)
    .first<{ contract_signed_at: string | null }>();

  if (!partnerRow?.contract_signed_at) {
    return c.json({ error: "Contract must be signed before updating prices." }, 400);
  }

  const body = await c.req.json<{
    prices: Array<{ product_type: string; price_zar: number }>;
  }>();

  if (!body.prices || body.prices.length === 0) {
    return c.json({ error: "At least one price update is required." }, 400);
  }

  const results: Array<{ product_type: string; old_price: number; new_price: number }> = [];

  for (const p of body.prices) {
    if (!p.product_type || typeof p.price_zar !== "number" || p.price_zar <= 0) {
      return c.json({ error: `Invalid price for ${p.product_type || "unknown"}.` }, 400);
    }

    // Get current price
    const current = await db
      .prepare("SELECT price_zar FROM partner_product_prices WHERE partner_id = ?1 AND product_type = ?2")
      .bind(partner.id, p.product_type)
      .first<{ price_zar: number }>();

    if (current) {
      // Price can only decrease, never increase
      if (p.price_zar > current.price_zar) {
        return c.json({
          error: `Cannot increase price for ${p.product_type}: current R${current.price_zar.toFixed(2)}, requested R${p.price_zar.toFixed(2)}. Prices can only decrease after contract signing.`,
        }, 400);
      }

      // Update existing price
      await db
        .prepare("UPDATE partner_product_prices SET price_zar = ?1 WHERE partner_id = ?2 AND product_type = ?3")
        .bind(Math.round(p.price_zar * 100) / 100, partner.id, p.product_type)
        .run();

      results.push({ product_type: p.product_type, old_price: current.price_zar, new_price: p.price_zar });
    } else {
      // New product type — allow insertion
      const priceId = crypto.randomUUID();
      await db
        .prepare(
          `INSERT INTO partner_product_prices (id, partner_id, product_type, price_zar)
           VALUES (?1, ?2, ?3, ?4)`,
        )
        .bind(priceId, partner.id, p.product_type, Math.round(p.price_zar * 100) / 100)
        .run();

      results.push({ product_type: p.product_type, old_price: 0, new_price: p.price_zar });
    }
  }

  return c.json({ ok: true, updated: results });
});

/* ------------------------------------------------------------------ */
/* GET /partner/profile/public                                         */
/* ------------------------------------------------------------------ */

partnerAuthRouter.get("/partner/profile/public", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner");
  const profile = await db
    .prepare("SELECT * FROM partner_profiles WHERE partner_id = ?1")
    .bind(partner.id)
    .first<Record<string, unknown>>();

  if (!profile) {
    return c.json({
      profile: {
        partnerId: partner.id,
        logoUrl: null, bannerUrl: null, description: null, shortBio: null,
        locationCity: null, locationProvince: null, websiteUrl: null,
        avgRating: 0, reviewCount: 0, qualityTier: "standard",
        featured: false, profileCompleted: false,
      },
    });
  }

  return c.json({
    profile: {
      partnerId: String(profile.partner_id),
      logoUrl: profile.logo_url ? String(profile.logo_url) : null,
      bannerUrl: profile.banner_url ? String(profile.banner_url) : null,
      description: profile.description ? String(profile.description) : null,
      shortBio: profile.short_bio ? String(profile.short_bio) : null,
      locationCity: profile.location_city ? String(profile.location_city) : null,
      locationProvince: profile.location_province ? String(profile.location_province) : null,
      websiteUrl: profile.website_url ? String(profile.website_url) : null,
      avgRating: Number(profile.avg_rating || 0),
      reviewCount: Number(profile.review_count || 0),
      qualityTier: String(profile.quality_tier || "standard"),
      featured: Number(profile.featured) === 1,
      profileCompleted: Number(profile.profile_completed) === 1,
    },
  });
});

/* ------------------------------------------------------------------ */
/* PUT /partner/profile/public                                         */
/* ------------------------------------------------------------------ */

partnerAuthRouter.put("/partner/profile/public", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner");
  const body = await c.req.json<{
    logoUrl?: string; bannerUrl?: string; description?: string; shortBio?: string;
    locationCity?: string; locationProvince?: string; websiteUrl?: string;
    qualityTier?: string;
  }>();

  const validTiers = ["budget", "standard", "premium"];
  const qualityTier = body.qualityTier && validTiers.includes(body.qualityTier) ? body.qualityTier : "standard";

  // Check if description and shortBio are within limits
  if (body.description && body.description.length > 2000) {
    return c.json({ error: "Description too long (max 2000 characters)." }, 400);
  }
  if (body.shortBio && body.shortBio.length > 200) {
    return c.json({ error: "Short bio too long (max 200 characters)." }, 400);
  }

  const profileCompleted = body.logoUrl && body.description && body.locationCity ? 1 : 0;

  await db
    .prepare(
      `INSERT INTO partner_profiles (partner_id, logo_url, banner_url, description, short_bio, location_city, location_province, website_url, quality_tier, profile_completed, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, datetime('now'))
       ON CONFLICT(partner_id) DO UPDATE SET
         logo_url = COALESCE(?2, logo_url),
         banner_url = COALESCE(?3, banner_url),
         description = COALESCE(?4, description),
         short_bio = COALESCE(?5, short_bio),
         location_city = COALESCE(?6, location_city),
         location_province = COALESCE(?7, location_province),
         website_url = COALESCE(?8, website_url),
         quality_tier = ?9,
         profile_completed = ?10,
         updated_at = datetime('now')`
    )
    .bind(
      partner.id,
      body.logoUrl || null, body.bannerUrl || null, body.description || null,
      body.shortBio || null, body.locationCity || null, body.locationProvince || null,
      body.websiteUrl || null, qualityTier, profileCompleted
    )
    .run();

  return c.json({ ok: true, profileCompleted: profileCompleted === 1 });
});

/* ------------------------------------------------------------------ */
/* GET /partner/templates                                              */
/* List partner's template offerings                                   */
/* ------------------------------------------------------------------ */

partnerAuthRouter.get("/partner/templates", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner");

  const rows = await db
    .prepare(
      `SELECT pt.*,
        ptemp.name as base_template_name,
        (SELECT COUNT(*) FROM partner_template_views ptv WHERE ptv.partner_template_id = pt.id) as view_count,
        (SELECT COUNT(*) FROM partner_template_colors ptc WHERE ptc.partner_template_id = pt.id) as color_count,
        (SELECT COUNT(*) FROM partner_template_sizes pts WHERE pts.partner_template_id = pt.id) as size_count
      FROM partner_templates pt
      LEFT JOIN product_templates ptemp ON ptemp.id = pt.base_template_id
      WHERE pt.partner_id = ?1
      ORDER BY pt.created_at DESC`
    )
    .bind(partner.id)
    .all();

  const templates = (rows.results || []).map((r: Record<string, unknown>) => ({
    id: String(r.id),
    baseTemplateId: r.base_template_id ? String(r.base_template_id) : null,
    baseTemplateName: r.base_template_name ? String(r.base_template_name) : null,
    name: String(r.name),
    description: r.description ? String(r.description) : null,
    category: String(r.category),
    partnerPrice: Number(r.partner_price_zar),
    shippingPrice: Number(r.shipping_price_zar),
    estimatedDays: Number(r.estimated_days),
    isActive: Number(r.is_active) === 1,
    isApproved: Number(r.is_approved) === 1,
    qualityNotes: r.quality_notes ? String(r.quality_notes) : null,
    viewCount: Number(r.view_count),
    colorCount: Number(r.color_count),
    sizeCount: Number(r.size_count),
    createdAt: String(r.created_at),
  }));

  return c.json({ templates });
});

/* ------------------------------------------------------------------ */
/* POST /partner/templates                                             */
/* Create a template offering (wrapping admin template or standalone)  */
/* ------------------------------------------------------------------ */

partnerAuthRouter.post("/partner/templates", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner");
  const body = await c.req.json<{
    baseTemplateId?: string;
    name: string;
    description?: string;
    category?: string;
    partnerPrice: number;
    shippingPrice?: number;
    estimatedDays?: number;
    qualityNotes?: string;
  }>();

  if (!body.name || body.name.length > 200) {
    return c.json({ error: "Name is required (max 200 characters)." }, 400);
  }
  if (!body.partnerPrice || body.partnerPrice <= 0 || body.partnerPrice > 50000) {
    return c.json({ error: "Partner price must be between R1 and R50,000." }, 400);
  }

  const shippingPrice = body.shippingPrice != null ? Math.max(0, Math.min(body.shippingPrice, 5000)) : 80;
  const estimatedDays = body.estimatedDays != null ? Math.max(1, Math.min(body.estimatedDays, 60)) : 5;

  // If standalone template (no baseTemplateId), check partner has permission
  if (!body.baseTemplateId) {
    const partnerRow = await db
      .prepare("SELECT can_create_templates FROM printing_partners WHERE id = ?1")
      .bind(partner.id)
      .first<Record<string, unknown>>();
    if (!partnerRow || Number(partnerRow.can_create_templates) !== 1) {
      return c.json({ error: "Your account does not have permission to create custom templates. Please wrap an existing admin template." }, 403);
    }
  }

  // If wrapping admin template, verify it exists
  let category = body.category || "tshirt";
  let canvasWidth = 500;
  let canvasHeight = 600;
  if (body.baseTemplateId) {
    const adminTemplate = await db
      .prepare("SELECT id, category, canvas_width, canvas_height FROM product_templates WHERE id = ?1")
      .bind(body.baseTemplateId)
      .first<Record<string, unknown>>();
    if (!adminTemplate) {
      return c.json({ error: "Base template not found." }, 404);
    }
    category = String(adminTemplate.category || "tshirt");
    canvasWidth = Number(adminTemplate.canvas_width || 500);
    canvasHeight = Number(adminTemplate.canvas_height || 600);
  }

  const id = crypto.randomUUID();
  // Auto-approve when wrapping an admin template; standalone needs admin approval
  const isApproved = body.baseTemplateId ? 1 : 0;

  await db
    .prepare(
      `INSERT INTO partner_templates (id, partner_id, base_template_id, name, description, category, partner_price_zar, shipping_price_zar, estimated_days, is_approved, quality_notes, canvas_width, canvas_height)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)`
    )
    .bind(
      id, partner.id, body.baseTemplateId || null,
      body.name.trim(), body.description?.trim() || null,
      category, Math.round(body.partnerPrice * 100) / 100,
      Math.round(shippingPrice * 100) / 100, estimatedDays,
      isApproved, body.qualityNotes?.trim() || null,
      canvasWidth, canvasHeight
    )
    .run();

  return c.json({ ok: true, id, isApproved: isApproved === 1 });
});

/* ------------------------------------------------------------------ */
/* PUT /partner/templates/:id                                          */
/* Update pricing, description, active status                         */
/* ------------------------------------------------------------------ */

partnerAuthRouter.put("/partner/templates/:id", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner");
  const ptId = c.req.param("id");

  // Verify ownership
  const existing = await db
    .prepare("SELECT id, partner_id FROM partner_templates WHERE id = ?1")
    .bind(ptId)
    .first<Record<string, unknown>>();
  if (!existing || String(existing.partner_id) !== partner.id) {
    return c.json({ error: "Template not found or access denied." }, 404);
  }

  const body = await c.req.json<{
    name?: string;
    description?: string;
    partnerPrice?: number;
    shippingPrice?: number;
    estimatedDays?: number;
    qualityNotes?: string;
    isActive?: boolean;
  }>();

  const updates: string[] = [];
  const binds: unknown[] = [];
  let bindIdx = 1;

  if (body.name != null) {
    updates.push(`name = ?${bindIdx++}`);
    binds.push(body.name.trim());
  }
  if (body.description != null) {
    updates.push(`description = ?${bindIdx++}`);
    binds.push(body.description.trim());
  }
  if (body.partnerPrice != null && body.partnerPrice > 0 && body.partnerPrice <= 50000) {
    updates.push(`partner_price_zar = ?${bindIdx++}`);
    binds.push(Math.round(body.partnerPrice * 100) / 100);
  }
  if (body.shippingPrice != null && body.shippingPrice >= 0 && body.shippingPrice <= 5000) {
    updates.push(`shipping_price_zar = ?${bindIdx++}`);
    binds.push(Math.round(body.shippingPrice * 100) / 100);
  }
  if (body.estimatedDays != null && body.estimatedDays >= 1 && body.estimatedDays <= 60) {
    updates.push(`estimated_days = ?${bindIdx++}`);
    binds.push(body.estimatedDays);
  }
  if (body.qualityNotes != null) {
    updates.push(`quality_notes = ?${bindIdx++}`);
    binds.push(body.qualityNotes.trim());
  }
  if (body.isActive != null) {
    updates.push(`is_active = ?${bindIdx++}`);
    binds.push(body.isActive ? 1 : 0);
  }

  if (updates.length === 0) {
    return c.json({ error: "No fields to update." }, 400);
  }

  updates.push(`updated_at = datetime('now')`);
  binds.push(ptId);

  await db
    .prepare(`UPDATE partner_templates SET ${updates.join(", ")} WHERE id = ?${bindIdx}`)
    .bind(...binds)
    .run();

  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* DELETE /partner/templates/:id                                       */
/* Deactivate a template offering                                     */
/* ------------------------------------------------------------------ */

partnerAuthRouter.delete("/partner/templates/:id", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner");
  const ptId = c.req.param("id");

  const existing = await db
    .prepare("SELECT id, partner_id FROM partner_templates WHERE id = ?1")
    .bind(ptId)
    .first<Record<string, unknown>>();
  if (!existing || String(existing.partner_id) !== partner.id) {
    return c.json({ error: "Template not found or access denied." }, 404);
  }

  await db
    .prepare("UPDATE partner_templates SET is_active = 0, updated_at = datetime('now') WHERE id = ?1")
    .bind(ptId)
    .run();

  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* POST /partner/templates/:id/views                                   */
/* Add a view to a partner template                                   */
/* ------------------------------------------------------------------ */

partnerAuthRouter.post("/partner/templates/:id/views", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner");
  const ptId = c.req.param("id");

  const existing = await db
    .prepare("SELECT id, partner_id FROM partner_templates WHERE id = ?1")
    .bind(ptId)
    .first<Record<string, unknown>>();
  if (!existing || String(existing.partner_id) !== partner.id) {
    return c.json({ error: "Template not found or access denied." }, 404);
  }

  const body = await c.req.json<{
    viewName: string;
    mockupUrl: string;
    safezoneJson?: { x: number; y: number; width: number; height: number };
    garmentOutlineJson?: string;
    sortOrder?: number;
  }>();

  if (!body.viewName || !body.mockupUrl) {
    return c.json({ error: "viewName and mockupUrl are required." }, 400);
  }

  const id = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO partner_template_views (id, partner_template_id, view_name, mockup_url, safezone_json, garment_outline_json, sort_order)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
    )
    .bind(
      id, ptId, body.viewName.trim(), body.mockupUrl,
      body.safezoneJson ? JSON.stringify(body.safezoneJson) : null,
      body.garmentOutlineJson || null,
      body.sortOrder || 0
    )
    .run();

  return c.json({ ok: true, id });
});

/* ------------------------------------------------------------------ */
/* POST /partner/templates/:id/colors                                  */
/* Add a color to a partner template                                  */
/* ------------------------------------------------------------------ */

partnerAuthRouter.post("/partner/templates/:id/colors", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner");
  const ptId = c.req.param("id");

  const existing = await db
    .prepare("SELECT id, partner_id FROM partner_templates WHERE id = ?1")
    .bind(ptId)
    .first<Record<string, unknown>>();
  if (!existing || String(existing.partner_id) !== partner.id) {
    return c.json({ error: "Template not found or access denied." }, 404);
  }

  const body = await c.req.json<{ colorName: string; hexCode: string }>();
  if (!body.colorName || !body.hexCode) {
    return c.json({ error: "colorName and hexCode are required." }, 400);
  }

  const id = crypto.randomUUID();
  await db
    .prepare("INSERT INTO partner_template_colors (id, partner_template_id, color_name, hex_code) VALUES (?1, ?2, ?3, ?4)")
    .bind(id, ptId, body.colorName.trim(), body.hexCode.trim())
    .run();

  return c.json({ ok: true, id });
});

/* ------------------------------------------------------------------ */
/* POST /partner/templates/:id/sizes                                   */
/* Add a size to a partner template                                   */
/* ------------------------------------------------------------------ */

partnerAuthRouter.post("/partner/templates/:id/sizes", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner");
  const ptId = c.req.param("id");

  const existing = await db
    .prepare("SELECT id, partner_id FROM partner_templates WHERE id = ?1")
    .bind(ptId)
    .first<Record<string, unknown>>();
  if (!existing || String(existing.partner_id) !== partner.id) {
    return c.json({ error: "Template not found or access denied." }, 404);
  }

  const body = await c.req.json<{
    sizeCode: string;
    displayName: string;
    priceAdjustment?: number;
    sortOrder?: number;
  }>();
  if (!body.sizeCode || !body.displayName) {
    return c.json({ error: "sizeCode and displayName are required." }, 400);
  }

  const id = crypto.randomUUID();
  await db
    .prepare(
      "INSERT INTO partner_template_sizes (id, partner_template_id, size_code, display_name, price_adjustment_zar, sort_order) VALUES (?1, ?2, ?3, ?4, ?5, ?6)"
    )
    .bind(id, ptId, body.sizeCode.trim(), body.displayName.trim(), body.priceAdjustment || 0, body.sortOrder || 0)
    .run();

  return c.json({ ok: true, id });
});

export { partnerAuthRouter };
