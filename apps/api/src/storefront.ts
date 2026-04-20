import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { addLedgerEntry } from "./ledger";
import { parsePaginationParams, decodeCursor, encodeCursor } from "./pagination";
import { kvCacheGet } from "./kv-cache";
import { buildOzowPaymentForm, verifyPaymentWebhookHash } from "./ozow";
import { checkRateLimit } from "./security";
import { issueReviewToken, verifyReviewToken, isVerifiedPurchase } from "./reviews";

type Env = {
  DB?: D1Database;
  CONFIG_CACHE?: KVNamespace;
};

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

/** Safely parse stored JSON — return fallback on corruption */
const safeParse = (val: unknown, fallback: unknown) => {
  try { return JSON.parse(String(val)); } catch { return fallback; }
};

const defaultSettings = {
  menu: { title: "Zomieks Store", links: ["Home", "Products", "Track Order"] },
  banner: { heading: "Create. Sell. Scale.", imageUrl: null as string | null },
  products: { layout: "grid", showReviews: true },
  footer: { trackOrderEnabled: true, socialLinks: ["instagram", "tiktok"], layoutBgColor: "#111827", layoutTextColor: "#ffffff" }
};

const defaultTemplates = [
  {
    id: "default-classic",
    name: "Classic",
    settings: defaultSettings
  },
  {
    id: "default-bold",
    name: "Bold Launch",
    settings: {
      menu: { title: "Launch Store", links: ["Home", "Collections", "Track Order"] },
      banner: { heading: "Drop New Designs Weekly", imageUrl: null as string | null },
      products: { layout: "grid", showReviews: true },
      footer: { trackOrderEnabled: true, socialLinks: ["instagram", "facebook"] }
    }
  }
];

export const storefrontRouter = new Hono<{ Bindings: Env; Variables: Variables }>();

storefrontRouter.get("/seller/storefront", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const row = await database
    .prepare(
      `
      SELECT menu_json, banner_json, products_json, footer_json
      FROM storefront_settings
      WHERE seller_id = ?1
      `
    )
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (!row) {
    return context.json(defaultSettings);
  }

  const parsedBanner = safeParse(row.banner_json, defaultSettings.banner) as Record<string, unknown>;
  const announcement = parsedBanner._announcement ?? null;
  delete parsedBanner._announcement;
  return context.json({
    menu: safeParse(row.menu_json, defaultSettings.menu),
    banner: parsedBanner,
    products: safeParse(row.products_json, defaultSettings.products),
    footer: safeParse(row.footer_json, defaultSettings.footer),
    announcement,
  });
});

storefrontRouter.get("/seller/storefront/templates", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const result = await database
    .prepare(
      `
      SELECT id, name, menu_json, banner_json, products_json, footer_json, updated_at
      FROM storefront_templates
      WHERE seller_id = ?1
      ORDER BY updated_at DESC
      `
    )
    .bind(user.id)
    .all();

  const templates = (result.results || []).map((row) => {
    const value = row as Record<string, unknown>;
    return {
      id: String(value.id),
      name: String(value.name),
      settings: {
        menu: safeParse(value.menu_json, defaultSettings.menu),
        banner: safeParse(value.banner_json, defaultSettings.banner),
        products: safeParse(value.products_json, defaultSettings.products),
        footer: safeParse(value.footer_json, defaultSettings.footer)
      },
      updatedAt: String(value.updated_at)
    };
  });

  return context.json({ defaults: defaultTemplates, templates });
});

storefrontRouter.post("/seller/storefront/templates", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const payload = (await context.req.json()) as {
    name?: string;
    settings?: typeof defaultSettings;
  };

  const name = (payload.name || "My Template").trim().slice(0, 60);
  const templateId = crypto.randomUUID();
  const settings = payload.settings || defaultSettings;

  await database
    .prepare(
      `
      INSERT OR IGNORE INTO sellers (id, email, role)
      VALUES (?1, ?2, 'seller')
      `
    )
    .bind(user.id, `${user.id}@zomieks.local`)
    .run();

  await database
    .prepare(
      `
      INSERT INTO storefront_templates (
        id,
        seller_id,
        name,
        menu_json,
        banner_json,
        products_json,
        footer_json,
        updated_at
      )
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, CURRENT_TIMESTAMP)
      `
    )
    .bind(
      templateId,
      user.id,
      name || "My Template",
      JSON.stringify(settings.menu),
      JSON.stringify(settings.banner),
      JSON.stringify(settings.products),
      JSON.stringify(settings.footer)
    )
    .run();

  return context.json({ id: templateId }, 201);
});

storefrontRouter.post("/seller/storefront/templates/:id/apply", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const templateId = context.req.param("id");
  const template = await database
    .prepare(
      `
      SELECT menu_json, banner_json, products_json, footer_json
      FROM storefront_templates
      WHERE id = ?1 AND seller_id = ?2
      `
    )
    .bind(templateId, user.id)
    .first<Record<string, unknown>>();

  if (!template) {
    return context.json({ error: "Template not found." }, 404);
  }

  await database
    .prepare(
      `
      INSERT OR REPLACE INTO storefront_settings (
        seller_id,
        menu_json,
        banner_json,
        products_json,
        footer_json,
        updated_at
      )
      VALUES (?1, ?2, ?3, ?4, ?5, CURRENT_TIMESTAMP)
      `
    )
    .bind(
      user.id,
      String(template.menu_json),
      String(template.banner_json),
      String(template.products_json),
      String(template.footer_json)
    )
    .run();

  return context.json({ ok: true });
});

storefrontRouter.put("/seller/storefront", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);

  // Verify seller still exists in DB (may have been deleted by DB reset)
  const exists = await database
    .prepare("SELECT id FROM sellers WHERE id = ?1")
    .bind(user.id)
    .first();
  if (!exists) {
    return context.json({ error: "Seller account not found. Please log out and register again." }, 404);
  }

  const payload = (await context.req.json()) as typeof defaultSettings & { announcement?: string | null };

  await database
    .prepare(
      `
      INSERT OR REPLACE INTO storefront_settings (
        seller_id,
        menu_json,
        banner_json,
        products_json,
        footer_json,
        updated_at
      )
      VALUES (?1, ?2, ?3, ?4, ?5, CURRENT_TIMESTAMP)
      `
    )
    .bind(
      user.id,
      JSON.stringify(payload.menu),
      JSON.stringify({ ...(payload.banner || {}), _announcement: payload.announcement ?? null }),
      JSON.stringify(payload.products),
      JSON.stringify(payload.footer)
    )
    .run();

  return context.json({ ok: true });
});

storefrontRouter.get("/stores/:sellerId", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const sellerId = context.req.param("sellerId");

  // Try slug first, then custom domain, then fallback to sellerId
  let resolvedSellerId = sellerId;
  const bySlug = await database
    .prepare("SELECT id FROM sellers WHERE store_slug = ?1 OR (custom_domain = ?1 AND custom_domain_disabled = 0)")
    .bind(sellerId)
    .first<Record<string, unknown>>();
  if (bySlug) {
    resolvedSellerId = String(bySlug.id);
  }

  // Parse pagination params for products
  const url = new URL(context.req.url);
  const paginationParams = parsePaginationParams(url);
  const productCursorValue = paginationParams.cursor ? decodeCursor(paginationParams.cursor) : null;

  // Feature 1: Price filtering & sort
  const minPriceParam = context.req.query("minPrice");
  const maxPriceParam = context.req.query("maxPrice");
  const sortParam = context.req.query("sort"); // "newest" | "price_asc" | "price_desc" | "popular"
  const minPrice = minPriceParam ? parseFloat(minPriceParam) : null;
  const maxPrice = maxPriceParam ? parseFloat(maxPriceParam) : null;

  // P4: Parallelize the independent queries instead of sequential
  const collectionSlug = context.req.query("collection")?.trim();

  const [sellerInfo, settings, productsResult, collectionsResult] = await Promise.all([
    database
      .prepare(`SELECT name, store_slug, logo_url, primary_color, secondary_color, font_family, template_id,
                gradient_enabled, background_pattern, hero_subtitle, hero_cta_text, products_title,
                favicon_url, seo_description, og_image_url,
                menu_style, footer_style, footer_tagline, card_style, card_shadow, banner_overlay,
                paid_theme_config
                FROM sellers WHERE id = ?1`)
      .bind(resolvedSellerId)
      .first<Record<string, unknown>>(),
    database
      .prepare(
        `SELECT menu_json, banner_json, products_json, footer_json, updated_at
         FROM storefront_settings
         WHERE seller_id = ?1`
      )
      .bind(resolvedSellerId)
      .first<Record<string, unknown>>(),
    (async () => {
      const searchQuery = context.req.query("q")?.trim();
      const fetchLimit = paginationParams.limit + 1;

      // Feature 9: Include order_count for social proof badges
      const selectCols = `p.id, p.name, p.base_price, p.markup, p.design_image_url, p.design_image_url_back, p.mockup_image_url_front, p.mockup_image_url_back, p.mockup_card_url_front, p.mockup_hero_url_front, p.og_image_url, p.thumbhash, p.tshirt_color, p.sellable_colors, p.preview_color, p.template_id, p.updated_at, COALESCE(oc.order_count, 0) as order_count, COALESCE(rv.avg_rating, 0) as avg_rating, COALESCE(rv.review_count, 0) as review_count`;
      const orderCountJoin = `LEFT JOIN (SELECT product_id, COUNT(*) as order_count FROM orders WHERE status IN ('paid','processing','shipped','delivered') GROUP BY product_id) oc ON oc.product_id = p.id
        LEFT JOIN (SELECT product_id, ROUND(AVG(rating) * 10) / 10 as avg_rating, COUNT(*) as review_count FROM product_reviews WHERE status = 'published' GROUP BY product_id) rv ON rv.product_id = p.id`;

      // Feature 1: Price filter conditions
      let priceFilter = "";
      const priceBinds: number[] = [];
      if (minPrice !== null && isFinite(minPrice)) {
        priceFilter += ` AND (p.base_price + p.markup) >= ?MINPRICE`;
        priceBinds.push(minPrice);
      }
      if (maxPrice !== null && isFinite(maxPrice)) {
        priceFilter += ` AND (p.base_price + p.markup) <= ?MAXPRICE`;
        priceBinds.push(maxPrice);
      }

      // Feature 1: Sort order
      let orderBy = "p.updated_at DESC";
      if (sortParam === "price_asc") orderBy = "(p.base_price + p.markup) ASC, p.updated_at DESC";
      else if (sortParam === "price_desc") orderBy = "(p.base_price + p.markup) DESC, p.updated_at DESC";
      else if (sortParam === "popular") orderBy = "order_count DESC, p.updated_at DESC";

      // Build dynamic query with proper bind numbering
      const buildQuery = (extraConditions: string, baseBinds: (string | number)[]) => {
        let paramIdx = baseBinds.length;
        let sql = `SELECT ${selectCols} FROM products p ${orderCountJoin} WHERE p.seller_id = ?1 AND p.status = 'published'${extraConditions}`;
        if (minPrice !== null && isFinite(minPrice)) {
          paramIdx++;
          sql = sql.replace("?MINPRICE", `?${paramIdx}`);
        }
        if (maxPrice !== null && isFinite(maxPrice)) {
          paramIdx++;
          sql = sql.replace("?MAXPRICE", `?${paramIdx}`);
        }
        paramIdx++;
        sql += ` ORDER BY ${orderBy} LIMIT ?${paramIdx}`;
        return { sql, binds: [...baseBinds, ...priceBinds, fetchLimit] };
      };

      if (searchQuery && productCursorValue) {
        const { sql, binds } = buildQuery(` AND p.name LIKE ?2 AND p.updated_at < ?3${priceFilter}`, [resolvedSellerId, `%${searchQuery}%`, productCursorValue]);
        return database.prepare(sql).bind(...binds).all();
      }
      if (searchQuery) {
        const { sql, binds } = buildQuery(` AND p.name LIKE ?2${priceFilter}`, [resolvedSellerId, `%${searchQuery}%`]);
        return database.prepare(sql).bind(...binds).all();
      }
      if (productCursorValue) {
        const { sql, binds } = buildQuery(` AND p.updated_at < ?2${priceFilter}`, [resolvedSellerId, productCursorValue]);
        return database.prepare(sql).bind(...binds).all();
      }
      const { sql, binds } = buildQuery(`${priceFilter}`, [resolvedSellerId]);
      return database.prepare(sql).bind(...binds).all();
    })(),
    // Fetch collections for this store
    database
      .prepare(
        `SELECT id, name, slug, description, sort_order
         FROM product_collections
         WHERE seller_id = ?1
         ORDER BY sort_order ASC, created_at DESC`
      )
      .bind(resolvedSellerId)
      .all()
      .catch(() => ({ results: [] })),
  ]);

  let allProductRows = (productsResult.results || []) as Record<string, unknown>[];

  // Filter by collection if specified
  if (collectionSlug && allProductRows.length > 0) {
    const collectionRow = (collectionsResult.results || []).find(
      (cr: Record<string, unknown>) => String(cr.slug) === collectionSlug
    ) as Record<string, unknown> | undefined;
    if (collectionRow) {
      const collectionItems = await database
        .prepare("SELECT product_id FROM product_collection_items WHERE collection_id = ?1")
        .bind(String(collectionRow.id))
        .all();
      const productIds = new Set((collectionItems.results || []).map((r: Record<string, unknown>) => String(r.product_id)));
      allProductRows = allProductRows.filter((r) => productIds.has(String(r.id)));
    }
  }

  const hasMoreProducts = allProductRows.length > paginationParams.limit;
  const productRows = hasMoreProducts ? allProductRows.slice(0, paginationParams.limit) : allProductRows;

  const nextProductCursor = hasMoreProducts && productRows.length > 0
    ? encodeCursor(String(productRows[productRows.length - 1].updated_at))
    : null;
  const prevProductCursor = productRows.length > 0 && paginationParams.cursor
    ? encodeCursor(String(productRows[0].updated_at))
    : null;

  const products = productRows.map((row) => {
    const value = row as Record<string, unknown>;
    // products.base_price + .markup are integer cents.
    const basePriceCents = Number(value.base_price);
    const markupCents = Number(value.markup);
    const basePrice = basePriceCents / 100;
    const markup = markupCents / 100;
    return {
      id: String(value.id),
      name: String(value.name),
      basePrice,
      markup,
      salePrice: (basePriceCents + markupCents) / 100,
      basePriceCents,
      markupCents,
      salePriceCents: basePriceCents + markupCents,
      designImageUrl: value.design_image_url ? String(value.design_image_url) : null,
      designImageUrlBack: value.design_image_url_back ? String(value.design_image_url_back) : null,
      mockupImageUrlFront: value.mockup_image_url_front ? String(value.mockup_image_url_front) : null,
      mockupImageUrlBack: value.mockup_image_url_back ? String(value.mockup_image_url_back) : null,
      mockupCardUrlFront: value.mockup_card_url_front ? String(value.mockup_card_url_front) : null,
      mockupHeroUrlFront: value.mockup_hero_url_front ? String(value.mockup_hero_url_front) : null,
      ogImageUrl: value.og_image_url ? String(value.og_image_url) : null,
      thumbhash: value.thumbhash ? String(value.thumbhash) : null,
      tshirtColor: String(value.tshirt_color || "#1A1A1A"),
      sellableColors: (() => { try { return JSON.parse(String(value.sellable_colors || '["#FFFFFF","#1A1A1A"]')); } catch { return ["#FFFFFF", "#1A1A1A"]; } })(),
      previewColor: String(value.preview_color || "#1A1A1A"),
      templateId: value.template_id ? String(value.template_id) : null,
      orderCount: Number(value.order_count || 0),
      colorMockups: {} as Record<string, { front: string | null; back: string | null }>,
      safezones: null as Record<string, { x: number; y: number; width: number; height: number }> | null,
    };
  });

  // For products without a template, auto-assign the first available template (admin default)
  // so they get proper mockup images instead of the hardcoded polygon fallback.
  const productsWithoutTemplate = products.filter((p) => !p.templateId);
  if (productsWithoutTemplate.length > 0) {
    try {
      const defaultTemplate = await database
        .prepare("SELECT id FROM product_templates ORDER BY created_at ASC LIMIT 1")
        .first<Record<string, unknown>>();
      if (defaultTemplate) {
        const defaultId = String(defaultTemplate.id);
        for (const p of productsWithoutTemplate) {
          p.templateId = defaultId;
        }
      }
    } catch { /* non-critical */ }
  }

  // Fetch per-color mockup images from template_mockups for products with a template
  const templateIds = [...new Set(products.map((p) => p.templateId).filter(Boolean))] as string[];
  if (templateIds.length > 0) {
    try {
      const placeholders = templateIds.map((_, i) => `?${i + 1}`).join(",");
      const [mockupsResult, palettesResult, viewsResult] = await Promise.all([
        database
          .prepare(`SELECT template_id, view_name, color_id, mockup_url FROM template_mockups WHERE template_id IN (${placeholders})`)
          .bind(...templateIds)
          .all(),
        database
          .prepare(`SELECT id, template_id, hex_code FROM fabric_palettes WHERE template_id IN (${placeholders})`)
          .bind(...templateIds)
          .all(),
        database
          .prepare(`SELECT template_id, view_name, safezone_json, mockup_url FROM product_views WHERE template_id IN (${placeholders})`)
          .bind(...templateIds)
          .all(),
      ]);

      // Build color_id → hex lookup
      const colorIdToHex: Record<string, string> = {};
      for (const row of (palettesResult.results || []) as Record<string, unknown>[]) {
        colorIdToHex[String(row.id)] = String(row.hex_code || "").toUpperCase();
      }

      // Build template → hex → { front, back } lookup
      // Return relative /assets/ paths so the frontend can proxy them (avoids CORS issues)
      const templateColorMockups: Record<string, Record<string, { front: string | null; back: string | null }>> = {};
      for (const row of (mockupsResult.results || []) as Record<string, unknown>[]) {
        const tid = String(row.template_id);
        const hex = colorIdToHex[String(row.color_id)];
        if (!hex) continue;
        if (!templateColorMockups[tid]) templateColorMockups[tid] = {};
        if (!templateColorMockups[tid][hex]) templateColorMockups[tid][hex] = { front: null, back: null };
        const view = String(row.view_name);
        const rawUrl = String(row.mockup_url);
        // Strip any absolute origin prefix — return relative path for CORS-safe loading
        const url = rawUrl.startsWith("http") ? new URL(rawUrl).pathname : rawUrl;
        if (view === "front") templateColorMockups[tid][hex].front = url;
        if (view === "back") templateColorMockups[tid][hex].back = url;
      }

      // Build template → view → safezone lookup AND default mockup URLs from product_views
      const templateSafezones: Record<string, Record<string, { x: number; y: number; width: number; height: number }>> = {};
      const templateDefaultMockups: Record<string, { front: string | null; back: string | null }> = {};
      for (const row of (viewsResult.results || []) as Record<string, unknown>[]) {
        const tid = String(row.template_id);
        const viewName = String(row.view_name);
        if (row.safezone_json) {
          try {
            const sz = JSON.parse(String(row.safezone_json));
            if (!templateSafezones[tid]) templateSafezones[tid] = {};
            templateSafezones[tid][viewName] = { x: Number(sz.x), y: Number(sz.y), width: Number(sz.width), height: Number(sz.height) };
          } catch { /* skip invalid */ }
        }
        // Use product_views.mockup_url as the default (non-color-specific) mockup image
        if (row.mockup_url) {
          if (!templateDefaultMockups[tid]) templateDefaultMockups[tid] = { front: null, back: null };
          const rawUrl = String(row.mockup_url);
          const url = rawUrl.startsWith("http") ? new URL(rawUrl).pathname : rawUrl;
          if (viewName === "front") templateDefaultMockups[tid].front = url;
          if (viewName === "back") templateDefaultMockups[tid].back = url;
        }
      }

      // Attach to products — use per-color mockups when available, fallback to default template mockups
      for (const p of products) {
        if (p.templateId) {
          const perColor = templateColorMockups[p.templateId] || {};
          const defaults = templateDefaultMockups[p.templateId];

          // For every sellable color, ensure there's at least the default mockup
          if (defaults) {
            const allColors = p.sellableColors as string[] || [];
            for (const hex of allColors) {
              const upper = hex.toUpperCase();
              if (!perColor[upper]) {
                perColor[upper] = { front: defaults.front, back: defaults.back };
              } else {
                // Fill in missing views from defaults
                if (!perColor[upper].front && defaults.front) perColor[upper].front = defaults.front;
                if (!perColor[upper].back && defaults.back) perColor[upper].back = defaults.back;
              }
            }
            // Also add a "__default" key so the frontend can always find a fallback
            perColor["__default"] = { front: defaults.front, back: defaults.back };
          }

          p.colorMockups = perColor;
        }
        if (p.templateId && templateSafezones[p.templateId]) {
          p.safezones = templateSafezones[p.templateId];
        }
        // Add bundle manifest URL for templates with published bundles
        if (p.templateId) {
          try {
            const tmpl = await database
              .prepare("SELECT current_version FROM product_templates WHERE id = ?1 AND current_version > 0")
              .bind(p.templateId)
              .first<Record<string, unknown>>();
            if (tmpl) {
              (p as any).bundleVersion = Number(tmpl.current_version);
            }
          } catch { /* non-critical */ }
        }
      }
    } catch { /* non-critical — fallback to single mockup */ }
  }

  if (!settings && products.length === 0 && !sellerInfo) {
    return context.json({ error: "Storefront not found." }, 404);
  }

  // Lookup theme catalog to determine if theme is free/paid
  let themeIsFree = true;
  let paidThemeConfig = {};
  let sellerPlanCode = "free";
  if (sellerInfo) {
    const templateId = String(sellerInfo.template_id || "starter");
    const [themeCatalog, sellerSub] = await Promise.all([
      database
        .prepare("SELECT is_free FROM theme_catalog WHERE id = ?1")
        .bind(templateId)
        .first<Record<string, unknown>>(),
      database
        .prepare("SELECT plan_code FROM seller_subscriptions WHERE seller_id = ?1")
        .bind(resolvedSellerId)
        .first<Record<string, unknown>>(),
    ]);
    if (themeCatalog) {
      themeIsFree = themeCatalog.is_free === 1;
    }
    if (sellerSub) {
      sellerPlanCode = String(sellerSub.plan_code);
    }
    try {
      paidThemeConfig = JSON.parse(String(sellerInfo.paid_theme_config || "{}"));
    } catch { /* empty */ }
  }

  // P14: Cache storefront data at the edge for 60s, serve stale for 5min
  const response = context.json({
    sellerId: resolvedSellerId,
    storeName: sellerInfo ? String(sellerInfo.name || "Store") : "Store",
    storeSlug: sellerInfo?.store_slug ? String(sellerInfo.store_slug) : null,
    theme: sellerInfo ? {
      logoUrl: sellerInfo.logo_url ? String(sellerInfo.logo_url) : null,
      primaryColor: String(sellerInfo.primary_color || "#4f46e5"),
      secondaryColor: String(sellerInfo.secondary_color || "#7c3aed"),
      fontFamily: String(sellerInfo.font_family || "Inter"),
      templateId: String(sellerInfo.template_id || "starter"),
      gradientEnabled: sellerInfo.gradient_enabled !== 0 && sellerInfo.gradient_enabled !== "0",
      backgroundPattern: String(sellerInfo.background_pattern || ""),
      heroSubtitle: String(sellerInfo.hero_subtitle || ""),
      heroCtaText: String(sellerInfo.hero_cta_text || "Shop Now"),
      productsTitle: String(sellerInfo.products_title || "Products"),
      faviconUrl: sellerInfo.favicon_url ? String(sellerInfo.favicon_url) : null,
      seoDescription: String(sellerInfo.seo_description || ""),
      ogImageUrl: sellerInfo.og_image_url ? String(sellerInfo.og_image_url) : null,
      menuStyle: String(sellerInfo.menu_style || "default"),
      footerStyle: String(sellerInfo.footer_style || "classic"),
      footerTagline: String(sellerInfo.footer_tagline || ""),
      cardStyle: String(sellerInfo.card_style || "rounded"),
      cardShadow: String(sellerInfo.card_shadow || "medium"),
      bannerOverlay: Number(sellerInfo.banner_overlay || 0),
    } : null,
    settings: settings
      ? (() => {
          const parsedBannerPublic = safeParse(settings.banner_json, defaultSettings.banner) as Record<string, unknown>;
          const announcementPublic = parsedBannerPublic._announcement ?? null;
          delete parsedBannerPublic._announcement;
          return {
            menu: safeParse(settings.menu_json, defaultSettings.menu),
            banner: parsedBannerPublic,
            products: safeParse(settings.products_json, defaultSettings.products),
            footer: safeParse(settings.footer_json, defaultSettings.footer),
            announcement: announcementPublic,
            updatedAt: String(settings.updated_at),
          };
        })()
      : defaultSettings,
    products,
    pagination: {
      hasMore: hasMoreProducts,
      nextCursor: nextProductCursor,
      prevCursor: prevProductCursor,
    },
    collections: ((collectionsResult.results || []) as Record<string, unknown>[]).map((cr) => ({
      id: String(cr.id),
      name: String(cr.name),
      slug: String(cr.slug),
      description: String(cr.description || ""),
    })),
    themeIsFree,
    paidThemeConfig,
    sellerPlanCode,
  });
  response.headers.set("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
  response.headers.set("Vary", "Accept-Encoding");
  return response;
});

/* ------------------------------------------------------------------ */
/* Seller theme / website builder settings                             */
/* ------------------------------------------------------------------ */
// Public policies endpoint (no auth needed)
storefrontRouter.get("/policies", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const row = await database
    .prepare("SELECT privacy_policy, terms_conditions, refund_policy, updated_at FROM platform_policies WHERE id = 'default'")
    .first<Record<string, unknown>>();

  return context.json({
    policies: row || { privacy_policy: "", terms_conditions: "", refund_policy: "" },
  });
});

storefrontRouter.get("/seller/theme", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const seller = await database
    .prepare(`SELECT name, store_slug, logo_url, primary_color, secondary_color, font_family, template_id,
              gradient_enabled, background_pattern, hero_subtitle, hero_cta_text, products_title,
              favicon_url, seo_description, og_image_url,
              menu_style, footer_style, footer_tagline, card_style, card_shadow, banner_overlay
              FROM sellers WHERE id = ?1`)
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (!seller) {
    return context.json({ error: "Seller not found." }, 404);
  }

  return context.json({
    storeName: String(seller.name || ""),
    storeSlug: seller.store_slug ? String(seller.store_slug) : null,
    logoUrl: seller.logo_url ? String(seller.logo_url) : null,
    primaryColor: String(seller.primary_color || "#4f46e5"),
    secondaryColor: String(seller.secondary_color || "#7c3aed"),
    fontFamily: String(seller.font_family || "Inter"),
    templateId: String(seller.template_id || "starter"),
    gradientEnabled: seller.gradient_enabled !== 0 && seller.gradient_enabled !== "0",
    backgroundPattern: String(seller.background_pattern || ""),
    heroSubtitle: String(seller.hero_subtitle || ""),
    heroCtaText: String(seller.hero_cta_text || "Shop Now"),
    productsTitle: String(seller.products_title || "Products"),
    faviconUrl: seller.favicon_url ? String(seller.favicon_url) : null,
    seoDescription: String(seller.seo_description || ""),
    ogImageUrl: seller.og_image_url ? String(seller.og_image_url) : null,
    menuStyle: String(seller.menu_style || "default"),
    footerStyle: String(seller.footer_style || "classic"),
    footerTagline: String(seller.footer_tagline || ""),
    cardStyle: String(seller.card_style || "rounded"),
    cardShadow: String(seller.card_shadow || "medium"),
    bannerOverlay: Number(seller.banner_overlay || 0),
  });
});

storefrontRouter.put("/seller/theme", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);

  // Verify seller still exists in DB (may have been deleted by DB reset)
  const exists = await database
    .prepare("SELECT id FROM sellers WHERE id = ?1")
    .bind(user.id)
    .first();
  if (!exists) {
    return context.json({ error: "Seller account not found. Please log out and register again." }, 404);
  }

  const payload = (await context.req.json()) as {
    storeName?: string;
    logoUrl?: string | null;
    primaryColor?: string;
    secondaryColor?: string;
    fontFamily?: string;
    templateId?: string;
    gradientEnabled?: boolean;
    backgroundPattern?: string;
    heroSubtitle?: string;
    heroCtaText?: string;
    productsTitle?: string;
    faviconUrl?: string | null;
    seoDescription?: string;
    ogImageUrl?: string | null;
    menuStyle?: string;
    footerStyle?: string;
    footerTagline?: string;
    cardStyle?: string;
    cardShadow?: string;
    bannerOverlay?: number;
  };

  // Input validation
  const hexColorRegex = /^#[0-9a-fA-F]{6}$/;
  if (payload.primaryColor && !hexColorRegex.test(payload.primaryColor)) {
    return context.json({ error: "Invalid primary color format. Use #RRGGBB." }, 400);
  }
  if (payload.secondaryColor && !hexColorRegex.test(payload.secondaryColor)) {
    return context.json({ error: "Invalid secondary color format. Use #RRGGBB." }, 400);
  }
  if (payload.storeName && payload.storeName.length > 100) {
    return context.json({ error: "Store name must be 100 characters or less." }, 400);
  }
  if (payload.seoDescription && payload.seoDescription.length > 300) {
    return context.json({ error: "SEO description must be 300 characters or less." }, 400);
  }
  if (payload.bannerOverlay !== undefined && (payload.bannerOverlay < 0 || payload.bannerOverlay > 1)) {
    return context.json({ error: "Banner overlay must be between 0 and 1." }, 400);
  }
  const validMenuStyles = ["default", "centered", "minimal", "transparent"];
  if (payload.menuStyle && !validMenuStyles.includes(payload.menuStyle)) {
    return context.json({ error: "Invalid menu style." }, 400);
  }
  const validFooterStyles = ["classic", "centered", "minimal", "columns"];
  if (payload.footerStyle && !validFooterStyles.includes(payload.footerStyle)) {
    return context.json({ error: "Invalid footer style." }, 400);
  }
  const validCardStyles = ["rounded", "sharp", "pill", "minimal", "elevated"];
  if (payload.cardStyle && !validCardStyles.includes(payload.cardStyle)) {
    return context.json({ error: "Invalid card style." }, 400);
  }
  const validCardShadows = ["none", "small", "medium", "large"];
  if (payload.cardShadow && !validCardShadows.includes(payload.cardShadow)) {
    return context.json({ error: "Invalid card shadow." }, 400);
  }

  await database
    .prepare(
      `UPDATE sellers SET
         name = COALESCE(?2, name),
         logo_url = COALESCE(?3, logo_url),
         primary_color = COALESCE(?4, primary_color),
         secondary_color = COALESCE(?5, secondary_color),
         font_family = COALESCE(?6, font_family),
         template_id = COALESCE(?7, template_id),
         gradient_enabled = COALESCE(?8, gradient_enabled),
         background_pattern = COALESCE(?9, background_pattern),
         hero_subtitle = COALESCE(?10, hero_subtitle),
         hero_cta_text = COALESCE(?11, hero_cta_text),
         products_title = COALESCE(?12, products_title),
         favicon_url = COALESCE(?13, favicon_url),
         seo_description = COALESCE(?14, seo_description),
         og_image_url = COALESCE(?15, og_image_url),
         menu_style = COALESCE(?16, menu_style),
         footer_style = COALESCE(?17, footer_style),
         footer_tagline = COALESCE(?18, footer_tagline),
         card_style = COALESCE(?19, card_style),
         card_shadow = COALESCE(?20, card_shadow),
         banner_overlay = COALESCE(?21, banner_overlay)
       WHERE id = ?1`
    )
    .bind(
      user.id,
      payload.storeName || null,
      payload.logoUrl !== undefined ? payload.logoUrl : null,
      payload.primaryColor || null,
      payload.secondaryColor || null,
      payload.fontFamily || null,
      payload.templateId || null,
      payload.gradientEnabled !== undefined ? (payload.gradientEnabled ? 1 : 0) : null,
      payload.backgroundPattern !== undefined ? payload.backgroundPattern : null,
      payload.heroSubtitle !== undefined ? payload.heroSubtitle : null,
      payload.heroCtaText !== undefined ? payload.heroCtaText : null,
      payload.productsTitle !== undefined ? payload.productsTitle : null,
      payload.faviconUrl !== undefined ? payload.faviconUrl : null,
      payload.seoDescription !== undefined ? payload.seoDescription : null,
      payload.ogImageUrl !== undefined ? payload.ogImageUrl : null,
      payload.menuStyle || null,
      payload.footerStyle || null,
      payload.footerTagline !== undefined ? payload.footerTagline : null,
      payload.cardStyle || null,
      payload.cardShadow || null,
      payload.bannerOverlay !== undefined ? payload.bannerOverlay : null,
    )
    .run();

  // Audit log
  try {
    await database
      .prepare(`INSERT INTO storefront_audit_log (id, seller_id, action, details) VALUES (lower(hex(randomblob(16))), ?1, ?2, ?3)`)
      .bind(user.id, "theme_update", JSON.stringify({ templateId: payload.templateId, menuStyle: payload.menuStyle, footerStyle: payload.footerStyle }))
      .run();
  } catch (err) { console.error("[storefront:audit-log] insert failed:", (err as Error)?.message || err); }

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  Public: pricing settings (base price, shipping, platform fee %)    */
/* ------------------------------------------------------------------ */
storefrontRouter.get("/pricing-settings", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "Database not configured" }, 503);

  const kv = context.env.CONFIG_CACHE as KVNamespace | undefined;
  const pricing = await kvCacheGet(kv, "pricing-settings", 300, async () => {
    const [platformRows, sysRows] = await Promise.all([
      database.prepare(`SELECT key, value FROM platform_settings WHERE key IN ('base_price_zar', 'shipping_flat_zar', 'platform_fee_percent', 'vat_rate_percent')`).all(),
      database.prepare(`SELECT key, value FROM sys_settings WHERE key = 'pro_plan_price_monthly'`).all().catch(() => ({ results: [] })),
    ]);

    const defaults: Record<string, string> = {
      base_price_zar: "231",
      shipping_flat_zar: "100",
      platform_fee_percent: "15",
      vat_rate_percent: "15",
    };

    for (const r of (platformRows.results || []) as { key: string; value: string }[]) {
      defaults[r.key] = r.value;
    }

    let proMonthly = 499;
    for (const r of (sysRows.results || []) as { key: string; value: string }[]) {
      if (r.key === "pro_plan_price_monthly") proMonthly = Number(r.value) || 499;
    }

    return {
      basePrice: Number(defaults.base_price_zar),
      shippingFlat: Number(defaults.shipping_flat_zar),
      platformFeePercent: Number(defaults.platform_fee_percent),
      vatRatePercent: Number(defaults.vat_rate_percent),
      proMonthly,
    };
  });

  return context.json(pricing);
});

/** GET /available-colors — returns all fabric palette colors (for the design tool) */
storefrontRouter.get("/available-colors", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "Database not configured" }, 503);

  const kv = context.env.CONFIG_CACHE as KVNamespace | undefined;
  const colors = await kvCacheGet(kv, "available-colors", 600, async () => {
    const rows = (await database
      .prepare(`SELECT fp.color_name, fp.hex_code FROM fabric_palettes fp ORDER BY fp.created_at ASC`)
      .all()).results || [];

    return (rows as { color_name: string; hex_code: string }[]).map((r) => ({
      name: r.color_name,
      hex: r.hex_code,
    }));
  });

  return context.json({ colors });
});

/* ------------------------------------------------------------------ */
/* Custom domain management (Pro plan only)                            */
/* ------------------------------------------------------------------ */

storefrontRouter.get("/seller/custom-domain", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const row = await database
    .prepare("SELECT custom_domain, custom_domain_purchased, custom_domain_disabled FROM sellers WHERE id = ?1")
    .bind(user.id)
    .first<Record<string, unknown>>();

  return context.json({
    customDomain: row?.custom_domain ? String(row.custom_domain) : null,
    purchased: Number(row?.custom_domain_purchased || 0) === 1,
    disabled: Number(row?.custom_domain_disabled || 0) === 1,
  });
});

storefrontRouter.put("/seller/custom-domain", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);

  // Check active Pro plan
  const sub = await database
    .prepare("SELECT plan_code, status FROM seller_subscriptions WHERE seller_id = ?1")
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (!sub || String(sub.plan_code) !== "pro" || String(sub.status) !== "active") {
    return context.json({ error: "Active Pro subscription required for custom domains.", requiresPro: true }, 403);
  }

  // Check if domain feature is purchased
  const seller = await database
    .prepare("SELECT custom_domain_purchased FROM sellers WHERE id = ?1")
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (!seller || Number(seller.custom_domain_purchased) !== 1) {
    return context.json({ error: "Custom domain feature not purchased. Purchase it first.", requiresPurchase: true }, 403);
  }

  const payload = (await context.req.json()) as { customDomain: string | null };
  const domain = payload.customDomain?.trim().toLowerCase() || null;

  // Basic domain validation
  if (domain && !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(domain)) {
    return context.json({ error: "Invalid domain format." }, 400);
  }

  // Check uniqueness
  if (domain) {
    const existing = await database
      .prepare("SELECT id FROM sellers WHERE custom_domain = ?1 AND id != ?2")
      .bind(domain, user.id)
      .first<Record<string, unknown>>();
    if (existing) {
      return context.json({ error: "This domain is already in use." }, 409);
    }
  }

  await database
    .prepare("UPDATE sellers SET custom_domain = ?1, updated_at = CURRENT_TIMESTAMP WHERE id = ?2")
    .bind(domain, user.id)
    .run();

  return context.json({ ok: true, customDomain: domain });
});

/* ------------------------------------------------------------------ */
/* Custom domain purchase (one-time, Pro plan required)                */
/* ------------------------------------------------------------------ */
storefrontRouter.post("/seller/custom-domain/purchase", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);

  // Require active Pro plan
  const sub = await database
    .prepare("SELECT plan_code, status FROM seller_subscriptions WHERE seller_id = ?1")
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (!sub || String(sub.plan_code) !== "pro" || String(sub.status) !== "active") {
    return context.json({ error: "Active Pro subscription required.", requiresPro: true }, 403);
  }

  // Check if already purchased
  const seller = await database
    .prepare("SELECT custom_domain_purchased FROM sellers WHERE id = ?1")
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (seller && Number(seller.custom_domain_purchased) === 1) {
    return context.json({ error: "Custom domain feature already purchased." }, 400);
  }

  // Get price from platform settings
  const priceRow = await database
    .prepare("SELECT value FROM platform_settings WHERE key = 'custom_domain_price_zar'")
    .first<Record<string, unknown>>();
  const price = Number(priceRow?.value || 199);
  const domainPurchaseId = crypto.randomUUID();
  const domainPaymentRef = `DOMAIN-${domainPurchaseId.slice(0, 8).toUpperCase()}`;

  // Build Ozow payment if credentials configured
  const ozowSiteCode = (context.env as Record<string, unknown>).OZOW_SITE_CODE as string | undefined;
  const ozowPrivateKey = (context.env as Record<string, unknown>).OZOW_PRIVATE_KEY as string | undefined;
  const siteBaseUrl = ((context.env as Record<string, unknown>).SITE_BASE_URL as string) || "https://www.zomieks.com";
  const apiBaseUrl = ((context.env as Record<string, unknown>).API_BASE_URL as string) || "https://api.zomieks.com";
  const isTest = (context.env as Record<string, unknown>).OZOW_IS_TEST !== "false" ? "true" : "false";

  if (ozowSiteCode && ozowPrivateKey) {
    const ozowFields = {
      SiteCode: ozowSiteCode,
      CountryCode: "ZA",
      CurrencyCode: "ZAR",
      Amount: price.toFixed(2),
      TransactionReference: domainPaymentRef,
      BankReference: domainPaymentRef.slice(0, 20),
      Optional1: user.id,
      Optional2: "custom_domain",
      Optional3: "domain_purchase",
      Optional4: "",
      Optional5: "",
      Customer: "",
      CancelUrl: `${siteBaseUrl}/dashboard/storefront?tab=domain&payment=cancelled`,
      ErrorUrl: `${siteBaseUrl}/dashboard/storefront?tab=domain&payment=error`,
      SuccessUrl: `${siteBaseUrl}/dashboard/storefront?tab=domain&payment=success`,
      NotifyUrl: `${apiBaseUrl}/payments/ozow/domain-webhook`,
      IsTest: isTest,
    };
    const formFields = await buildOzowPaymentForm(ozowFields, ozowPrivateKey);

    return context.json({
      ok: true,
      price,
      paymentRef: domainPaymentRef,
      requiresPayment: true,
      checkout: {
        provider: "ozow",
        method: "form_post",
        action: "https://pay.ozow.com/",
        fields: formFields,
      },
    });
  }

  // Production guard: block simulated payments in production
  const siteUrl = ((context.env as Record<string, unknown>).SITE_BASE_URL as string) || "";
  if (siteUrl.includes("zomieks.com")) {
    return context.json({ error: "Payment gateway not configured. Please contact support." }, 503);
  }

  // Dev fallback: mark as purchased immediately
  console.warn("[storefront:domain] OZOW credentials not configured — auto-marking domain as purchased");
  await database
    .prepare("UPDATE sellers SET custom_domain_purchased = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?1")
    .bind(user.id)
    .run();

  await addLedgerEntry(database, {
    sellerId: user.id,
    type: "custom_domain_purchase",
    amount: -price,
    referenceType: "custom_domain",
    referenceId: user.id,
    description: `Custom domain feature purchase: R${price.toFixed(2)}`,
  });

  return context.json({ ok: true, price, message: "Custom domain feature unlocked! You can now set your domain." });
});

/* ------------------------------------------------------------------ */
/* Ozow webhook: custom domain purchase confirmation                   */
/* ------------------------------------------------------------------ */
storefrontRouter.post("/payments/ozow/domain-webhook", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  let rawPayload: Record<string, unknown>;
  const contentType = context.req.header("content-type") || "";
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const params = new URLSearchParams(await context.req.text());
    rawPayload = {};
    params.forEach((v, k) => { (rawPayload as Record<string, string>)[k] = v; });
  } else {
    rawPayload = await context.req.json() as Record<string, unknown>;
  }

  // Verify Ozow SHA-512 hash signature — fail closed in production
  const privateKey = (context.env as Record<string, unknown>).OZOW_PRIVATE_KEY as string | undefined;
  if (!privateKey) {
    const siteUrl = String((context.env as Record<string, unknown>).SITE_BASE_URL || "");
    if (siteUrl.includes("zomieks.com")) {
      console.error("[storefront:domain-webhook] OZOW_PRIVATE_KEY missing in production — rejecting");
      return context.json({ error: "Server misconfiguration." }, 503);
    }
    console.warn("[storefront:domain-webhook] OZOW_PRIVATE_KEY not set — skipping verification (dev only)");
  } else {
    const hashValid = await verifyPaymentWebhookHash(rawPayload, privateKey);
    if (!hashValid) {
      console.error("[storefront:domain-webhook] Invalid hash — possible tampering");
      return context.json({ error: "Invalid signature." }, 403);
    }
  }

  const ref = String(rawPayload.TransactionReference || rawPayload.transactionReference || "");
  const status = String(rawPayload.Status || rawPayload.status || "").toLowerCase();
  const sellerId = String(rawPayload.Optional1 || "");
  const isPaid = status === "complete";

  if (!ref || !sellerId) return context.json({ error: "Missing reference or seller" }, 400);

  // Idempotency: prevent duplicate webhook processing
  const idempotencyKey = `domain:${ref}:${status}`;
  const alreadyProcessed = await database
    .prepare("SELECT idempotency_key FROM webhook_processed WHERE idempotency_key = ?1")
    .bind(idempotencyKey)
    .first();
  if (alreadyProcessed) return context.json({ ok: true, status: "already_processed" });

  try {
    if (isPaid) {
      // Get price from platform settings
      const priceRow = await database
        .prepare("SELECT value FROM platform_settings WHERE key = 'custom_domain_price_zar'")
        .first<Record<string, unknown>>();
      const price = Number(priceRow?.value || 199);

      await database
        .prepare("UPDATE sellers SET custom_domain_purchased = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?1")
        .bind(sellerId)
        .run();

      await addLedgerEntry(database, {
        sellerId,
        type: "custom_domain_purchase",
        amount: -price,
        referenceType: "custom_domain",
        referenceId: sellerId,
        description: `Custom domain purchase confirmed (R${price.toFixed(2)})`,
      });
    }
  } catch (err) {
    console.error("[storefront:domain-webhook] DB operation failed:", (err as Error)?.message || err);
    return context.json({ error: "Processing failed" }, 500);
  }

  // Record idempotency
  try {
    await database
      .prepare("INSERT INTO webhook_processed (idempotency_key, endpoint, status_code, payload_json) VALUES (?1, ?2, ?3, ?4)")
      .bind(idempotencyKey, "/payments/ozow/domain-webhook", 200, JSON.stringify(rawPayload))
      .run();
  } catch (err) { console.error("[storefront:domain-webhook-log] insert failed:", (err as Error)?.message || err); }

  return context.json({ ok: true });
});

/* ================================================================== */
/*  PRODUCT REVIEWS                                                    */
/* ================================================================== */

storefrontRouter.get("/products/:id/reviews", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const productId = context.req.param("id");

  // Only published reviews are public — hidden/flagged are filtered server-
  // side so admin moderation actually changes what shoppers see. Includes
  // verified_purchase + photo_url + helpful_count for the new PDP polish.
  const rows = await database
    .prepare(
      `SELECT id, rating, comment, buyer_name, created_at, verified_purchase, photo_url, helpful_count
       FROM product_reviews
       WHERE product_id = ?1 AND status = 'published'
       ORDER BY created_at DESC LIMIT 50`,
    )
    .bind(productId).all();

  // Average + count also restricted to published rows so a single hidden
  // 1-star review doesn't drag the public average down.
  const avg = await database
    .prepare("SELECT AVG(rating) as avg, COUNT(*) as cnt FROM product_reviews WHERE product_id = ?1 AND status = 'published'")
    .bind(productId).first<{ avg: number | null; cnt: number }>();

  return context.json({ reviews: rows.results || [], averageRating: avg?.avg ? Math.round(avg.avg * 10) / 10 : 0, totalReviews: avg?.cnt ?? 0 });
});

/**
 * GET /reviews/token/:token — magic-link prefill.
 *
 * Used by the buyer-facing /review/:token page to render the product card
 * and prefilled buyer name without exposing the full email back to the
 * client. Returns 404 on any mismatch (no oracle).
 */
storefrontRouter.get("/reviews/token/:token", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const token = context.req.param("token");
  const env = context.env as Record<string, string>;
  const secret = env.REVIEW_TOKEN_SECRET || env.JWT_SECRET || "";
  if (!secret) return context.json({ error: "Server misconfiguration." }, 500);

  const payload = await verifyReviewToken(token, database, secret);
  if (!payload) return context.json({ error: "Invalid or expired review link." }, 404);

  const product = await database
    .prepare(
      `SELECT p.id, p.name, p.mockup_hero_url_front, p.mockup_image_url_front, s.store_slug
       FROM products p JOIN sellers s ON s.id = p.seller_id WHERE p.id = ?1`,
    )
    .bind(payload.productId)
    .first<Record<string, unknown>>();
  if (!product) return context.json({ error: "Product not found." }, 404);

  // Buyer name from the existing review row (if any) or empty.
  const existing = await database
    .prepare("SELECT buyer_name, rating, comment, status FROM product_reviews WHERE review_token = ?1")
    .bind(token)
    .first<{ buyer_name: string | null; rating: number | null; comment: string | null; status: string | null }>();

  return context.json({
    product: {
      id: String(product.id),
      name: String(product.name),
      mockupUrl: String(product.mockup_hero_url_front || product.mockup_image_url_front || ""),
      storeSlug: String(product.store_slug || ""),
    },
    prefilled: existing ? { buyerName: existing.buyer_name || "", rating: existing.rating || 0, comment: existing.comment || "" } : null,
    alreadySubmitted: existing?.status === "published",
  });
});

storefrontRouter.post("/products/:id/reviews", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const productId = context.req.param("id");

  // Per-IP rate limit so a single attacker can't flood reviews on one
  // product. KV-backed when available.
  const ip = context.req.header("cf-connecting-ip") || "unknown";
  const env = context.env as Record<string, unknown>;
  const kv = env.CONFIG_CACHE as KVNamespace | undefined;
  if (!(await checkRateLimit(`review-post:${ip}`, 5, 3600_000, kv))) {
    return context.json({ error: "Too many review submissions. Please try again later." }, 429);
  }

  const body = await context.req.json<{
    rating: number;
    comment?: string;
    buyerName?: string;
    buyerEmail?: string;
    orderId?: string;
    /**
     * Optional magic-link token. When present, we resolve it against the
     * stored row and trust the orderId/buyerEmail it encodes — the client
     * never gets to set those independently. Tokens elevate the review to
     * verified_purchase = 1.
     */
    token?: string;
    photoUrl?: string;
  }>();

  if (!body.rating || body.rating < 1 || body.rating > 5) return context.json({ error: "Rating must be 1-5" }, 400);
  if (body.comment && body.comment.length > 2000) return context.json({ error: "Comment is too long (max 2000 characters)." }, 400);
  if (body.buyerName && body.buyerName.length > 100) return context.json({ error: "Name is too long (max 100 characters)." }, 400);
  if (body.photoUrl && body.photoUrl.length > 500) return context.json({ error: "Photo URL is too long." }, 400);

  // Token path — resolves to the canonical (orderId, buyerEmail) so the
  // client can't lie about who they are.
  let resolvedOrderId = body.orderId || null;
  let resolvedEmail = (body.buyerEmail || "").trim().toLowerCase();
  let verifiedPurchase = 0;
  let reviewToken: string | null = null;

  if (body.token) {
    const secretEnv = env as Record<string, string>;
    const secret = secretEnv.REVIEW_TOKEN_SECRET || secretEnv.JWT_SECRET || "";
    if (!secret) return context.json({ error: "Server misconfiguration." }, 500);
    const payload = await verifyReviewToken(body.token, database, secret);
    if (!payload) return context.json({ error: "Invalid review link." }, 401);
    if (payload.productId !== productId) return context.json({ error: "Token does not match this product." }, 400);
    resolvedOrderId = payload.orderId;
    resolvedEmail = payload.buyerEmail.toLowerCase();
    verifiedPurchase = 1;
    reviewToken = body.token;
  } else if (resolvedEmail && resolvedOrderId) {
    // Untokened path — still try to flag verified_purchase if the (order,
    // product, email) tuple matches a finalised order.
    if (await isVerifiedPurchase(database, resolvedOrderId, productId, resolvedEmail)) {
      verifiedPurchase = 1;
    }
  }

  if (resolvedEmail) {
    const existing = await database
      .prepare("SELECT id FROM product_reviews WHERE product_id = ?1 AND LOWER(buyer_email) = ?2")
      .bind(productId, resolvedEmail)
      .first();
    if (existing) return context.json({ error: "You already reviewed this product." }, 409);
  }

  // If we have a verified order but no token yet (e.g. seller seeding via
  // dashboard), mint one so a future moderator can re-verify the row.
  if (!reviewToken && verifiedPurchase && resolvedOrderId && resolvedEmail) {
    const secretEnv = env as Record<string, string>;
    const secret = secretEnv.REVIEW_TOKEN_SECRET || secretEnv.JWT_SECRET || "";
    if (secret) reviewToken = await issueReviewToken(resolvedOrderId, resolvedEmail, secret);
  }

  const id = crypto.randomUUID();
  await database
    .prepare(
      `INSERT INTO product_reviews (id, product_id, order_id, rating, comment, buyer_name, buyer_email, verified_purchase, photo_url, review_token, status)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 'published')`,
    )
    .bind(
      id, productId, resolvedOrderId, body.rating,
      (body.comment || "").slice(0, 2000),
      (body.buyerName || "").slice(0, 100),
      resolvedEmail,
      verifiedPurchase,
      body.photoUrl || null,
      reviewToken,
    )
    .run();

  return context.json({ ok: true, reviewId: id, verifiedPurchase: !!verifiedPurchase }, 201);
});

/* ================================================================== */
/*  REVIEWS — admin moderation (plan1.md M8)                           */
/* ================================================================== */

/**
 * GET /admin/reviews — paginated, filterable list for the moderation UI.
 * Filter by status (published | hidden | flagged | all). Newest first so
 * fresh spam shows up at the top.
 */
storefrontRouter.get("/admin/reviews", async (context) => {
  const roleErr = requireRole(context, ["admin"]);
  if (roleErr) return roleErr;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const url = new URL(context.req.url);
  const statusFilter = url.searchParams.get("status") || "all";
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 50), 1), 200);

  const where: string[] = [];
  const binds: unknown[] = [];
  let idx = 1;
  if (statusFilter !== "all") {
    if (!["published", "hidden", "flagged"].includes(statusFilter)) {
      return context.json({ error: "Invalid status filter." }, 400);
    }
    where.push(`r.status = ?${idx}`);
    binds.push(statusFilter);
    idx++;
  }
  binds.push(limit);

  const sql = `
    SELECT r.id, r.product_id, p.name AS product_name, r.rating, r.comment, r.buyer_name,
           r.buyer_email, r.verified_purchase, r.photo_url, r.helpful_count, r.status, r.created_at
    FROM product_reviews r LEFT JOIN products p ON p.id = r.product_id
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY r.created_at DESC LIMIT ?${idx}`;

  const rows = await database.prepare(sql).bind(...binds).all();
  return context.json({ reviews: rows.results || [] });
});

/**
 * PATCH /admin/reviews/:id — flip a review to published / hidden / flagged.
 * Single endpoint covers all three transitions; the client just sets the
 * target status.
 */
storefrontRouter.patch("/admin/reviews/:id", async (context) => {
  const roleErr = requireRole(context, ["admin"]);
  if (roleErr) return roleErr;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const reviewId = context.req.param("id");
  const body = await context.req.json<{ status?: string }>();
  if (!body.status || !["published", "hidden", "flagged"].includes(body.status)) {
    return context.json({ error: "status must be one of 'published', 'hidden', 'flagged'." }, 400);
  }

  const result = await database
    .prepare("UPDATE product_reviews SET status = ?1 WHERE id = ?2")
    .bind(body.status, reviewId)
    .run();
  if (!result.meta.changes) return context.json({ error: "Review not found." }, 404);

  return context.json({ ok: true, status: body.status });
});

/**
 * POST /products/:productId/reviews/:reviewId/helpful (plan1.md M9).
 *
 * Increments helpful_count once per (review, IP) per 24h. Dedupe via KV
 * with a 24h expirationTtl so the key auto-cleans. No "un-vote" — once a
 * helpful click is committed it sticks, matching how every other review
 * site behaves and keeping the schema simple.
 *
 * Public: no auth required. Rate-limit + dedupe carry the abuse-prevention
 * load. Bots without cookie/IP variety hit the dedupe key on every retry.
 */
storefrontRouter.post("/products/:productId/reviews/:reviewId/helpful", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const productId = context.req.param("productId");
  const reviewId = context.req.param("reviewId");

  const ip = context.req.header("cf-connecting-ip") || "unknown";
  const env = context.env as Record<string, unknown>;
  const kv = env.CONFIG_CACHE as KVNamespace | undefined;

  // Per-IP global rate limit on the endpoint as a coarse first defence
  // before we even touch KV / D1.
  if (!(await checkRateLimit(`review-helpful:${ip}`, 30, 3600_000, kv))) {
    return context.json({ error: "Too many votes. Please slow down." }, 429);
  }

  // Per-(review, ip) dedupe — this is the "once per IP" semantics. KV
  // stores the marker for 24h; if KV isn't configured we degrade to the
  // rate limit alone (acceptable for local dev).
  if (kv) {
    const dedupeKey = `helpful:${reviewId}:${ip}`;
    const existing = await kv.get(dedupeKey);
    if (existing) {
      return context.json({ alreadyVoted: true }, 200);
    }
    await kv.put(dedupeKey, "1", { expirationTtl: 86400 }).catch((err) => {
      console.warn("[reviews:helpful] kv.put failed:", err?.message || err);
    });
  }

  // Scope by productId so a forged reviewId from a different product
  // can't spike a counter on a row the URL doesn't claim to be about.
  const result = await database
    .prepare(
      `UPDATE product_reviews SET helpful_count = helpful_count + 1
       WHERE id = ?1 AND product_id = ?2 AND status = 'published'`,
    )
    .bind(reviewId, productId)
    .run();
  if (!result.meta.changes) return context.json({ error: "Review not found." }, 404);

  return context.json({ ok: true });
});

/* ================================================================== */
/*  WISHLIST                                                           */
/* ================================================================== */

storefrontRouter.post("/wishlist", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const body = await context.req.json<{ buyerEmail: string; productId: string; storeSlug?: string }>();
  if (!body.buyerEmail || !body.productId) return context.json({ error: "Email and productId required" }, 400);

  try {
    await database.prepare("INSERT OR IGNORE INTO wishlist_items (buyer_email, product_id, store_slug) VALUES (?1, ?2, ?3)")
      .bind(body.buyerEmail, body.productId, body.storeSlug || "").run();
  } catch { /* duplicate */ }
  return context.json({ ok: true }, 201);
});

storefrontRouter.get("/wishlist", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const email = context.req.query("email");
  if (!email) return context.json({ error: "Email required" }, 400);

  const rows = await database.prepare(
    `SELECT w.id, w.product_id, w.store_slug, w.created_at, p.name, p.base_price + p.markup as sale_price, p.mockup_image_url_front, p.tshirt_color
     FROM wishlist_items w JOIN products p ON p.id = w.product_id WHERE w.buyer_email = ?1 ORDER BY w.created_at DESC LIMIT 50`
  ).bind(email).all();

  return context.json({ items: rows.results || [] });
});

storefrontRouter.delete("/wishlist/:id", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  await database.prepare("DELETE FROM wishlist_items WHERE id = ?1").bind(context.req.param("id")).run();
  return context.json({ ok: true });
});

/* ================================================================== */
/*  DYNAMIC SITEMAP                                                    */
/* ================================================================== */

/* ================================================================== */
/*  BLOG POSTS                                                         */
/* ================================================================== */

storefrontRouter.get("/seller/blog", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const rows = await database.prepare("SELECT * FROM blog_posts WHERE seller_id = ?1 ORDER BY created_at DESC LIMIT 50").bind(user.id).all();
  return context.json({ posts: rows.results || [] });
});

storefrontRouter.post("/seller/blog", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);
  const body = await context.req.json<{ title: string; content?: string; excerpt?: string; coverImageUrl?: string; status?: string }>();

  if (!body.title?.trim()) return context.json({ error: "Title required" }, 400);
  const slug = body.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100);
  const id = crypto.randomUUID();
  const publishedAt = body.status === "published" ? "datetime('now')" : null;

  await database.prepare(
    `INSERT INTO blog_posts (id, seller_id, title, slug, content, excerpt, cover_image_url, status, published_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ${publishedAt ? "datetime('now')" : "NULL"})`
  ).bind(id, user.id, body.title.trim().slice(0, 200), slug, (body.content || "").slice(0, 10000), (body.excerpt || "").slice(0, 300), body.coverImageUrl || null, body.status || "draft").run();

  return context.json({ ok: true, postId: id, slug }, 201);
});

storefrontRouter.put("/seller/blog/:id", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);
  const postId = context.req.param("id");
  const body = await context.req.json<{ title?: string; content?: string; excerpt?: string; coverImageUrl?: string; status?: string }>();

  await database.prepare(
    `UPDATE blog_posts SET title = COALESCE(?3, title), content = COALESCE(?4, content), excerpt = COALESCE(?5, excerpt),
     cover_image_url = COALESCE(?6, cover_image_url), status = COALESCE(?7, status),
     published_at = CASE WHEN ?7 = 'published' AND published_at IS NULL THEN datetime('now') ELSE published_at END,
     updated_at = datetime('now') WHERE id = ?1 AND seller_id = ?2`
  ).bind(postId, user.id, body.title || null, body.content || null, body.excerpt || null, body.coverImageUrl || null, body.status || null).run();

  return context.json({ ok: true });
});

storefrontRouter.delete("/seller/blog/:id", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);
  await database.prepare("DELETE FROM blog_posts WHERE id = ?1 AND seller_id = ?2").bind(context.req.param("id"), user.id).run();
  return context.json({ ok: true });
});

/** Public: get published blog posts for a store */
storefrontRouter.get("/stores/:slug/blog", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const slug = context.req.param("slug");
  const seller = await database.prepare("SELECT id FROM sellers WHERE store_slug = ?1").bind(slug).first<{ id: string }>();
  if (!seller) return context.json({ error: "Store not found" }, 404);

  const rows = await database.prepare("SELECT id, title, slug, excerpt, cover_image_url, published_at FROM blog_posts WHERE seller_id = ?1 AND status = 'published' ORDER BY published_at DESC LIMIT 20").bind(seller.id).all();
  return context.json({ posts: rows.results || [] });
});

/* ================================================================== */
/*  EMAIL SUBSCRIBERS                                                  */
/* ================================================================== */

storefrontRouter.post("/stores/:slug/subscribe", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const slug = context.req.param("slug");
  const body = await context.req.json<{ email: string; name?: string }>();
  if (!body.email) return context.json({ error: "Email required" }, 400);

  const seller = await database.prepare("SELECT id FROM sellers WHERE store_slug = ?1").bind(slug).first<{ id: string }>();
  if (!seller) return context.json({ error: "Store not found" }, 404);

  try {
    await database.prepare("INSERT OR IGNORE INTO email_subscribers (seller_id, email, name) VALUES (?1, ?2, ?3)")
      .bind(seller.id, body.email, body.name || "").run();
  } catch { /* duplicate */ }
  return context.json({ ok: true }, 201);
});

storefrontRouter.get("/seller/subscribers", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const rows = await database.prepare("SELECT id, email, name, subscribed_at FROM email_subscribers WHERE seller_id = ?1 AND unsubscribed_at IS NULL ORDER BY subscribed_at DESC").bind(user.id).all();
  return context.json({ subscribers: rows.results || [], total: (rows.results || []).length });
});

/* ================================================================== */
/*  BUYER REFERRAL — share & save R20                                  */
/* ================================================================== */

storefrontRouter.post("/stores/:slug/refer", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const slug = context.req.param("slug");
  const body = await context.req.json<{ referrerEmail: string; referredEmail: string }>();
  if (!body.referrerEmail || !body.referredEmail) return context.json({ error: "Both emails required" }, 400);
  if (body.referrerEmail === body.referredEmail) return context.json({ error: "Cannot refer yourself" }, 400);

  const code = `REF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  try {
    await database.prepare(
      "INSERT INTO buyer_referrals (referrer_email, referred_email, store_slug, discount_code, discount_amount) VALUES (?1, ?2, ?3, ?4, 20)"
    ).bind(body.referrerEmail, body.referredEmail, slug, code).run();
  } catch { return context.json({ error: "Referral already exists" }, 409); }

  return context.json({ ok: true, discountCode: code, discountAmount: 20 }, 201);
});

storefrontRouter.get("/discount/:code", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const code = context.req.param("code");
  const ref = await database.prepare("SELECT * FROM buyer_referrals WHERE discount_code = ?1").bind(code).first();
  if (!ref) return context.json({ error: "Invalid code" }, 404);
  return context.json({ valid: true, discountAmount: ref.discount_amount, storeSlug: ref.store_slug });
});

storefrontRouter.get("/sitemap.xml", async (context) => {
  const database = requireDatabase(context);
  if (!database) return new Response("DB not configured", { status: 503 });
  const siteUrl = (context.env as Record<string, string>).SITE_BASE_URL || "https://www.zomieks.com";

  const [stores, products] = await Promise.all([
    database.prepare("SELECT store_slug FROM sellers WHERE store_slug IS NOT NULL AND store_slug != ''").all(),
    database.prepare("SELECT p.id, p.updated_at, s.store_slug FROM products p JOIN sellers s ON s.id = p.seller_id WHERE p.status = 'published' AND s.store_slug IS NOT NULL ORDER BY p.updated_at DESC LIMIT 5000").all(),
  ]);

  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    `  <url><loc>${siteUrl}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`];

  for (const s of (stores.results || []) as Record<string, unknown>[]) {
    if (s.store_slug) lines.push(`  <url><loc>${siteUrl}/store/${s.store_slug}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`);
  }
  for (const p of (products.results || []) as Record<string, unknown>[]) {
    if (p.store_slug && p.id) {
      const lastmod = p.updated_at ? `<lastmod>${String(p.updated_at).slice(0, 10)}</lastmod>` : "";
      lines.push(`  <url><loc>${siteUrl}/store/${p.store_slug}/product/${p.id}</loc>${lastmod}<changefreq>weekly</changefreq><priority>0.7</priority></url>`);
    }
  }
  lines.push("</urlset>");

  return new Response(lines.join("\n"), { headers: { "Content-Type": "application/xml", "Cache-Control": "public, max-age=3600" } });
});
