import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { checkRateLimit } from "./security";
import { kvCacheGet } from "./kv-cache";

type Env = {
  DB?: D1Database;
  CONFIG_CACHE?: KVNamespace;
};

export const analyticsRouter = new Hono<{ Bindings: Env }>();

/** Check if seller is sandbox and return overrides if so */
async function getSandboxOverrides(db: D1Database, sellerId: string): Promise<{ analytics: Record<string, unknown>; finances: Record<string, unknown> } | null> {
  const seller = await db.prepare("SELECT is_sandbox FROM sellers WHERE id = ?1").bind(sellerId).first<Record<string, unknown>>();
  if (!seller?.is_sandbox) return null;
  const row = await db.prepare("SELECT analytics_json, finances_json FROM sandbox_overrides WHERE seller_id = ?1").bind(sellerId).first<Record<string, unknown>>();
  if (!row) return null;
  try {
    return {
      analytics: row.analytics_json ? JSON.parse(String(row.analytics_json)) : {},
      finances: row.finances_json ? JSON.parse(String(row.finances_json)) : {},
    };
  } catch { return null; }
}

/* ------------------------------------------------------------------ */
/*  SELLER: Dashboard Analytics Data                                  */
/* ------------------------------------------------------------------ */
analyticsRouter.get("/seller/analytics", async (c) => {
  const authError = requireRole(c, ["seller"]);
  if (authError) return authError;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "DB not configured" }, 503);
  const user = getUserContext(c);

  // Sandbox: return fake analytics
  const sandbox = await getSandboxOverrides(db, user.id);
  if (sandbox) {
    return c.json(sandbox.analytics);
  }

  const period = c.req.query("period") || "30d";
  const days = period === "7d" ? 7 : period === "90d" ? 90 : 30;
  const timeMod = `-${days} days`;

  // Run all 4 analytics queries in parallel to reduce latency
  const [kpis, statusCounts, revTime, topProds] = await Promise.all([
    // 1. KPI cards
    db.prepare(
      `SELECT
         (SELECT COALESCE(SUM(subtotal), 0) FROM orders WHERE seller_id = ?1 AND status IN ('paid','completed','shipped','delivered') AND created_at >= DATE('now', ?2)) AS totalRevenue,
         (SELECT COUNT(*) FROM orders WHERE seller_id = ?1 AND status NOT IN ('pending_payment','payment_failed') AND created_at >= DATE('now', ?2)) AS totalOrders,
         (SELECT COUNT(*) FROM products WHERE seller_id = ?1) AS totalProducts,
         (SELECT COUNT(*) FROM page_views WHERE seller_id = ?1 AND viewed_at >= DATE('now', ?2)) AS totalViews
      `
    ).bind(user.id, timeMod).first<Record<string, number>>(),
    // 2. Orders by Status
    db.prepare(
      `SELECT status, COUNT(*) as count
       FROM orders
       WHERE seller_id = ?1 AND created_at >= DATE('now', ?2)
       GROUP BY status`
    ).bind(user.id, timeMod).all(),
    // 3. Revenue Over Time
    db.prepare(
      `SELECT DATE(created_at) AS date, COALESCE(SUM(subtotal), 0) AS revenue, COUNT(*) AS orders
       FROM orders
       WHERE seller_id = ?1 AND status IN ('paid','completed','shipped','delivered') AND created_at >= DATE('now', ?2)
       GROUP BY date ORDER BY date`
    ).bind(user.id, timeMod).all(),
    // 4. Top Products
    db.prepare(
      `SELECT p.name, SUM(o.quantity) AS sales, SUM(o.subtotal) AS revenue
       FROM orders o
       JOIN products p ON p.id = o.product_id
       WHERE o.seller_id = ?1 AND o.status IN ('paid','completed','shipped','delivered') AND o.created_at >= DATE('now', ?2)
       GROUP BY o.product_id
       ORDER BY sales DESC
       LIMIT 5`
    ).bind(user.id, timeMod).all(),
  ]);

  const totalRevenue = Number(kpis?.totalRevenue || 0);
  const totalOrders = Number(kpis?.totalOrders || 0);
  const totalProducts = Number(kpis?.totalProducts || 0);
  const totalViews = Number(kpis?.totalViews || 0);

  const averageOrderValue = totalOrders > 0 ? (totalRevenue / totalOrders) : 0;
  const conversionRate = totalViews > 0 ? (totalOrders / totalViews) * 100 : 0;

  return c.json({
    totalRevenue,
    totalOrders,
    totalProducts,
    averageOrderValue,
    conversionRate,
    topProducts: topProds.results || [],
    revenueOverTime: revTime.results || [],
    ordersByStatus: statusCounts.results || [],
  });
});

/* ------------------------------------------------------------------ */
/*  SELLER: Daily stats for last N days (page views, orders, revenue) */
/* ------------------------------------------------------------------ */
analyticsRouter.get("/seller/analytics/daily", async (c) => {
  const authError = requireRole(c, ["seller"]);
  if (authError) return authError;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "DB not configured" }, 503);
  const user = getUserContext(c);
  const days = Math.min(Math.max(parseInt(c.req.query("days") || "30", 10) || 30, 1), 365);
  const timeMod = `-${days} days`;

  // Run all 3 daily queries in parallel
  const [views, orders, checkouts] = await Promise.all([
    db.prepare(
      `SELECT DATE(viewed_at) AS day, COUNT(*) AS views
       FROM page_views
       WHERE seller_id = ?1 AND viewed_at >= DATE('now', ?2)
       GROUP BY day ORDER BY day`
    ).bind(user.id, timeMod).all(),
    db.prepare(
      `SELECT DATE(created_at) AS day,
              COUNT(*) AS orders,
              SUM(subtotal) AS revenue,
              SUM(seller_amount) AS earnings
       FROM orders
       WHERE seller_id = ?1 AND status NOT IN ('pending_payment','payment_failed') AND created_at >= DATE('now', ?2)
       GROUP BY day ORDER BY day`
    ).bind(user.id, timeMod).all(),
    db.prepare(
      `SELECT DATE(created_at) AS day,
              event_type,
              COUNT(*) AS cnt
       FROM checkout_events
       WHERE seller_id = ?1 AND created_at >= DATE('now', ?2)
       GROUP BY day, event_type ORDER BY day`
    ).bind(user.id, timeMod).all(),
  ]);

  return c.json({
    views: views.results || [],
    orders: orders.results || [],
    checkouts: checkouts.results || [],
  });
});

/* ------------------------------------------------------------------ */
/*  SELLER: Summary KPIs                                              */
/* ------------------------------------------------------------------ */
analyticsRouter.get("/seller/analytics/summary", async (c) => {
  const authError = requireRole(c, ["seller"]);
  if (authError) return authError;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "DB not configured" }, 503);
  const user = getUserContext(c);

  const kpis = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM page_views WHERE seller_id = ?1 AND viewed_at >= DATE('now', '-30 days')) AS views_30d,
         (SELECT COUNT(*) FROM orders WHERE seller_id = ?1 AND status NOT IN ('pending_payment','payment_failed') AND created_at >= DATE('now', '-30 days')) AS orders_30d,
         (SELECT COALESCE(SUM(subtotal), 0) FROM orders WHERE seller_id = ?1 AND status IN ('paid','completed') AND created_at >= DATE('now', '-30 days')) AS revenue_30d,
         (SELECT COALESCE(SUM(seller_amount), 0) FROM orders WHERE seller_id = ?1 AND status IN ('paid','completed') AND created_at >= DATE('now', '-30 days')) AS earnings_30d,
         (SELECT COUNT(*) FROM orders WHERE seller_id = ?1 AND status NOT IN ('pending_payment','payment_failed')) AS total_orders,
         (SELECT COALESCE(SUM(seller_amount), 0) FROM orders WHERE seller_id = ?1 AND status IN ('paid','completed')) AS total_earnings,
         (SELECT COUNT(*) FROM products WHERE seller_id = ?1) AS product_count`
    )
    .bind(user.id)
    .all();

  return c.json({ summary: (kpis.results || [])[0] || {} });
});

/* ------------------------------------------------------------------ */
/*  PUBLIC: Record a page view (called by public storefront)          */
/* ------------------------------------------------------------------ */
analyticsRouter.post("/analytics/pageview", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "DB not configured" }, 503);

  // Rate limit: 60 pageview records per IP per minute
  const ip = c.req.header("cf-connecting-ip") || "unknown";
  if (!(await checkRateLimit(`pageview:${ip}`, 60))) {
    return c.json({ error: "Too many requests." }, 429);
  }

  const body = await c.req.json<{ sellerId: string; path?: string }>();
  if (!body.sellerId) return c.json({ error: "sellerId required" }, 400);

  await db
    .prepare(
      `INSERT INTO page_views (id, seller_id, path, viewed_at)
       VALUES (lower(hex(randomblob(16))), ?1, ?2, datetime('now'))`
    )
    .bind(body.sellerId, body.path || "/")
    .run();

  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  PUBLIC: Record a checkout event                                   */
/* ------------------------------------------------------------------ */
analyticsRouter.post("/analytics/checkout-event", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "DB not configured" }, 503);

  // Rate limit: 30 checkout events per IP per minute
  const ip = c.req.header("cf-connecting-ip") || "unknown";
  if (!(await checkRateLimit(`checkout-event:${ip}`, 30))) {
    return c.json({ error: "Too many requests." }, 429);
  }

  const body = await c.req.json<{
    sellerId: string;
    orderId?: string;
    eventType: string;
  }>();
  if (!body.sellerId || !body.eventType) {
    return c.json({ error: "sellerId and eventType required" }, 400);
  }

  await db
    .prepare(
      `INSERT INTO checkout_events (id, seller_id, order_id, event_type, created_at)
       VALUES (lower(hex(randomblob(16))), ?1, ?2, ?3, datetime('now'))`
    )
    .bind(body.sellerId, body.orderId || null, body.eventType)
    .run();

  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  ADMIN: Platform-wide KPIs                                         */
/* ------------------------------------------------------------------ */
analyticsRouter.get("/admin/analytics/summary", async (c) => {
  const authError = requireRole(c, ["admin"]);
  if (authError) return authError;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "DB not configured" }, 503);

  const kpis = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM sellers) AS total_sellers,
         (SELECT COUNT(*) FROM orders WHERE status NOT IN ('pending_payment','payment_failed')) AS total_orders,
         (SELECT COALESCE(SUM(subtotal), 0) FROM orders WHERE status IN ('paid','completed')) AS total_revenue,
         (SELECT COALESCE(SUM(platform_fee), 0) FROM orders WHERE status IN ('paid','completed')) AS total_platform_fees,
         (SELECT COUNT(*) FROM orders WHERE status NOT IN ('pending_payment','payment_failed') AND created_at >= DATE('now', '-30 days')) AS orders_30d,
         (SELECT COALESCE(SUM(subtotal), 0) FROM orders WHERE status IN ('paid','completed') AND created_at >= DATE('now', '-30 days')) AS revenue_30d,
         (SELECT COUNT(*) FROM page_views WHERE viewed_at >= DATE('now', '-30 days')) AS views_30d,
         (SELECT COUNT(*) FROM sellers WHERE created_at >= DATE('now', '-30 days')) AS new_sellers_30d,
         (SELECT COALESCE(SUM(shipping_amount), 0) FROM orders WHERE status IN ('paid','completed')) AS total_shipping_revenue,
         (SELECT COALESCE(SUM(actual_shipping_cost), 0) FROM orders WHERE status IN ('paid','completed')) AS total_actual_shipping,
         (SELECT COALESCE(SUM(shipping_markup), 0) FROM orders WHERE status IN ('paid','completed')) AS total_shipping_profit,
         (SELECT COALESCE(SUM(partner_price), 0) FROM partner_orders WHERE status = 'completed') AS total_partner_costs,
         (SELECT COALESCE(SUM(shipping_amount), 0) FROM partner_orders WHERE status = 'completed') AS total_partner_shipping`
    )
    .all();

  const summaryRes = c.json({ summary: (kpis.results || [])[0] || {} });
  // Short-lived cache for admin analytics (30s fresh, 5min stale-while-revalidate)
  summaryRes.headers.set("Cache-Control", "private, max-age=30, stale-while-revalidate=300");
  return summaryRes;
});

/* ------------------------------------------------------------------ */
/*  ADMIN: Daily platform stats for last N days                       */
/* ------------------------------------------------------------------ */
analyticsRouter.get("/admin/analytics/daily", async (c) => {
  const authError = requireRole(c, ["admin"]);
  if (authError) return authError;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "DB not configured" }, 503);
  const days = Math.min(Math.max(parseInt(c.req.query("days") || "30", 10) || 30, 1), 365);
  const timeMod = `-${days} days`;

  const [views, orders, signups] = await Promise.all([
    db.prepare(
      `SELECT DATE(viewed_at) AS day, COUNT(*) AS views
       FROM page_views
       WHERE viewed_at >= DATE('now', ?1)
       GROUP BY day ORDER BY day`
    ).bind(timeMod).all(),
    db.prepare(
      `SELECT DATE(created_at) AS day,
              COUNT(*) AS orders,
              SUM(subtotal) AS revenue,
              SUM(platform_fee) AS platform_fees
       FROM orders
       WHERE status NOT IN ('pending_payment','payment_failed') AND created_at >= DATE('now', ?1)
       GROUP BY day ORDER BY day`
    ).bind(timeMod).all(),
    db.prepare(
      `SELECT DATE(created_at) AS day, COUNT(*) AS signups
       FROM sellers
       WHERE created_at >= DATE('now', ?1)
       GROUP BY day ORDER BY day`
    ).bind(timeMod).all(),
  ]);

  const dailyRes = c.json({
    views: views.results || [],
    orders: orders.results || [],
    signups: signups.results || [],
  });
  dailyRes.headers.set("Cache-Control", "private, max-age=30, stale-while-revalidate=300");
  return dailyRes;
});

/* ------------------------------------------------------------------ */
/*  SELLER: Advanced analytics (peak hours, traffic, repeat customers)*/
/* ------------------------------------------------------------------ */
analyticsRouter.get("/seller/analytics/advanced", async (c) => {
  const authError = requireRole(c, ["seller"]);
  if (authError) return authError;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "DB not configured" }, 503);
  const user = getUserContext(c);

  const period = c.req.query("period") || "30d";
  const days = period === "7d" ? 7 : period === "90d" ? 90 : 30;
  const timeMod = `-${days} days`;
  const prevTimeMod = `-${days * 2} days`;

  const [hourly, topPages, referrers, customerStats, prevKpis, currKpis] = await Promise.all([
    // 1. Orders by hour of day
    db.prepare(
      `SELECT CAST(strftime('%H', created_at) AS INTEGER) AS hour, COUNT(*) AS orders, COALESCE(SUM(subtotal), 0) AS revenue
       FROM orders
       WHERE seller_id = ?1 AND status NOT IN ('pending_payment','payment_failed') AND created_at >= DATE('now', ?2)
       GROUP BY hour ORDER BY hour`
    ).bind(user.id, timeMod).all(),
    // 2. Top pages by views
    db.prepare(
      `SELECT path, COUNT(*) AS views
       FROM page_views
       WHERE seller_id = ?1 AND viewed_at >= DATE('now', ?2)
       GROUP BY path ORDER BY views DESC LIMIT 10`
    ).bind(user.id, timeMod).all(),
    // 3. Traffic referrers
    db.prepare(
      `SELECT COALESCE(referrer, 'Direct') AS source, COUNT(*) AS views
       FROM page_views
       WHERE seller_id = ?1 AND viewed_at >= DATE('now', ?2)
       GROUP BY source ORDER BY views DESC LIMIT 8`
    ).bind(user.id, timeMod).all(),
    // 4. Repeat vs new customers
    db.prepare(
      `SELECT
         COUNT(DISTINCT buyer_email) AS unique_customers,
         COUNT(*) AS total_orders,
         (SELECT COUNT(*) FROM (
           SELECT buyer_email FROM orders WHERE seller_id = ?1 AND status NOT IN ('pending_payment','payment_failed') AND created_at >= DATE('now', ?2)
           GROUP BY buyer_email HAVING COUNT(*) > 1
         )) AS repeat_customers
       FROM orders
       WHERE seller_id = ?1 AND status NOT IN ('pending_payment','payment_failed') AND created_at >= DATE('now', ?2)`
    ).bind(user.id, timeMod).first<Record<string, number>>(),
    // 5. Previous period KPIs (for comparison)
    db.prepare(
      `SELECT
         COALESCE(SUM(subtotal), 0) AS revenue,
         COUNT(*) AS orders,
         (SELECT COUNT(*) FROM page_views WHERE seller_id = ?1 AND viewed_at >= DATE('now', ?3) AND viewed_at < DATE('now', ?2)) AS views
       FROM orders
       WHERE seller_id = ?1 AND status IN ('paid','completed','shipped','delivered')
         AND created_at >= DATE('now', ?3) AND created_at < DATE('now', ?2)`
    ).bind(user.id, timeMod, prevTimeMod).first<Record<string, number>>(),
    // 6. Current period KPIs (for comparison)
    db.prepare(
      `SELECT
         COALESCE(SUM(subtotal), 0) AS revenue,
         COUNT(*) AS orders,
         (SELECT COUNT(*) FROM page_views WHERE seller_id = ?1 AND viewed_at >= DATE('now', ?2)) AS views
       FROM orders
       WHERE seller_id = ?1 AND status IN ('paid','completed','shipped','delivered')
         AND created_at >= DATE('now', ?2)`
    ).bind(user.id, timeMod).first<Record<string, number>>(),
  ]);

  // Fill all 24 hours with zeros
  const hourlyData = Array.from({ length: 24 }, (_, h) => ({ hour: h, orders: 0, revenue: 0 }));
  for (const row of (hourly.results || []) as Array<{ hour: number; orders: number; revenue: number }>) {
    hourlyData[row.hour] = { hour: row.hour, orders: row.orders, revenue: row.revenue };
  }

  const unique = Number(customerStats?.unique_customers || 0);
  const repeat = Number(customerStats?.repeat_customers || 0);

  return c.json({
    hourlyOrders: hourlyData,
    topPages: (topPages.results || []) as Array<{ path: string; views: number }>,
    referrers: (referrers.results || []) as Array<{ source: string; views: number }>,
    customers: {
      unique,
      repeat,
      newCustomers: unique - repeat,
      repeatRate: unique > 0 ? ((repeat / unique) * 100) : 0,
    },
    periodComparison: {
      current: {
        revenue: Number(currKpis?.revenue || 0),
        orders: Number(currKpis?.orders || 0),
        views: Number(currKpis?.views || 0),
      },
      previous: {
        revenue: Number(prevKpis?.revenue || 0),
        orders: Number(prevKpis?.orders || 0),
        views: Number(prevKpis?.views || 0),
      },
    },
  });
});

/* ------------------------------------------------------------------ */
/*  PUBLIC: Platform stats for homepage (no auth required)             */
/* ------------------------------------------------------------------ */
analyticsRouter.get("/public/stats", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ creators: 0, productsSold: 0, profitEarned: 0 });

  const kv = c.env.CONFIG_CACHE as KVNamespace | undefined;
  const stats = await kvCacheGet(kv, "public-stats", 300, async () => {
    const row = await db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM sellers) AS creators,
           (SELECT COALESCE(SUM(quantity), 0) FROM orders WHERE status IN ('paid','completed','shipped','delivered')) AS products_sold,
           (SELECT COALESCE(SUM(seller_amount), 0) FROM orders WHERE status IN ('paid','completed','shipped','delivered')) AS profit_earned`
      )
      .first<{ creators: number; products_sold: number; profit_earned: number }>();

    return {
      creators: Number(row?.creators || 0),
      productsSold: Number(row?.products_sold || 0),
      profitEarned: Number(row?.profit_earned || 0),
    };
  });

  const res = c.json(stats);
  res.headers.set("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
  return res;
});
