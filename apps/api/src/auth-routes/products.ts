import { getUserContext, requireRole } from "../auth";
import { mapProduct, requireDatabase } from "../db";
import { zarToCents } from "../money";
import { createRouter } from "./types";

export const productsRouter = createRouter();

productsRouter.get("/products", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const sourceFilter = context.req.query("source");
  let sql = `
    SELECT id, seller_id, name, base_price, markup, design_text, design_image_url, design_image_url_back, design_json, design_json_back, mockup_image_url_front, mockup_image_url_back, mockup_card_url_front, mockup_hero_url_front, og_image_url, thumbhash, tshirt_color, sellable_colors, preview_color, status, created_at, updated_at, source, source_template_id
    FROM products
    WHERE seller_id = ?1`;
  const params: (string)[] = [user.id];

  if (sourceFilter === "original" || sourceFilter === "marketplace") {
    sql += ` AND source = ?2`;
    params.push(sourceFilter);
  }
  sql += ` ORDER BY updated_at DESC`;

  const result = await database.prepare(sql).bind(...params).all();

  const rows = (result.results || []).map((row) => mapProduct(row as Record<string, unknown>));
  return context.json({ products: rows });
});

productsRouter.post("/products", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const payload = (await context.req.json()) as {
    name: string;
    description?: string;
    basePrice: number;
    markup: number;
    designText?: string;
    designImageUrl?: string | null;
    designImageUrlBack?: string | null;
    partnerId?: string | null;
    partnerTemplateId?: string | null;
    designJson?: string | null;
    designJsonBack?: string | null;
    mockupImageUrlFront?: string | null;
    mockupImageUrlBack?: string | null;
    // Preset-variant URLs (plan #3/#4/#29) — smaller renders for buyer surfaces.
    mockupCardUrlFront?: string | null;
    mockupHeroUrlFront?: string | null;
    // 1200×630 social-share card (plan #8).
    ogImageUrl?: string | null;
    thumbhash?: string | null;
    tshirtColor?: string;
    sellableColors?: string;
    previewColor?: string;
    availableSizes?: string;
    templateId?: string | null;
    status?: "draft" | "published";
    tags?: string[];
    collectionIds?: string[];
  };

  // Input validation
  if (!payload.name || typeof payload.name !== "string" || payload.name.trim().length === 0 || payload.name.length > 200) {
    return context.json({ error: "Product name must be 1-200 characters." }, 400);
  }
  if (typeof payload.basePrice !== "number" || !isFinite(payload.basePrice) || payload.basePrice < 0 || payload.basePrice > 50000) {
    return context.json({ error: "Base price must be 0–50,000." }, 400);
  }
  if (typeof payload.markup !== "number" || !isFinite(payload.markup) || payload.markup < 0 || payload.markup > 50000) {
    return context.json({ error: "Markup must be 0–50,000." }, 400);
  }
  if (payload.status && payload.status !== "draft" && payload.status !== "published") {
    return context.json({ error: "Status must be 'draft' or 'published'." }, 400);
  }
  if (payload.tags && (!Array.isArray(payload.tags) || payload.tags.length > 20)) {
    return context.json({ error: "Tags must be an array of up to 20 items." }, 400);
  }

  // Size limits on design data to prevent abuse
  if (payload.designJson && payload.designJson.length > 5_000_000) {
    return context.json({ error: "Design data too large (max 5MB)." }, 400);
  }
  if (payload.sellableColors) {
    try { const c = JSON.parse(payload.sellableColors); if (Array.isArray(c) && c.length > 20) return context.json({ error: "Max 20 sellable colors." }, 400); } catch { /* ok */ }
  }

  // Validate image URLs: only allow https or relative paths
  const urlFields = [payload.designImageUrl, payload.designImageUrlBack, payload.mockupImageUrlFront, payload.mockupImageUrlBack];
  for (const url of urlFields) {
    if (url && !url.startsWith("https://") && !url.startsWith("/")) {
      return context.json({ error: "Image URLs must use HTTPS." }, 400);
    }
  }

  const id = crypto.randomUUID();

  // P8: Batch upsert writes + reads into fewer round-trips
  await database.batch([
    database
      .prepare(`INSERT OR IGNORE INTO sellers (id, email, role) VALUES (?1, ?2, 'seller')`)
      .bind(user.id, `${user.id}@zomieks.local`),
    database
      .prepare(`INSERT OR IGNORE INTO seller_subscriptions (seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit) VALUES (?1, 'free', 'active', 'monthly', 0, 50)`)
      .bind(user.id),
  ]);

  const [subscription, productCounts] = await database.batch([
    database.prepare(`SELECT plan_code, listing_limit FROM seller_subscriptions WHERE seller_id = ?1`).bind(user.id),
    database.prepare(`SELECT COUNT(*) as total, SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) as published FROM products WHERE seller_id = ?1`).bind(user.id),
  ]);

  const subRow = subscription.results[0] as Record<string, unknown> | undefined;
  const planCode = String(subRow?.plan_code || "free");
  const draftLimit = planCode === "pro" ? 150 : 50;
  const publishLimit = planCode === "pro" ? 500 : 5;
  const countsRow = productCounts.results[0] as Record<string, unknown> | undefined;
  const totalProducts = Number(countsRow?.total || 0);
  const publishedProducts = Number(countsRow?.published || 0);

  // Enforce total design limit (drafts + published)
  if (totalProducts >= draftLimit) {
    return context.json({ error: `Design limit reached (${draftLimit}). ${planCode === "free" ? "Upgrade to Pro for 150 designs." : "Delete unused designs to make room."}`, code: "DRAFT_LIMIT_REACHED" }, 400);
  }

  // Enforce published limit
  if (payload.status === "published" && publishedProducts >= publishLimit) {
    return context.json({
      error: `Publish limit reached (${publishLimit}). ${planCode === "free" ? "Upgrade to Pro to publish up to 500 products." : "Unpublish an existing product first."}`,
      code: "PUBLISH_LIMIT_REACHED",
    }, 400);
  }

  const sanitizedTags = Array.isArray(payload.tags)
    ? JSON.stringify(payload.tags.map((t) => String(t).trim().toLowerCase().slice(0, 50)).filter(Boolean).slice(0, 20))
    : "[]";

  // Thumbhash: a ~20-byte base64 blur hash for instant-load placeholders on
  // storefront tiles and PDP. Computed client-side from the front mockup.
  // Null is acceptable (pre-#26 products and non-JS save paths).
  const safeThumbhash =
    typeof payload.thumbhash === "string" && payload.thumbhash.length > 0 && payload.thumbhash.length <= 64
      ? payload.thumbhash
      : null;

  await database
    .prepare(
      `INSERT INTO products (id, seller_id, name, description, base_price, markup, design_text, design_image_url, design_image_url_back, design_json, design_json_back, mockup_image_url_front, mockup_image_url_back, tshirt_color, sellable_colors, preview_color, available_sizes, template_id, status, tags, partner_id, partner_template_id, thumbhash, mockup_card_url_front, mockup_hero_url_front, og_image_url)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26)`
    )
    .bind(
      id, user.id, payload.name, payload.description || "",
      // Seller UI sends rand; store integer cents.
      zarToCents(payload.basePrice), zarToCents(payload.markup),
      payload.designText || "", payload.designImageUrl || null,
      payload.designImageUrlBack || null,
      payload.designJson || null, payload.designJsonBack || null,
      payload.mockupImageUrlFront || null, payload.mockupImageUrlBack || null,
      payload.tshirtColor || "#1A1A1A", payload.sellableColors || '["#FFFFFF","#1A1A1A"]',
      payload.previewColor || payload.tshirtColor || "#1A1A1A",
      payload.availableSizes || '["S","M","L","XL","2XL","3XL"]',
      payload.templateId || null,
      payload.status || "draft",
      sanitizedTags,
      payload.partnerId || null,
      payload.partnerTemplateId || null,
      safeThumbhash,
      payload.mockupCardUrlFront || null,
      payload.mockupHeroUrlFront || null,
      payload.ogImageUrl || null
    )
    .run();

  // Assign to collections if provided (validate ownership)
  if (Array.isArray(payload.collectionIds) && payload.collectionIds.length > 0) {
    const validIds = payload.collectionIds.slice(0, 10);
    const ownedResult = await database
      .prepare(`SELECT id FROM product_collections WHERE seller_id = ?1 AND id IN (${validIds.map((_, i) => `?${i + 2}`).join(",")})`)
      .bind(user.id, ...validIds)
      .all();
    const ownedIds = new Set((ownedResult.results || []).map((r) => String((r as Record<string, unknown>).id)));
    const collectionStmts = validIds.filter((cid) => ownedIds.has(cid)).map((cid) =>
      database.prepare(
        `INSERT OR IGNORE INTO product_collection_items (id, collection_id, product_id) VALUES (?1, ?2, ?3)`
      ).bind(crypto.randomUUID(), cid, id)
    );
    if (collectionStmts.length > 0) await database.batch(collectionStmts);
  }

  return context.json({ id }, 201);
});

productsRouter.patch("/products/:id", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const id = context.req.param("id");
  const payload = (await context.req.json()) as {
    name: string;
    description?: string;
    basePrice: number;
    markup: number;
    designText?: string;
    designImageUrl?: string | null;
    designImageUrlBack?: string | null;
    designJson?: string | null;
    designJsonBack?: string | null;
    mockupImageUrlFront?: string | null;
    mockupImageUrlBack?: string | null;
    mockupCardUrlFront?: string | null;
    mockupHeroUrlFront?: string | null;
    ogImageUrl?: string | null;
    thumbhash?: string | null;
    tshirtColor?: string;
    sellableColors?: string;
    previewColor?: string;
    availableSizes?: string;
    templateId?: string | null;
    status?: "draft" | "published";
    tags?: string[];
    collectionIds?: string[];
    partnerId?: string | null;
    partnerTemplateId?: string | null;
  };

  // Input validation
  if (!payload.name || typeof payload.name !== "string" || payload.name.trim().length === 0 || payload.name.length > 200) {
    return context.json({ error: "Product name must be 1-200 characters." }, 400);
  }
  if (typeof payload.basePrice !== "number" || !isFinite(payload.basePrice) || payload.basePrice < 0 || payload.basePrice > 50000) {
    return context.json({ error: "Base price must be 0–50,000." }, 400);
  }
  if (typeof payload.markup !== "number" || !isFinite(payload.markup) || payload.markup < 0 || payload.markup > 50000) {
    return context.json({ error: "Markup must be 0–50,000." }, 400);
  }
  if (payload.status && payload.status !== "draft" && payload.status !== "published") {
    return context.json({ error: "Status must be 'draft' or 'published'." }, 400);
  }
  if (payload.tags && (!Array.isArray(payload.tags) || payload.tags.length > 20)) {
    return context.json({ error: "Tags must be an array of up to 20 items." }, 400);
  }

  // Enforce publish limit based on plan
  if (payload.status === "published") {
    const currentProduct = await database
      .prepare(`SELECT status FROM products WHERE id = ?1 AND seller_id = ?2`)
      .bind(id, user.id)
      .first<Record<string, unknown>>();
    // Only check limit if moving from non-published to published
    if (!currentProduct || String(currentProduct.status) !== "published") {
      const [subRow, publishedCount] = await Promise.all([
        database.prepare(`SELECT plan_code FROM seller_subscriptions WHERE seller_id = ?1`).bind(user.id).first<Record<string, unknown>>(),
        database.prepare(`SELECT COUNT(*) as cnt FROM products WHERE seller_id = ?1 AND status = 'published'`).bind(user.id).first<Record<string, unknown>>(),
      ]);
      const planCode = String(subRow?.plan_code || "free");
      const publishLimit = planCode === "pro" ? 500 : 5;
      if (Number(publishedCount?.cnt || 0) >= publishLimit) {
        return context.json({
          error: `Publish limit reached (${publishLimit}). ${planCode === "free" ? "Upgrade to Pro to publish up to 500 products." : "Unpublish an existing product first."}`,
          code: "PUBLISH_LIMIT_REACHED",
        }, 400);
      }
    }
  }

  // Validate image URLs: only allow https or relative paths
  const urlFields = [payload.designImageUrl, payload.designImageUrlBack, payload.mockupImageUrlFront, payload.mockupImageUrlBack];
  for (const url of urlFields) {
    if (url && !url.startsWith("https://") && !url.startsWith("/")) {
      return context.json({ error: "Image URLs must use HTTPS." }, 400);
    }
  }

  // Save previous design_json for version history (Feature 14)
  if (payload.designJson) {
    try {
      await database
        .prepare(`UPDATE products SET design_json_previous = design_json WHERE id = ?1 AND seller_id = ?2`)
        .bind(id, user.id)
        .run();
    } catch { /* column may not exist yet — auto-migrate will add it */ }
  }

  const sanitizedTags = Array.isArray(payload.tags)
    ? JSON.stringify(payload.tags.map((t) => String(t).trim().toLowerCase().slice(0, 50)).filter(Boolean).slice(0, 20))
    : "[]";

  // Same thumbhash validation as POST — base64url, bounded length.
  const safeThumbhash =
    typeof payload.thumbhash === "string" && payload.thumbhash.length > 0 && payload.thumbhash.length <= 64
      ? payload.thumbhash
      : null;

  let result;
  try {
  result = await database
    .prepare(
      `
      UPDATE products
      SET name = ?1,
          description = ?2,
          base_price = ?3,
          markup = ?4,
          design_text = ?5,
          design_image_url = ?6,
          design_image_url_back = ?7,
          design_json = ?8,
          design_json_back = ?9,
          mockup_image_url_front = ?10,
          mockup_image_url_back = ?11,
          tshirt_color = ?12,
          sellable_colors = ?13,
          preview_color = ?14,
          available_sizes = ?15,
          template_id = ?16,
          status = ?17,
          tags = ?18,
          partner_id = ?19,
          partner_template_id = ?20,
          thumbhash = COALESCE(?21, thumbhash),
          mockup_card_url_front = COALESCE(?22, mockup_card_url_front),
          mockup_hero_url_front = COALESCE(?23, mockup_hero_url_front),
          og_image_url = COALESCE(?24, og_image_url),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?25 AND seller_id = ?26
      `
    )
    .bind(
      payload.name,
      payload.description || "",
      // Seller UI sends rand; store integer cents.
      zarToCents(payload.basePrice),
      zarToCents(payload.markup),
      payload.designText || "",
      payload.designImageUrl || null,
      payload.designImageUrlBack || null,
      payload.designJson || null,
      payload.designJsonBack || null,
      payload.mockupImageUrlFront || null,
      payload.mockupImageUrlBack || null,
      payload.tshirtColor || "#1A1A1A",
      payload.sellableColors || '["#FFFFFF","#1A1A1A"]',
      payload.previewColor || payload.tshirtColor || "#1A1A1A",
      payload.availableSizes || '["S","M","L","XL","2XL","3XL"]',
      payload.templateId || null,
      payload.status || "draft",
      sanitizedTags,
      payload.partnerId || null,
      payload.partnerTemplateId || null,
      safeThumbhash,
      payload.mockupCardUrlFront || null,
      payload.mockupHeroUrlFront || null,
      payload.ogImageUrl || null,
      id,
      user.id
    )
    .run();
  } catch (dbErr: unknown) {
    console.error("[products:patch] DB error:", (dbErr as Error).message);
    return context.json({ error: `Database error: ${(dbErr as Error).message}` }, 500);
  }

  if (!result || !result.success) {
    return context.json({ error: "Unable to update product." }, 400);
  }

  // Update collection assignments if provided (validate ownership)
  if (Array.isArray(payload.collectionIds)) {
    await database.prepare("DELETE FROM product_collection_items WHERE product_id = ?1").bind(id).run();
    if (payload.collectionIds.length > 0) {
      const validIds = payload.collectionIds.slice(0, 10);
      const ownedResult = await database
        .prepare(`SELECT id FROM product_collections WHERE seller_id = ?1 AND id IN (${validIds.map((_, i) => `?${i + 2}`).join(",")})`)
        .bind(user.id, ...validIds)
        .all();
      const ownedIds = new Set((ownedResult.results || []).map((r) => String((r as Record<string, unknown>).id)));
      const stmts = validIds.filter((cid) => ownedIds.has(cid)).map((cid) =>
        database.prepare(
          "INSERT OR IGNORE INTO product_collection_items (id, collection_id, product_id) VALUES (?1, ?2, ?3)"
        ).bind(crypto.randomUUID(), cid, id)
      );
      if (stmts.length > 0) await database.batch(stmts);
    }
  }

  return context.json({ ok: true });
});

productsRouter.delete("/products/:id", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const id = context.req.param("id");

  // Verify ownership BEFORE the cleanup cascade. The previous version
  // deleted product_collection_items / product_reviews / wishlist_items by
  // product_id with no ownership filter, so any authenticated seller could
  // submit another seller's product id and wipe out that product's reviews
  // and wishlist entries (the final DELETE FROM products was scoped but by
  // then the cascade had already run).
  const owned = await database
    .prepare("SELECT 1 FROM products WHERE id = ?1 AND seller_id = ?2")
    .bind(id, user.id)
    .first();
  if (!owned) {
    return context.json({ error: "Product not found or not owned by you." }, 404);
  }

  // Clean up related records that might block deletion (FK without CASCADE)
  try {
    await database.batch([
      database.prepare("DELETE FROM product_collection_items WHERE product_id = ?1").bind(id),
      database.prepare("DELETE FROM product_reviews WHERE product_id = ?1").bind(id),
      database.prepare("DELETE FROM wishlist_items WHERE product_id = ?1").bind(id),
    ]);
  } catch { /* tables might not exist yet — ignore */ }

  let result;
  try {
    result = await database
      .prepare("DELETE FROM products WHERE id = ?1 AND seller_id = ?2")
      .bind(id, user.id)
      .run();
  } catch (err: unknown) {
    console.error("[products:delete] DB error:", (err as Error).message);
    return context.json({ error: `Delete failed: ${(err as Error).message}` }, 500);
  }

  if (!result.meta.changes) {
    return context.json({ error: "Product not found or not owned by you." }, 404);
  }

  return context.json({ ok: true });
});
