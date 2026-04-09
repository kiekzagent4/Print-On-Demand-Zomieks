import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";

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

  return context.json({ products: result.results || [] });
});
