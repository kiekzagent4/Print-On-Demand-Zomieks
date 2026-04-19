import { Hono } from "hono";
import { requireDatabase } from "./db";
import { requireRole, getUserContext } from "./auth";
import { centsToZar } from "./money";
import { kvCacheGet } from "./kv-cache";

/**
 * category_pricing_rules is effectively static config — base_fee_zar,
 * commission_percent, seller_fee_percent change only when an admin updates
 * them via the settings UI. Cache for 10 minutes to spare every marketplace
 * request (which authed sellers hit, bypassing edge cache) the D1 round-trip.
 * The 10m TTL keeps stale windows short without requiring manual invalidation
 * after admin edits.
 */
type PricingRule = Record<string, unknown> | null;

async function loadPricingRule(
  kv: KVNamespace | undefined,
  db: D1Database,
  category: string,
): Promise<PricingRule> {
  return kvCacheGet<PricingRule>(
    kv,
    `pricing-rule:${category}`,
    600,
    async () =>
      (await db
        .prepare("SELECT base_fee_zar, commission_percent, seller_fee_percent FROM category_pricing_rules WHERE category = ?1")
        .bind(category)
        .first<Record<string, unknown>>()) as PricingRule,
  );
}

type Env = {
  API_BASE_URL?: string;
  CONFIG_CACHE?: KVNamespace;
};

type Variables = {
  user: { id: string; role: "buyer" | "seller" | "admin" };
};

export const marketplaceRouter = new Hono<{ Bindings: Env; Variables: Variables }>();

/* ------------------------------------------------------------------ */
/* GET /seller/marketplace/categories                                  */
/* Lists product categories with partner counts and price ranges       */
/* ------------------------------------------------------------------ */

marketplaceRouter.get("/seller/marketplace/categories", async (c) => {
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 503);

  const rows = await db
    .prepare(
      `SELECT
        pt.category,
        COUNT(DISTINCT pt.id) as template_count,
        COUNT(DISTINCT pt.partner_id) as partner_count,
        MIN(pt.partner_price_zar) as min_price,
        MAX(pt.partner_price_zar) as max_price,
        MIN(pt.shipping_price_zar) as min_shipping,
        MAX(pt.shipping_price_zar) as max_shipping
      FROM partner_templates pt
      JOIN printing_partners pp ON pp.id = pt.partner_id AND pp.is_active = 1
      WHERE pt.is_active = 1 AND pt.is_approved = 1
      GROUP BY pt.category
      ORDER BY template_count DESC`
    )
    .all();

  const categories = (rows.results || []).map((r: Record<string, unknown>) => ({
    category: String(r.category),
    templateCount: Number(r.template_count),
    partnerCount: Number(r.partner_count),
    minPrice: Number(r.min_price),
    maxPrice: Number(r.max_price),
    minShipping: Number(r.min_shipping),
    maxShipping: Number(r.max_shipping),
  }));

  return c.json({ categories });
});

/* ------------------------------------------------------------------ */
/* GET /seller/marketplace/partners                                    */
/* Lists partner cards for a given category with filtering/sorting     */
/* ------------------------------------------------------------------ */

marketplaceRouter.get("/seller/marketplace/partners", async (c) => {
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 503);

  const category = c.req.query("category") || "tshirt";
  const sort = c.req.query("sort") || "price_asc";
  const qualityTier = c.req.query("quality_tier");

  let orderClause: string;
  switch (sort) {
    case "price_desc":
      orderClause = "pt.partner_price_zar DESC";
      break;
    case "rating":
      orderClause = "COALESCE(pp2.avg_rating, 0) DESC, pt.partner_price_zar ASC";
      break;
    case "speed":
      orderClause = "pt.estimated_days ASC, pt.partner_price_zar ASC";
      break;
    case "price_asc":
    default:
      orderClause = "pt.partner_price_zar ASC";
      break;
  }

  const qualityFilter = qualityTier ? "AND pp2.quality_tier = ?3" : "";
  const binds: unknown[] = [category];
  if (qualityTier) binds.push(qualityTier);

  const rows = await db
    .prepare(
      `SELECT
        pt.id as partner_template_id,
        pt.partner_id,
        pt.name as template_name,
        pt.description as template_description,
        pt.partner_price_zar,
        pt.shipping_price_zar,
        pt.estimated_days,
        pt.category,
        pt.quality_notes,
        pt.base_template_id,
        pp.name as partner_name,
        pp.company_name,
        pp2.logo_url,
        pp2.short_bio,
        pp2.location_city,
        pp2.location_province,
        pp2.avg_rating,
        pp2.review_count,
        pp2.quality_tier,
        pp2.featured,
        (SELECT COUNT(*) FROM partner_template_views ptv WHERE ptv.partner_template_id = pt.id) as view_count,
        (SELECT COUNT(*) FROM partner_template_colors ptc WHERE ptc.partner_template_id = pt.id AND ptc.in_stock = 1) as color_count,
        (SELECT COUNT(*) FROM partner_template_sizes pts WHERE pts.partner_template_id = pt.id AND pts.in_stock = 1) as size_count
      FROM partner_templates pt
      JOIN printing_partners pp ON pp.id = pt.partner_id AND pp.is_active = 1
      LEFT JOIN partner_profiles pp2 ON pp2.partner_id = pt.partner_id
      WHERE pt.is_active = 1 AND pt.is_approved = 1 AND pt.category = ?1
      ${qualityFilter}
      ORDER BY pp2.featured DESC, ${orderClause}`
    )
    .bind(...binds)
    .all();

  // Pricing rule is cached per-category in KV; admin writes invalidate on
  // short TTL rather than explicit eviction.
  const pricingRule = await loadPricingRule((c.env as Env).CONFIG_CACHE, db, category);

  // base_fee_zar is rebuilt to INTEGER cents by auto-migrate; the `?? 1500`
  // fallback (R15 in cents) matches the seeded defaults so the math stays
  // correct even if a category row is missing.
  const baseFeeCents = Number(pricingRule?.base_fee_zar ?? 1500);
  const commissionPct = Number(pricingRule?.commission_percent ?? 3);
  const sellerFeePct = Number(pricingRule?.seller_fee_percent ?? 10);

  const apiBase = (c.env as Env).API_BASE_URL || "";

  const partners = (rows.results || []).map((r: Record<string, unknown>) => {
    // partner_price_zar + shipping_price_zar are integer cents post cents-migration.
    const partnerPriceCents = Number(r.partner_price_zar);
    const shippingPriceCents = Number(r.shipping_price_zar);
    const platformMarkupCents = baseFeeCents + Math.round(partnerPriceCents * commissionPct / 100);
    const basePriceCents = partnerPriceCents + platformMarkupCents;

    return {
      partnerTemplateId: String(r.partner_template_id),
      partnerId: String(r.partner_id),
      templateName: String(r.template_name),
      templateDescription: r.template_description ? String(r.template_description) : null,
      partnerPrice: centsToZar(partnerPriceCents),
      shippingPrice: centsToZar(shippingPriceCents),
      basePrice: centsToZar(basePriceCents),
      partnerPriceCents,
      shippingPriceCents,
      basePriceCents,
      estimatedDays: Number(r.estimated_days),
      category: String(r.category),
      qualityNotes: r.quality_notes ? String(r.quality_notes) : null,
      baseTemplateId: r.base_template_id ? String(r.base_template_id) : null,
      partner: {
        name: String(r.partner_name),
        companyName: r.company_name ? String(r.company_name) : null,
        logoUrl: r.logo_url ? `${apiBase}${r.logo_url}` : null,
        shortBio: r.short_bio ? String(r.short_bio) : null,
        locationCity: r.location_city ? String(r.location_city) : null,
        locationProvince: r.location_province ? String(r.location_province) : null,
        avgRating: Number(r.avg_rating || 0),
        reviewCount: Number(r.review_count || 0),
        qualityTier: String(r.quality_tier || "standard"),
        featured: Number(r.featured) === 1,
      },
      viewCount: Number(r.view_count),
      colorCount: Number(r.color_count),
      sizeCount: Number(r.size_count),
      pricing: {
        baseFee: centsToZar(baseFeeCents),
        commissionPct,
        sellerFeePct,
      },
    };
  });

  return c.json({ partners, pricingRules: { baseFee: centsToZar(baseFeeCents), commissionPct, sellerFeePct } });
});

/* ------------------------------------------------------------------ */
/* GET /seller/marketplace/partner-template/:id                        */
/* Full template data for design tool (views, safezones, colors, etc.) */
/* ------------------------------------------------------------------ */

marketplaceRouter.get("/seller/marketplace/partner-template/:id", async (c) => {
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 503);

  const ptId = c.req.param("id");

  // Fetch partner template
  const pt = await db
    .prepare(
      `SELECT pt.*, pp.name as partner_name, pp.company_name,
        pp2.logo_url, pp2.quality_tier, pp2.avg_rating, pp2.review_count
      FROM partner_templates pt
      JOIN printing_partners pp ON pp.id = pt.partner_id
      LEFT JOIN partner_profiles pp2 ON pp2.partner_id = pt.partner_id
      WHERE pt.id = ?1 AND pt.is_active = 1 AND pt.is_approved = 1`
    )
    .bind(ptId)
    .first<Record<string, unknown>>();

  if (!pt) {
    return c.json({ error: "Partner template not found." }, 404);
  }

  // Fetch views, colors, sizes in parallel; pricing rule comes from KV cache.
  const [viewsResult, colorsResult, sizesResult, pricingRule] = await Promise.all([
    db.prepare("SELECT * FROM partner_template_views WHERE partner_template_id = ?1 ORDER BY sort_order").bind(ptId).all(),
    db.prepare("SELECT * FROM partner_template_colors WHERE partner_template_id = ?1 AND in_stock = 1 ORDER BY created_at").bind(ptId).all(),
    db.prepare("SELECT * FROM partner_template_sizes WHERE partner_template_id = ?1 AND in_stock = 1 ORDER BY sort_order").bind(ptId).all(),
    loadPricingRule((c.env as Env).CONFIG_CACHE, db, String(pt.category)),
  ]);

  // If this wraps an admin template and has no partner-specific views/colors/sizes, fall back to admin template data
  const baseTemplateId = pt.base_template_id ? String(pt.base_template_id) : null;
  let views = (viewsResult.results || []) as Record<string, unknown>[];
  let colors = (colorsResult.results || []) as Record<string, unknown>[];
  let sizes = (sizesResult.results || []) as Record<string, unknown>[];

  if (baseTemplateId && views.length === 0) {
    const adminViews = await db
      .prepare("SELECT id, view_name, mockup_url, safezone_json FROM product_views WHERE template_id = ?1")
      .bind(baseTemplateId)
      .all();
    views = (adminViews.results || []) as Record<string, unknown>[];
  }

  if (baseTemplateId && colors.length === 0) {
    const adminColors = await db
      .prepare("SELECT id, color_name, hex_code, texture_url FROM fabric_palettes WHERE template_id = ?1")
      .bind(baseTemplateId)
      .all();
    colors = (adminColors.results || []) as Record<string, unknown>[];
  }

  if (baseTemplateId && sizes.length === 0) {
    const adminSizes = await db
      .prepare("SELECT id, size_code, display_name, sort_order FROM template_sizes WHERE template_id = ?1 ORDER BY sort_order")
      .bind(baseTemplateId)
      .all();
    sizes = (adminSizes.results || []) as Record<string, unknown>[];
  }

  const apiBase = (c.env as Env).API_BASE_URL || "";

  // Money column-level values are integer cents; expose rand for the UI
  // plus *_cents for exact math.
  const partnerPriceCents = Number(pt.partner_price_zar);
  const shippingPriceCents = Number(pt.shipping_price_zar);
  const baseFeeCents = Number(pricingRule?.base_fee_zar ?? 1500); // category_pricing_rules is now cents
  const commissionPct = Number(pricingRule?.commission_percent ?? 3);
  const sellerFeePct = Number(pricingRule?.seller_fee_percent ?? 10);
  const platformMarkupCents = baseFeeCents + Math.round(partnerPriceCents * commissionPct / 100);
  const basePriceCents = partnerPriceCents + platformMarkupCents;

  return c.json({
    partnerTemplate: {
      id: String(pt.id),
      partnerId: String(pt.partner_id),
      baseTemplateId,
      name: String(pt.name),
      description: pt.description ? String(pt.description) : null,
      category: String(pt.category),
      partnerPrice: centsToZar(partnerPriceCents),
      shippingPrice: centsToZar(shippingPriceCents),
      basePrice: centsToZar(basePriceCents),
      partnerPriceCents,
      shippingPriceCents,
      basePriceCents,
      estimatedDays: Number(pt.estimated_days),
      qualityNotes: pt.quality_notes ? String(pt.quality_notes) : null,
      canvasWidth: Number(pt.canvas_width || 500),
      canvasHeight: Number(pt.canvas_height || 600),
      partner: {
        name: String(pt.partner_name),
        companyName: pt.company_name ? String(pt.company_name) : null,
        logoUrl: pt.logo_url ? `${apiBase}${pt.logo_url}` : null,
        qualityTier: String(pt.quality_tier || "standard"),
        avgRating: Number(pt.avg_rating || 0),
        reviewCount: Number(pt.review_count || 0),
      },
    },
    views: views.map((v: Record<string, unknown>) => ({
      id: String(v.id),
      viewName: String(v.view_name),
      mockupUrl: v.mockup_url ? `${apiBase}${v.mockup_url}` : null,
      safezoneJson: v.safezone_json ? JSON.parse(String(v.safezone_json)) : null,
      garmentOutlineJson: v.garment_outline_json ? JSON.parse(String(v.garment_outline_json)) : null,
      sortOrder: Number(v.sort_order || 0),
    })),
    colors: colors.map((cl: Record<string, unknown>) => ({
      id: String(cl.id),
      colorName: String(cl.color_name),
      hexCode: String(cl.hex_code),
      textureUrl: cl.texture_url ? `${apiBase}${cl.texture_url}` : null,
    })),
    sizes: sizes.map((s: Record<string, unknown>) => ({
      id: String(s.id),
      sizeCode: String(s.size_code),
      displayName: String(s.display_name),
      priceAdjustment: centsToZar(Number(s.price_adjustment_zar || 0)),
      priceAdjustmentCents: Number(s.price_adjustment_zar || 0),
      sortOrder: Number(s.sort_order || 0),
    })),
    pricing: {
      partnerPrice: centsToZar(partnerPriceCents),
      basePrice: centsToZar(basePriceCents),
      baseFee: centsToZar(baseFeeCents),
      commissionPct,
      sellerFeePct,
      shippingPrice: centsToZar(shippingPriceCents),
      partnerPriceCents,
      basePriceCents,
      baseFeeCents,
      shippingPriceCents,
    },
  });
});

/* ------------------------------------------------------------------ */
/* GET /seller/marketplace/compare                                     */
/* Side-by-side comparison of partner templates                        */
/* ------------------------------------------------------------------ */

marketplaceRouter.get("/seller/marketplace/compare", async (c) => {
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 503);

  const idsParam = c.req.query("ids") || "";
  const ids = idsParam.split(",").filter(Boolean).slice(0, 4);
  if (ids.length < 2) {
    return c.json({ error: "Provide at least 2 partner template IDs to compare." }, 400);
  }

  const placeholders = ids.map((_, i) => `?${i + 1}`).join(",");
  const rows = await db
    .prepare(
      `SELECT pt.*, pp.name as partner_name, pp.company_name,
        pp2.logo_url, pp2.quality_tier, pp2.avg_rating, pp2.review_count,
        pp2.location_city, pp2.location_province,
        (SELECT COUNT(*) FROM partner_template_views ptv WHERE ptv.partner_template_id = pt.id) as view_count,
        (SELECT COUNT(*) FROM partner_template_colors ptc WHERE ptc.partner_template_id = pt.id AND ptc.in_stock = 1) as color_count,
        (SELECT COUNT(*) FROM partner_template_sizes pts WHERE pts.partner_template_id = pt.id AND pts.in_stock = 1) as size_count
      FROM partner_templates pt
      JOIN printing_partners pp ON pp.id = pt.partner_id
      LEFT JOIN partner_profiles pp2 ON pp2.partner_id = pt.partner_id
      WHERE pt.id IN (${placeholders}) AND pt.is_active = 1 AND pt.is_approved = 1`
    )
    .bind(...ids)
    .all();

  // Fetch pricing rule (cached) for the category of the first result
  const firstRow = (rows.results || [])[0] as Record<string, unknown> | undefined;
  const category = firstRow ? String(firstRow.category) : "tshirt";
  const pricingRule = await loadPricingRule((c.env as Env).CONFIG_CACHE, db, category);

  // base_fee_zar is INTEGER cents post-migration; fallback matches seed (R15).
  const baseFeeCents = Number(pricingRule?.base_fee_zar ?? 1500);
  const commissionPct = Number(pricingRule?.commission_percent ?? 3);

  const apiBase = (c.env as Env).API_BASE_URL || "";

  const comparisons = (rows.results || []).map((r: Record<string, unknown>) => {
    const partnerPriceCents = Number(r.partner_price_zar);
    const shippingPriceCents = Number(r.shipping_price_zar);
    const platformMarkupCents = baseFeeCents + Math.round(partnerPriceCents * commissionPct / 100);
    const basePriceCents = partnerPriceCents + platformMarkupCents;
    const totalCostCents = basePriceCents + shippingPriceCents;

    return {
      partnerTemplateId: String(r.id),
      partnerId: String(r.partner_id),
      templateName: String(r.name),
      partnerPrice: centsToZar(partnerPriceCents),
      shippingPrice: centsToZar(shippingPriceCents),
      basePrice: centsToZar(basePriceCents),
      totalCost: centsToZar(totalCostCents),
      estimatedDays: Number(r.estimated_days),
      qualityNotes: r.quality_notes ? String(r.quality_notes) : null,
      partner: {
        name: String(r.partner_name),
        companyName: r.company_name ? String(r.company_name) : null,
        logoUrl: r.logo_url ? `${apiBase}${r.logo_url}` : null,
        locationCity: r.location_city ? String(r.location_city) : null,
        locationProvince: r.location_province ? String(r.location_province) : null,
        avgRating: Number(r.avg_rating || 0),
        reviewCount: Number(r.review_count || 0),
        qualityTier: String(r.quality_tier || "standard"),
      },
      viewCount: Number(r.view_count),
      colorCount: Number(r.color_count),
      sizeCount: Number(r.size_count),
    };
  });

  return c.json({ comparisons });
});
