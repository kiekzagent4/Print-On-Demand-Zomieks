/**
 * Unified Sandbox Data Helper
 *
 * Single source of truth for ALL sandbox overrides.
 * Every seller-facing endpoint calls getSandboxData() and returns
 * the appropriate section if the seller is a sandbox account.
 */

export interface SandboxData {
  summary: {
    views_30d: number;
    orders_30d: number;
    revenue_30d: number;
    earnings_30d: number;
    total_orders: number;
    total_earnings: number;
    product_count: number;
  };
  analytics: {
    totalRevenue: number;
    totalEarnings: number;
    totalOrders: number;
    totalProducts: number;
    averageOrderValue: number;
    conversionRate: number;
    topProducts: Array<{ name: string; sales: number; revenue: number }>;
    revenueOverTime: Array<{ date: string; revenue: number; orders: number }>;
    ordersByStatus: Array<{ status: string; count: number }>;
  };
  daily: {
    views: Array<{ day: string; views: number }>;
    orders: Array<{ day: string; orders: number; revenue: number; earnings: number }>;
    checkouts: Array<{ day: string; event_type: string; cnt: number }>;
  };
  finances: {
    availableBalance: number;
    pendingBalance: number;
    lifetimeEarnings: number;
    totalWithdrawn: number;
  };
  financialSummary: Array<{
    month: string;
    order_count: number;
    total_revenue: number;
    total_fees: number;
    total_earnings: number;
  }>;
  withdrawalHistory: Array<{
    id: string;
    amount: number;
    status: string;
    bank_account_masked: string;
    created_at: string;
    payment_reference?: string;
  }>;
  productOverrides: Record<string, {
    orderCount: number;
    revenue: number;
    avgRating: number;
    reviewCount: number;
  }>;
  advanced: {
    hourlyOrders: Array<{ hour: number; orders: number; revenue: number }>;
    topPages: Array<{ path: string; views: number }>;
    referrers: Array<{ source: string; views: number }>;
    customers: { unique: number; repeat: number; newCustomers: number; repeatRate: number };
    periodComparison: { current: { revenue: number; orders: number; views: number }; previous: { revenue: number; orders: number; views: number } };
  };
  growthTools: {
    platformSettings: { basePrice: number; shippingFlat: number; platformFeePercent: number };
    sellerProducts: Array<{ id: string; name: string; basePrice: number; markup: number }>;
    tips: string[];
    topProducts: Array<{ name: string; orderCount: number }>;
  };
}

/**
 * Get unified sandbox data for a seller.
 * Returns null if seller is not a sandbox account.
 *
 * Checks data_json first (new unified format), falls back to
 * analytics_json + finances_json (legacy format) for backwards compatibility.
 */
export async function getSandboxData(db: D1Database, sellerId: string): Promise<SandboxData | null> {
  const seller = await db.prepare("SELECT is_sandbox FROM sellers WHERE id = ?1").bind(sellerId).first<Record<string, unknown>>();
  if (!seller?.is_sandbox) return null;

  const row = await db
    .prepare("SELECT data_json, analytics_json, finances_json FROM sandbox_overrides WHERE seller_id = ?1")
    .bind(sellerId)
    .first<Record<string, unknown>>();
  if (!row) return null;

  // Prefer unified data_json
  if (row.data_json) {
    try {
      return JSON.parse(String(row.data_json)) as SandboxData;
    } catch { /* fall through to legacy */ }
  }

  // Legacy: build from analytics_json + finances_json
  try {
    const a = row.analytics_json ? JSON.parse(String(row.analytics_json)) as Record<string, unknown> : {};
    const f = row.finances_json ? JSON.parse(String(row.finances_json)) as Record<string, number> : {};
    const rot = Array.isArray(a.revenueOverTime) ? a.revenueOverTime as Array<Record<string, unknown>> : [];
    const totalOrders = Number(a.totalOrders || 0);
    const totalRevenue = Number(a.totalRevenue || 0);
    const totalEarnings = Number(a.totalEarnings || 0);
    const totalViews = Number(a.totalViews || totalOrders * 40);

    // Build daily arrays from revenueOverTime
    const views = rot.map((d) => ({ day: String(d.date || ""), views: Math.round(Number(d.orders || 0) * 35 + Math.random() * 20) }));
    const orders = rot.map((d) => ({ day: String(d.date || ""), orders: Number(d.orders || 0), revenue: Number(d.revenue || 0), earnings: Math.round(Number(d.revenue || 0) * 0.47) }));
    const checkouts = [
      ...rot.map((d) => ({ day: String(d.date || ""), event_type: "add_to_cart", cnt: Math.round(Number(d.orders || 0) * 2.5) })),
      ...rot.map((d) => ({ day: String(d.date || ""), event_type: "checkout_start", cnt: Math.round(Number(d.orders || 0) * 1.3) })),
      ...rot.map((d) => ({ day: String(d.date || ""), event_type: "purchase", cnt: Number(d.orders || 0) })),
    ];

    // Build monthly summary from revenueOverTime
    const monthMap: Record<string, { orders: number; revenue: number; fees: number; earnings: number }> = {};
    for (const d of rot) {
      const month = String(d.date || "").slice(0, 7);
      if (!month) continue;
      if (!monthMap[month]) monthMap[month] = { orders: 0, revenue: 0, fees: 0, earnings: 0 };
      const rev = Number(d.revenue || 0);
      monthMap[month].orders += Number(d.orders || 0);
      monthMap[month].revenue += rev;
      monthMap[month].fees += Math.round(rev * 0.15 * 100) / 100;
      monthMap[month].earnings += Math.round(rev * 0.85 * 100) / 100;
    }
    const financialSummary = Object.entries(monthMap)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([month, d]) => ({
        month, order_count: d.orders,
        total_revenue: Math.round(d.revenue * 100) / 100,
        total_fees: Math.round(d.fees * 100) / 100,
        total_earnings: Math.round(d.earnings * 100) / 100,
      }));

    // Build top products
    const topProducts = Array.isArray(a.topProducts) ? (a.topProducts as Array<Record<string, unknown>>).map((p) => ({
      name: String(p.name || ""), sales: Number(p.sales || 0), revenue: Number(p.revenue || 0),
    })) : [];

    return {
      summary: {
        views_30d: totalViews,
        orders_30d: totalOrders,
        revenue_30d: totalRevenue,
        earnings_30d: totalEarnings,
        total_orders: totalOrders,
        total_earnings: totalEarnings,
        product_count: Number(a.totalProducts || 0),
      },
      analytics: {
        totalRevenue, totalEarnings, totalOrders,
        totalProducts: Number(a.totalProducts || 0),
        averageOrderValue: Number(a.averageOrderValue || 0),
        conversionRate: Number(a.conversionRate || 0),
        topProducts,
        revenueOverTime: rot.map((d) => ({ date: String(d.date || ""), revenue: Number(d.revenue || 0), orders: Number(d.orders || 0) })),
        ordersByStatus: Array.isArray(a.ordersByStatus) ? (a.ordersByStatus as Array<Record<string, unknown>>).map((s) => ({
          status: String(s.status || ""), count: Number(s.count || 0),
        })) : [],
      },
      daily: { views, orders, checkouts },
      finances: {
        availableBalance: f.availableBalance ?? 0,
        pendingBalance: f.pendingBalance ?? 0,
        lifetimeEarnings: f.lifetimeEarnings ?? totalEarnings,
        totalWithdrawn: f.totalWithdrawn ?? 0,
      },
      financialSummary,
      withdrawalHistory: (f.totalWithdrawn ?? 0) > 0 ? [
        { id: "wd-sandbox-1", amount: Math.round((f.totalWithdrawn ?? 0) * 0.6), status: "paid", bank_account_masked: "FNB ****4521", created_at: new Date(Date.now() - 14 * 86400000).toISOString(), payment_reference: "PAY-" + Math.random().toString(36).slice(2, 8).toUpperCase() },
        { id: "wd-sandbox-2", amount: Math.round((f.totalWithdrawn ?? 0) * 0.4), status: "paid", bank_account_masked: "FNB ****4521", created_at: new Date(Date.now() - 7 * 86400000).toISOString(), payment_reference: "PAY-" + Math.random().toString(36).slice(2, 8).toUpperCase() },
      ] : [],
      productOverrides: Object.fromEntries(topProducts.map((p, i) => [`sandbox-prod-${i}`, { orderCount: p.sales, revenue: p.revenue, avgRating: 4.2 + Math.random() * 0.7, reviewCount: Math.max(1, Math.round(p.sales * 0.3)) }])),
      advanced: {
        hourlyOrders: Array.from({ length: 24 }, (_, h) => ({ hour: h, orders: h >= 8 && h <= 22 ? Math.floor(Math.random() * 3) : 0, revenue: 0 })),
        topPages: [{ path: "/products", views: Math.round(totalViews * 0.4) }, { path: "/", views: Math.round(totalViews * 0.3) }],
        referrers: [{ source: "Direct", views: Math.round(totalViews * 0.5) }, { source: "Instagram", views: Math.round(totalViews * 0.3) }],
        customers: { unique: Math.round(totalOrders * 0.85), repeat: Math.round(totalOrders * 0.15), newCustomers: Math.round(totalOrders * 0.7), repeatRate: 15 },
        periodComparison: { current: { revenue: totalRevenue, orders: totalOrders, views: totalViews }, previous: { revenue: Math.round(totalRevenue * 0.7), orders: Math.round(totalOrders * 0.7), views: Math.round(totalViews * 0.7) } },
      },
      growthTools: {
        platformSettings: { basePrice: 231, shippingFlat: 100, platformFeePercent: 15 },
        sellerProducts: topProducts.map((p, i) => ({ id: `sandbox-prod-${i}`, name: p.name, basePrice: 231, markup: 80 })),
        tips: ["Your store is growing! Keep sharing on social media.", "Consider adding 2-3 more designs to attract more customers."],
        topProducts: topProducts.map((p) => ({ name: p.name, orderCount: p.sales })),
      },
    };
  } catch { return null; }
}

/**
 * Filter daily data by number of days (for period selector)
 */
export function filterByDays<T extends { day?: string; date?: string }>(data: T[], days: number): T[] {
  const cutoff = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  return data.filter((d) => (d.day || d.date || "") >= cutoff);
}
