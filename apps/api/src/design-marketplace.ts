import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { addLedgerEntry } from "./ledger";
import { buildOzowPaymentForm, postPaymentRequest } from "./ozow";
import { checkRateLimit } from "./security";
import { centsToZar, centsToZarString } from "./money";

type Env = {
  PLATFORM_FEE_PERCENT: string;
  CONFIG_CACHE?: KVNamespace;
  DB?: D1Database;
  OZOW_SITE_CODE?: string;
  OZOW_PRIVATE_KEY?: string;
  OZOW_API_KEY?: string;
  OZOW_IS_TEST?: string;
  API_BASE_URL?: string;
  SITE_BASE_URL?: string;
  RESEND_API_KEY?: string;
};

type Variables = {
  user: { id: string; role: "buyer" | "seller" | "admin" };
};

const MARKETPLACE_CATEGORIES = [
  "general", "vintage", "minimalist", "typography", "graphic",
  "retro", "sports", "streetwear", "nature", "motivational",
] as const;

type MarketplaceCategory = (typeof MARKETPLACE_CATEGORIES)[number];

export const designMarketplaceRouter = new Hono<{ Bindings: Env; Variables: Variables }>();

/* ------------------------------------------------------------------ *
 *  Seller: list a design for sale                                     *
 * ------------------------------------------------------------------ */
designMarketplaceRouter.post("/seller/marketplace/list", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const user = getUserContext(context);
  const payload = (await context.req.json()) as {
    name: string;
    description?: string;
    category?: string;
    designData: string;
    previewImageUrl: string;
    previewImageUrlBack?: string;
    price: number;
    tags?: string;
    status?: string;
  };

  if (!payload.name || payload.name.trim().length < 1 || payload.name.length > 200) {
    return context.json({ error: "Name must be 1-200 characters." }, 400);
  }
  if (!payload.designData) {
    return context.json({ error: "Design data is required." }, 400);
  }
  if (!payload.previewImageUrl) {
    return context.json({ error: "Preview image is required." }, 400);
  }
  if (typeof payload.price !== "number" || !isFinite(payload.price) || payload.price < 0 || payload.price > 1000000) {
    return context.json({ error: "Price must be 0-10,000 ZAR (in cents)." }, 400);
  }

  const category = (MARKETPLACE_CATEGORIES as readonly string[]).includes(payload.category || "")
    ? payload.category as MarketplaceCategory
    : "general";

  // Enforce Design Hub listing limit (separate from product publish limit)
  const [subRow, hubCount] = await Promise.all([
    database.prepare("SELECT plan_code FROM seller_subscriptions WHERE seller_id = ?1").bind(user.id).first<Record<string, unknown>>(),
    database.prepare("SELECT COUNT(*) as cnt FROM design_marketplace WHERE seller_id = ?1").bind(user.id).first<Record<string, unknown>>(),
  ]);
  const planCode = String(subRow?.plan_code || "free");
  const hubLimit = planCode === "pro" ? 500 : 5;
  const currentHubCount = Number(hubCount?.cnt || 0);
  if (currentHubCount >= hubLimit) {
    return context.json({
      error: `Design Hub listing limit reached (${hubLimit}). ${planCode === "free" ? "Upgrade to Pro for up to 500 listings." : "Remove an existing listing first."}`,
      code: "HUB_LISTING_LIMIT_REACHED",
    }, 400);
  }

  const validTags = ["new", "sale", "limited", "featured", "bestseller"];
  const tags = (payload.tags || "").split(",").map(t => t.trim().toLowerCase()).filter(t => validTags.includes(t)).join(",");
  const listingStatus = payload.status === "draft" ? "draft" : "active";

  const id = crypto.randomUUID();
  await database.prepare(
    `INSERT INTO design_marketplace (id, seller_id, name, description, category, design_data, preview_image_url, preview_image_url_back, price, status, tags)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`,
  ).bind(
    id, user.id, payload.name.trim(), (payload.description || "").slice(0, 500),
    category, payload.designData, payload.previewImageUrl,
    payload.previewImageUrlBack || null, Math.round(payload.price), listingStatus, tags,
  ).run();

  return context.json({ id }, 201);
});

/* ------------------------------------------------------------------ *
 *  Seller: get own marketplace listings (with earnings + analytics)   *
 * ------------------------------------------------------------------ */
designMarketplaceRouter.get("/seller/marketplace/my-listings", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const user = getUserContext(context);
  const result = await database.prepare(
    `SELECT dm.id, dm.name, dm.description, dm.category, dm.preview_image_url, dm.preview_image_url_back,
            dm.price, dm.status, dm.sales_count, dm.view_count, dm.total_revenue, dm.tags, dm.created_at,
            COALESCE(SUM(p.seller_earned), 0) AS total_earned,
            COALESCE(SUM(p.platform_fee), 0) AS total_fees
     FROM design_marketplace dm
     LEFT JOIN design_marketplace_purchases p ON p.template_id = dm.id
     WHERE dm.seller_id = ?1
     GROUP BY dm.id
     ORDER BY dm.created_at DESC`,
  ).bind(user.id).all();

  const listings = (result.results || []).map((r: Record<string, unknown>) => ({
    id: String(r.id),
    name: String(r.name),
    description: String(r.description || ""),
    category: String(r.category),
    previewImageUrl: r.preview_image_url ? String(r.preview_image_url) : null,
    previewImageUrlBack: r.preview_image_url_back ? String(r.preview_image_url_back) : null,
    price: Number(r.price),
    status: String(r.status),
    salesCount: Number(r.sales_count),
    viewCount: Number(r.view_count),
    totalRevenue: Number(r.total_revenue),
    totalEarned: Number(r.total_earned),
    totalFees: Number(r.total_fees),
    tags: String(r.tags || ""),
    createdAt: String(r.created_at),
    conversionRate: Number(r.view_count) > 0
      ? ((Number(r.sales_count) / Number(r.view_count)) * 100).toFixed(1)
      : "0.0",
  }));

  return context.json({ listings });
});

/* ------------------------------------------------------------------ *
 *  Seller: update own listing (name, description, price, tags, status)*
 * ------------------------------------------------------------------ */
designMarketplaceRouter.put("/seller/marketplace/:id", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const user = getUserContext(context);
  const id = context.req.param("id");
  const payload = (await context.req.json()) as {
    name?: string;
    description?: string;
    category?: string;
    price?: number;
    tags?: string;
    status?: string;
  };

  const sets: string[] = ["updated_at = datetime('now')"];
  const params: (string | number)[] = [];
  let idx = 1;

  if (payload.name !== undefined) {
    sets.push(`name = ?${idx}`);
    params.push(payload.name.trim().slice(0, 200));
    idx++;
  }
  if (payload.description !== undefined) {
    sets.push(`description = ?${idx}`);
    params.push(payload.description.slice(0, 500));
    idx++;
  }
  if (payload.category !== undefined && (MARKETPLACE_CATEGORIES as readonly string[]).includes(payload.category)) {
    sets.push(`category = ?${idx}`);
    params.push(payload.category);
    idx++;
  }
  if (typeof payload.price === "number" && isFinite(payload.price) && payload.price >= 0 && payload.price <= 1000000) {
    sets.push(`price = ?${idx}`);
    params.push(Math.round(payload.price));
    idx++;
  }
  if (payload.tags !== undefined) {
    const validTags = ["new", "sale", "limited", "featured", "bestseller"];
    const tags = payload.tags.split(",").map(t => t.trim().toLowerCase()).filter(t => validTags.includes(t)).join(",");
    sets.push(`tags = ?${idx}`);
    params.push(tags);
    idx++;
  }
  if (payload.status !== undefined && ["active", "draft", "delisted"].includes(payload.status)) {
    sets.push(`status = ?${idx}`);
    params.push(payload.status);
    idx++;
  }

  params.push(id, user.id);
  await database.prepare(
    `UPDATE design_marketplace SET ${sets.join(", ")} WHERE id = ?${idx} AND seller_id = ?${idx + 1}`,
  ).bind(...params).run();

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ *
 *  Seller: delist own design                                          *
 * ------------------------------------------------------------------ */
designMarketplaceRouter.delete("/seller/marketplace/:id", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const user = getUserContext(context);
  const id = context.req.param("id");
  await database.prepare(
    `UPDATE design_marketplace SET status = 'delisted', updated_at = datetime('now') WHERE id = ?1 AND seller_id = ?2`,
  ).bind(id, user.id).run();

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ *
 *  Browse marketplace designs (any authenticated seller)              *
 * ------------------------------------------------------------------ */
designMarketplaceRouter.get("/marketplace/designs", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const user = getUserContext(context);
  const category = context.req.query("category") || "";
  const q = context.req.query("q")?.trim() || "";
  const sort = context.req.query("sort") || "popular";
  const cursor = context.req.query("cursor") || "";
  const limit = Math.min(40, Math.max(1, parseInt(context.req.query("limit") || "20", 10) || 20));

  let orderBy = "dm.sales_count DESC, dm.created_at DESC";
  if (sort === "newest") orderBy = "dm.created_at DESC";
  else if (sort === "price_asc") orderBy = "dm.price ASC, dm.created_at DESC";
  else if (sort === "price_desc") orderBy = "dm.price DESC, dm.created_at DESC";

  const conditions: string[] = ["dm.status = 'active'", "dm.seller_id != ?1"];
  const params: (string | number)[] = [user.id];
  let paramIdx = 2;

  if (category && (MARKETPLACE_CATEGORIES as readonly string[]).includes(category)) {
    conditions.push(`dm.category = ?${paramIdx}`);
    params.push(category);
    paramIdx++;
  }

  if (q) {
    conditions.push(`(dm.name LIKE ?${paramIdx} OR dm.description LIKE ?${paramIdx})`);
    params.push(`%${q}%`);
    paramIdx++;
  }

  if (cursor) {
    conditions.push(`dm.id < ?${paramIdx}`);
    params.push(cursor);
    paramIdx++;
  }

  const sql = `
    SELECT dm.id, dm.name, dm.description, dm.category, dm.preview_image_url, dm.preview_image_url_back,
           dm.price, dm.sales_count, dm.created_at, dm.tags, dm.seller_id,
           COALESCE(u.name, u.email, 'Seller') AS seller_name
    FROM design_marketplace dm
    LEFT JOIN sellers u ON u.id = dm.seller_id
    WHERE ${conditions.join(" AND ")}
    ORDER BY ${orderBy}
    LIMIT ?${paramIdx}
  `;
  params.push(limit + 1);

  const result = await database.prepare(sql).bind(...params).all();
  const rows = (result.results || []) as Record<string, unknown>[];
  const hasMore = rows.length > limit;

  // Check wishlist status for current user
  const designIds = rows.slice(0, limit).map(r => String(r.id));
  let wishlistedIds: Set<string> = new Set();
  if (designIds.length > 0) {
    try {
      const wl = await database.prepare(
        `SELECT design_id FROM design_marketplace_wishlist WHERE seller_id = ?1`,
      ).bind(user.id).all();
      wishlistedIds = new Set((wl.results || []).map((w: Record<string, unknown>) => String(w.design_id)));
    } catch { /* table may not exist yet */ }
  }

  const items = (hasMore ? rows.slice(0, limit) : rows).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    description: String(r.description || ""),
    category: String(r.category),
    previewImageUrl: r.preview_image_url ? String(r.preview_image_url) : null,
    previewImageUrlBack: r.preview_image_url_back ? String(r.preview_image_url_back) : null,
    price: Number(r.price),
    salesCount: Number(r.sales_count),
    sellerName: String(r.seller_name || "Seller"),
    sellerId: String(r.seller_id),
    tags: String(r.tags || ""),
    wishlisted: wishlistedIds.has(String(r.id)),
    createdAt: String(r.created_at),
  }));

  const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].id : null;

  return context.json({ items, nextCursor, hasMore });
});

/* ------------------------------------------------------------------ *
 *  Get single marketplace design (for PDP)                            *
 * ------------------------------------------------------------------ */
designMarketplaceRouter.get("/marketplace/designs/:id", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const user = getUserContext(context);
  const designId = context.req.param("id");

  const row = await database.prepare(
    `SELECT dm.id, dm.name, dm.description, dm.category, dm.preview_image_url, dm.preview_image_url_back,
            dm.price, dm.sales_count, dm.view_count, dm.tags, dm.created_at, dm.seller_id,
            COALESCE(u.name, u.email, 'Seller') AS seller_name,
            u.store_slug AS seller_store_slug
     FROM design_marketplace dm
     LEFT JOIN sellers u ON u.id = dm.seller_id
     WHERE dm.id = ?1 AND dm.status = 'active'`,
  ).bind(designId).first<Record<string, unknown>>();

  if (!row) {
    return context.json({ error: "Design not found." }, 404);
  }

  // Track view (non-blocking)
  const viewerIp = context.req.header("cf-connecting-ip") || "unknown";
  try {
    await database.batch([
      database.prepare(
        `INSERT INTO design_marketplace_views (id, design_id, viewer_id, ip_hash) VALUES (?1, ?2, ?3, ?4)`,
      ).bind(crypto.randomUUID(), designId, user.id, viewerIp),
      database.prepare(
        `UPDATE design_marketplace SET view_count = view_count + 1 WHERE id = ?1`,
      ).bind(designId),
    ]);
  } catch { /* views table may not exist yet */ }

  // Check if buyer already owns this
  const owned = await database.prepare(
    `SELECT id FROM design_marketplace_purchases WHERE buyer_id = ?1 AND template_id = ?2`,
  ).bind(user.id, designId).first();

  // Check wishlist
  let wishlisted = false;
  try {
    const wl = await database.prepare(
      `SELECT id FROM design_marketplace_wishlist WHERE seller_id = ?1 AND design_id = ?2`,
    ).bind(user.id, designId).first();
    wishlisted = !!wl;
  } catch { /* table may not exist */ }

  // Fetch similar designs (same category, different seller)
  let similarDesigns: Record<string, unknown>[] = [];
  try {
    const similar = await database.prepare(
      `SELECT dm.id, dm.name, dm.preview_image_url, dm.price, dm.sales_count, dm.tags,
              COALESCE(u.name, u.email, 'Seller') AS seller_name
       FROM design_marketplace dm
       LEFT JOIN sellers u ON u.id = dm.seller_id
       WHERE dm.status = 'active' AND dm.id != ?1
         AND (dm.category = ?2 OR dm.seller_id = ?3)
       ORDER BY dm.sales_count DESC
       LIMIT 6`,
    ).bind(designId, String(row.category), String(row.seller_id)).all();
    similarDesigns = (similar.results || []) as Record<string, unknown>[];
  } catch { /* ignore */ }

  // Get seller design count and total sales
  const sellerStats = await database.prepare(
    `SELECT COUNT(*) as design_count, COALESCE(SUM(sales_count), 0) as total_sales
     FROM design_marketplace WHERE seller_id = ?1 AND status = 'active'`,
  ).bind(String(row.seller_id)).first<Record<string, unknown>>();

  return context.json({
    design: {
      id: String(row.id),
      name: String(row.name),
      description: String(row.description || ""),
      category: String(row.category),
      previewImageUrl: row.preview_image_url ? String(row.preview_image_url) : null,
      previewImageUrlBack: row.preview_image_url_back ? String(row.preview_image_url_back) : null,
      price: Number(row.price),
      salesCount: Number(row.sales_count),
      viewCount: Number(row.view_count),
      tags: String(row.tags || ""),
      sellerName: String(row.seller_name || "Seller"),
      sellerId: String(row.seller_id),
      sellerStoreSlug: row.seller_store_slug ? String(row.seller_store_slug) : null,
      sellerDesignCount: Number(sellerStats?.design_count || 0),
      sellerTotalSales: Number(sellerStats?.total_sales || 0),
      createdAt: String(row.created_at),
      isOwnDesign: String(row.seller_id) === user.id,
      alreadyOwned: !!owned,
      wishlisted,
    },
    similarDesigns: similarDesigns.map((s) => ({
      id: String(s.id),
      name: String(s.name),
      previewImageUrl: s.preview_image_url ? String(s.preview_image_url) : null,
      price: Number(s.price),
      salesCount: Number(s.sales_count),
      tags: String(s.tags || ""),
      sellerName: String(s.seller_name || "Seller"),
    })),
  });
});

/* ------------------------------------------------------------------ *
 *  Purchase a design via Ozow (paid) or instant import (free)         *
 * ------------------------------------------------------------------ */
designMarketplaceRouter.post("/marketplace/designs/:id/purchase", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!(await checkRateLimit(`design-purchase:${ip}`, 10))) {
    return context.json({ error: "Too many requests. Please try again later." }, 429);
  }

  const user = getUserContext(context);
  const templateId = context.req.param("id");

  const payload = (await context.req.json().catch(() => ({}))) as {
    bank?: string;
  };

  // Fetch the marketplace listing
  const listing = await database.prepare(
    `SELECT id, seller_id, name, description, design_data, preview_image_url, preview_image_url_back, price
     FROM design_marketplace WHERE id = ?1 AND status = 'active'`,
  ).bind(templateId).first<Record<string, unknown>>();

  if (!listing) {
    return context.json({ error: "Design not found or no longer available." }, 404);
  }

  if (String(listing.seller_id) === user.id) {
    return context.json({ error: "You cannot purchase your own design." }, 400);
  }

  // Check if already purchased
  const existing = await database.prepare(
    `SELECT id FROM design_marketplace_purchases WHERE buyer_id = ?1 AND template_id = ?2`,
  ).bind(user.id, templateId).first();

  if (existing) {
    return context.json({ error: "You already own this design." }, 400);
  }

  // listing.price is integer cents; all downstream storage is also cents.
  const priceCents = Number(listing.price);
  const sellerId = String(listing.seller_id);

  // PAID design → Ozow checkout
  if (priceCents > 0) {
    // Get buyer email
    const buyerRow = await database.prepare(
      `SELECT email FROM sellers WHERE id = ?1`,
    ).bind(user.id).first<Record<string, unknown>>();
    const buyerEmail = buyerRow ? String(buyerRow.email) : "";

    const orderId = crypto.randomUUID();
    const paymentId = crypto.randomUUID();
    const orderRef = `ZDH-${Date.now().toString(36).toUpperCase()}-${Array.from(crypto.getRandomValues(new Uint8Array(3)), b => b.toString(36)).join("").slice(0, 4).toUpperCase()}`;
    const providerReference = `OZOW-DH-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    const platformFeePercent = Number(context.env.PLATFORM_FEE_PERCENT || "15");
    const platformFeeCents = Math.round(priceCents * platformFeePercent / 100);
    const sellerAmountCents = priceCents - platformFeeCents;

    // Create order + payment records (cents everywhere).
    await database.batch([
      database.prepare(`INSERT OR IGNORE INTO sellers (id, email, role) VALUES (?1, ?2, 'seller')`).bind(sellerId, `${sellerId}@zomieks.local`),
      database.prepare(`INSERT OR IGNORE INTO seller_balances (seller_id, available_amount, pending_amount) VALUES (?1, 0, 0)`).bind(sellerId),
      database.prepare(`INSERT OR IGNORE INTO seller_balances (seller_id, available_amount, pending_amount) VALUES (?1, 0, 0)`).bind(user.id),
      database.prepare(
        `INSERT INTO orders (
          id, order_ref, product_id, seller_id, buyer_email, buyer_name, quantity, unit_price, subtotal,
          platform_fee, seller_amount, currency, shipping_amount, vat_amount, status, fulfillment_status
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, ?7, ?7, ?8, ?9, 'ZAR', 0, 0, 'pending_payment', 'awaiting_payment')`,
      ).bind(orderId, orderRef, templateId, sellerId, buyerEmail, "", priceCents, platformFeeCents, sellerAmountCents),
      database.prepare(
        `INSERT INTO payments (id, order_id, provider, provider_reference, amount, status) VALUES (?1, ?2, 'ozow', ?3, ?4, 'initiated')`,
      ).bind(paymentId, orderId, providerReference, priceCents),
    ]);

    // Build Ozow payment
    const ozowSiteCode = context.env.OZOW_SITE_CODE;
    const ozowPrivateKey = context.env.OZOW_PRIVATE_KEY;
    // Both should always be supplied via secrets in production; the
    // fallbacks keep local dev working without every contributor having to
    // configure SITE_BASE_URL / API_BASE_URL before first run.
    const siteBaseUrl = context.env.SITE_BASE_URL || "http://127.0.0.1:5173";
    const apiBaseUrl = context.env.API_BASE_URL || "http://127.0.0.1:8787";
    const isTest = context.env.OZOW_IS_TEST !== "false" ? "true" : "false";

    if (ozowSiteCode && ozowPrivateKey) {
      // Ozow speaks rand decimal strings ("250.50") — convert from cents.
      const amountZar = centsToZar(priceCents);
      const ozowFields = {
        SiteCode: ozowSiteCode,
        CountryCode: "ZA",
        CurrencyCode: "ZAR",
        Amount: centsToZarString(priceCents),
        TransactionReference: orderRef,
        BankReference: orderRef.slice(0, 20),
        Optional1: orderId,
        Optional2: sellerId,
        Optional3: "design_marketplace",
        Optional4: templateId,
        Optional5: user.id,
        Customer: buyerEmail,
        CancelUrl: `${siteBaseUrl}/dashboard/design-hub?payment=cancelled&ref=${encodeURIComponent(orderRef)}`,
        ErrorUrl: `${siteBaseUrl}/dashboard/design-hub?payment=error&ref=${encodeURIComponent(orderRef)}`,
        SuccessUrl: `${siteBaseUrl}/dashboard/design-hub?payment=success&ref=${encodeURIComponent(orderRef)}`,
        NotifyUrl: `${apiBaseUrl}/payments/ozow/webhook`,
        IsTest: isTest,
      };

      // Use REST API for all payments — avoids WAF/CORS issues with form POST
      const ozowApiKey = context.env.OZOW_API_KEY;
      if (ozowApiKey) {
        const bankId = payload.bank ? payload.bank.toLowerCase() : undefined;
        const result = await postPaymentRequest(ozowFields, ozowApiKey, ozowPrivateKey, bankId);
        if ("url" in result) {
          return context.json({
            orderId, orderRef, providerReference,
            checkout: {
              provider: "ozow", method: "redirect",
              redirectUrl: result.url,
              amount: amountZar, currency: "ZAR",
            },
          });
        }
      }

      // Fallback: form POST
      const formFields = await buildOzowPaymentForm(ozowFields, ozowPrivateKey);
      return context.json({
        orderId, orderRef, providerReference,
        checkout: {
          provider: "ozow", method: "form_post",
          action: "https://pay.ozow.com/",
          fields: formFields,
          amount: amountZar, currency: "ZAR",
        },
      });
    }

    // No Ozow credentials — cannot process paid design
    return context.json({ error: "Payment gateway not configured." }, 503);
  }

  // FREE design — instant import
  return importDesignToProducts(database, user.id, listing, templateId);
});

/* ------------------------------------------------------------------ *
 *  Helper: import a marketplace design into buyer's products          *
 * ------------------------------------------------------------------ */
async function importDesignToProducts(
  database: D1Database,
  buyerId: string,
  listing: Record<string, unknown>,
  templateId: string,
) {
  let designData: Record<string, unknown> = {};
  try { designData = JSON.parse(String(listing.design_data)); } catch { /* ignore */ }

  const productId = crypto.randomUUID();
  const designJson = designData.objects ? JSON.stringify({ objects: designData.objects }) : null;
  const designJsonBack = designData.objects_back ? JSON.stringify({ objects: designData.objects_back }) : null;

  await database.batch([
    database.prepare(`INSERT OR IGNORE INTO sellers (id, email, role) VALUES (?1, ?2, 'seller')`).bind(buyerId, `${buyerId}@zomieks.local`),
    database.prepare(`INSERT OR IGNORE INTO seller_subscriptions (seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit) VALUES (?1, 'free', 'active', 'monthly', 0, 5)`).bind(buyerId),
  ]);

  await database.prepare(
    `INSERT INTO products (id, seller_id, name, description, base_price, markup, design_text, design_image_url, design_image_url_back, design_json, design_json_back, mockup_image_url_front, mockup_image_url_back, tshirt_color, sellable_colors, preview_color, status, source, source_template_id)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, 'draft', 'marketplace', ?17)`,
  ).bind(
    productId, buyerId, String(listing.name), String(listing.description || ""),
    0, 0, "",
    listing.preview_image_url || null, listing.preview_image_url_back || null,
    designJson, designJsonBack,
    listing.preview_image_url || null, listing.preview_image_url_back || null,
    String(designData.tshirtColor || "#1A1A1A"),
    typeof designData.sellableColors === "string" ? designData.sellableColors : JSON.stringify(designData.sellableColors || ["#FFFFFF", "#1A1A1A"]),
    String(designData.previewColor || designData.tshirtColor || "#1A1A1A"),
    templateId,
  ).run();

  await database.prepare(
    `INSERT INTO design_marketplace_purchases (id, buyer_id, template_id, product_id, price_paid, seller_earned, platform_fee)
     VALUES (?1, ?2, ?3, ?4, 0, 0, 0)`,
  ).bind(crypto.randomUUID(), buyerId, templateId, productId).run();

  await database.prepare(
    `UPDATE design_marketplace SET sales_count = sales_count + 1, updated_at = datetime('now') WHERE id = ?1`,
  ).bind(templateId).run();

  return new Response(JSON.stringify({ product: { id: productId, name: String(listing.name) } }), {
    status: 201,
    headers: { "Content-Type": "application/json" },
  });
}

/* ------------------------------------------------------------------ *
 *  Exported helper: called from webhook to complete paid purchase      *
 * ------------------------------------------------------------------ */
export async function completeDesignMarketplacePurchase(
  database: D1Database,
  templateId: string,
  buyerId: string,
  sellerId: string,
  paidCents: number,
  platformFeePercent: number,
) {
  const listing = await database.prepare(
    `SELECT id, seller_id, name, description, design_data, preview_image_url, preview_image_url_back, price
     FROM design_marketplace WHERE id = ?1`,
  ).bind(templateId).first<Record<string, unknown>>();

  if (!listing) return;

  // Check if already purchased (idempotency)
  const existing = await database.prepare(
    `SELECT id FROM design_marketplace_purchases WHERE buyer_id = ?1 AND template_id = ?2`,
  ).bind(buyerId, templateId).first();
  if (existing) return;

  // All monetary values are integer cents. listing.price is already cents
  // (design_marketplace.price was always stored as cents — see the /list
  // endpoint which rounds the inbound price).
  const priceCents = Number(listing.price);
  const platformFeeCents = Math.round(priceCents * platformFeePercent / 100);
  const sellerEarnsCents = priceCents - platformFeeCents;

  // Credit seller balance — pure integer math, no drift possible.
  await database.prepare(
    `INSERT INTO seller_balances (seller_id, available_amount, pending_amount, lifetime_earned, updated_at)
     VALUES (?1, ?2, 0, ?2, datetime('now'))
     ON CONFLICT(seller_id) DO UPDATE SET
       available_amount = available_amount + ?2,
       lifetime_earned = lifetime_earned + ?2,
       updated_at = datetime('now')`,
  ).bind(sellerId, sellerEarnsCents).run();

  // Ledger entries — amounts in cents.
  await addLedgerEntry(database, {
    sellerId: buyerId,
    type: "design_purchase",
    amount: -paidCents,
    referenceType: "design_marketplace",
    referenceId: templateId,
    description: `Purchased design "${String(listing.name)}" from Design Hub`,
  });

  await addLedgerEntry(database, {
    sellerId: sellerId,
    type: "design_sale",
    amount: sellerEarnsCents,
    referenceType: "design_marketplace",
    referenceId: templateId,
    description: `Sold design "${String(listing.name)}" on Design Hub (R${centsToZarString(paidCents)} - R${centsToZarString(platformFeeCents)} fee)`,
  });

  // Import design into buyer's products
  let designData: Record<string, unknown> = {};
  try { designData = JSON.parse(String(listing.design_data)); } catch { /* ignore */ }

  const productId = crypto.randomUUID();
  const designJson = designData.objects ? JSON.stringify({ objects: designData.objects }) : null;
  const designJsonBack = designData.objects_back ? JSON.stringify({ objects: designData.objects_back }) : null;

  await database.batch([
    database.prepare(`INSERT OR IGNORE INTO sellers (id, email, role) VALUES (?1, ?2, 'seller')`).bind(buyerId, `${buyerId}@zomieks.local`),
    database.prepare(`INSERT OR IGNORE INTO seller_subscriptions (seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit) VALUES (?1, 'free', 'active', 'monthly', 0, 5)`).bind(buyerId),
  ]);

  await database.prepare(
    `INSERT INTO products (id, seller_id, name, description, base_price, markup, design_text, design_image_url, design_image_url_back, design_json, design_json_back, mockup_image_url_front, mockup_image_url_back, tshirt_color, sellable_colors, preview_color, status, source, source_template_id)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, 'draft', 'marketplace', ?17)`,
  ).bind(
    productId, buyerId, String(listing.name), String(listing.description || ""),
    0, 0, "",
    listing.preview_image_url || null, listing.preview_image_url_back || null,
    designJson, designJsonBack,
    listing.preview_image_url || null, listing.preview_image_url_back || null,
    String(designData.tshirtColor || "#1A1A1A"),
    typeof designData.sellableColors === "string" ? designData.sellableColors : JSON.stringify(designData.sellableColors || ["#FFFFFF", "#1A1A1A"]),
    String(designData.previewColor || designData.tshirtColor || "#1A1A1A"),
    templateId,
  ).run();

  // Record purchase (design_marketplace_purchases already stores cents).
  await database.prepare(
    `INSERT INTO design_marketplace_purchases (id, buyer_id, template_id, product_id, price_paid, seller_earned, platform_fee)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
  ).bind(crypto.randomUUID(), buyerId, templateId, productId, priceCents, sellerEarnsCents, platformFeeCents).run();

  // Increment sales count + revenue
  await database.prepare(
    `UPDATE design_marketplace SET sales_count = sales_count + 1, total_revenue = total_revenue + ?2, updated_at = datetime('now') WHERE id = ?1`,
  ).bind(templateId, priceCents).run();
}

/* ================================================================== *
 *  ADDITIONAL DESIGN HUB ENDPOINTS                                    *
 * ================================================================== */

/* ------------------------------------------------------------------ *
 *  Trending / Featured designs (top sellers this week)                 *
 * ------------------------------------------------------------------ */
designMarketplaceRouter.get("/marketplace/trending", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const result = await database.prepare(
    `SELECT dm.id, dm.name, dm.preview_image_url, dm.preview_image_url_back,
            dm.price, dm.sales_count, dm.tags, dm.category, dm.seller_id,
            COALESCE(u.name, u.email, 'Seller') AS seller_name
     FROM design_marketplace dm
     LEFT JOIN sellers u ON u.id = dm.seller_id
     WHERE dm.status = 'active'
       AND dm.created_at >= datetime('now', '-14 days')
     ORDER BY dm.sales_count DESC, dm.view_count DESC
     LIMIT 8`,
  ).all();

  const items = (result.results || []).map((r: Record<string, unknown>) => ({
    id: String(r.id),
    name: String(r.name),
    previewImageUrl: r.preview_image_url ? String(r.preview_image_url) : null,
    previewImageUrlBack: r.preview_image_url_back ? String(r.preview_image_url_back) : null,
    price: Number(r.price),
    salesCount: Number(r.sales_count),
    tags: String(r.tags || ""),
    category: String(r.category),
    sellerId: String(r.seller_id),
    sellerName: String(r.seller_name || "Seller"),
  }));

  return context.json({ items });
});

/* ------------------------------------------------------------------ *
 *  Wishlist: toggle (add/remove)                                      *
 * ------------------------------------------------------------------ */
designMarketplaceRouter.post("/marketplace/wishlist/:designId", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const user = getUserContext(context);
  const designId = context.req.param("designId");

  const existing = await database.prepare(
    `SELECT id FROM design_marketplace_wishlist WHERE seller_id = ?1 AND design_id = ?2`,
  ).bind(user.id, designId).first();

  if (existing) {
    await database.prepare(
      `DELETE FROM design_marketplace_wishlist WHERE seller_id = ?1 AND design_id = ?2`,
    ).bind(user.id, designId).run();
    return context.json({ wishlisted: false });
  }

  await database.prepare(
    `INSERT INTO design_marketplace_wishlist (id, seller_id, design_id) VALUES (?1, ?2, ?3)`,
  ).bind(crypto.randomUUID(), user.id, designId).run();
  return context.json({ wishlisted: true });
});

/* ------------------------------------------------------------------ *
 *  Wishlist: get all wishlisted designs                                *
 * ------------------------------------------------------------------ */
designMarketplaceRouter.get("/marketplace/wishlist", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const user = getUserContext(context);
  const result = await database.prepare(
    `SELECT dm.id, dm.name, dm.preview_image_url, dm.price, dm.sales_count, dm.tags, dm.category,
            COALESCE(u.name, u.email, 'Seller') AS seller_name
     FROM design_marketplace_wishlist w
     JOIN design_marketplace dm ON dm.id = w.design_id AND dm.status = 'active'
     LEFT JOIN sellers u ON u.id = dm.seller_id
     WHERE w.seller_id = ?1
     ORDER BY w.created_at DESC`,
  ).bind(user.id).all();

  const items = (result.results || []).map((r: Record<string, unknown>) => ({
    id: String(r.id),
    name: String(r.name),
    previewImageUrl: r.preview_image_url ? String(r.preview_image_url) : null,
    price: Number(r.price),
    salesCount: Number(r.sales_count),
    tags: String(r.tags || ""),
    category: String(r.category),
    sellerName: String(r.seller_name || "Seller"),
  }));

  return context.json({ items });
});

/* ------------------------------------------------------------------ *
 *  Designer profile (public marketplace profile for a seller)         *
 * ------------------------------------------------------------------ */
designMarketplaceRouter.get("/marketplace/designer/:sellerId", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const sellerId = context.req.param("sellerId");

  const seller = await database.prepare(
    `SELECT id, COALESCE(name, email, 'Seller') AS name, store_slug, bio, avatar_url, created_at
     FROM sellers WHERE id = ?1`,
  ).bind(sellerId).first<Record<string, unknown>>();

  if (!seller) {
    return context.json({ error: "Designer not found." }, 404);
  }

  const stats = await database.prepare(
    `SELECT COUNT(*) AS design_count, COALESCE(SUM(sales_count), 0) AS total_sales,
            COALESCE(SUM(total_revenue), 0) AS total_revenue
     FROM design_marketplace WHERE seller_id = ?1 AND status = 'active'`,
  ).bind(sellerId).first<Record<string, unknown>>();

  const designs = await database.prepare(
    `SELECT id, name, preview_image_url, preview_image_url_back, price, sales_count, category, tags, created_at
     FROM design_marketplace WHERE seller_id = ?1 AND status = 'active'
     ORDER BY sales_count DESC, created_at DESC
     LIMIT 50`,
  ).bind(sellerId).all();

  return context.json({
    designer: {
      id: String(seller.id),
      name: String(seller.name),
      storeSlug: seller.store_slug ? String(seller.store_slug) : null,
      bio: String(seller.bio || ""),
      avatarUrl: seller.avatar_url ? String(seller.avatar_url) : null,
      joinedAt: String(seller.created_at || ""),
      designCount: Number(stats?.design_count || 0),
      totalSales: Number(stats?.total_sales || 0),
    },
    designs: (designs.results || []).map((r: Record<string, unknown>) => ({
      id: String(r.id),
      name: String(r.name),
      previewImageUrl: r.preview_image_url ? String(r.preview_image_url) : null,
      previewImageUrlBack: r.preview_image_url_back ? String(r.preview_image_url_back) : null,
      price: Number(r.price),
      salesCount: Number(r.sales_count),
      category: String(r.category),
      tags: String(r.tags || ""),
      createdAt: String(r.created_at),
    })),
  });
});

/* ------------------------------------------------------------------ *
 *  Average price per category (price suggestion tool)                  *
 * ------------------------------------------------------------------ */
designMarketplaceRouter.get("/marketplace/avg-prices", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const result = await database.prepare(
    `SELECT category, ROUND(AVG(price)) AS avg_price, COUNT(*) AS count
     FROM design_marketplace WHERE status = 'active' AND price > 0
     GROUP BY category`,
  ).all();

  const prices: Record<string, { avgPrice: number; count: number }> = {};
  for (const row of (result.results || []) as Record<string, unknown>[]) {
    prices[String(row.category)] = {
      avgPrice: Number(row.avg_price),
      count: Number(row.count),
    };
  }

  return context.json({ prices });
});

/* ------------------------------------------------------------------ *
 *  Collections: create                                                 *
 * ------------------------------------------------------------------ */
designMarketplaceRouter.post("/seller/marketplace/collections", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const user = getUserContext(context);
  const payload = (await context.req.json()) as {
    name: string;
    description?: string;
    price: number;
    designIds: string[];
  };

  if (!payload.name || payload.name.length > 200) {
    return context.json({ error: "Name is required (max 200 chars)." }, 400);
  }
  if (!Array.isArray(payload.designIds) || payload.designIds.length < 2) {
    return context.json({ error: "A collection needs at least 2 designs." }, 400);
  }
  if (payload.designIds.length > 100) {
    return context.json({ error: "A collection can have at most 100 designs." }, 400);
  }

  // Verify all designs belong to this seller
  const placeholders = payload.designIds.map((_, i) => `?${i + 1}`).join(",");
  const ownedResult = await database
    .prepare(`SELECT id FROM design_marketplace WHERE id IN (${placeholders}) AND seller_id = ?${payload.designIds.length + 1}`)
    .bind(...payload.designIds, user.id)
    .all();
  const ownedIds = new Set((ownedResult.results || []).map((r: Record<string, unknown>) => r.id));
  const unauthorized = payload.designIds.filter((did) => !ownedIds.has(did));
  if (unauthorized.length > 0) {
    return context.json({ error: "Some designs do not belong to you or do not exist." }, 403);
  }

  const id = crypto.randomUUID();
  await database.prepare(
    `INSERT INTO design_collections (id, seller_id, name, description, price, status)
     VALUES (?1, ?2, ?3, ?4, ?5, 'active')`,
  ).bind(id, user.id, payload.name.trim(), (payload.description || "").slice(0, 500), Math.round(payload.price || 0)).run();

  const insertItems = payload.designIds.map((did, i) =>
    database.prepare(
      `INSERT INTO design_collection_items (id, collection_id, design_id, sort_order) VALUES (?1, ?2, ?3, ?4)`,
    ).bind(crypto.randomUUID(), id, did, i),
  );
  if (insertItems.length > 0) await database.batch(insertItems);

  return context.json({ id }, 201);
});

/* ------------------------------------------------------------------ *
 *  Collections: list seller's collections                              *
 * ------------------------------------------------------------------ */
designMarketplaceRouter.get("/seller/marketplace/collections", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const user = getUserContext(context);
  const result = await database.prepare(
    `SELECT c.id, c.name, c.description, c.price, c.status, c.created_at,
            COUNT(ci.id) AS design_count
     FROM design_collections c
     LEFT JOIN design_collection_items ci ON ci.collection_id = c.id
     WHERE c.seller_id = ?1
     GROUP BY c.id
     ORDER BY c.created_at DESC`,
  ).bind(user.id).all();

  return context.json({
    collections: (result.results || []).map((r: Record<string, unknown>) => ({
      id: String(r.id),
      name: String(r.name),
      description: String(r.description || ""),
      price: Number(r.price),
      status: String(r.status),
      designCount: Number(r.design_count),
      createdAt: String(r.created_at),
    })),
  });
});

/* ================================================================== *
 *  ADMIN: Design Hub management endpoints                             *
 * ================================================================== */

/* ------------------------------------------------------------------ *
 *  Admin: list all marketplace designs (with seller name, pagination)  *
 * ------------------------------------------------------------------ */
designMarketplaceRouter.get("/admin/design-marketplace", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const status = context.req.query("status") || "";
  const q = context.req.query("q")?.trim() || "";
  const cursor = context.req.query("cursor") || "";
  const limit = Math.min(100, Math.max(1, parseInt(context.req.query("limit") || "50", 10) || 50));

  const conditions: string[] = [];
  const params: (string | number)[] = [];
  let paramIdx = 1;

  if (status && ["active", "draft", "delisted", "paused"].includes(status)) {
    conditions.push(`dm.status = ?${paramIdx}`);
    params.push(status);
    paramIdx++;
  }

  if (q) {
    conditions.push(`(dm.name LIKE ?${paramIdx} OR dm.description LIKE ?${paramIdx})`);
    params.push(`%${q}%`);
    paramIdx++;
  }

  if (cursor) {
    conditions.push(`dm.created_at < ?${paramIdx}`);
    params.push(cursor);
    paramIdx++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const sql = `
    SELECT dm.id, dm.name, dm.description, dm.category, dm.preview_image_url,
           dm.price, dm.status, dm.sales_count, dm.view_count, dm.total_revenue,
           dm.tags, dm.created_at, dm.seller_id,
           COALESCE(u.name, u.email, 'Unknown') AS seller_name
    FROM design_marketplace dm
    LEFT JOIN sellers u ON u.id = dm.seller_id
    ${whereClause}
    ORDER BY dm.created_at DESC
    LIMIT ?${paramIdx}
  `;
  params.push(limit + 1);

  const result = await database.prepare(sql).bind(...params).all();
  const rows = (result.results || []) as Record<string, unknown>[];
  const hasMore = rows.length > limit;

  const designs = (hasMore ? rows.slice(0, limit) : rows).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    description: String(r.description || ""),
    category: String(r.category),
    previewImageUrl: r.preview_image_url ? String(r.preview_image_url) : null,
    price: Number(r.price),
    status: String(r.status),
    salesCount: Number(r.sales_count),
    viewCount: Number(r.view_count),
    totalRevenue: Number(r.total_revenue),
    tags: String(r.tags || ""),
    sellerId: String(r.seller_id),
    sellerName: String(r.seller_name || "Unknown"),
    createdAt: String(r.created_at),
  }));

  const nextCursor = hasMore && designs.length > 0 ? designs[designs.length - 1].createdAt : null;

  return context.json({ designs, nextCursor });
});

/* ------------------------------------------------------------------ *
 *  Admin: update marketplace design (status, name, price)              *
 * ------------------------------------------------------------------ */
designMarketplaceRouter.put("/admin/design-marketplace/:id", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const id = context.req.param("id");
  const payload = (await context.req.json()) as {
    name?: string;
    price?: number;
    status?: string;
  };

  const sets: string[] = ["updated_at = datetime('now')"];
  const params: (string | number)[] = [];
  let idx = 1;

  if (payload.name !== undefined) {
    sets.push(`name = ?${idx}`);
    params.push(payload.name.trim().slice(0, 200));
    idx++;
  }
  if (typeof payload.price === "number" && isFinite(payload.price) && payload.price >= 0 && payload.price <= 1000000) {
    sets.push(`price = ?${idx}`);
    params.push(Math.round(payload.price));
    idx++;
  }
  if (payload.status !== undefined && ["active", "paused", "draft", "delisted"].includes(payload.status)) {
    sets.push(`status = ?${idx}`);
    params.push(payload.status);
    idx++;
  }

  params.push(id);
  await database.prepare(
    `UPDATE design_marketplace SET ${sets.join(", ")} WHERE id = ?${idx}`,
  ).bind(...params).run();

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ *
 *  Admin: hard-delete a marketplace design                             *
 * ------------------------------------------------------------------ */
designMarketplaceRouter.delete("/admin/design-marketplace/:id", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const id = context.req.param("id");

  await database.batch([
    database.prepare(`DELETE FROM design_marketplace_wishlist WHERE design_id = ?1`).bind(id),
    database.prepare(`DELETE FROM design_marketplace WHERE id = ?1`).bind(id),
  ]);

  return context.json({ ok: true });
});
