import { useEffect, useState, useMemo } from "react";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell,
  LineChart, Line, Legend, ComposedChart,
} from "recharts";
import { API_BASE } from "../../lib/api";

/* ---------- Types ---------- */
type AnalyticsData = {
  totalRevenue: number;
  totalOrders: number;
  totalProducts: number;
  averageOrderValue: number;
  conversionRate: number;
  topProducts: Array<{ name: string; sales: number; revenue: number }>;
  revenueOverTime: Array<{ date: string; revenue: number; orders: number }>;
  ordersByStatus: Array<{ status: string; count: number }>;
};

type DailyData = {
  views: Array<{ day: string; views: number }>;
  orders: Array<{ day: string; orders: number; revenue: number; earnings: number }>;
  checkouts: Array<{ day: string; event_type: string; cnt: number }>;
};

type AdvancedData = {
  hourlyOrders: Array<{ hour: number; orders: number; revenue: number }>;
  topPages: Array<{ path: string; views: number }>;
  referrers: Array<{ source: string; views: number }>;
  customers: { unique: number; repeat: number; newCustomers: number; repeatRate: number };
  periodComparison: {
    current: { revenue: number; orders: number; views: number };
    previous: { revenue: number; orders: number; views: number };
  };
};

/* ---------- Palette ---------- */
const ACCENT = "#7b2cbf";
const ACCENT2 = "#a855f7";
const TEAL = "#14b8a6";
const PINK = "#ec4899";
const ORANGE = "#f97316";
const COLORS = [ACCENT, ACCENT2, PINK, ORANGE, TEAL, "#f43f5e"];

const STATUS_COLORS: Record<string, string> = {
  pending: "#f59e0b",
  paid: "#6366f1",
  printing: "#8b5cf6",
  shipped: TEAL,
  delivered: "#22c55e",
  cancelled: "#ef4444",
};

const ALL_STATUSES = ["pending", "paid", "printing", "shipped", "delivered", "cancelled"];

/* ---------- Tooltip theme ---------- */
const TT_STYLE: React.CSSProperties = {
  background: "var(--color-surface)",
  border: "1px solid var(--color-border)",
  borderRadius: 10,
  color: "var(--color-text)",
  fontSize: "0.8rem",
  boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
};

/* ---------- SVG icon helpers ---------- */
const Icon = ({ d, color = "currentColor" }: { d: string; color?: string }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

const Icons = {
  revenue: "M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6",
  orders: "M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4zM3 6h18M16 10a4 4 0 01-8 0",
  products: "M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z",
  avgOrder: "M9 5H2v7l6.29 6.29c.94.94 2.48.94 3.42 0l4.58-4.58c.94-.94.94-2.48 0-3.42L9 5zM6 9h.01",
  views: "M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 9a3 3 0 100 6 3 3 0 000-6z",
  conversion: "M22 11.08V12a10 10 0 11-5.93-9.14M22 4L12 14.01l-3-3",
};

/* ---------- Format helpers ---------- */
const fmtMoney = (n: number) => `R${n.toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtNum = (n: number) => n.toLocaleString();
const fmtPct = (n: number) => `${n.toFixed(1)}%`;
const shortDate = (d: string) => {
  const dt = new Date(d);
  return dt.toLocaleDateString("en-ZA", { month: "short", day: "numeric" });
};

/* ---------- Generate zero-filled date range ---------- */
function buildDateRange(days: number): string[] {
  const result: string[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(now);
    dt.setDate(dt.getDate() - i);
    result.push(dt.toISOString().slice(0, 10));
  }
  return result;
}

/* ================================================================== */
/*  Component                                                         */
/* ================================================================== */
export function AnalyticsPage() {
  const { user } = useAuth();
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [daily, setDaily] = useState<DailyData | null>(null);
  const [advanced, setAdvanced] = useState<AdvancedData | null>(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<"7d" | "30d" | "90d">("30d");

  const days = period === "7d" ? 7 : period === "90d" ? 90 : 30;

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const headers = getAuthHeaders(user);
        const [mainRes, dailyRes, advRes] = await Promise.all([
          fetch(`${API_BASE}/seller/analytics?period=${period}`, { headers }),
          fetch(`${API_BASE}/seller/analytics/daily?days=${days}`, { headers }),
          fetch(`${API_BASE}/seller/analytics/advanced?period=${period}`, { headers }),
        ]);
        if (active) {
          if (mainRes.ok) setData(await mainRes.json() as AnalyticsData);
          if (dailyRes.ok) setDaily(await dailyRes.json() as DailyData);
          if (advRes.ok) setAdvanced(await advRes.json() as AdvancedData);
        }
      } catch {
        /* network error – keep empty state */
      }
      if (active) setLoading(false);
    };
    load();
    return () => { active = false; };
  }, [user, period, days]);

  /* ---- Date range for current period ---- */
  const dateRange = useMemo(() => buildDateRange(days), [days]);

  /* ---- Loading skeleton ---- */
  if (loading) {
    return (
      <div className="ana">
        <div className="ana-header">
          <div className="ana-header__title-wrap">
            <h1 className="ana-header__title">Analytics</h1>
          </div>
        </div>
        <div className="ana-skeleton-grid">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="ana-skeleton-card" />
          ))}
        </div>
        <div className="ana-skeleton-chart" />
      </div>
    );
  }

  /* ---- Defaults ---- */
  const a: AnalyticsData = data || {
    totalRevenue: 0, totalOrders: 0, totalProducts: 0,
    averageOrderValue: 0, conversionRate: 0,
    topProducts: [], revenueOverTime: [], ordersByStatus: [],
  };
  const d: DailyData = daily || { views: [], orders: [], checkouts: [] };

  /* ---- Revenue over time: fill entire date range with zeros, overlay real data ---- */
  const revenueData = (() => {
    const map = new Map<string, { date: string; revenue: number; orders: number }>();
    for (const day of dateRange) {
      map.set(day, { date: day, revenue: 0, orders: 0 });
    }
    for (const r of a.revenueOverTime) {
      const existing = map.get(r.date);
      if (existing) {
        existing.revenue = r.revenue;
        existing.orders = r.orders;
      } else {
        map.set(r.date, { date: r.date, revenue: r.revenue, orders: r.orders });
      }
    }
    return [...map.values()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((r) => ({ ...r, dateLabel: shortDate(r.date) }));
  })();

  /* ---- Merge daily views + orders into a single zero-filled series ---- */
  const mergedDaily = (() => {
    const map = new Map<string, { day: string; views: number; orders: number; revenue: number }>();
    for (const day of dateRange) {
      map.set(day, { day, views: 0, orders: 0, revenue: 0 });
    }
    for (const v of d.views) {
      const existing = map.get(v.day);
      if (existing) existing.views = v.views;
    }
    for (const o of d.orders) {
      const existing = map.get(o.day);
      if (existing) {
        existing.orders = o.orders;
        existing.revenue = o.revenue;
      }
    }
    return [...map.values()].sort((a, b) => a.day.localeCompare(b.day));
  })();

  /* ---- Daily table: zero-filled ---- */
  const dailyTableRows = (() => {
    const map = new Map<string, { day: string; orders: number; revenue: number; earnings: number }>();
    for (const day of dateRange) {
      map.set(day, { day, orders: 0, revenue: 0, earnings: 0 });
    }
    for (const o of d.orders) {
      map.set(o.day, { day: o.day, orders: o.orders, revenue: o.revenue, earnings: o.earnings });
    }
    return [...map.values()].sort((a, b) => b.day.localeCompare(a.day)).slice(0, 14);
  })();

  /* ---- Conversion funnel (aggregate checkout events) ---- */
  const funnel = (() => {
    const totalViews = d.views.reduce((s, v) => s + v.views, 0);
    let cartAdds = 0;
    let checkoutStarts = 0;
    let purchases = 0;
    for (const ce of d.checkouts) {
      if (ce.event_type === "add_to_cart") cartAdds += ce.cnt;
      if (ce.event_type === "checkout_start") checkoutStarts += ce.cnt;
      if (ce.event_type === "purchase") purchases += ce.cnt;
    }
    return [
      { stage: "Page Views", count: totalViews, fill: ACCENT },
      { stage: "Add to Cart", count: cartAdds, fill: ACCENT2 },
      { stage: "Checkout", count: checkoutStarts, fill: PINK },
      { stage: "Purchase", count: purchases, fill: TEAL },
    ];
  })();
  const funnelMax = Math.max(...funnel.map((f) => f.count), 1);

  /* ---- Order status: always show all statuses, merge real counts ---- */
  const statusData = (() => {
    const countMap = new Map<string, number>();
    for (const s of ALL_STATUSES) countMap.set(s, 0);
    for (const entry of a.ordersByStatus) {
      countMap.set(entry.status, entry.count);
    }
    return ALL_STATUSES.map((s) => ({ status: s, count: countMap.get(s) || 0 }));
  })();
  const statusTotal = statusData.reduce((s, e) => s + e.count, 0);

  /* ---- Top Products: show chart with real data or a placeholder row ---- */
  const topProductsData = a.topProducts.length > 0
    ? a.topProducts
    : [{ name: "No sales yet", sales: 0, revenue: 0 }];

  /* ---- KPI cards definition ---- */
  const kpis = [
    { label: "Total Revenue", value: fmtMoney(a.totalRevenue), icon: Icons.revenue, color: ACCENT },
    { label: "Total Orders", value: fmtNum(a.totalOrders), icon: Icons.orders, color: "#6366f1" },
    { label: "Products Listed", value: fmtNum(a.totalProducts), icon: Icons.products, color: TEAL },
    { label: "Avg Order Value", value: fmtMoney(a.averageOrderValue), icon: Icons.avgOrder, color: ORANGE },
    { label: "Page Views", value: fmtNum(d.views.reduce((s, v) => s + v.views, 0)), icon: Icons.views, color: PINK },
    { label: "Conversion Rate", value: fmtPct(a.conversionRate), icon: Icons.conversion, color: "#22c55e" },
  ];

  /* ---- Periods ---- */
  const periods = [
    { key: "7d" as const, label: "7 Days" },
    { key: "30d" as const, label: "30 Days" },
    { key: "90d" as const, label: "90 Days" },
  ];

  /* ================================================================ */
  return (
    <div className="ana">
      {/* ---- Header ---- */}
      <div className="ana-header">
        <div className="ana-header__title-wrap">
          <h1 className="ana-header__title">Analytics</h1>
          <p className="ana-header__sub">Track your store performance at a glance</p>
        </div>
        <div className="ana-period-tabs">
          {periods.map((p) => (
            <button
              key={p.key}
              type="button"
              className={`ana-period-tab ${period === p.key ? "ana-period-tab--active" : ""}`}
              onClick={() => setPeriod(p.key)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* ---- KPI Grid ---- */}
      <div className="ana-kpi-grid">
        {kpis.map((k) => (
          <div className="ana-kpi" key={k.label}>
            <div className="ana-kpi__icon" style={{ background: `${k.color}18`, color: k.color }}>
              <Icon d={k.icon} color={k.color} />
            </div>
            <div className="ana-kpi__body">
              <span className="ana-kpi__label">{k.label}</span>
              <span className="ana-kpi__value">{k.value}</span>
            </div>
          </div>
        ))}
      </div>

      {/* ---- Revenue + Orders Combo Chart (always rendered) ---- */}
      <div className="ana-card ana-card--full">
        <div className="ana-card__head">
          <h3 className="ana-card__title">Revenue &amp; Orders</h3>
          <span className="ana-card__badge">{period === "7d" ? "Last 7 days" : period === "30d" ? "Last 30 days" : "Last 90 days"}</span>
        </div>
        <ResponsiveContainer width="100%" height={320}>
          <ComposedChart data={revenueData} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="anaRevGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={ACCENT} stopOpacity={0.25} />
                <stop offset="100%" stopColor={ACCENT} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-light)" />
            <XAxis dataKey="dateLabel" stroke="var(--color-text-muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
            <YAxis yAxisId="rev" stroke="var(--color-text-muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(v: number) => `R${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`} />
            <YAxis yAxisId="ord" orientation="right" stroke="var(--color-text-muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
            <Tooltip contentStyle={TT_STYLE} formatter={(val: number, name: string) => [name === "revenue" ? fmtMoney(val) : val, name === "revenue" ? "Revenue" : "Orders"]} labelFormatter={(l: string) => l} />
            <Legend verticalAlign="top" height={30} wrapperStyle={{ fontSize: 12 }} />
            <Area yAxisId="rev" type="monotone" dataKey="revenue" stroke={ACCENT} fill="url(#anaRevGrad)" strokeWidth={2.5} name="Revenue" dot={false} activeDot={{ r: 5, strokeWidth: 0 }} />
            <Line yAxisId="ord" type="monotone" dataKey="orders" stroke={TEAL} strokeWidth={2} name="Orders" dot={false} activeDot={{ r: 5, strokeWidth: 0 }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* ---- Row: Page Views chart + Conversion Funnel ---- */}
      <div className="ana-row">
        {/* Page Views & Conversions (always rendered) */}
        <div className="ana-card ana-card--half">
          <div className="ana-card__head">
            <h3 className="ana-card__title">Page Views &amp; Conversions</h3>
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={mergedDaily.map((m) => ({ ...m, dayLabel: shortDate(m.day) }))} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-light)" />
              <XAxis dataKey="dayLabel" stroke="var(--color-text-muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis stroke="var(--color-text-muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={TT_STYLE} />
              <Legend verticalAlign="top" height={28} wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="views" stroke={PINK} strokeWidth={2} name="Views" dot={false} />
              <Line type="monotone" dataKey="orders" stroke={TEAL} strokeWidth={2} name="Orders" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Conversion Funnel (always rendered) */}
        <div className="ana-card ana-card--half">
          <div className="ana-card__head">
            <h3 className="ana-card__title">Conversion Funnel</h3>
          </div>
          <div className="ana-funnel">
            {funnel.map((f, i) => {
              const pct = funnelMax > 0 ? (f.count / funnelMax) * 100 : 0;
              const rate = i > 0 && funnel[i - 1].count > 0
                ? ((f.count / funnel[i - 1].count) * 100).toFixed(1)
                : i > 0 ? "0.0" : null;
              return (
                <div className="ana-funnel__step" key={f.stage}>
                  <div className="ana-funnel__bar-wrap">
                    <div
                      className="ana-funnel__bar"
                      style={{ width: `${Math.max(pct, 4)}%`, background: f.fill }}
                    />
                  </div>
                  <div className="ana-funnel__info">
                    <span className="ana-funnel__label">{f.stage}</span>
                    <span className="ana-funnel__count">{fmtNum(f.count)}</span>
                    {rate !== null && (
                      <span className="ana-funnel__rate">{rate}%</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ---- Row: Top Products + Orders by Status ---- */}
      <div className="ana-row">
        {/* Top Products (always rendered) */}
        <div className="ana-card ana-card--half">
          <div className="ana-card__head">
            <h3 className="ana-card__title">Top Products</h3>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={topProductsData} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-light)" horizontal={false} />
              <XAxis type="number" stroke="var(--color-text-muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis dataKey="name" type="category" width={90} stroke="var(--color-text-muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={TT_STYLE} formatter={(val: number, name: string) => [name === "revenue" ? fmtMoney(val) : val, name === "revenue" ? "Revenue" : "Units Sold"]} />
              <Legend verticalAlign="top" height={28} wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="sales" fill={ACCENT} radius={[0, 6, 6, 0]} name="Units Sold" barSize={18} />
              <Bar dataKey="revenue" fill={TEAL} radius={[0, 6, 6, 0]} name="Revenue" barSize={18} />
            </BarChart>
          </ResponsiveContainer>
          {a.topProducts.length > 0 && (
            <div className="ana-table-wrap">
              <table className="ana-table responsive-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th style={{ textAlign: "right" }}>Units</th>
                    <th style={{ textAlign: "right" }}>Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {a.topProducts.map((p, i) => (
                    <tr key={i}>
                      <td>
                        <span className="ana-table__rank" style={{ background: COLORS[i % COLORS.length] }}>{i + 1}</span>
                        {p.name}
                      </td>
                      <td style={{ textAlign: "right" }}>{fmtNum(p.sales)}</td>
                      <td style={{ textAlign: "right" }}>{fmtMoney(p.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Orders by Status (always rendered with all statuses) */}
        <div className="ana-card ana-card--half">
          <div className="ana-card__head">
            <h3 className="ana-card__title">Orders by Status</h3>
            <span className="ana-card__badge">{statusTotal} total</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "1.5rem" }}>
            <div style={{ position: "relative", width: "55%", minWidth: 160 }}>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie
                    data={statusTotal > 0 ? statusData : [{ status: "none", count: 1 }]}
                    dataKey="count"
                    nameKey="status"
                    cx="50%"
                    cy="50%"
                    outerRadius={90}
                    innerRadius={58}
                    strokeWidth={0}
                    paddingAngle={statusTotal > 0 ? 2 : 0}
                  >
                    {statusTotal > 0
                      ? statusData.map((entry, i) => (
                          <Cell key={entry.status} fill={STATUS_COLORS[entry.status] || COLORS[i % COLORS.length]} />
                        ))
                      : <Cell fill="var(--color-border-light)" />
                    }
                  </Pie>
                  {statusTotal > 0 && (
                    <Tooltip contentStyle={TT_STYLE} formatter={(val: number) => [val, "Orders"]} />
                  )}
                </PieChart>
              </ResponsiveContainer>
              {/* Center label */}
              <div className="ana-donut-center">
                <span className="ana-donut-center__num">{statusTotal}</span>
                <span className="ana-donut-center__label">Orders</span>
              </div>
            </div>
            <div className="ana-legend">
              {statusData.map((entry, i) => {
                const pct = statusTotal > 0 ? ((entry.count / statusTotal) * 100).toFixed(1) : "0.0";
                return (
                  <div key={entry.status} className="ana-legend__item">
                    <span className="ana-legend__dot" style={{ background: STATUS_COLORS[entry.status] || COLORS[i % COLORS.length] }} />
                    <span className="ana-legend__name">{entry.status}</span>
                    <span className="ana-legend__val">{entry.count}</span>
                    <span className="ana-legend__pct">{pct}%</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* ---- Daily Revenue Table (always rendered) ---- */}
      <div className="ana-card ana-card--full">
        <div className="ana-card__head">
          <h3 className="ana-card__title">Daily Revenue Breakdown</h3>
        </div>
        <div className="ana-table-wrap">
          <table className="ana-table responsive-table">
            <thead>
              <tr>
                <th>Date</th>
                <th style={{ textAlign: "right" }}>Orders</th>
                <th style={{ textAlign: "right" }}>Revenue</th>
                <th style={{ textAlign: "right" }}>Earnings</th>
              </tr>
            </thead>
            <tbody>
              {dailyTableRows.map((row) => (
                <tr key={row.day}>
                  <td>{shortDate(row.day)}</td>
                  <td style={{ textAlign: "right" }}>{fmtNum(row.orders)}</td>
                  <td style={{ textAlign: "right" }}>{fmtMoney(row.revenue ?? 0)}</td>
                  <td style={{ textAlign: "right" }}>{fmtMoney(row.earnings ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ============================================================ */}
      {/*  ADVANCED ANALYTICS                                          */}
      {/* ============================================================ */}
      {advanced && (
        <>
          {/* ---- Period-over-Period Comparison ---- */}
          <div className="ana-card ana-card--full">
            <div className="ana-card__head">
              <h3 className="ana-card__title">Period Comparison</h3>
              <span className="ana-card__badge">vs previous {days} days</span>
            </div>
            <div className="ana-compare-grid">
              {([
                { label: "Revenue", curr: advanced.periodComparison.current.revenue, prev: advanced.periodComparison.previous.revenue, fmt: fmtMoney },
                { label: "Orders", curr: advanced.periodComparison.current.orders, prev: advanced.periodComparison.previous.orders, fmt: fmtNum },
                { label: "Page Views", curr: advanced.periodComparison.current.views, prev: advanced.periodComparison.previous.views, fmt: fmtNum },
              ] as const).map((m) => {
                const delta = m.prev > 0 ? ((m.curr - m.prev) / m.prev) * 100 : m.curr > 0 ? 100 : 0;
                const up = delta >= 0;
                return (
                  <div className="ana-compare" key={m.label}>
                    <span className="ana-compare__label">{m.label}</span>
                    <span className="ana-compare__value">{m.fmt(m.curr)}</span>
                    <span className={`ana-compare__delta ${up ? "ana-compare__delta--up" : "ana-compare__delta--down"}`}>
                      {up ? "↑" : "↓"} {Math.abs(delta).toFixed(1)}%
                    </span>
                    <span className="ana-compare__prev">prev: {m.fmt(m.prev)}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ---- Row: Peak Hours + Traffic Sources ---- */}
          <div className="ana-row">
            {/* Peak Sales Hours */}
            <div className="ana-card ana-card--half">
              <div className="ana-card__head">
                <h3 className="ana-card__title">Peak Sales Hours</h3>
              </div>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={advanced.hourlyOrders} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-light)" vertical={false} />
                  <XAxis
                    dataKey="hour"
                    stroke="var(--color-text-muted)"
                    tick={{ fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(h: number) => `${h.toString().padStart(2, "0")}:00`}
                    interval={2}
                  />
                  <YAxis stroke="var(--color-text-muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={TT_STYLE}
                    labelFormatter={(h: number) => `${h.toString().padStart(2, "0")}:00 – ${((h + 1) % 24).toString().padStart(2, "0")}:00`}
                    formatter={(val: number, name: string) => [name === "revenue" ? fmtMoney(val) : val, name === "revenue" ? "Revenue" : "Orders"]}
                  />
                  <Bar dataKey="orders" fill={ACCENT} radius={[4, 4, 0, 0]} name="Orders" barSize={14} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Traffic Sources */}
            <div className="ana-card ana-card--half">
              <div className="ana-card__head">
                <h3 className="ana-card__title">Traffic Sources</h3>
              </div>
              {advanced.referrers.length > 0 ? (
                <div style={{ display: "flex", alignItems: "center", gap: "1.5rem" }}>
                  <div style={{ width: "50%", minWidth: 140 }}>
                    <ResponsiveContainer width="100%" height={220}>
                      <PieChart>
                        <Pie
                          data={advanced.referrers}
                          dataKey="views"
                          nameKey="source"
                          cx="50%"
                          cy="50%"
                          outerRadius={85}
                          innerRadius={50}
                          strokeWidth={0}
                          paddingAngle={2}
                        >
                          {advanced.referrers.map((_, i) => (
                            <Cell key={i} fill={COLORS[i % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={TT_STYLE} formatter={(val: number) => [fmtNum(val), "Views"]} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="ana-legend">
                    {advanced.referrers.map((r, i) => {
                      const total = advanced.referrers.reduce((s, x) => s + x.views, 0);
                      const pct = total > 0 ? ((r.views / total) * 100).toFixed(1) : "0.0";
                      return (
                        <div key={r.source} className="ana-legend__item">
                          <span className="ana-legend__dot" style={{ background: COLORS[i % COLORS.length] }} />
                          <span className="ana-legend__name" style={{ maxWidth: 120, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.source}</span>
                          <span className="ana-legend__val">{fmtNum(r.views)}</span>
                          <span className="ana-legend__pct">{pct}%</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <p style={{ color: "var(--color-text-muted)", textAlign: "center", padding: "2rem 0" }}>No traffic data yet</p>
              )}
            </div>
          </div>

          {/* ---- Row: Top Pages + Customer Insights ---- */}
          <div className="ana-row">
            {/* Top Pages */}
            <div className="ana-card ana-card--half">
              <div className="ana-card__head">
                <h3 className="ana-card__title">Top Pages</h3>
              </div>
              {advanced.topPages.length > 0 ? (
                <ResponsiveContainer width="100%" height={Math.max(200, advanced.topPages.length * 32)}>
                  <BarChart data={advanced.topPages} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-light)" horizontal={false} />
                    <XAxis type="number" stroke="var(--color-text-muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                    <YAxis
                      dataKey="path"
                      type="category"
                      width={110}
                      stroke="var(--color-text-muted)"
                      tick={{ fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip contentStyle={TT_STYLE} formatter={(val: number) => [fmtNum(val), "Views"]} />
                    <Bar dataKey="views" fill={PINK} radius={[0, 6, 6, 0]} barSize={16} name="Views" />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <p style={{ color: "var(--color-text-muted)", textAlign: "center", padding: "2rem 0" }}>No page view data yet</p>
              )}
            </div>

            {/* Customer Insights */}
            <div className="ana-card ana-card--half">
              <div className="ana-card__head">
                <h3 className="ana-card__title">Customer Insights</h3>
              </div>
              <div className="ana-customer-grid">
                <div className="ana-customer-stat">
                  <span className="ana-customer-stat__num" style={{ color: ACCENT }}>{fmtNum(advanced.customers.unique)}</span>
                  <span className="ana-customer-stat__label">Unique Customers</span>
                </div>
                <div className="ana-customer-stat">
                  <span className="ana-customer-stat__num" style={{ color: TEAL }}>{fmtNum(advanced.customers.newCustomers)}</span>
                  <span className="ana-customer-stat__label">New Customers</span>
                </div>
                <div className="ana-customer-stat">
                  <span className="ana-customer-stat__num" style={{ color: PINK }}>{fmtNum(advanced.customers.repeat)}</span>
                  <span className="ana-customer-stat__label">Repeat Customers</span>
                </div>
                <div className="ana-customer-stat">
                  <span className="ana-customer-stat__num" style={{ color: ORANGE }}>{fmtPct(advanced.customers.repeatRate)}</span>
                  <span className="ana-customer-stat__label">Repeat Rate</span>
                </div>
              </div>
              {/* Mini donut for new vs repeat */}
              {advanced.customers.unique > 0 && (
                <div style={{ display: "flex", justifyContent: "center", marginTop: 8 }}>
                  <ResponsiveContainer width={180} height={160}>
                    <PieChart>
                      <Pie
                        data={[
                          { name: "New", value: advanced.customers.newCustomers },
                          { name: "Repeat", value: advanced.customers.repeat },
                        ]}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={60}
                        innerRadius={38}
                        strokeWidth={0}
                        paddingAngle={3}
                      >
                        <Cell fill={TEAL} />
                        <Cell fill={PINK} />
                      </Pie>
                      <Tooltip contentStyle={TT_STYLE} />
                      <Legend verticalAlign="bottom" wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
