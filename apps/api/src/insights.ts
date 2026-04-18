import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { centsToZar } from "./money";

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

export const insightsRouter = new Hono<{ Variables: Variables }>();

insightsRouter.get("/seller/products/insights", async (context) => {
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
      SELECT
        p.id,
        p.name,
        p.base_price,
        p.markup,
        COUNT(DISTINCT o.id) AS order_count,
        SUM(CASE WHEN o.status IN ('paid', 'completed') THEN o.subtotal ELSE 0 END) AS gross_sales,
        SUM(CASE WHEN o.status IN ('paid', 'completed') THEN o.seller_amount ELSE 0 END) AS seller_earnings,
        COUNT(DISTINCT r.id) AS review_count,
        AVG(r.rating) AS avg_rating
      FROM products p
      LEFT JOIN orders o ON o.product_id = p.id
      LEFT JOIN product_reviews r ON r.product_id = p.id
      WHERE p.seller_id = ?1
      GROUP BY p.id, p.name, p.base_price, p.markup
      ORDER BY p.updated_at DESC
      LIMIT 200
      `
    )
    .bind(user.id)
    .all();

  // Every money column is integer cents — convert for frontend consumption.
  const products = (result.results || []).map((r: Record<string, unknown>) => ({
    ...r,
    base_price: centsToZar(Number(r.base_price || 0)),
    markup: centsToZar(Number(r.markup || 0)),
    gross_sales: centsToZar(Number(r.gross_sales || 0)),
    seller_earnings: centsToZar(Number(r.seller_earnings || 0)),
    base_price_cents: Number(r.base_price || 0),
    markup_cents: Number(r.markup || 0),
    gross_sales_cents: Number(r.gross_sales || 0),
    seller_earnings_cents: Number(r.seller_earnings || 0),
  }));
  return context.json({ products });
});
