import { Hono } from "hono";
import type { Context, Next } from "hono";
import { verifyPassword, hashPassword, needsRehash, createJWT, verifyJWT, type JWTPayload, checkRateLimit } from "./security";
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
/* POST /partner/register                                              */
/* Public self-service partner registration                            */
/* ------------------------------------------------------------------ */

partnerAuthRouter.post("/partner/register", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  // Rate limit: 3 registrations per hour per IP
  const ip = c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for") || "unknown";
  const kv = (c.env as Record<string, unknown>).KV as KVNamespace | undefined;
  const allowed = await checkRateLimit(`partner_register:${ip}`, 3, 3600_000, kv);
  if (!allowed) {
    return c.json({ error: "Too many registration attempts. Please try again later." }, 429);
  }

  const jwtSecret = (c.env as Record<string, string>).JWT_SECRET;
  if (!jwtSecret) return c.json({ error: "Server misconfiguration." }, 500);

  const body = await c.req.json<{
    name?: string;
    email?: string;
    phone?: string;
    companyName?: string;
    password?: string;
  }>();

  // Validation
  if (!body.name || body.name.trim().length < 2 || body.name.trim().length > 100) {
    return c.json({ error: "Full name is required (2-100 characters)." }, 400);
  }
  if (!body.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) {
    return c.json({ error: "A valid email address is required." }, 400);
  }
  if (!body.phone) {
    return c.json({ error: "Phone number is required for partner onboarding." }, 400);
  }
  const cleanPhone = body.phone.replace(/[\s\-\(\)]/g, "");
  if (!/^\+?\d{10,15}$/.test(cleanPhone)) {
    return c.json({ error: "Phone number must be 10-15 digits (e.g. 0821234567 or +27821234567)." }, 400);
  }
  if (!body.password || body.password.length < 8) {
    return c.json({ error: "Password must be at least 8 characters." }, 400);
  }
  if (body.companyName && body.companyName.length > 200) {
    return c.json({ error: "Company name too long (max 200 characters)." }, 400);
  }

  const email = body.email.toLowerCase().trim();
  const name = body.name.trim();

  // Check email uniqueness
  const existing = await db
    .prepare("SELECT id FROM printing_partners WHERE email = ?1")
    .bind(email)
    .first();
  if (existing) {
    return c.json({ error: "A partner account with this email already exists. Please sign in instead." }, 409);
  }

  const id = crypto.randomUUID();
  const passwordHash = await hashPassword(body.password);
  const now = new Date().toISOString();

  await db.batch([
    db.prepare(
      `INSERT INTO printing_partners (id, name, email, password_hash, phone, company_name, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
    ).bind(id, name, email, passwordHash, cleanPhone, body.companyName?.trim() || null, now, now),
    // Auto-create partner_profiles so profile page works immediately
    db.prepare(
      `INSERT INTO partner_profiles (partner_id, short_bio, location_city, quality_tier, profile_completed)
       VALUES (?1, ?2, ?3, 'standard', 0)`
    ).bind(id, body.companyName ? `${body.companyName.trim()} printing partner` : null, null),
  ]);

  // Auto-login: create JWT and set cookie
  const token = await createJWT(
    { sub: id, role: "partner", email, name },
    jwtSecret,
    "24h"
  );
  setPartnerCookie(c, token);

  return c.json({
    ok: true,
    partner: { id, name, email },
    contractSigned: false,
  }, 201);
});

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

  // Silent upgrade for legacy PBKDF2 partner hashes — best-effort.
  if (needsRehash(partner.password_hash)) {
    try {
      const upgraded = await hashPassword(body.password);
      await db
        .prepare("UPDATE partners SET password_hash = ?1 WHERE id = ?2")
        .bind(upgraded, partner.id)
        .run();
    } catch (err) {
      console.warn(`[security] silent rehash failed for partner ${partner.id}:`, (err as Error)?.message);
    }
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

  // Create trial subscription (14 days, max 10 orders)
  const trialEnd = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  await db
    .prepare(
      `INSERT INTO partner_subscriptions (partner_id, plan_code, status, billing_cycle, amount_zar, trial_ends_at, updated_at)
       VALUES (?1, 'trial', 'active', 'monthly', 0, ?2, datetime('now'))
       ON CONFLICT(partner_id) DO UPDATE SET plan_code = CASE WHEN plan_code = 'trial' THEN 'trial' ELSE plan_code END`
    )
    .bind(partner.id, trialEnd)
    .run();

  return c.json({
    ok: true,
    contractSignedAt: now,
    ndaSignedAt: now,
    contractVersion: "1.0",
    pricesSaved: prices.length,
    trialEndsAt: trialEnd,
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
/* GET /partner/templates/:id                                          */
/* Full template data including views/colors/sizes (any approval state)*/
/* ------------------------------------------------------------------ */

partnerAuthRouter.get("/partner/templates/:id", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner");
  const ptId = c.req.param("id");

  const pt = await db
    .prepare("SELECT * FROM partner_templates WHERE id = ?1 AND partner_id = ?2")
    .bind(ptId, partner.id)
    .first<Record<string, unknown>>();
  if (!pt) return c.json({ error: "Template not found." }, 404);

  const [viewsRes, colorsRes, sizesRes] = await Promise.all([
    db.prepare("SELECT * FROM partner_template_views WHERE partner_template_id = ?1 ORDER BY sort_order").bind(ptId).all(),
    db.prepare("SELECT * FROM partner_template_colors WHERE partner_template_id = ?1 ORDER BY created_at").bind(ptId).all(),
    db.prepare("SELECT * FROM partner_template_sizes WHERE partner_template_id = ?1 ORDER BY sort_order").bind(ptId).all(),
  ]);

  return c.json({
    template: {
      id: String(pt.id),
      partnerId: String(pt.partner_id),
      baseTemplateId: pt.base_template_id ? String(pt.base_template_id) : null,
      name: String(pt.name),
      description: pt.description ? String(pt.description) : null,
      category: String(pt.category),
      partnerPrice: Number(pt.partner_price_zar),
      shippingPrice: Number(pt.shipping_price_zar),
      estimatedDays: Number(pt.estimated_days),
      isActive: Number(pt.is_active) === 1,
      isApproved: Number(pt.is_approved) === 1,
      canvasWidth: Number(pt.canvas_width || 500),
      canvasHeight: Number(pt.canvas_height || 600),
    },
    views: (viewsRes.results || []).map((v: Record<string, unknown>) => ({
      id: String(v.id),
      viewName: String(v.view_name),
      mockupUrl: v.mockup_url ? String(v.mockup_url) : "",
      safezoneJson: v.safezone_json ? JSON.parse(String(v.safezone_json)) : null,
      garmentOutlineJson: v.garment_outline_json ? String(v.garment_outline_json) : null,
      sortOrder: Number(v.sort_order || 0),
    })),
    colors: (colorsRes.results || []).map((cl: Record<string, unknown>) => ({
      id: String(cl.id),
      colorName: String(cl.color_name),
      hexCode: String(cl.hex_code),
    })),
    sizes: (sizesRes.results || []).map((s: Record<string, unknown>) => ({
      id: String(s.id),
      sizeCode: String(s.size_code),
      displayName: String(s.display_name),
      priceAdjustment: Number(s.price_adjustment_zar || 0),
      sortOrder: Number(s.sort_order || 0),
    })),
  });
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

/* ================================================================== */
/* Partner Asset Upload                                                */
/* Partners upload mockup images for their templates                   */
/* ================================================================== */

partnerAuthRouter.post("/partner/assets", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner");
  if (!(await checkRateLimit(`partner-asset:${partner.id}`, 10))) {
    return c.json({ error: "Too many uploads. Please wait a moment." }, 429);
  }

  const bucket = (c.env as Record<string, unknown>).ASSETS as R2Bucket | undefined;
  const formData = await c.req.formData();
  const fileValue = formData.get("file");

  if (!(fileValue instanceof File)) {
    return c.json({ error: "Upload requires a file field named 'file'." }, 400);
  }
  if (fileValue.size > 10 * 1024 * 1024) {
    return c.json({ error: "File exceeds 10MB limit." }, 400);
  }
  const contentType = fileValue.type || "application/octet-stream";
  if (!contentType.startsWith("image/")) {
    return c.json({ error: "Only image uploads are supported." }, 400);
  }

  const assetId = crypto.randomUUID();
  const safeName = (fileValue.name || "image").replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 120);
  const r2Key = `partner-assets/${partner.id}/${assetId}-${safeName}`;
  const fileBytes = await fileValue.arrayBuffer();

  if (bucket) {
    await bucket.put(r2Key, fileBytes, { httpMetadata: { contentType } });
  }

  // Return the asset URL path (relative)
  const assetUrl = `/assets/${r2Key}`;
  return c.json({ ok: true, url: assetUrl, assetId, r2Key });
});

/* ================================================================== */
/* Partner AI Generation                                               */
/* Uses platform's configured AI keys, partner gets limited free usage */
/* ================================================================== */

partnerAuthRouter.get("/partner/ai/config", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  // Load AI config from sys_settings (same as seller AI)
  const configRow = await db
    .prepare("SELECT value FROM sys_settings WHERE key = 'ai_config'")
    .first<{ value: string }>();

  if (!configRow?.value) {
    return c.json({ enabled: false, models: [], creditPacks: [] });
  }

  try {
    const config = JSON.parse(configRow.value);
    // Partners get a subset of models (no premium-only) and limited credits
    const enabledModels = (config.models || [])
      .filter((m: { enabled: boolean }) => m.enabled)
      .map((m: { id: string; label: string; credits: number; quality: string; provider: string }) => ({
        id: m.id,
        label: m.label,
        credits: m.credits,
        quality: m.quality,
        provider: m.provider,
      }));

    return c.json({
      enabled: config.enabled ?? false,
      models: enabledModels,
      maxPromptLength: config.max_prompt_length || 1000,
      freeCredits: 20, // Partners get 20 free credits for mockup generation
    });
  } catch {
    return c.json({ enabled: false, models: [], creditPacks: [] });
  }
});

partnerAuthRouter.post("/partner/ai/generate", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner");

  // Rate limit: 5 generations per minute
  if (!(await checkRateLimit(`partner-ai:${partner.id}`, 5))) {
    return c.json({ error: "Rate limit exceeded. Max 5 generations per minute." }, 429);
  }

  // Load AI config
  const configRow = await db
    .prepare("SELECT value FROM sys_settings WHERE key = 'ai_config'")
    .first<{ value: string }>();

  if (!configRow?.value) {
    return c.json({ error: "AI generation is not configured." }, 503);
  }

  const config = JSON.parse(configRow.value);
  if (!config.enabled) {
    return c.json({ error: "AI generation is currently disabled." }, 503);
  }

  const body = await c.req.json() as {
    modelId?: string;
    prompt?: string;
    style?: string;
    transparentBg?: boolean;
  };

  if (!body.prompt || body.prompt.trim().length === 0) {
    return c.json({ error: "Prompt is required." }, 400);
  }
  if (body.prompt.length > (config.max_prompt_length || 1000)) {
    return c.json({ error: `Prompt too long (max ${config.max_prompt_length || 1000} characters).` }, 400);
  }

  const modelId = body.modelId || "gpt-image-mini";
  const model = (config.models || []).find((m: { id: string; enabled: boolean }) => m.id === modelId && m.enabled);
  if (!model) {
    return c.json({ error: "Model not found or disabled." }, 400);
  }

  // Determine which API key to use
  const env = c.env as Partial<{ OPENAI_API_KEY: string; ANTHROPIC_API_KEY: string; GEMINI_API_KEY: string }>;
  let apiKey: string | undefined;
  if (model.provider === "openai") apiKey = config.openai_api_key || env.OPENAI_API_KEY;
  else if (model.provider === "anthropic") apiKey = config.anthropic_api_key || env.ANTHROPIC_API_KEY;
  else if (model.provider === "gemini") apiKey = config.gemini_api_key || env.GEMINI_API_KEY;

  if (!apiKey) {
    return c.json({ error: `API key not configured for ${model.provider}.` }, 503);
  }

  // Build the prompt for garment/mockup generation
  const stylePrefix = body.style ? `${body.style} style, ` : "";
  const bgSuffix = body.transparentBg ? " Transparent background, no background." : "";
  const fullPrompt = `${stylePrefix}${body.prompt.trim()}${bgSuffix}`;

  try {
    let imageData: string | null = null;

    if (model.provider === "openai") {
      const resp = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: model.model,
          prompt: fullPrompt,
          n: 1,
          size: "1024x1024",
          quality: model.quality === "high" ? "hd" : "standard",
          output_format: "png",
          background: body.transparentBg ? "transparent" : "auto",
        }),
      });
      if (!resp.ok) {
        const errBody = await resp.text();
        console.error("[partner-ai] OpenAI error:", errBody);
        return c.json({ error: "AI generation failed." }, 502);
      }
      const data = await resp.json() as { data: Array<{ b64_json?: string; url?: string }> };
      imageData = data.data?.[0]?.b64_json || null;
      if (!imageData && data.data?.[0]?.url) {
        // Download from URL and convert to base64
        const imgResp = await fetch(data.data[0].url);
        const buf = await imgResp.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let binary = "";
        for (let i = 0; i < bytes.length; i += 8192) {
          binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 8192)));
        }
        imageData = btoa(binary);
      }
    } else if (model.provider === "gemini") {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model.model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: fullPrompt }] }],
            generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
          }),
        }
      );
      if (!resp.ok) {
        console.error("[partner-ai] Gemini error:", await resp.text());
        return c.json({ error: "AI generation failed." }, 502);
      }
      const data = await resp.json() as { candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { data: string } }> } }> };
      const parts = data.candidates?.[0]?.content?.parts || [];
      const imgPart = parts.find((p: { inlineData?: unknown }) => p.inlineData);
      imageData = (imgPart as { inlineData?: { data: string } })?.inlineData?.data || null;
    }

    if (!imageData) {
      return c.json({ error: "No image generated." }, 502);
    }

    return c.json({
      ok: true,
      image: `data:image/png;base64,${imageData}`,
      model: modelId,
    });
  } catch (err) {
    console.error("[partner-ai] generation error:", (err as Error)?.message);
    return c.json({ error: "AI generation failed." }, 500);
  }
});

/* ================================================================== */
/* Partner View Management - Update & Delete                           */
/* ================================================================== */

partnerAuthRouter.put("/partner/templates/:tid/views/:vid/safezone", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner");
  const tid = c.req.param("tid");
  const vid = c.req.param("vid");

  // Verify ownership
  const template = await db
    .prepare("SELECT id FROM partner_templates WHERE id = ?1 AND partner_id = ?2")
    .bind(tid, partner.id)
    .first();
  if (!template) return c.json({ error: "Template not found." }, 404);

  const body = await c.req.json<{
    safezoneJson?: { x: number; y: number; width: number; height: number };
    garmentOutlineJson?: string;
  }>();

  const updates: string[] = [];
  const binds: unknown[] = [];
  let idx = 1;

  if (body.safezoneJson) {
    updates.push(`safezone_json = ?${idx++}`);
    binds.push(JSON.stringify(body.safezoneJson));
  }
  if (body.garmentOutlineJson !== undefined) {
    updates.push(`garment_outline_json = ?${idx++}`);
    binds.push(body.garmentOutlineJson || null);
  }

  if (updates.length === 0) return c.json({ error: "No fields to update." }, 400);

  binds.push(vid, tid);
  await db
    .prepare(`UPDATE partner_template_views SET ${updates.join(", ")} WHERE id = ?${idx++} AND partner_template_id = ?${idx}`)
    .bind(...binds)
    .run();

  return c.json({ ok: true });
});

partnerAuthRouter.delete("/partner/templates/:tid/views/:vid", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner");
  const tid = c.req.param("tid");
  const vid = c.req.param("vid");

  const template = await db
    .prepare("SELECT id FROM partner_templates WHERE id = ?1 AND partner_id = ?2")
    .bind(tid, partner.id)
    .first();
  if (!template) return c.json({ error: "Template not found." }, 404);

  await db
    .prepare("DELETE FROM partner_template_views WHERE id = ?1 AND partner_template_id = ?2")
    .bind(vid, tid)
    .run();

  return c.json({ ok: true });
});

partnerAuthRouter.delete("/partner/templates/:tid/colors/:cid", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner");
  const tid = c.req.param("tid");
  const cid = c.req.param("cid");

  const template = await db
    .prepare("SELECT id FROM partner_templates WHERE id = ?1 AND partner_id = ?2")
    .bind(tid, partner.id)
    .first();
  if (!template) return c.json({ error: "Template not found." }, 404);

  await db
    .prepare("DELETE FROM partner_template_colors WHERE id = ?1 AND partner_template_id = ?2")
    .bind(cid, tid)
    .run();

  return c.json({ ok: true });
});

partnerAuthRouter.delete("/partner/templates/:tid/sizes/:sid", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner");
  const tid = c.req.param("tid");
  const sid = c.req.param("sid");

  const template = await db
    .prepare("SELECT id FROM partner_templates WHERE id = ?1 AND partner_id = ?2")
    .bind(tid, partner.id)
    .first();
  if (!template) return c.json({ error: "Template not found." }, 404);

  await db
    .prepare("DELETE FROM partner_template_sizes WHERE id = ?1 AND partner_template_id = ?2")
    .bind(sid, tid)
    .run();

  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* PUT /partner/password                                               */
/* Change partner password                                            */
/* ------------------------------------------------------------------ */

partnerAuthRouter.put("/partner/password", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner");
  const body = await c.req.json<{ currentPassword?: string; newPassword?: string }>();

  if (!body.currentPassword || !body.newPassword) {
    return c.json({ error: "Current password and new password are required." }, 400);
  }
  if (body.newPassword.length < 8) {
    return c.json({ error: "New password must be at least 8 characters." }, 400);
  }

  // Verify current password
  const partnerRow = await db
    .prepare("SELECT password_hash FROM printing_partners WHERE id = ?1")
    .bind(partner.id)
    .first<{ password_hash: string }>();
  if (!partnerRow) {
    return c.json({ error: "Partner not found." }, 404);
  }

  const isValid = await verifyPassword(body.currentPassword, partnerRow.password_hash);
  if (!isValid) {
    return c.json({ error: "Current password is incorrect." }, 403);
  }

  const newHash = await hashPassword(body.newPassword);
  await db
    .prepare("UPDATE printing_partners SET password_hash = ?1, updated_at = datetime('now') WHERE id = ?2")
    .bind(newHash, partner.id)
    .run();

  return c.json({ ok: true });
});

/* ================================================================== */
/* Partner Subscription Management                                     */
/* ================================================================== */

partnerAuthRouter.get("/partner/subscription", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner");
  const sub = await db
    .prepare("SELECT * FROM partner_subscriptions WHERE partner_id = ?1")
    .bind(partner.id)
    .first<Record<string, unknown>>();

  if (!sub) {
    return c.json({ subscription: null });
  }

  const planCode = String(sub.plan_code);
  const status = String(sub.status);
  const expiryStr = planCode === "trial" ? sub.trial_ends_at : sub.current_period_end;
  const expiryDate = expiryStr ? new Date(String(expiryStr)) : null;
  const daysLeft = expiryDate ? Math.ceil((expiryDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)) : null;

  // Check trial order count
  let trialOrdersUsed = 0;
  if (planCode === "trial") {
    const count = await db
      .prepare("SELECT COUNT(*) as cnt FROM partner_orders WHERE partner_id = ?1")
      .bind(partner.id)
      .first<{ cnt: number }>();
    trialOrdersUsed = count?.cnt || 0;
  }

  return c.json({
    subscription: {
      planCode,
      status,
      billingCycle: String(sub.billing_cycle),
      amountZar: Number(sub.amount_zar),
      currentPeriodEnd: sub.current_period_end ? String(sub.current_period_end) : null,
      trialEndsAt: sub.trial_ends_at ? String(sub.trial_ends_at) : null,
      daysLeft,
      trialOrdersUsed,
      trialOrderLimit: 10,
    },
  });
});

partnerAuthRouter.post("/partner/subscription/subscribe", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner");
  const body = await c.req.json<{ billingCycle?: string }>();
  const billingCycle = body.billingCycle === "yearly" ? "yearly" : "monthly";
  const amount = billingCycle === "yearly" ? 9990 : 999;

  // Rate limit: 1 subscription attempt per 60 seconds
  if (!(await checkRateLimit(`partner_sub:${partner.id}`, 1, 60_000))) {
    return c.json({ error: "Please wait before trying again." }, 429);
  }

  // Build Ozow payment
  const env = c.env as Record<string, string>;
  const siteCode = env.OZOW_SITE_CODE;
  const privateKey = env.OZOW_PRIVATE_KEY;
  const apiBaseUrl = env.API_BASE_URL || "";
  const siteBaseUrl = env.SITE_BASE_URL || "";

  if (!siteCode || !privateKey) {
    // Dev mode: simulate payment
    const periodEnd = billingCycle === "yearly"
      ? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    await db
      .prepare(
        `INSERT INTO partner_subscriptions (partner_id, plan_code, status, billing_cycle, amount_zar, current_period_end, updated_at)
         VALUES (?1, 'basic', 'active', ?2, ?3, ?4, datetime('now'))
         ON CONFLICT(partner_id) DO UPDATE SET plan_code = 'basic', status = 'active', billing_cycle = ?2, amount_zar = ?3, current_period_end = ?4, updated_at = datetime('now')`
      )
      .bind(partner.id, billingCycle, amount, periodEnd)
      .run();

    // Re-activate templates
    await db
      .prepare("UPDATE partner_templates SET is_active = 1, updated_at = datetime('now') WHERE partner_id = ?1")
      .bind(partner.id)
      .run();

    return c.json({ ok: true, devMode: true, redirectUrl: `${siteBaseUrl}/partner/dashboard` });
  }

  // Production: redirect to Ozow
  const transactionRef = `PSUB-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const { buildOzowPaymentForm } = await import("./ozow");
  const formHtml = buildOzowPaymentForm({
    SiteCode: siteCode,
    CountryCode: "ZA",
    CurrencyCode: "ZAR",
    Amount: amount.toFixed(2),
    TransactionReference: transactionRef,
    BankReference: `Zomieks Partner ${billingCycle}`,
    Optional1: partner.id,
    Optional2: billingCycle,
    Optional3: "partner_subscription",
    Customer: partner.email,
    CancelUrl: `${siteBaseUrl}/partner/dashboard/subscription?cancelled=1`,
    ErrorUrl: `${siteBaseUrl}/partner/dashboard/subscription?error=1`,
    SuccessUrl: `${siteBaseUrl}/partner/dashboard/subscription?success=1`,
    NotifyUrl: `${apiBaseUrl}/payments/ozow/partner-subscription-webhook`,
    IsTest: env.OZOW_IS_TEST === "true",
  }, privateKey);

  return c.json({ ok: true, formHtml, transactionRef });
});

export { partnerAuthRouter };
