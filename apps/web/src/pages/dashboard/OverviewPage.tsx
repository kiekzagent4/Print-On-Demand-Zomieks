import { useEffect, useState, useMemo, memo } from "react";
import {
  AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  ComposedChart, Line
} from "recharts";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { useDashboard } from "../../context/DashboardContext";
import { API_BASE as API } from "../../lib/api";

interface DailyStat { 
  day: string; 
  dayLabel: string;
  views: number; 
  orders: number; 
  revenue: number; 
  earnings: number;
}

/* ---------- Tooltip theme ---------- */
const TT_STYLE: React.CSSProperties = {
  background: "var(--color-surface)",
  border: "1px solid var(--color-border)",
  borderRadius: 10,
  color: "var(--color-text)",
  fontSize: "0.8rem",
  boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
};

const ACCENT = "#7b2cbf";
const TEAL = "#14b8a6";
const PINK = "#ec4899";

/* ---------- Format helpers ---------- */
const shortDate = (d: string) => {
  const dt = new Date(d);
  return dt.toLocaleDateString("en-ZA", { month: "short", day: "numeric" });
};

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

/* P19: Memoize KPI Stat Card to avoid re-renders when sibling charts update */
const StatCard = memo(function StatCard({ label, value, iconColor }: { label: string; value: string; iconColor: string }) {
  return (
    <div className="stat-card" style={{ borderLeft: `4px solid ${iconColor}` }}>
      <div className="stat-card__label">{label}</div>
      <div className="stat-card__value" style={{ fontSize: "1.4rem" }}>{value}</div>
    </div>
  );
});

export function OverviewPage() {
  const vm = useDashboard();
  const { user } = useAuth();
  const [dailyRaw, setDailyRaw] = useState<{ views: any[]; orders: any[] }>({ views: [], orders: [] });
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const headers = getAuthHeaders(user);
    Promise.all([
      fetch(`${API}/seller/analytics/daily?days=30`, { headers }).then((r) => r.json()),
      fetch(`${API}/seller/analytics/summary`, { headers }).then((r) => r.json()),
    ])
      .then(([dailyData, summaryData]) => {
        setDailyRaw({ views: dailyData.views || [], orders: dailyData.orders || [] });
        setSummary(summaryData.summary || {});
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  /* ---- Build Zero-Filled Daily Data ---- */
  const dateRange = useMemo(() => buildDateRange(30), []);

  const daily = useMemo(() => {
    const map = new Map<string, DailyStat>();
    
    // Initialize with zeros
    for (const day of dateRange) {
      map.set(day, { 
        day, 
        dayLabel: shortDate(day),
        views: 0, 
        orders: 0, 
        revenue: 0, 
        earnings: 0 
      });
    }

    // Merge actual data
    for (const v of dailyRaw.views) {
      const existing = map.get(v.day);
      if (existing) existing.views = v.views;
    }
    for (const o of dailyRaw.orders) {
      const existing = map.get(o.day);
      if (existing) {
        existing.orders = o.orders;
        existing.revenue = o.revenue;
        existing.earnings = o.earnings;
      }
    }

    return [...map.values()].sort((a, b) => a.day.localeCompare(b.day));
  }, [dateRange, dailyRaw]);

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Dashboard Overview</h1>
        <p className="page-header__subtitle">
          Welcome back! Here's a snapshot of your store performance.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="stats-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        <StatCard label="Page Views (30d)" value={String(summary.views_30d ?? 0)} iconColor={PINK} />
        <StatCard label="Orders (30d)" value={String(summary.orders_30d ?? 0)} iconColor={TEAL} />
        <StatCard label="Revenue (30d)" value={`R${Number(summary.revenue_30d ?? 0).toFixed(2)}`} iconColor={ACCENT} />
        <StatCard label="Earnings (30d)" value={`R${Number(summary.earnings_30d ?? 0).toFixed(2)}`} iconColor="#f59e0b" />
        <StatCard label="Total Orders" value={String(summary.total_orders ?? vm.analytics.totalOrders)} iconColor="#3b82f6" />
        <StatCard label="Products Listed" value={String(summary.product_count ?? vm.products.length)} iconColor="#6366f1" />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-6)", marginBottom: "var(--space-6)" }}>
        {/* Page Views Chart */}
        <div className="card">
          <h3 style={{ marginBottom: "var(--space-4)" }}>Page Views — Last 30 Days</h3>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={daily} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="viewsGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={PINK} stopOpacity={0.4} />
                  <stop offset="95%" stopColor={PINK} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-light)" />
              <XAxis dataKey="dayLabel" stroke="var(--color-text-muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis stroke="var(--color-text-muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={TT_STYLE}
                formatter={(val: number) => [val, "Views"]}
              />
              <Area type="monotone" dataKey="views" stroke={PINK} fill="url(#viewsGrad)" strokeWidth={2} activeDot={{ r: 5, strokeWidth: 0 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Revenue/Orders Chart */}
        <div className="card">
          <h3 style={{ marginBottom: "var(--space-4)" }}>Revenue & Orders — Last 30 Days</h3>
          <ResponsiveContainer width="100%" height={260}>
            <ComposedChart data={daily} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-light)" />
              <XAxis dataKey="dayLabel" stroke="var(--color-text-muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis yAxisId="left" stroke="var(--color-text-muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(v: number) => `R${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`}/>
              <YAxis yAxisId="right" orientation="right" stroke="var(--color-text-muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={TT_STYLE}
                formatter={(val: number, name: string) => [name === "Revenue" ? `R${val.toFixed(2)}` : val, name]}
              />
              <Bar yAxisId="left" dataKey="revenue" fill={ACCENT} name="Revenue" radius={[2, 2, 0, 0]} maxBarSize={40} />
              <Line yAxisId="right" type="monotone" dataKey="orders" stroke={TEAL} strokeWidth={2} name="Orders" dot={false} activeDot={{ r: 5, strokeWidth: 0 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: "var(--space-6)" }}>
        {/* Actions & Status */}
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
          {/* Subscription & Plan */}
          <div className="card">
            <h3>Subscription</h3>
            <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-4)", fontSize: "0.9rem" }}>
              Current plan: <strong style={{ color: "var(--color-primary)" }}>{vm.planCode.toUpperCase()}</strong><br/>
              Listing usage: <strong>{vm.products.length}/{vm.listingLimit}</strong>
            </p>
            {vm.products.length >= vm.listingLimit && (
              <div style={{ padding: "0.5rem", background: "var(--color-danger-light)", color: "var(--color-danger)", borderRadius: "var(--radius-md)", fontSize: "0.8rem", marginBottom: "1rem" }}>
                You have reached your listing limit. Upgrade your plan to add more products.
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
              <button type="button" className="btn-primary btn-sm" onClick={() => vm.upgradePlan("monthly")} style={{ width: "100%" }}>
                Upgrade Monthly
              </button>
              <button type="button" className="btn-outline btn-sm" onClick={() => vm.upgradePlan("yearly")} style={{ width: "100%" }}>
                Upgrade Annual
              </button>
            </div>
          </div>

          {/* KYC Status */}
          <div className="card">
            <h3 style={{ marginBottom: "var(--space-4)" }}>KYC Verification</h3>
            <div style={{ display: "flex", alignItems: "center", gap: "1rem", marginBottom: "var(--space-4)" }}>
              <div style={{ 
                width: 48, height: 48, borderRadius: "50%", 
                background: vm.kycStatus === "verified" ? "var(--color-success-light)" : "var(--color-warning-light)",
                color: vm.kycStatus === "verified" ? "var(--color-success)" : "var(--color-warning)",
                display: "flex", alignItems: "center", justifyContent: "center"
              }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  {vm.kycStatus === "verified" 
                    ? <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4L12 14.01l-3-3" />
                    : <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />}
                </svg>
              </div>
              <div>
                <p style={{ margin: 0, fontWeight: 600 }}>Account Status</p>
                <span className={`badge badge--${vm.kycStatus === "verified" ? "published" : "pending"}`} style={{ marginTop: "0.2rem", display: "inline-block" }}>
                  {vm.kycStatus}
                </span>
              </div>
            </div>
            {vm.kycStatus !== "verified" && (
              <button type="button" className="btn-outline btn-sm" onClick={vm.submitKyc} style={{ width: "100%" }}>
                Submit For Verification
              </button>
            )}
          </div>
        </div>

        {/* Product Analytics */}
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-4)" }}>
            <h3 style={{ margin: 0 }}>Product Performance</h3>
            <span className="badge badge--published">{vm.products.length} Products</span>
          </div>
          
          {vm.products.length === 0 ? (
            <div style={{ padding: "3rem 1rem", textAlign: "center", background: "var(--color-surface-hover)", borderRadius: "var(--radius-lg)" }}>
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--color-text-muted)" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.5, margin: "0 auto 1rem" }}>
                <path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z" />
                <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                <line x1="12" y1="22.08" x2="12" y2="12" />
              </svg>
              <p style={{ color: "var(--color-text-muted)", margin: "0 0 1rem" }}>
                No products yet. Create your first design to start selling.
              </p>
              <a href="/products" className="btn-primary btn-sm" style={{ display: "inline-block", textDecoration: "none" }}>
                Create Product
              </a>
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="order-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Status</th>
                    <th>Sale Price</th>
                    <th>Orders</th>
                    <th>Gross Sales</th>
                    <th>Earnings</th>
                  </tr>
                </thead>
                <tbody>
                  {vm.products.slice(0, 8).map((p) => {
                    const insight = vm.productInsights[p.id];
                    const salePrice = p.basePrice + p.markup;
                    return (
                      <tr key={p.id}>
                        <td style={{ fontWeight: 600 }}>
                          {p.name}
                        </td>
                        <td>
                          <span className={`badge badge--${p.status || "draft"}`}>
                            {p.status || "draft"}
                          </span>
                        </td>
                        <td>R{salePrice.toFixed(2)}</td>
                        <td>{insight?.order_count ?? 0}</td>
                        <td>R{(insight?.gross_sales ?? 0).toFixed(2)}</td>
                        <td style={{ color: "var(--color-success)", fontWeight: 600 }}>R{(insight?.seller_earnings ?? 0).toFixed(2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {vm.products.length > 8 && (
                <div style={{ textAlign: "center", marginTop: "1rem" }}>
                  <a href="/products" style={{ color: "var(--color-primary)", fontSize: "0.9rem", textDecoration: "none", fontWeight: 600 }}>
                    View All Products &rarr;
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
