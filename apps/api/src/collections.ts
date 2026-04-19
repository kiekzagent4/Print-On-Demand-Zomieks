import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";

type Env = {
  DB?: D1Database;
  JWT_SECRET?: string;
};

type Variables = {
  user: { id: string; role: "buyer" | "seller" | "admin" };
};

export const collectionsRouter = new Hono<{ Bindings: Env; Variables: Variables }>();

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .trim();
}

/* ------------------------------------------------------------------ */
/*  Seller: list collections                                            */
/* ------------------------------------------------------------------ */
collectionsRouter.get("/seller/collections", async (c) => {
  const user = getUserContext(c);
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const collections = await db
    .prepare(
      `SELECT pc.id, pc.name, pc.slug, pc.description, pc.sort_order, pc.created_at, pc.updated_at,
              (SELECT COUNT(*) FROM product_collection_items pci WHERE pci.collection_id = pc.id) AS item_count
       FROM product_collections pc
       WHERE pc.seller_id = ?1
       ORDER BY pc.sort_order ASC, pc.created_at DESC`
    )
    .bind(user.id)
    .all();

  return c.json({ collections: collections.results || [] });
});

/* ------------------------------------------------------------------ */
/*  Seller: create collection                                           */
/* ------------------------------------------------------------------ */
collectionsRouter.post("/seller/collections", async (c) => {
  const user = getUserContext(c);
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const body = await c.req.json() as { name?: string; description?: string };
  if (!body.name?.trim()) {
    return c.json({ error: "Collection name is required" }, 400);
  }
  if (body.name.length > 120) {
    return c.json({ error: "Collection name is too long (max 120 characters)." }, 400);
  }
  if (body.description && body.description.length > 500) {
    return c.json({ error: "Description is too long (max 500 characters)." }, 400);
  }

  const id = crypto.randomUUID();
  let slug = slugify(body.name);

  // Ensure unique slug per seller
  const existing = await db
    .prepare("SELECT id FROM product_collections WHERE seller_id = ?1 AND slug = ?2")
    .bind(user.id, slug)
    .first();
  if (existing) {
    slug = `${slug}-${id.slice(0, 6)}`;
  }

  // Get next sort_order
  const maxOrder = await db
    .prepare("SELECT MAX(sort_order) AS max_order FROM product_collections WHERE seller_id = ?1")
    .bind(user.id)
    .first<Record<string, unknown>>();
  const sortOrder = (Number(maxOrder?.max_order) || 0) + 1;

  await db
    .prepare(
      `INSERT INTO product_collections (id, seller_id, name, slug, description, sort_order, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`
    )
    .bind(id, user.id, body.name.trim(), slug, body.description?.trim() || "", sortOrder)
    .run();

  return c.json({ id, slug, name: body.name.trim() }, 201);
});

/* ------------------------------------------------------------------ */
/*  Seller: update collection                                           */
/* ------------------------------------------------------------------ */
collectionsRouter.put("/seller/collections/:id", async (c) => {
  const user = getUserContext(c);
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const collectionId = c.req.param("id");
  const body = await c.req.json() as { name?: string; description?: string; sort_order?: number };
  if (body.name !== undefined && body.name.length > 120) {
    return c.json({ error: "Collection name is too long (max 120 characters)." }, 400);
  }
  if (body.description !== undefined && body.description.length > 500) {
    return c.json({ error: "Description is too long (max 500 characters)." }, 400);
  }

  // Verify ownership
  const collection = await db
    .prepare("SELECT id FROM product_collections WHERE id = ?1 AND seller_id = ?2")
    .bind(collectionId, user.id)
    .first();
  if (!collection) return c.json({ error: "Collection not found" }, 404);

  const updates: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  if (body.name?.trim()) {
    updates.push(`name = ?${idx}`);
    values.push(body.name.trim());
    idx++;
    const newSlug = slugify(body.name.trim());
    updates.push(`slug = ?${idx}`);
    values.push(newSlug);
    idx++;
  }
  if (body.description !== undefined) {
    updates.push(`description = ?${idx}`);
    values.push(body.description.trim());
    idx++;
  }
  if (body.sort_order !== undefined) {
    updates.push(`sort_order = ?${idx}`);
    values.push(body.sort_order);
    idx++;
  }

  if (updates.length === 0) return c.json({ error: "No fields to update" }, 400);

  updates.push(`updated_at = CURRENT_TIMESTAMP`);
  values.push(collectionId, user.id);

  await db
    .prepare(`UPDATE product_collections SET ${updates.join(", ")} WHERE id = ?${idx} AND seller_id = ?${idx + 1}`)
    .bind(...values)
    .run();

  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  Seller: delete collection                                           */
/* ------------------------------------------------------------------ */
collectionsRouter.delete("/seller/collections/:id", async (c) => {
  const user = getUserContext(c);
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const collectionId = c.req.param("id");

  const collection = await db
    .prepare("SELECT id FROM product_collections WHERE id = ?1 AND seller_id = ?2")
    .bind(collectionId, user.id)
    .first();
  if (!collection) return c.json({ error: "Collection not found" }, 404);

  // Delete items first, then collection
  await db.prepare("DELETE FROM product_collection_items WHERE collection_id = ?1").bind(collectionId).run();
  await db.prepare("DELETE FROM product_collections WHERE id = ?1").bind(collectionId).run();

  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  Seller: add products to collection                                  */
/* ------------------------------------------------------------------ */
collectionsRouter.post("/seller/collections/:id/items", async (c) => {
  const user = getUserContext(c);
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const collectionId = c.req.param("id");

  // Verify ownership
  const collection = await db
    .prepare("SELECT id FROM product_collections WHERE id = ?1 AND seller_id = ?2")
    .bind(collectionId, user.id)
    .first();
  if (!collection) return c.json({ error: "Collection not found" }, 404);

  const body = await c.req.json() as { productIds?: string[] };
  if (!body.productIds?.length) return c.json({ error: "productIds array is required" }, 400);

  // Get current max sort_order
  const maxOrder = await db
    .prepare("SELECT MAX(sort_order) AS max_order FROM product_collection_items WHERE collection_id = ?1")
    .bind(collectionId)
    .first<Record<string, unknown>>();
  let sortOrder = (Number(maxOrder?.max_order) || 0) + 1;

  // Batch verify all product IDs belong to seller in one query
  const placeholders = body.productIds.map((_, i) => `?${i + 2}`).join(", ");
  const verifiedProducts = await db
    .prepare(`SELECT id FROM products WHERE seller_id = ?1 AND id IN (${placeholders})`)
    .bind(user.id, ...body.productIds)
    .all();
  const validIds = new Set((verifiedProducts.results || []).map((r: Record<string, unknown>) => String(r.id)));

  const validProductIds = body.productIds.filter((id) => validIds.has(id));
  if (validProductIds.length === 0) return c.json({ added: 0 });

  const insertOps = validProductIds.map((productId, i) =>
    db.prepare(
      `INSERT OR IGNORE INTO product_collection_items (id, collection_id, product_id, sort_order, created_at)
       VALUES (?1, ?2, ?3, ?4, CURRENT_TIMESTAMP)`
    ).bind(crypto.randomUUID(), collectionId, productId, sortOrder + i)
  );
  const results = await db.batch(insertOps);
  const added = results.reduce((sum, r) => sum + (r.meta?.changes || 0), 0);

  return c.json({ added });
});

/* ------------------------------------------------------------------ */
/*  Seller: remove product from collection                              */
/* ------------------------------------------------------------------ */
collectionsRouter.delete("/seller/collections/:id/items/:productId", async (c) => {
  const user = getUserContext(c);
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const collectionId = c.req.param("id");
  const productId = c.req.param("productId");

  // Verify ownership
  const collection = await db
    .prepare("SELECT id FROM product_collections WHERE id = ?1 AND seller_id = ?2")
    .bind(collectionId, user.id)
    .first();
  if (!collection) return c.json({ error: "Collection not found" }, 404);

  await db
    .prepare("DELETE FROM product_collection_items WHERE collection_id = ?1 AND product_id = ?2")
    .bind(collectionId, productId)
    .run();

  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  Seller: get collection items (products)                             */
/* ------------------------------------------------------------------ */
collectionsRouter.get("/seller/collections/:id/items", async (c) => {
  const user = getUserContext(c);
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const collectionId = c.req.param("id");

  // Verify ownership
  const collection = await db
    .prepare("SELECT id FROM product_collections WHERE id = ?1 AND seller_id = ?2")
    .bind(collectionId, user.id)
    .first();
  if (!collection) return c.json({ error: "Collection not found" }, 404);

  const items = await db
    .prepare(
      `SELECT p.id, p.name, p.base_price, p.markup, p.status, p.mockup_image_url_front, p.design_image_url,
              pci.sort_order
       FROM product_collection_items pci
       JOIN products p ON p.id = pci.product_id
       WHERE pci.collection_id = ?1
       ORDER BY pci.sort_order ASC`
    )
    .bind(collectionId)
    .all();

  return c.json({ items: items.results || [] });
});
