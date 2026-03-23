import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { addLedgerEntry } from "./ledger";

type Env = {
  PLATFORM_FEE_PERCENT: string;
  CONFIG_CACHE?: KVNamespace;
  DB?: D1Database;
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
           COALESCE(u.store_name, u.email, 'Seller') AS seller_name
    FROM design_marketplace dm
    LEFT JOIN users u ON u.id = dm.seller_id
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
 *  Purchase a design → creates product in buyer's account             *
 * ------------------------------------------------------------------ */
designMarketplaceRouter.post("/marketplace/designs/:id/purchase", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const user = getUserContext(context);
  const templateId = context.req.param("id");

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

  // If paid design, check buyer has enough balance and process payment
  if (price > 0) {
    const priceZar = price / 100; // price is in cents

    // Check buyer's available balance
    const balanceRow = await database.prepare(
      `SELECT available_amount FROM seller_balances WHERE seller_id = ?1`,
    ).bind(user.id).first<Record<string, unknown>>();

    const buyerBalance = Number(balanceRow?.available_amount || 0);
    if (buyerBalance < priceZar) {
      return context.json({
        error: `Insufficient balance. You have R${buyerBalance.toFixed(2)} but this design costs R${priceZar.toFixed(2)}.`,
        code: "INSUFFICIENT_BALANCE",
        required: priceZar,
        available: buyerBalance,
      }, 400);
    }

    // Platform takes 15%, seller gets 85%
    const platformFeePercent = 15;
    const platformFee = Math.round(price * platformFeePercent / 100);
    const sellerEarns = price - platformFee;
    const sellerEarnsZar = sellerEarns / 100;
    const platformFeeZar = platformFee / 100;

    // Debit buyer balance
    await database.prepare(
      `UPDATE seller_balances SET available_amount = available_amount - ?1, updated_at = datetime('now') WHERE seller_id = ?2`,
    ).bind(priceZar, user.id).run();

    // Credit seller balance (upsert)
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
      sellerId: user.id,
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

    // Parse design data to create product
    let designData: Record<string, unknown> = {};
    try { designData = JSON.parse(String(listing.design_data)); } catch { /* ignore */ }

    const productId = crypto.randomUUID();
    const designJson = designData.objects ? JSON.stringify({ objects: designData.objects }) : null;
    const designJsonBack = designData.objects_back ? JSON.stringify({ objects: designData.objects_back }) : null;

    // Create product in buyer's account
    // Ensure seller + subscription records exist
    await database.batch([
      database.prepare(`INSERT OR IGNORE INTO sellers (id, email, role) VALUES (?1, ?2, 'seller')`).bind(user.id, `${user.id}@zomieks.local`),
      database.prepare(`INSERT OR IGNORE INTO seller_subscriptions (seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit) VALUES (?1, 'free', 'active', 'monthly', 0, 5)`).bind(user.id),
    ]);

    await database.prepare(
      `INSERT INTO products (id, seller_id, name, description, base_price, markup, design_text, design_image_url, design_image_url_back, design_json, design_json_back, mockup_image_url_front, mockup_image_url_back, tshirt_color, sellable_colors, preview_color, status, source, source_template_id)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, 'draft', 'marketplace', ?17)`,
    ).bind(
      productId, user.id, String(listing.name), String(listing.description || ""),
      0, 0, "", // base_price, markup, design_text — buyer sets their own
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
    ).bind(crypto.randomUUID(), user.id, templateId, productId, price, sellerEarns, platformFee).run();

    // Increment sales count
    await database.prepare(
      `UPDATE design_marketplace SET sales_count = sales_count + 1, updated_at = datetime('now') WHERE id = ?1`,
    ).bind(templateId).run();

    return context.json({ product: { id: productId, name: String(listing.name) } }, 201);
  }

  // Free design — just import
  let designData: Record<string, unknown> = {};
  try { designData = JSON.parse(String(listing.design_data)); } catch { /* ignore */ }

  const productId = crypto.randomUUID();
  const designJson = designData.objects ? JSON.stringify({ objects: designData.objects }) : null;
  const designJsonBack = designData.objects_back ? JSON.stringify({ objects: designData.objects_back }) : null;

  await database.batch([
    database.prepare(`INSERT OR IGNORE INTO sellers (id, email, role) VALUES (?1, ?2, 'seller')`).bind(user.id, `${user.id}@zomieks.local`),
    database.prepare(`INSERT OR IGNORE INTO seller_subscriptions (seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit) VALUES (?1, 'free', 'active', 'monthly', 0, 5)`).bind(user.id),
  ]);

  await database.prepare(
    `INSERT INTO products (id, seller_id, name, description, base_price, markup, design_text, design_image_url, design_image_url_back, design_json, design_json_back, mockup_image_url_front, mockup_image_url_back, tshirt_color, sellable_colors, preview_color, status, source, source_template_id)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, 'draft', 'marketplace', ?17)`,
  ).bind(
    productId, user.id, String(listing.name), String(listing.description || ""),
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
  ).bind(crypto.randomUUID(), user.id, templateId, productId).run();

  await database.prepare(
    `UPDATE design_marketplace SET sales_count = sales_count + 1, updated_at = datetime('now') WHERE id = ?1`,
  ).bind(templateId).run();

  return context.json({ product: { id: productId, name: String(listing.name) } }, 201);
});
