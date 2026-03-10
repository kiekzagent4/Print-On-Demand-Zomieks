import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { addLedgerEntry } from "./ledger";
import { sendEmail, subscriptionRenewedEmail } from "./email";

type BillingEnv = {
  RESEND_API_KEY?: string;
};

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

export const billingRouter = new Hono<{ Bindings: BillingEnv; Variables: Variables }>();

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
      listingLimit: 5,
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

  const amount = payload.billingCycle === "yearly" ? 2990 : 299;
  const periodEnd = payload.billingCycle === "yearly" ? "+1 year" : "+1 month";

  // In production, payment would go through Ozow first before activating.
  // For now, simulate immediate activation after direct payment.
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
        200,
        datetime('now', ?4),
        COALESCE((SELECT created_at FROM seller_subscriptions WHERE seller_id = ?1), CURRENT_TIMESTAMP),
        CURRENT_TIMESTAMP
      )
      `
    )
    .bind(user.id, payload.billingCycle, amount, periodEnd)
    .run();

  // Restore products that were auto-drafted on previous downgrade
  const autoDrafted = await database
    .prepare(`SELECT COUNT(*) as count FROM products WHERE seller_id = ?1 AND auto_drafted_at IS NOT NULL`)
    .bind(user.id)
    .first<Record<string, unknown>>();
  const restoredCount = Number(autoDrafted?.count || 0);

  if (restoredCount > 0) {
    await database
      .prepare(`UPDATE products SET status = 'published', auto_drafted_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?1 AND auto_drafted_at IS NOT NULL`)
      .bind(user.id)
      .run();
  }

  // Re-enable custom domain & restore saved premium theme
  await database
    .prepare(
      `UPDATE sellers SET
        custom_domain_disabled = 0,
        template_id = COALESCE(saved_template_id, template_id),
        saved_template_id = NULL,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?1`
    )
    .bind(user.id)
    .run();

  // Record in ledger as a direct payment (seller → platform, not from balance)
  await addLedgerEntry(database, {
    sellerId: user.id,
    type: "subscription_payment",
    amount: -amount,
    referenceType: "subscription",
    referenceId: user.id,
    description: `Pro plan subscription (${payload.billingCycle}): R${amount} — paid via Ozow`,
  });

  return context.json({ ok: true, planCode: "pro", listingLimit: 200, restoredProducts: restoredCount });
});

billingRouter.post("/seller/subscription/renew", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const payload = (await context.req.json()) as {
    billingCycle: "monthly" | "yearly";
  };

  if (payload.billingCycle !== "monthly" && payload.billingCycle !== "yearly") {
    return context.json({ error: "Invalid billing cycle." }, 400);
  }

  // Check existing subscription
  const existing = await database
    .prepare("SELECT plan_code, status, billing_cycle FROM seller_subscriptions WHERE seller_id = ?1")
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (!existing || String(existing.plan_code) !== "pro") {
    return context.json({ error: "No Pro subscription to renew. Use upgrade instead." }, 400);
  }

  const amount = payload.billingCycle === "yearly" ? 2990 : 299;
  const periodEnd = payload.billingCycle === "yearly" ? "+1 year" : "+1 month";

  // Extend from NOW (not from old end date) since Ozow is manual payment
  await database
    .prepare(
      `UPDATE seller_subscriptions
       SET status = 'active',
           billing_cycle = ?1,
           amount_zar = ?2,
           listing_limit = 200,
           current_period_end = datetime('now', ?3),
           updated_at = CURRENT_TIMESTAMP
       WHERE seller_id = ?4`
    )
    .bind(payload.billingCycle, amount, periodEnd, user.id)
    .run();

  // Restore products that were auto-drafted on downgrade
  const autoDrafted = await database
    .prepare(`SELECT COUNT(*) as count FROM products WHERE seller_id = ?1 AND auto_drafted_at IS NOT NULL`)
    .bind(user.id)
    .first<Record<string, unknown>>();
  const restoredCount = Number(autoDrafted?.count || 0);

  if (restoredCount > 0) {
    await database
      .prepare(`UPDATE products SET status = 'published', auto_drafted_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?1 AND auto_drafted_at IS NOT NULL`)
      .bind(user.id)
      .run();
  }

  // Re-enable custom domain & restore saved premium theme
  await database
    .prepare(
      `UPDATE sellers SET
        custom_domain_disabled = 0,
        template_id = COALESCE(saved_template_id, template_id),
        saved_template_id = NULL,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?1`
    )
    .bind(user.id)
    .run();

  await addLedgerEntry(database, {
    sellerId: user.id,
    type: "subscription_payment",
    amount: -amount,
    referenceType: "subscription",
    referenceId: user.id,
    description: `Pro plan renewal (${payload.billingCycle}): R${amount} — paid via Ozow`,
  });

  // Send confirmation email
  const seller = await database
    .prepare("SELECT name, email FROM sellers WHERE id = ?1")
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (seller?.email) {
    const email = subscriptionRenewedEmail(String(seller.name || "there"), payload.billingCycle, amount, restoredCount);
    email.to = String(seller.email);
    await sendEmail(email, context.env.RESEND_API_KEY).catch(() => {});
  }

  return context.json({ ok: true, planCode: "pro", listingLimit: 200, billingCycle: payload.billingCycle, restoredProducts: restoredCount });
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

/* Enhanced analytics — Pro plan only */
billingRouter.get("/seller/analytics/enhanced", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);

  // Check subscription
  const sub = await database
    .prepare("SELECT plan_code FROM seller_subscriptions WHERE seller_id = ?1")
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (!sub || String(sub.plan_code) !== "pro") {
    return context.json({ error: "Pro plan required for enhanced analytics." }, 403);
  }

  // Top-selling products
  const topProducts = await database
    .prepare(
      `SELECT p.name, COUNT(o.id) AS order_count, SUM(o.quantity) AS total_quantity,
              SUM(o.subtotal) AS total_revenue
       FROM orders o
       JOIN products p ON p.id = o.product_id
       WHERE o.seller_id = ?1 AND (o.status = 'paid' OR o.status = 'completed')
       GROUP BY o.product_id
       ORDER BY total_quantity DESC
       LIMIT 5`
    )
    .bind(user.id)
    .all();

  // Revenue over last 30 days (daily)
  const revenueByDay = await database
    .prepare(
      `SELECT DATE(created_at) AS day, SUM(seller_amount) AS revenue, COUNT(*) AS orders
       FROM orders
       WHERE seller_id = ?1 AND (status = 'paid' OR status = 'completed')
         AND created_at >= datetime('now', '-30 days')
       GROUP BY DATE(created_at)
       ORDER BY day ASC`
    )
    .bind(user.id)
    .all();

  // Order status breakdown
  const statusBreakdown = await database
    .prepare(
      `SELECT status, COUNT(*) AS count
       FROM orders
       WHERE seller_id = ?1
       GROUP BY status`
    )
    .bind(user.id)
    .all();

  return context.json({
    topProducts: (topProducts.results || []).map((r) => {
      const row = r as Record<string, unknown>;
      return {
        name: String(row.name),
        orderCount: Number(row.order_count || 0),
        totalQuantity: Number(row.total_quantity || 0),
        totalRevenue: Number(row.total_revenue || 0),
      };
    }),
    revenueByDay: (revenueByDay.results || []).map((r) => {
      const row = r as Record<string, unknown>;
      return {
        day: String(row.day),
        revenue: Number(row.revenue || 0),
        orders: Number(row.orders || 0),
      };
    }),
    statusBreakdown: (statusBreakdown.results || []).map((r) => {
      const row = r as Record<string, unknown>;
      return {
        status: String(row.status),
        count: Number(row.count || 0),
      };
    }),
  });
});
