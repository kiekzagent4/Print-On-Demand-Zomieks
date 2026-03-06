import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

export const billingRouter = new Hono<{ Variables: Variables }>();

billingRouter.get("/seller/subscription", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const subscription = await database
    .prepare(
      `
      SELECT plan_code, status, billing_cycle, amount_zar, listing_limit, current_period_end
      FROM seller_subscriptions
      WHERE seller_id = ?1
      `
    )
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (!subscription) {
    return context.json({
      planCode: "free",
      status: "active",
      billingCycle: "monthly",
      amountZar: 0,
      listingLimit: 9999,
      currentPeriodEnd: null
    });
  }

  return context.json({
    planCode: String(subscription.plan_code),
    status: String(subscription.status),
    billingCycle: String(subscription.billing_cycle),
    amountZar: Number(subscription.amount_zar),
    listingLimit: Number(subscription.listing_limit),
    currentPeriodEnd: subscription.current_period_end ? String(subscription.current_period_end) : null
  });
});

billingRouter.post("/seller/subscription/upgrade", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const payload = (await context.req.json()) as {
    planCode: "pro";
    billingCycle: "monthly" | "yearly";
  };

  if (payload.planCode !== "pro") {
    return context.json({ error: "Unsupported plan." }, 400);
  }

  const amount = payload.billingCycle === "yearly" ? 2000 : 200;
  const periodEnd = payload.billingCycle === "yearly" ? "+1 year" : "+1 month";

  await database
    .prepare(
      `
      INSERT OR REPLACE INTO seller_subscriptions (
        seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit, current_period_end, created_at, updated_at
      )
      VALUES (
        ?1,
        'pro',
        'active',
        ?2,
        ?3,
        100,
        datetime('now', ?4),
        COALESCE((SELECT created_at FROM seller_subscriptions WHERE seller_id = ?1), CURRENT_TIMESTAMP),
        CURRENT_TIMESTAMP
      )
      `
    )
    .bind(user.id, payload.billingCycle, amount, periodEnd)
    .run();

  return context.json({ ok: true, planCode: "pro", listingLimit: 100 });
});

billingRouter.get("/seller/analytics/summary", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);

  const orderMetrics = await database
    .prepare(
      `
      SELECT
        COUNT(*) AS total_orders,
        SUM(CASE WHEN status = 'paid' OR status = 'completed' THEN subtotal ELSE 0 END) AS gross_sales,
        SUM(CASE WHEN status = 'paid' OR status = 'completed' THEN seller_amount ELSE 0 END) AS seller_earnings
      FROM orders
      WHERE seller_id = ?1
      `
    )
    .bind(user.id)
    .first<Record<string, unknown>>();

  const productMetrics = await database
    .prepare(
      `
      SELECT COUNT(*) AS total_products
      FROM products
      WHERE seller_id = ?1
      `
    )
    .bind(user.id)
    .first<Record<string, unknown>>();

  const conversion = Number(orderMetrics?.total_orders || 0) > 0
    ? Number(orderMetrics?.total_orders || 0) / Math.max(Number(productMetrics?.total_products || 1), 1)
    : 0;

  return context.json({
    totalOrders: Number(orderMetrics?.total_orders || 0),
    grossSales: Number(orderMetrics?.gross_sales || 0),
    sellerEarnings: Number(orderMetrics?.seller_earnings || 0),
    totalProducts: Number(productMetrics?.total_products || 0),
    avgOrdersPerProduct: Number(conversion.toFixed(2))
  });
});
