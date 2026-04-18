import { Hono } from "hono";
import { requireRole, getUserContext } from "../auth";
import { requireDatabase } from "../db";
import { checkRateLimit, sanitizeText } from "../security";
import { centsToZar, zarToCents } from "../money";

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

export const productsRouter = new Hono<{ Variables: Variables }>();

productsRouter.get("/admin/products", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  // P12: Cursor-based pagination for admin products
  const sellerId = context.req.query("sellerId");
  const cursor = context.req.query("cursor");
  const searchQuery = context.req.query("q")?.trim();
  const limit = Math.min(Math.max(Number(context.req.query("limit")) || 50, 1), 200);

  const searchClause = searchQuery ? " AND name LIKE ?" : "";
  let query: string;
  let binds: unknown[];

  if (sellerId && cursor) {
    query = `SELECT id, seller_id, name, base_price, markup, status, created_at, updated_at
             FROM products WHERE seller_id = ?1 AND updated_at < ?2${searchClause}
             ORDER BY updated_at DESC LIMIT ?${searchQuery ? "4" : "3"}`;
    binds = searchQuery ? [sellerId, cursor, `%${searchQuery}%`, limit + 1] : [sellerId, cursor, limit + 1];
  } else if (sellerId) {
    query = `SELECT id, seller_id, name, base_price, markup, status, created_at, updated_at
             FROM products WHERE seller_id = ?1${searchClause}
             ORDER BY updated_at DESC LIMIT ?${searchQuery ? "3" : "2"}`;
    binds = searchQuery ? [sellerId, `%${searchQuery}%`, limit + 1] : [sellerId, limit + 1];
  } else if (cursor) {
    query = `SELECT id, seller_id, name, base_price, markup, status, created_at, updated_at
             FROM products WHERE updated_at < ?1${searchClause}
             ORDER BY updated_at DESC LIMIT ?${searchQuery ? "3" : "2"}`;
    binds = searchQuery ? [cursor, `%${searchQuery}%`, limit + 1] : [cursor, limit + 1];
  } else {
    query = `SELECT id, seller_id, name, base_price, markup, status, created_at, updated_at
             FROM products WHERE 1=1${searchClause}
             ORDER BY updated_at DESC LIMIT ?${searchQuery ? "2" : "1"}`;
    binds = searchQuery ? [`%${searchQuery}%`, limit + 1] : [limit + 1];
  }

  const result = await database.prepare(query).bind(...binds).all();
  const rows = (result.results || []) as Record<string, unknown>[];
  const hasMore = rows.length > limit;
  const productsRaw = hasMore ? rows.slice(0, limit) : rows;
  // products.base_price + .markup are integer cents — convert for display.
  const products = productsRaw.map((r) => ({
    ...r,
    base_price: centsToZar(Number(r.base_price || 0)),
    markup: centsToZar(Number(r.markup || 0)),
    base_price_cents: Number(r.base_price || 0),
    markup_cents: Number(r.markup || 0),
  }));
  const nextCursor = hasMore ? String((products[products.length - 1] as Record<string, unknown>).updated_at) : null;

  return context.json({ products, nextCursor });
});

productsRouter.patch("/admin/products/:id/pricing", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  // Rate limit: 30 pricing changes per minute per admin
  const usr = getUserContext(context);
  if (!(await checkRateLimit(`admin-pricing:${usr.id}`, 30))) {
    return context.json({ error: "Too many requests. Please wait." }, 429);
  }

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const id = sanitizeText(context.req.param("id"));
  const payload = (await context.req.json()) as {
    basePrice?: number;
    markup?: number;
  };

  // Validate pricing inputs
  if (payload.basePrice !== undefined && (!Number.isFinite(payload.basePrice) || payload.basePrice < 0)) {
    return context.json({ error: "basePrice must be a non-negative number." }, 400);
  }
  if (payload.markup !== undefined && (!Number.isFinite(payload.markup) || payload.markup < 0)) {
    return context.json({ error: "markup must be a non-negative number." }, 400);
  }

  const existing = await database
    .prepare(
      `
      SELECT id, base_price, markup
      FROM products
      WHERE id = ?1
      `
    )
    .bind(id)
    .first<Record<string, unknown>>();

  if (!existing) {
    return context.json({ error: "Product not found." }, 404);
  }

  // payload.basePrice / payload.markup come from the admin UI as rand.
  // products.base_price and .markup are integer cents.
  const nextBaseCents = payload.basePrice !== undefined
    ? zarToCents(payload.basePrice)
    : Number(existing.base_price);
  const nextMarkupCents = payload.markup !== undefined
    ? zarToCents(payload.markup)
    : Number(existing.markup);

  await database
    .prepare(
      `
      UPDATE products
      SET base_price = ?1,
          markup = ?2,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?3
      `
    )
    .bind(nextBaseCents, nextMarkupCents, id)
    .run();

  return context.json({
    ok: true,
    id,
    basePrice: centsToZar(nextBaseCents),
    markup: centsToZar(nextMarkupCents),
    basePriceCents: nextBaseCents,
    markupCents: nextMarkupCents,
  });
});
