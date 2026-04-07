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

  // Sandbox: return fake analytics filtered by period
  const sandbox = await getSandboxOverrides(db, user.id);
  const period = c.req.query("period") || "30d";
  const days = period === "7d" ? 7 : period === "90d" ? 90 : 30;
  if (sandbox) {
    const a = { ...sandbox.analytics } as Record<string, unknown>;
    // Filter revenueOverTime to match requested period
    if (Array.isArray(a.revenueOverTime)) {
      const cutoff = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
      const filtered = (a.revenueOverTime as Array<Record<string, unknown>>).filter((d) => String(d.date || "") >= cutoff);
      a.revenueOverTime = filtered;
      // Recalculate totals from filtered data
      a.totalOrders = filtered.reduce((s, d) => s + Number(d.orders || 0), 0);
      a.totalRevenue = Math.round(filtered.reduce((s, d) => s + Number(d.revenue || 0), 0));
      a.totalEarnings = Math.round(Number(a.totalRevenue) * 0.47);
      a.averageOrderValue = Number(a.totalOrders) > 0 ? Math.round(Number(a.totalRevenue) / Number(a.totalOrders) * 100) / 100 : 0;
    }
    return c.json(a);
  }
  const timeMod = `-${days} days`;

  // Run all 4 analytics queries in parallel to reduce latency
  const [kpis, statusCounts, revTime, topProds] = await Promise.all([
    // 1. KPI cards
    db.prepare(
      `SELECT
         (SELECT COALESCE(SUM(subtotal), 0) FROM orders WHERE seller_id = ?1 AND status IN ('paid','completed','shipped','delivered') AND created_at >= DATE('now', ?2)) AS totalRevenue,
         (SELECT COALESCE(SUM(seller_amount), 0) FROM orders WHERE seller_id = ?1 AND status IN ('paid','completed','shipped','delivered') AND created_at >= DATE('now', ?2)) AS totalEarnings,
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
  const totalEarnings = Number(kpis?.totalEarnings || 0);
  const totalOrders = Number(kpis?.totalOrders || 0);
  const totalProducts = Number(kpis?.totalProducts || 0);
  const totalViews = Number(kpis?.totalViews || 0);

  const averageOrderValue = totalOrders > 0 ? (totalRevenue / totalOrders) : 0;
  const conversionRate = totalViews > 0 ? (totalOrders / totalViews) * 100 : 0;

  // Design Hub / Marketplace stats
  let marketplace = { totalListings: 0, totalSales: 0, totalRevenue: 0, totalViews: 0 };
  try {
    const mStats = await db.prepare(
      `SELECT COUNT(*) as listings,
              COALESCE(SUM(sales_count), 0) as sales,
              COALESCE(SUM(total_revenue), 0) as revenue,
              COALESCE(SUM(view_count), 0) as views
       FROM design_marketplace WHERE seller_id = ?1`
    ).bind(user.id).first<Record<string, unknown>>();
    if (mStats) {
      marketplace = {
        totalListings: Number(mStats.listings || 0),
        totalSales: Number(mStats.sales || 0),
        totalRevenue: Number(mStats.revenue || 0) / 100, // stored in cents
        totalViews: Number(mStats.views || 0),
      };
    }
  } catch { /* design_marketplace table might not exist */ }

  return c.json({
    totalRevenue,
    totalEarnings,
    totalOrders,
    totalProducts,
    averageOrderValue,
    conversionRate,
    topProducts: topProds.results || [],
    revenueOverTime: revTime.results || [],
    ordersByStatus: statusCounts.results || [],
    marketplace,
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

  // Sandbox: generate fake daily data from overrides, filtered by days param
  const sandbox = await getSandboxOverrides(db, user.id);
  const days = Math.min(Math.max(parseInt(c.req.query("days") || "30", 10) || 30, 1), 365);
  if (sandbox) {
    const a = sandbox.analytics;
    const allRot = Array.isArray(a.revenueOverTime) ? a.revenueOverTime : [];
    // Filter to requested number of days
    const cutoff = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    const rot = (allRot as Array<Record<string, unknown>>).filter((d) => String(d.date || "") >= cutoff);

    const fakeViews = rot.map((d) => ({
      day: String(d.date || ""), views: Math.round(Number(d.orders || 0) * 35 + Math.random() * 20),
    }));
    const fakeOrders = rot.map((d) => ({
      day: String(d.date || ""), orders: Number(d.orders || 0), revenue: Number(d.revenue || 0), earnings: Math.round(Number(d.revenue || 0) * 0.47),
    }));
    const fakeCheckouts = [
      ...rot.map((d) => ({ day: String(d.date || ""), event_type: "add_to_cart", cnt: Math.round(Number(d.orders || 0) * 2.5) })),
      ...rot.map((d) => ({ day: String(d.date || ""), event_type: "checkout_start", cnt: Math.round(Number(d.orders || 0) * 1.3) })),
      ...rot.map((d) => ({ day: String(d.date || ""), event_type: "purchase", cnt: Number(d.orders || 0) })),
    ];
    return c.json({ views: fakeViews, orders: fakeOrders, checkouts: fakeCheckouts });
  }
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

  // Sandbox: return fake summary derived from sandbox overrides
  const sandbox = await getSandboxOverrides(db, user.id);
  if (sandbox) {
    const a = sandbox.analytics;
    return c.json({
      summary: {
        views_30d: Number(a.totalViews ?? Math.round(Number(a.totalOrders || 0) * 40)),
        orders_30d: Number(a.totalOrders || 0),
        revenue_30d: Number(a.totalRevenue || 0),
        earnings_30d: Number(a.totalEarnings || 0),
        total_orders: Number(a.totalOrders || 0),
        total_earnings: Number(a.totalEarnings || 0),
        product_count: Number(a.totalProducts || 0),
      },
    });
  }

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
         (SELECT COALESCE(SUM(shipping_amount), 0) FROM partner_orders WHERE status = 'completed') AS total_partner_shipping,
         (SELECT COUNT(*) FROM design_marketplace_purchases) AS marketplace_sales,
         (SELECT COALESCE(SUM(price_paid), 0) FROM design_marketplace_purchases) AS marketplace_revenue_cents,
         (SELECT COALESCE(SUM(platform_fee), 0) FROM design_marketplace_purchases) AS marketplace_fees_cents,
         (SELECT COUNT(*) FROM design_marketplace WHERE status = 'active') AS active_marketplace_listings`
    )
    .all();

  const raw = (kpis.results || [])[0] || {} as Record<string, unknown>;
  const summaryRes = c.json({
    summary: {
      ...raw,
      marketplace_revenue: Number(raw.marketplace_revenue_cents || 0) / 100,
      marketplace_fees: Number(raw.marketplace_fees_cents || 0) / 100,
    },
  });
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

  // Sandbox: return fake advanced data
  const sandbox = await getSandboxOverrides(db, user.id);
  if (sandbox) {
    const a = sandbox.analytics;
    const totalOrders = Number(a.totalOrders || 47);
    return c.json({
      hourlyOrders: Array.from({ length: 24 }, (_, h) => ({ hour: h, orders: h >= 8 && h <= 21 ? Math.round(totalOrders * 0.07 * (1 + Math.sin(h / 3))) : 0, revenue: 0 })),
      topPages: [{ path: "/", views: Math.round(totalOrders * 40) }, { path: "/products", views: Math.round(totalOrders * 15) }],
      referrers: [{ source: "Direct", views: Math.round(totalOrders * 20) }, { source: "Instagram", views: Math.round(totalOrders * 12) }, { source: "TikTok", views: Math.round(totalOrders * 8) }],
      customers: { unique: Math.round(totalOrders * 0.85), repeat: Math.round(totalOrders * 0.15), newCustomers: Math.round(totalOrders * 0.85), repeatRate: 15 },
      periodComparison: {
        current: { revenue: Number(a.totalRevenue || 0), orders: totalOrders, views: Math.round(totalOrders * 40) },
        previous: { revenue: Math.round(Number(a.totalRevenue || 0) * 0.7), orders: Math.round(totalOrders * 0.7), views: Math.round(totalOrders * 28) },
      },
    });
  }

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

/* ------------------------------------------------------------------ */
/*  ADMIN: Comprehensive Finances Data                                 */
/* ------------------------------------------------------------------ */
analyticsRouter.get("/admin/finances", async (c) => {
  const authError = requireRole(c, ["admin"]);
  if (authError) return authError;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "DB not configured" }, 503);

  const [overview, ozow, monthlySql, orderBreakdown, costs, marketplaceOverview, marketplaceMonthlySql, marginSummary, marginByProduct] = await Promise.all([
    // 1. Overview cards
    db.prepare(
      `SELECT
         COALESCE(SUM(subtotal + shipping_amount), 0) AS total_revenue,
         COALESCE(SUM(platform_fee), 0) AS platform_fee_revenue,
         COALESCE(SUM(seller_amount), 0) AS total_seller_payouts,
         COALESCE(SUM(platform_fee + shipping_markup), 0) AS net_platform_profit,
         (SELECT COALESCE(SUM(pending_amount), 0) FROM seller_balances) AS pending_payouts
       FROM orders WHERE status IN ('paid','completed','shipped','delivered')`
    ).first<Record<string, number>>(),

    // 2. Ozow transaction stats
    db.prepare(
      `SELECT
         COUNT(*) AS total_transactions,
         SUM(CASE WHEN status IN ('paid','completed','shipped','delivered') THEN 1 ELSE 0 END) AS successful,
         SUM(CASE WHEN status IN ('payment_failed','cancelled') THEN 1 ELSE 0 END) AS failed,
         COALESCE(AVG(CASE WHEN status IN ('paid','completed','shipped','delivered') THEN subtotal + shipping_amount END), 0) AS avg_value,
         COALESCE(SUM(CASE WHEN status IN ('paid','completed','shipped','delivered') THEN subtotal + shipping_amount END), 0) AS total_processed
       FROM orders WHERE status != 'pending_payment'`
    ).first<Record<string, number>>(),

    // 3. Monthly revenue (last 12 months)
    db.prepare(
      `SELECT
         strftime('%Y-%m', created_at) AS month,
         COALESCE(SUM(subtotal + shipping_amount), 0) AS revenue,
         COALESCE(SUM(platform_fee), 0) AS platform_fees,
         COALESCE(SUM(seller_amount), 0) AS seller_payouts,
         COUNT(*) AS order_count
       FROM orders
       WHERE status IN ('paid','completed','shipped','delivered')
         AND created_at >= DATE('now', '-12 months')
       GROUP BY month ORDER BY month`
    ).all(),

    // 4. Per-sale breakdown (last 50 orders)
    db.prepare(
      `SELECT
         o.order_ref, o.subtotal AS product_price,
         p.base_price AS base_cost, p.markup,
         o.platform_fee, o.seller_amount AS seller_earnings,
         o.shipping_amount, o.actual_shipping_cost, o.shipping_markup,
         o.created_at
       FROM orders o
       LEFT JOIN products p ON p.id = o.product_id
       WHERE o.status IN ('paid','completed','shipped','delivered')
       ORDER BY o.created_at DESC LIMIT 50`
    ).all(),

    // 5. Cost analysis
    db.prepare(
      `SELECT
         (SELECT COALESCE(SUM(partner_price), 0) FROM partner_orders WHERE status = 'completed') AS partner_printing_costs,
         (SELECT COALESCE(SUM(actual_shipping_cost), 0) FROM orders WHERE status IN ('paid','completed','shipped','delivered')) AS shipping_costs,
         (SELECT COALESCE(SUM(shipping_markup), 0) FROM orders WHERE status IN ('paid','completed','shipped','delivered')) AS shipping_profit,
         (SELECT COALESCE(SUM(amount_zar), 0) FROM ai_credit_purchases WHERE status = 'paid') AS ai_generation_costs`
    ).first<Record<string, number>>(),

    // 6. Marketplace (Design Hub) financial overview — wrapped in catch for fresh DBs
    db.prepare(
      `SELECT
         COUNT(*) AS total_sales,
         COALESCE(SUM(price_paid), 0) AS total_revenue_cents,
         COALESCE(SUM(platform_fee), 0) AS total_platform_fees_cents,
         COALESCE(SUM(seller_earned), 0) AS total_seller_payouts_cents
       FROM design_marketplace_purchases`
    ).first<Record<string, number>>().catch(() => null),

    // 7. Marketplace monthly revenue (last 12 months)
    db.prepare(
      `SELECT strftime('%Y-%m', created_at) AS month,
         COALESCE(SUM(price_paid), 0) AS revenue_cents,
         COALESCE(SUM(platform_fee), 0) AS platform_fees_cents,
         COALESCE(SUM(seller_earned), 0) AS seller_payouts_cents,
         COUNT(*) AS sales_count
       FROM design_marketplace_purchases
       WHERE created_at >= DATE('now', '-12 months')
       GROUP BY month ORDER BY month`
    ).all().catch(() => ({ results: [] })),

    // 8. Margin summary: total partner costs vs platform markup
    db.prepare(
      `SELECT
         COALESCE(SUM(po.partner_price), 0) AS total_partner_costs,
         COUNT(po.id) AS total_assigned_orders
       FROM partner_orders po
       WHERE po.status IN ('assigned','accepted','printing','completed')`
    ).first<Record<string, number>>().catch(() => null),

    // 9. Margin by product type (based on partner orders joined with orders)
    db.prepare(
      `SELECT
         COALESCE(pt.category, 'tshirt') AS product_type,
         COUNT(po.id) AS order_count,
         COALESCE(SUM(po.partner_price), 0) AS total_partner_cost,
         COALESCE(SUM(o.platform_fee), 0) AS total_platform_fee,
         COALESCE(SUM(o.subtotal + o.shipping_amount), 0) AS total_revenue
       FROM partner_orders po
       JOIN orders o ON o.id = po.order_id
       LEFT JOIN products p ON p.id = o.product_id
       LEFT JOIN product_templates pt ON pt.id = p.template_id
       WHERE po.status IN ('assigned','accepted','printing','completed')
       GROUP BY product_type
       ORDER BY total_revenue DESC`
    ).all().catch(() => ({ results: [] })),
  ]);

  const totalTransactions = Number(ozow?.total_transactions || 0);
  const successful = Number(ozow?.successful || 0);
  const totalProcessed = Number(ozow?.total_processed || 0);

  const finRes = c.json({
    overview: {
      totalRevenue: Number(overview?.total_revenue || 0),
      platformFeeRevenue: Number(overview?.platform_fee_revenue || 0),
      totalSellerPayouts: Number(overview?.total_seller_payouts || 0),
      netPlatformProfit: Number(overview?.net_platform_profit || 0),
      pendingPayouts: Number(overview?.pending_payouts || 0),
    },
    ozow: {
      totalTransactions,
      successRate: totalTransactions > 0 ? ((successful / totalTransactions) * 100) : 0,
      failed: Number(ozow?.failed || 0),
      avgTransactionValue: Number(ozow?.avg_value || 0),
      estimatedOzowFees: totalProcessed * 0.015,
    },
    monthly: monthlySql.results || [],
    orderBreakdown: (orderBreakdown.results || []).map((r: Record<string, unknown>) => ({
      ...r,
      ozow_fee_estimate: Number(r.product_price || 0) * 0.015,
      net_profit: Number(r.platform_fee || 0) + Number(r.shipping_markup || 0) - (Number(r.product_price || 0) * 0.015),
    })),
    costs: {
      partnerPrintingCosts: Number(costs?.partner_printing_costs || 0),
      shippingCosts: Number(costs?.shipping_costs || 0),
      shippingProfit: Number(costs?.shipping_profit || 0),
      aiGenerationCosts: Number(costs?.ai_generation_costs || 0),
    },
    marketplace: {
      totalSales: Number(marketplaceOverview?.total_sales || 0),
      totalRevenue: Number(marketplaceOverview?.total_revenue_cents || 0) / 100,
      totalPlatformFees: Number(marketplaceOverview?.total_platform_fees_cents || 0) / 100,
      totalSellerPayouts: Number(marketplaceOverview?.total_seller_payouts_cents || 0) / 100,
    },
    marketplaceMonthly: (marketplaceMonthlySql.results || []).map((r: Record<string, unknown>) => ({
      month: r.month,
      revenue: Number(r.revenue_cents || 0) / 100,
      platformFees: Number(r.platform_fees_cents || 0) / 100,
      sellerPayouts: Number(r.seller_payouts_cents || 0) / 100,
      salesCount: Number(r.sales_count || 0),
    })),
    margins: (() => {
      const totalPartnerCosts = Number(marginSummary?.total_partner_costs || 0);
      const totalAssignedOrders = Number(marginSummary?.total_assigned_orders || 0);
      // Platform markup = platform_fee from assigned orders
      const marginProducts = (marginByProduct.results || []).map((r: Record<string, unknown>) => {
        const totalRev = Number(r.total_revenue || 0);
        const totalPC = Number(r.total_partner_cost || 0);
        const totalPF = Number(r.total_platform_fee || 0);
        return {
          product_type: String(r.product_type || "unknown"),
          order_count: Number(r.order_count || 0),
          total_partner_cost: totalPC,
          total_platform_markup: totalPF,
          total_revenue: totalRev,
          avg_margin_pct: totalRev > 0 ? ((totalRev - totalPC) / totalRev) * 100 : 0,
        };
      });
      const totalMarkup = marginProducts.reduce((sum, p) => sum + p.total_platform_markup, 0);
      const totalRev = marginProducts.reduce((sum, p) => sum + p.total_revenue, 0);
      return {
        totalPartnerCosts,
        totalPlatformMarkup: totalMarkup,
        avgMarginPerOrder: totalRev > 0 && totalAssignedOrders > 0
          ? ((totalRev - totalPartnerCosts) / totalRev) * 100
          : 0,
        marginByProductType: marginProducts,
      };
    })(),
  });
  finRes.headers.set("Cache-Control", "private, max-age=30, stale-while-revalidate=300");
  return finRes;
});

/* ------------------------------------------------------------------ */
/*  ADMIN: KPI / Analytics Dashboard                                   */
/* ------------------------------------------------------------------ */
analyticsRouter.get("/admin/analytics/kpis", async (c) => {
  const authError = requireRole(c, ["admin"]);
  if (authError) return authError;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "DB not configured" }, 503);

  const [growth, ratios, revTrend, sellerTrend, statusDist, topSellers, topProducts] = await Promise.all([
    // 1. Growth metrics
    db.prepare(
      `SELECT
         (SELECT COUNT(*) FROM sellers) AS total_sellers,
         (SELECT COUNT(*) FROM sellers WHERE created_at >= DATE('now', '-30 days')) AS new_sellers_30d,
         (SELECT COUNT(*) FROM sellers WHERE created_at >= DATE('now', '-60 days') AND created_at < DATE('now', '-30 days')) AS new_sellers_prev_30d,
         (SELECT COUNT(DISTINCT buyer_email) FROM orders WHERE status NOT IN ('pending_payment','payment_failed')) AS total_buyers,
         (SELECT COUNT(*) FROM orders WHERE status NOT IN ('pending_payment','payment_failed')) AS total_orders,
         (SELECT COUNT(*) FROM orders WHERE status NOT IN ('pending_payment','payment_failed') AND created_at >= DATE('now', '-30 days')) AS orders_30d,
         (SELECT COUNT(*) FROM orders WHERE status NOT IN ('pending_payment','payment_failed') AND created_at >= DATE('now', '-60 days') AND created_at < DATE('now', '-30 days')) AS orders_prev_30d,
         (SELECT COALESCE(SUM(subtotal + shipping_amount), 0) FROM orders WHERE status IN ('paid','completed','shipped','delivered')) AS gmv`
    ).first<Record<string, number>>(),

    // 2. Key ratios
    db.prepare(
      `SELECT
         (SELECT COUNT(*) FROM page_views WHERE viewed_at >= DATE('now', '-30 days')) AS views_30d,
         (SELECT COUNT(*) FROM orders WHERE status NOT IN ('pending_payment','payment_failed') AND created_at >= DATE('now', '-30 days')) AS orders_30d,
         (SELECT COALESCE(AVG(subtotal), 0) FROM orders WHERE status IN ('paid','completed','shipped','delivered')) AS avg_order_value,
         (SELECT COUNT(DISTINCT seller_id) FROM products WHERE status = 'published') AS sellers_with_products,
         (SELECT COUNT(*) FROM sellers) AS total_sellers`
    ).first<Record<string, number>>(),

    // 3. Revenue trend (last 30 days)
    db.prepare(
      `SELECT DATE(created_at) AS day, COALESCE(SUM(subtotal + shipping_amount), 0) AS revenue, COUNT(*) AS orders
       FROM orders
       WHERE status IN ('paid','completed','shipped','delivered') AND created_at >= DATE('now', '-30 days')
       GROUP BY day ORDER BY day`
    ).all(),

    // 4. New sellers trend (last 30 days)
    db.prepare(
      `SELECT DATE(created_at) AS day, COUNT(*) AS signups
       FROM sellers
       WHERE created_at >= DATE('now', '-30 days')
       GROUP BY day ORDER BY day`
    ).all(),

    // 5. Orders by status
    db.prepare(
      `SELECT status, COUNT(*) AS count
       FROM orders
       WHERE status != 'pending_payment'
       GROUP BY status`
    ).all(),

    // 6. Top 5 sellers by revenue
    db.prepare(
      `SELECT s.id, COALESCE(s.name, s.store_slug, s.email) AS name, COALESCE(SUM(o.subtotal), 0) AS revenue, COUNT(*) AS orders
       FROM orders o
       JOIN sellers s ON s.id = o.seller_id
       WHERE o.status IN ('paid','completed','shipped','delivered')
       GROUP BY o.seller_id
       ORDER BY revenue DESC LIMIT 5`
    ).all(),

    // 7. Top 5 products by sales
    db.prepare(
      `SELECT p.name, COALESCE(SUM(o.quantity), 0) AS sales, COALESCE(SUM(o.subtotal), 0) AS revenue
       FROM orders o
       JOIN products p ON p.id = o.product_id
       WHERE o.status IN ('paid','completed','shipped','delivered')
       GROUP BY o.product_id
       ORDER BY sales DESC LIMIT 5`
    ).all(),
  ]);

  const totalSellers = Number(growth?.total_sellers || 0);
  const newSellers30d = Number(growth?.new_sellers_30d || 0);
  const newSellersPrev30d = Number(growth?.new_sellers_prev_30d || 0);
  const totalOrders = Number(growth?.total_orders || 0);
  const orders30d = Number(growth?.orders_30d || 0);
  const ordersPrev30d = Number(growth?.orders_prev_30d || 0);
  const views30d = Number(ratios?.views_30d || 0);
  const ratioOrders30d = Number(ratios?.orders_30d || 0);
  const sellersWithProducts = Number(ratios?.sellers_with_products || 0);
  const ratioTotalSellers = Number(ratios?.total_sellers || 0);

  const kpiRes = c.json({
    growth: {
      totalSellers,
      sellerGrowth: newSellersPrev30d > 0 ? (((newSellers30d - newSellersPrev30d) / newSellersPrev30d) * 100) : 0,
      totalBuyers: Number(growth?.total_buyers || 0),
      totalOrders,
      orderGrowth: ordersPrev30d > 0 ? (((orders30d - ordersPrev30d) / ordersPrev30d) * 100) : 0,
      gmv: Number(growth?.gmv || 0),
    },
    ratios: {
      conversionRate: views30d > 0 ? ((ratioOrders30d / views30d) * 100) : 0,
      avgOrderValue: Number(ratios?.avg_order_value || 0),
      ordersPerSeller: totalSellers > 0 ? (totalOrders / totalSellers) : 0,
      sellerActivationRate: ratioTotalSellers > 0 ? ((sellersWithProducts / ratioTotalSellers) * 100) : 0,
    },
    revenueTrend: revTrend.results || [],
    sellerTrend: sellerTrend.results || [],
    ordersByStatus: statusDist.results || [],
    topSellers: topSellers.results || [],
    topProducts: topProducts.results || [],
  });
  kpiRes.headers.set("Cache-Control", "private, max-age=30, stale-while-revalidate=300");
  return kpiRes;
});

/* ------------------------------------------------------------------ */
/*  SANDBOX: Inline edit — update a single analytics/finances field    */
/* ------------------------------------------------------------------ */
analyticsRouter.patch("/seller/sandbox-override", async (c) => {
  const authError = requireRole(c, ["seller"]);
  if (authError) return authError;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "DB not configured" }, 503);
  const user = getUserContext(c);

  // Only sandbox sellers can use this
  const seller = await db.prepare("SELECT is_sandbox FROM sellers WHERE id = ?1").bind(user.id).first<Record<string, unknown>>();
  if (!seller?.is_sandbox) return c.json({ error: "Not a sandbox account." }, 403);

  const body = await c.req.json<{ section: "analytics" | "finances"; key: string; value: unknown }>().catch(() => ({} as { section?: string; key?: string; value?: unknown }));
  if (!body.section || !body.key) return c.json({ error: "section and key are required." }, 400);

  const col = body.section === "finances" ? "finances_json" : "analytics_json";
  const row = await db.prepare(`SELECT ${col} FROM sandbox_overrides WHERE seller_id = ?1`).bind(user.id).first<Record<string, unknown>>();
  const existing = row?.[col] ? JSON.parse(String(row[col])) : {};
  existing[body.key] = body.value;

  await db.prepare(
    `INSERT INTO sandbox_overrides (seller_id, ${col}) VALUES (?1, ?2)
     ON CONFLICT(seller_id) DO UPDATE SET ${col} = ?2, updated_at = CURRENT_TIMESTAMP`
  ).bind(user.id, JSON.stringify(existing)).run();

  return c.json({ ok: true });
});
