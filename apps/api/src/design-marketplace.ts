import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { addLedgerEntry } from "./ledger";
import { buildOzowPaymentForm, postPaymentRequest } from "./ozow";
import { checkRateLimit } from "./security";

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

  const id = crypto.randomUUID();
  await database.prepare(
    `INSERT INTO design_marketplace (id, seller_id, name, description, category, design_data, preview_image_url, preview_image_url_back, price, status)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 'active')`,
  ).bind(
    id, user.id, payload.name.trim(), (payload.description || "").slice(0, 500),
    category, payload.designData, payload.previewImageUrl,
    payload.previewImageUrlBack || null, Math.round(payload.price),
  ).run();

  return context.json({ id }, 201);
});

/* ------------------------------------------------------------------ *
 *  Seller: get own marketplace listings                               *
 * ------------------------------------------------------------------ */
designMarketplaceRouter.get("/seller/marketplace/my-listings", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const user = getUserContext(context);
  const result = await database.prepare(
    `SELECT id, name, description, category, preview_image_url, price, status, sales_count, created_at
     FROM design_marketplace WHERE seller_id = ?1 ORDER BY created_at DESC`,
  ).bind(user.id).all();

  return context.json({ listings: result.results || [] });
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
           dm.price, dm.sales_count, dm.created_at,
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
            dm.price, dm.sales_count, dm.created_at, dm.seller_id,
            COALESCE(u.name, u.email, 'Seller') AS seller_name,
            u.store_slug AS seller_store_slug
     FROM design_marketplace dm
     LEFT JOIN sellers u ON u.id = dm.seller_id
     WHERE dm.id = ?1 AND dm.status = 'active'`,
  ).bind(designId).first<Record<string, unknown>>();

  if (!row) {
    return context.json({ error: "Design not found." }, 404);
  }

  // Check if buyer already owns this
  const owned = await database.prepare(
    `SELECT id FROM design_marketplace_purchases WHERE buyer_id = ?1 AND template_id = ?2`,
  ).bind(user.id, designId).first();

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
      sellerName: String(row.seller_name || "Seller"),
      sellerStoreSlug: row.seller_store_slug ? String(row.seller_store_slug) : null,
      createdAt: String(row.created_at),
      isOwnDesign: String(row.seller_id) === user.id,
      alreadyOwned: !!owned,
    },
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

  const price = Number(listing.price);
  const sellerId = String(listing.seller_id);

  // PAID design → Ozow checkout
  if (price > 0) {
    const priceZar = price / 100; // price stored in cents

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
    const platformFee = priceZar * (platformFeePercent / 100);
    const sellerAmount = priceZar - platformFee;

    // Create order + payment records
    await database.batch([
      database.prepare(`INSERT OR IGNORE INTO sellers (id, email, role) VALUES (?1, ?2, 'seller')`).bind(sellerId, `${sellerId}@zomieks.local`),
      database.prepare(`INSERT OR IGNORE INTO seller_balances (seller_id, available_amount, pending_amount) VALUES (?1, 0, 0)`).bind(sellerId),
      database.prepare(`INSERT OR IGNORE INTO seller_balances (seller_id, available_amount, pending_amount) VALUES (?1, 0, 0)`).bind(user.id),
      database.prepare(
        `INSERT INTO orders (
          id, order_ref, product_id, seller_id, buyer_email, buyer_name, quantity, unit_price, subtotal,
          platform_fee, seller_amount, currency, shipping_amount, vat_amount, status, fulfillment_status
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, ?7, ?7, ?8, ?9, 'ZAR', 0, 0, 'pending_payment', 'awaiting_payment')`,
      ).bind(orderId, orderRef, templateId, sellerId, buyerEmail, "", priceZar, platformFee, sellerAmount),
      database.prepare(
        `INSERT INTO payments (id, order_id, provider, provider_reference, amount, status) VALUES (?1, ?2, 'ozow', ?3, ?4, 'initiated')`,
      ).bind(paymentId, orderId, providerReference, priceZar),
    ]);

    // Build Ozow payment
    const ozowSiteCode = context.env.OZOW_SITE_CODE;
    const ozowPrivateKey = context.env.OZOW_PRIVATE_KEY;
    const siteBaseUrl = context.env.SITE_BASE_URL || "https://www.zomieks.com";
    const apiBaseUrl = context.env.API_BASE_URL || "https://zomieks-api.example.workers.dev";
    const isTest = context.env.OZOW_IS_TEST !== "false" ? "true" : "false";

    if (ozowSiteCode && ozowPrivateKey) {
      const ozowFields = {
        SiteCode: ozowSiteCode,
        CountryCode: "ZA",
        CurrencyCode: "ZAR",
        Amount: priceZar.toFixed(2),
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

      // Try REST API redirect if bank specified
      const ozowApiKey = context.env.OZOW_API_KEY;
      if (payload.bank && ozowApiKey) {
        const result = await postPaymentRequest(ozowFields, ozowApiKey, ozowPrivateKey, payload.bank);
        if ("url" in result) {
          return context.json({
            orderId, orderRef, providerReference,
            checkout: {
              provider: "ozow", method: "redirect",
              redirectUrl: result.url,
              amount: priceZar, currency: "ZAR",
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
          amount: priceZar, currency: "ZAR",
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
  priceZar: number,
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

  const priceCents = Number(listing.price);
  const platformFee = Math.round(priceCents * platformFeePercent / 100);
  const sellerEarns = priceCents - platformFee;
  const sellerEarnsZar = sellerEarns / 100;
  const platformFeeZar = platformFee / 100;

  // Credit seller balance
  await database.prepare(
    `INSERT INTO seller_balances (seller_id, available_amount, pending_amount, lifetime_earned, updated_at)
     VALUES (?1, ?2, 0, ?2, datetime('now'))
     ON CONFLICT(seller_id) DO UPDATE SET
       available_amount = available_amount + ?2,
       lifetime_earned = lifetime_earned + ?2,
       updated_at = datetime('now')`,
  ).bind(sellerId, sellerEarnsZar).run();

  // Ledger entries
  await addLedgerEntry(database, {
    sellerId: buyerId,
    type: "design_purchase",
    amount: -priceZar,
    referenceType: "design_marketplace",
    referenceId: templateId,
    description: `Purchased design "${String(listing.name)}" from Design Hub`,
  });

  await addLedgerEntry(database, {
    sellerId: sellerId,
    type: "design_sale",
    amount: sellerEarnsZar,
    referenceType: "design_marketplace",
    referenceId: templateId,
    description: `Sold design "${String(listing.name)}" on Design Hub (R${priceZar.toFixed(2)} - R${platformFeeZar.toFixed(2)} fee)`,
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

  // Record purchase
  await database.prepare(
    `INSERT INTO design_marketplace_purchases (id, buyer_id, template_id, product_id, price_paid, seller_earned, platform_fee)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
  ).bind(crypto.randomUUID(), buyerId, templateId, productId, priceCents, sellerEarns, platformFee).run();

  // Increment sales count
  await database.prepare(
    `UPDATE design_marketplace SET sales_count = sales_count + 1, updated_at = datetime('now') WHERE id = ?1`,
  ).bind(templateId).run();
}
