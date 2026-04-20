/**
 * Campaign tracking & growth tools API for Pro sellers.
 *
 * Endpoints:
 *   GET    /seller/campaigns          — list campaigns
 *   POST   /seller/campaigns          — create campaign
 *   PUT    /seller/campaigns/:id      — update campaign
 *   DELETE /seller/campaigns/:id      — delete campaign
 *   GET    /seller/campaigns/:id/stats — campaign performance
 *   GET    /seller/growth-tools       — ROI data, AI tips, goals
 *   POST   /seller/goals              — set monthly goal
 */

import { Hono } from "hono";
import { getUserContext, type UserContext } from "./auth";
import { requireDatabase } from "./db";

type Env = {
  PLATFORM_FEE_PERCENT: string;
  DEFAULT_CURRENCY: string;
  DB?: D1Database;
};
type Variables = { user: UserContext };

export const campaignsRouter = new Hono<{ Bindings: Env; Variables: Variables }>();

function requireRole(c: { get(key: "user"): UserContext }, roles: string[]) {
  const user = c.get("user");
  if (!roles.includes(user.role)) {
    return { error: "Forbidden", status: 403 };
  }
  return null;
}

// ── List campaigns ──────────────────────────────────────────────────────
campaignsRouter.get("/seller/campaigns", async (c) => {
  const user = getUserContext(c);
  if (!["seller", "admin"].includes(user.role)) return c.json({ error: "Forbidden" }, 403);
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const rows = await db
    .prepare("SELECT * FROM seller_campaigns WHERE seller_id = ?1 ORDER BY created_at DESC LIMIT 50")
    .bind(user.id)
    .all();

  return c.json({ campaigns: rows.results || [] });
});

// ── Create campaign ─────────────────────────────────────────────────────
campaignsRouter.post("/seller/campaigns", async (c) => {
  const user = getUserContext(c);
  if (!["seller", "admin"].includes(user.role)) return c.json({ error: "Forbidden" }, 403);
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const body = await c.req.json() as {
    name?: string;
    budget?: number;
    budgetZar?: number;
    platform?: string;
    startDate?: string;
    endDate?: string;
    notes?: string;
  };

  if (!body.name) {
    return c.json({ error: "Campaign name is required." }, 400);
  }
  if (body.name.length > 120) {
    return c.json({ error: "Campaign name is too long (max 120 characters)." }, 400);
  }
  if (body.notes && body.notes.length > 1000) {
    return c.json({ error: "Notes are too long (max 1000 characters)." }, 400);
  }
  if (body.platform && body.platform.length > 40) {
    return c.json({ error: "Platform label is too long." }, 400);
  }

  const budgetVal = body.budget || body.budgetZar || 0;
  const startDate = body.startDate || new Date().toISOString().slice(0, 10);

  // Ensure table exists
  try {
    await db.prepare(
      `CREATE TABLE IF NOT EXISTS seller_campaigns (
        id TEXT PRIMARY KEY, seller_id TEXT NOT NULL, name TEXT NOT NULL,
        budget_zar REAL DEFAULT 0, platform TEXT DEFAULT 'other',
        start_date TEXT, end_date TEXT, notes TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`
    ).run();
  } catch { /* table likely exists */ }

  const id = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO seller_campaigns (id, seller_id, name, budget_zar, platform, start_date, end_date, notes)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`,
    )
    .bind(id, user.id, body.name, budgetVal, body.platform || "other", startDate, body.endDate || null, body.notes || null)
    .run();

  return c.json({ ok: true, id, name: body.name, platform: body.platform || "other", budgetZar: budgetVal, startDate, endDate: body.endDate || null, notes: body.notes || null }, 201);
});

// ── Update campaign ─────────────────────────────────────────────────────
campaignsRouter.put("/seller/campaigns/:id", async (c) => {
  const user = getUserContext(c);
  if (!["seller", "admin"].includes(user.role)) return c.json({ error: "Forbidden" }, 403);
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const id = c.req.param("id");
  const body = await c.req.json() as {
    name?: string;
    budgetZar?: number;
    platform?: string;
    startDate?: string;
    endDate?: string;
    status?: string;
    notes?: string;
  };
  if (body.name !== undefined && body.name.length > 120) {
    return c.json({ error: "Campaign name is too long (max 120 characters)." }, 400);
  }
  if (body.notes !== undefined && body.notes.length > 1000) {
    return c.json({ error: "Notes are too long (max 1000 characters)." }, 400);
  }
  if (body.platform !== undefined && body.platform.length > 40) {
    return c.json({ error: "Platform label is too long." }, 400);
  }

  const existing = await db
    .prepare("SELECT id FROM seller_campaigns WHERE id = ?1 AND seller_id = ?2")
    .bind(id, user.id)
    .first();
  if (!existing) return c.json({ error: "Campaign not found" }, 404);

  const sets: string[] = [];
  const vals: unknown[] = [];
  let idx = 1;

  if (body.name !== undefined) { sets.push(`name = ?${idx}`); vals.push(body.name); idx++; }
  if (body.budgetZar !== undefined) { sets.push(`budget_zar = ?${idx}`); vals.push(body.budgetZar); idx++; }
  if (body.platform !== undefined) { sets.push(`platform = ?${idx}`); vals.push(body.platform); idx++; }
  if (body.startDate !== undefined) { sets.push(`start_date = ?${idx}`); vals.push(body.startDate); idx++; }
  if (body.endDate !== undefined) { sets.push(`end_date = ?${idx}`); vals.push(body.endDate); idx++; }
  if (body.status !== undefined) { sets.push(`status = ?${idx}`); vals.push(body.status); idx++; }
  if (body.notes !== undefined) { sets.push(`notes = ?${idx}`); vals.push(body.notes); idx++; }

  if (sets.length === 0) return c.json({ error: "No fields to update" }, 400);

  sets.push(`updated_at = datetime('now')`);
  vals.push(id, user.id);

  await db
    .prepare(`UPDATE seller_campaigns SET ${sets.join(", ")} WHERE id = ?${idx} AND seller_id = ?${idx + 1}`)
    .bind(...vals)
    .run();

  return c.json({ ok: true });
});

// ── Delete campaign ─────────────────────────────────────────────────────
campaignsRouter.delete("/seller/campaigns/:id", async (c) => {
  const user = getUserContext(c);
  if (!["seller", "admin"].includes(user.role)) return c.json({ error: "Forbidden" }, 403);
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const id = c.req.param("id");
  await db
    .prepare("DELETE FROM seller_campaigns WHERE id = ?1 AND seller_id = ?2")
    .bind(id, user.id)
    .run();

  return c.json({ ok: true });
});

// ── Campaign stats ──────────────────────────────────────────────────────
campaignsRouter.get("/seller/campaigns/:id/stats", async (c) => {
  const user = getUserContext(c);
  if (!["seller", "admin"].includes(user.role)) return c.json({ error: "Forbidden" }, 403);
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const id = c.req.param("id");
  const campaign = await db
    .prepare("SELECT * FROM seller_campaigns WHERE id = ?1 AND seller_id = ?2")
    .bind(id, user.id)
    .first<Record<string, unknown>>();

  if (!campaign) return c.json({ error: "Campaign not found" }, 404);

  const startDate = String(campaign.start_date);
  const endDate = campaign.end_date ? String(campaign.end_date) : new Date().toISOString().slice(0, 10);
  const budget = Number(campaign.budget_zar || 0);

  // Get analytics for campaign period
  const periodStats = await db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN event = 'page_view' THEN 1 ELSE 0 END), 0) as views,
        COALESCE(SUM(CASE WHEN event = 'purchase' THEN 1 ELSE 0 END), 0) as orders,
        COALESCE(SUM(CASE WHEN event = 'purchase' THEN CAST(value AS REAL) ELSE 0 END), 0) as revenue
       FROM analytics_events
       WHERE seller_id = ?1 AND date(created_at) >= date(?2) AND date(created_at) <= date(?3)`,
    )
    .bind(user.id, startDate, endDate)
    .first<Record<string, unknown>>();

  const views = Number(periodStats?.views || 0);
  const orders = Number(periodStats?.orders || 0);
  const revenue = Number(periodStats?.revenue || 0);

  const roi = budget > 0 ? ((revenue - budget) / budget) * 100 : 0;
  const costPerOrder = orders > 0 ? budget / orders : 0;
  const costPerView = views > 0 ? budget / views : 0;

  return c.json({
    campaign: {
      id: campaign.id,
      name: campaign.name,
      platform: campaign.platform,
      budget,
      startDate,
      endDate,
      status: campaign.status,
    },
    stats: {
      views,
      orders,
      revenue: Math.round(revenue * 100) / 100,
      roi: Math.round(roi * 10) / 10,
      costPerOrder: Math.round(costPerOrder * 100) / 100,
      costPerView: Math.round(costPerView * 100) / 100,
    },
  });
});

// ── Growth tools data ───────────────────────────────────────────────────
campaignsRouter.get("/seller/growth-tools", async (c) => {
  const user = getUserContext(c);
  if (!["seller", "admin"].includes(user.role)) return c.json({ error: "Forbidden" }, 403);
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  // Sandbox: return growth tools from unified blob
  try {
    const { getSandboxData } = await import("./sandbox-helpers");
    const sandbox = await getSandboxData(db, user.id);
    if (sandbox) {
      return c.json({
        ...sandbox.growthTools,
        productStats: {
          count: sandbox.analytics.totalProducts,
          avgMarkup: 80,
          minMarkup: 60,
          maxMarkup: 120,
        },
        analytics: {
          views30d: sandbox.summary.views_30d,
          orders30d: sandbox.summary.orders_30d,
          revenue30d: sandbox.summary.revenue_30d,
          conversionRate: sandbox.analytics.conversionRate,
          viewsGrowth: 15,
          ordersGrowth: 20,
        },
        goal: null,
      });
    }
  } catch { /* fall through */ }

  const platformFee = Number(c.env.PLATFORM_FEE_PERCENT || "15");

  // Get seller's product data for avg markup
  const productStats = await db
    .prepare(
      `SELECT
        COUNT(*) as productCount,
        COALESCE(AVG(markup), 0) as avgMarkup,
        COALESCE(MIN(markup), 0) as minMarkup,
        COALESCE(MAX(markup), 0) as maxMarkup
       FROM products WHERE seller_id = ?1 AND status = 'published'`,
    )
    .bind(user.id)
    .first<Record<string, unknown>>();

  // 30-day analytics summary — use page_views + orders tables (not analytics_events)
  let summary30d: Record<string, unknown> = { views: 0, orders: 0, revenue: 0 };
  let summaryPrev: Record<string, unknown> = { views: 0, orders: 0, revenue: 0 };
  let goal: Record<string, unknown> | null = null;
  let mtdStats: Record<string, unknown> = { orders: 0, revenue: 0 };
  try {
    const [s30, sPrev] = await Promise.all([
      db.prepare(
        `SELECT
          (SELECT COUNT(*) FROM page_views WHERE seller_id = ?1 AND viewed_at >= datetime('now', '-30 days')) as views,
          (SELECT COUNT(*) FROM orders WHERE seller_id = ?1 AND status NOT IN ('pending_payment','payment_failed') AND created_at >= datetime('now', '-30 days')) as orders,
          (SELECT COALESCE(SUM(subtotal), 0) FROM orders WHERE seller_id = ?1 AND status IN ('paid','completed') AND created_at >= datetime('now', '-30 days')) as revenue`
      ).bind(user.id).first<Record<string, unknown>>(),
      db.prepare(
        `SELECT
          (SELECT COUNT(*) FROM page_views WHERE seller_id = ?1 AND viewed_at >= datetime('now', '-60 days') AND viewed_at < datetime('now', '-30 days')) as views,
          (SELECT COUNT(*) FROM orders WHERE seller_id = ?1 AND status NOT IN ('pending_payment','payment_failed') AND created_at >= datetime('now', '-60 days') AND created_at < datetime('now', '-30 days')) as orders,
          (SELECT COALESCE(SUM(subtotal), 0) FROM orders WHERE seller_id = ?1 AND status IN ('paid','completed') AND created_at >= datetime('now', '-60 days') AND created_at < datetime('now', '-30 days')) as revenue`
      ).bind(user.id).first<Record<string, unknown>>(),
    ]);
    if (s30) summary30d = s30;
    if (sPrev) summaryPrev = sPrev;
  } catch { /* tables might not exist */ }

  // Current month goal
  const currentMonth = new Date().toISOString().slice(0, 7);
  try {
    goal = await db.prepare("SELECT * FROM seller_goals WHERE seller_id = ?1 AND month = ?2").bind(user.id, currentMonth).first<Record<string, unknown>>();
  } catch { /* seller_goals table might not exist */ }

  // Month-to-date stats
  const monthStart = currentMonth + "-01";
  try {
    mtdStats = await db.prepare(
      `SELECT COUNT(*) as orders, COALESCE(SUM(subtotal), 0) as revenue
       FROM orders WHERE seller_id = ?1 AND status IN ('paid','completed') AND date(created_at) >= date(?2)`
    ).bind(user.id, monthStart).first<Record<string, unknown>>() || { orders: 0, revenue: 0 };
  } catch { /* ignore */ }

  // Top products for tips
  let topProducts: { results: Record<string, unknown>[] } = { results: [] };
  try {
    topProducts = await db.prepare(
      `SELECT p.name AS title, p.markup,
        (SELECT COUNT(*) FROM orders o WHERE o.product_id = p.id AND o.status NOT IN ('pending_payment','payment_failed','cancelled')) as orderCount
       FROM products p WHERE p.seller_id = ?1 AND p.status = 'published'
       ORDER BY orderCount DESC LIMIT 5`
    ).bind(user.id).all();
  } catch { /* ignore */ }

  const views30d = Number(summary30d?.views || 0);
  const orders30d = Number(summary30d?.orders || 0);
  const revenue30d = Number(summary30d?.revenue || 0);
  const viewsPrev = Number(summaryPrev?.views || 0);
  const ordersPrev = Number(summaryPrev?.orders || 0);
  const conversionRate = views30d > 0 ? (orders30d / views30d) * 100 : 0;

  // Generate AI tips based on data
  const tips: string[] = [];
  if (conversionRate < 2 && views30d > 20) {
    tips.push("Your conversion rate is " + conversionRate.toFixed(1) + "%. Try adding lifestyle mockup photos to your top products to boost conversions.");
  }
  if (views30d === 0) {
    tips.push("You haven't had any store views yet. Share your store link on social media to drive traffic.");
  }
  if (views30d > 0 && orders30d === 0) {
    tips.push("You're getting views but no orders. Consider lowering your markup or adding more product variety.");
  }
  if (orders30d > ordersPrev && ordersPrev > 0) {
    tips.push("Your orders grew " + Math.round(((orders30d - ordersPrev) / ordersPrev) * 100) + "% this month. Keep up the momentum!");
  }
  if (orders30d < ordersPrev && ordersPrev > 0) {
    tips.push("Orders dropped vs last period. Try running a social media campaign to re-engage your audience.");
  }
  const avgMarkup = Number(productStats?.avgMarkup || 0);
  if (avgMarkup > 100) {
    tips.push("Your average markup is R" + avgMarkup.toFixed(0) + ". Consider testing lower markups on some products — lower prices often lead to more sales and higher total profit.");
  }
  if (avgMarkup < 30 && avgMarkup > 0) {
    tips.push("Your markup is quite low at R" + avgMarkup.toFixed(0) + ". You could increase it slightly — your customers are already buying at this price point.");
  }
  const productCount = Number(productStats?.productCount || 0);
  if (productCount < 3) {
    tips.push("You only have " + productCount + " products. Stores with 5+ designs get 3x more views on average.");
  }
  if (tips.length === 0) {
    tips.push("Your store is performing well! Keep adding fresh designs and promoting on social media.");
  }

  // Get base price + shipping from platform settings (fall back to defaults)
  let basePrice = 250;
  let shippingFlat = 100;
  try {
    const bpSetting = await db.prepare("SELECT value FROM platform_settings WHERE key = 'base_price_zar'").first<{value: string}>();
    if (bpSetting?.value) basePrice = Number(bpSetting.value) || 250;
    const shipSetting = await db.prepare("SELECT value FROM platform_settings WHERE key = 'shipping_flat_zar'").first<{value: string}>();
    if (shipSetting?.value) shippingFlat = Number(shipSetting.value) || 100;
  } catch { /* ignore */ }

  // Get seller's published products for ROI calculator product picker
  let sellerProducts: Array<{ id: string; name: string; basePrice: number; markup: number }> = [];
  try {
    const prods = await db
      .prepare(
        `SELECT p.id, p.name, p.base_price, p.markup
         FROM products p WHERE p.seller_id = ?1 AND p.status = 'published'
         ORDER BY p.name LIMIT 50`
      )
      .bind(user.id)
      .all();
    sellerProducts = (prods.results || []).map((p: Record<string, unknown>) => ({
      id: String(p.id),
      name: String(p.name),
      basePrice: Number(p.base_price) || basePrice,
      markup: Number(p.markup) || 0,
    }));
  } catch { /* ignore */ }

  return c.json({
    platformSettings: { basePrice, shippingFlat, platformFeePercent: platformFee },
    sellerProducts,
    productStats: {
      count: productCount,
      avgMarkup: Math.round(avgMarkup),
      minMarkup: Number(productStats?.minMarkup || 0),
      maxMarkup: Number(productStats?.maxMarkup || 0),
    },
    analytics: {
      views30d,
      orders30d,
      revenue30d: Math.round(revenue30d * 100) / 100,
      conversionRate: Math.round(conversionRate * 100) / 100,
      viewsGrowth: viewsPrev > 0 ? Math.round(((views30d - viewsPrev) / viewsPrev) * 100) : 0,
      ordersGrowth: ordersPrev > 0 ? Math.round(((orders30d - ordersPrev) / ordersPrev) * 100) : 0,
    },
    tips,
    goal: goal ? {
      revenueTarget: Number(goal.revenue_target_zar || 0),
      ordersTarget: Number(goal.orders_target || 0),
      currentRevenue: Number(mtdStats?.revenue || 0),
      currentOrders: Number(mtdStats?.orders || 0),
    } : null,
    topProducts: (topProducts.results || []).map((p: Record<string, unknown>) => ({
      name: String(p.title || ""),
      markup: Number(p.markup || 0),
      orderCount: Number(p.orderCount || 0),
    })),
  });
});

// ── Set monthly goal ────────────────────────────────────────────────────
campaignsRouter.post("/seller/goals", async (c) => {
  const user = getUserContext(c);
  if (!["seller", "admin"].includes(user.role)) return c.json({ error: "Forbidden" }, 403);
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const body = await c.req.json() as {
    month?: string;
    revenueTarget?: number;
    ordersTarget?: number;
  };

  const month = body.month || new Date().toISOString().slice(0, 7);
  const id = crypto.randomUUID();

  await db
    .prepare(
      `INSERT OR REPLACE INTO seller_goals (id, seller_id, month, revenue_target_zar, orders_target)
       VALUES (?1, ?2, ?3, ?4, ?5)`,
    )
    .bind(id, user.id, month, body.revenueTarget || 0, body.ordersTarget || 0)
    .run();

  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  PRO: Advanced analytics data (forecast, insights, funnel, etc.)    */
/* ------------------------------------------------------------------ */
campaignsRouter.get("/seller/pro-analytics", async (c) => {
  const user = getUserContext(c);
  if (!["seller", "admin"].includes(user.role)) return c.json({ error: "Forbidden" }, 403);
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const sellerId = user.id;

  const [dailyRevenue, customerData, funnelData, productPerf, hourlyData, platformAvg] = await Promise.all([
    // 1. Revenue Forecast: daily revenue last 90 days
    db.prepare(
      `SELECT DATE(created_at) AS day, COUNT(*) AS orders, COALESCE(SUM(subtotal), 0) AS revenue
       FROM orders WHERE seller_id = ?1 AND status IN ('paid','completed','shipped','delivered')
       AND created_at >= DATE('now', '-90 days') GROUP BY day ORDER BY day`
    ).bind(sellerId).all().catch(() => ({ results: [] })),
    // 2. Customer Insights
    db.prepare(
      `SELECT buyer_email, COUNT(*) AS order_count, COALESCE(SUM(subtotal), 0) AS total_spent, shipping_address
       FROM orders WHERE seller_id = ?1 AND status IN ('paid','completed','shipped','delivered')
       GROUP BY buyer_email ORDER BY order_count DESC`
    ).bind(sellerId).all().catch(() => ({ results: [] })),
    // 3. Conversion Funnel
    db.prepare(
      `SELECT
        (SELECT COUNT(*) FROM page_views WHERE seller_id = ?1 AND viewed_at >= DATE('now', '-30 days')) AS store_views,
        (SELECT COUNT(*) FROM page_views WHERE seller_id = ?1 AND path LIKE '%/product/%' AND viewed_at >= DATE('now', '-30 days')) AS product_views,
        (SELECT COUNT(*) FROM checkout_events WHERE seller_id = ?1 AND event_type = 'started' AND created_at >= DATE('now', '-30 days')) AS checkouts_started,
        (SELECT COUNT(*) FROM orders WHERE seller_id = ?1 AND status NOT IN ('pending_payment','payment_failed') AND created_at >= DATE('now', '-30 days')) AS orders_completed`
    ).bind(sellerId).first<Record<string, number>>().catch(() => null),
    // 4. Product Scorecard
    db.prepare(
      `SELECT p.id, p.name, p.base_price, p.markup,
        COALESCE((SELECT COUNT(*) FROM orders o WHERE o.product_id = p.id AND o.status IN ('paid','completed','shipped','delivered')), 0) AS total_orders,
        COALESCE((SELECT SUM(o.subtotal) FROM orders o WHERE o.product_id = p.id AND o.status IN ('paid','completed','shipped','delivered')), 0) AS total_revenue,
        COALESCE((SELECT COUNT(*) FROM orders o WHERE o.product_id = p.id AND o.status IN ('paid','completed','shipped','delivered') AND o.created_at >= DATE('now', '-30 days')), 0) AS orders_30d
       FROM products p WHERE p.seller_id = ?1 AND p.status = 'published' ORDER BY total_orders DESC`
    ).bind(sellerId).all().catch(() => ({ results: [] })),
    // 5. Peak Hours
    db.prepare(
      `SELECT CAST(strftime('%w', created_at) AS INTEGER) AS dow, CAST(strftime('%H', created_at) AS INTEGER) AS hr, COUNT(*) AS cnt
       FROM orders WHERE seller_id = ?1 AND status IN ('paid','completed','shipped','delivered') GROUP BY dow, hr`
    ).bind(sellerId).all().catch(() => ({ results: [] })),
    // 6. Platform avg markup
    db.prepare(
      `SELECT COALESCE(AVG(markup), 0) AS avg_markup, COALESCE(MIN(markup), 0) AS min_markup, COALESCE(MAX(markup), 0) AS max_markup, COUNT(*) AS total_products
       FROM products WHERE status = 'published' AND markup > 0`
    ).first<Record<string, number>>().catch(() => null),
  ]);

  // Revenue Forecast
  const dailyData = (dailyRevenue.results || []) as Array<Record<string, unknown>>;
  const cutoff30 = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const cutoff60 = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
  const last30 = dailyData.filter((d) => String(d.day) >= cutoff30);
  const prev30 = dailyData.filter((d) => String(d.day) >= cutoff60 && String(d.day) < cutoff30);
  const rev30 = last30.reduce((s, d) => s + Number(d.revenue), 0);
  const revPrev = prev30.reduce((s, d) => s + Number(d.revenue), 0);
  const dailyAvg = rev30 / Math.max(last30.length, 1);
  const growthRate = revPrev > 0 ? (rev30 - revPrev) / revPrev : 0;

  // Customer Insights
  const customers = (customerData.results || []) as Array<Record<string, unknown>>;
  const totalCustomers = customers.length;
  const repeatBuyers = customers.filter((c) => Number(c.order_count) > 1).length;
  const cityCounts: Record<string, number> = {};
  for (const c of customers) {
    if (c.shipping_address) {
      const parts = String(c.shipping_address).split(",").map((s) => s.trim());
      const city = parts.length >= 2 ? parts[parts.length - 2] : parts[0];
      if (city && city.length > 1) cityCounts[city] = (cityCounts[city] || 0) + Number(c.order_count);
    }
  }

  // Product Scorecard
  const products = (productPerf.results || []) as Array<Record<string, unknown>>;
  const scorecard = products.map((p) => {
    const totalOrders = Number(p.total_orders || 0);
    const totalRevenue = Number(p.total_revenue || 0);
    const markup = Number(p.markup || 0);
    const baseP = Number(p.base_price || 0);
    const marginPct = (baseP + markup) > 0 ? (markup * 0.85) / (baseP + markup) * 100 : 0;
    const orderScore = Math.min(totalOrders * 10, 100);
    const revenueScore = Math.min(totalRevenue / 50, 100);
    const marginScore = Math.min(marginPct * 2, 100);
    const totalScore = orderScore * 0.4 + revenueScore * 0.3 + marginScore * 0.3;
    const grade = totalScore >= 70 ? "A" : totalScore >= 45 ? "B" : totalScore >= 20 ? "C" : "D";
    return {
      id: String(p.id), name: String(p.name), grade, score: Math.round(totalScore),
      totalOrders, orders30d: Number(p.orders_30d || 0),
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      marginPct: Math.round(marginPct * 100) / 100,
      markup: Math.round(markup * 100) / 100,
    };
  });

  // Peak Hours heatmap
  const heatmap: number[][] = Array.from({ length: 7 }, () => new Array(24).fill(0));
  let maxCount = 0;
  for (const row of (hourlyData.results || []) as Array<Record<string, unknown>>) {
    const d = Number(row.dow); const h = Number(row.hr); const cnt = Number(row.cnt);
    if (d >= 0 && d < 7 && h >= 0 && h < 24) { heatmap[d][h] = cnt; if (cnt > maxCount) maxCount = cnt; }
  }

  return c.json({
    forecast: {
      dailyRevenue: dailyData.map((d) => ({ day: String(d.day), revenue: Number(d.revenue), orders: Number(d.orders) })),
      last30Revenue: Math.round(rev30 * 100) / 100,
      dailyAverage: Math.round(dailyAvg * 100) / 100,
      growthRate: Math.round(growthRate * 10000) / 100,
      projections: {
        days30: Math.round(dailyAvg * 30 * (1 + growthRate * 0.5) * 100) / 100,
        days60: Math.round(dailyAvg * 60 * (1 + growthRate * 0.75) * 100) / 100,
        days90: Math.round(dailyAvg * 90 * (1 + growthRate) * 100) / 100,
      },
    },
    customerInsights: {
      totalCustomers,
      repeatBuyers,
      repeatRate: totalCustomers > 0 ? Math.round((repeatBuyers / totalCustomers) * 10000) / 100 : 0,
      avgOrdersPerCustomer: totalCustomers > 0 ? Math.round((customers.reduce((s, c) => s + Number(c.order_count), 0) / totalCustomers) * 100) / 100 : 0,
      avgSpendPerCustomer: totalCustomers > 0 ? Math.round((customers.reduce((s, c) => s + Number(c.total_spent), 0) / totalCustomers) * 100) / 100 : 0,
      topCities: Object.entries(cityCounts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([city, count]) => ({ city, orders: count })),
      topBuyers: customers.slice(0, 5).map((c) => ({
        email: String(c.buyer_email).replace(/(.{2}).*(@.*)/, "$1***$2"),
        orders: Number(c.order_count), spent: Math.round(Number(c.total_spent) * 100) / 100,
      })),
    },
    funnel: {
      storeViews: Number(funnelData?.store_views || 0),
      productViews: Number(funnelData?.product_views || 0),
      checkoutsStarted: Number(funnelData?.checkouts_started || 0),
      ordersCompleted: Number(funnelData?.orders_completed || 0),
    },
    scorecard,
    peakHours: { heatmap, maxCount },
    competitorPricing: {
      platformAvgMarkup: Math.round(Number(platformAvg?.avg_markup || 0) * 100) / 100,
      sellerAvgMarkup: Math.round(products.length > 0 ? products.reduce((s, p) => s + Number(p.markup || 0), 0) / products.length : 0),
    },
  });
});
