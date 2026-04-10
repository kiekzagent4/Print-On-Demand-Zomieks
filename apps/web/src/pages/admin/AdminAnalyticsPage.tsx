import { useEffect, useState, useMemo } from "react";
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { useAuth } from "../../context/AuthContext";
import { authFetch } from "../../lib/api";
import { API_BASE as API } from "../../lib/api";

interface KpiData {
  growth: {
    totalSellers: number;
    sellerGrowth: number;
    totalBuyers: number;
    totalOrders: number;
    orderGrowth: number;
    gmv: number;
  };
  ratios: {
    conversionRate: number;
    avgOrderValue: number;
    ordersPerSeller: number;
    sellerActivationRate: number;
  };
  revenueTrend: Array<{ day: string; revenue: number; orders: number }>;
  sellerTrend: Array<{ day: string; signups: number }>;
  ordersByStatus: Array<{ status: string; count: number }>;
  topSellers: Array<{ id: string; name: string; revenue: number; orders: number }>;
  topProducts: Array<{ name: string; sales: number; revenue: number }>;
}

const R = (n: number) => `R ${n.toFixed(2)}`;
const PIE_COLORS = ["#8b5cf6", "#06b6d4", "#10b981", "#f59e0b", "#ef4444", "#ec4899", "#6366f1", "#14b8a6"];

const STATUS_LABELS: Record<string, string> = {
  paid: "Paid",
  completed: "Completed",
  shipped: "Shipped",
  delivered: "Delivered",
  payment_failed: "Failed",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

export function AdminAnalyticsPage() {
  const { user } = useAuth();
  const [data, setData] = useState<KpiData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Auth handled by authFetch cookies
    authFetch(`${API}/admin/analytics/kpis`, {})
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setData(d))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [user]);

  const tooltipStyle = useMemo(() => ({
    contentStyle: {
      background: "rgba(255,255,255,0.85)",
      backdropFilter: "blur(12px)",
      WebkitBackdropFilter: "blur(12px)",
      border: "1px solid rgba(0,0,0,0.06)",
      borderRadius: 12,
      boxShadow: "0 4px 20px rgba(0,0,0,0.08)",
    },
    labelStyle: { color: "#1e293b", fontWeight: 600 as const },
  }), []);

  if (loading) {
    return (
      <>
        <div className="page-header">
          <h1 className="page-header__title">Platform Analytics</h1>
          <p className="page-header__subtitle">KPIs and growth metrics for scaling.</p>
        </div>
        <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-12)" }}>
          <div className="spinner" />
        </div>
      </>
    );
  }

  if (!data) {
    return (
      <>
        <div className="page-header">
          <h1 className="page-header__title">Platform Analytics</h1>
          <p className="page-header__subtitle">KPIs and growth metrics for scaling.</p>
        </div>
        <div className="empty-state">
          <div className="empty-state__icon">--</div>
          <h3 className="empty-state__title">Failed to load analytics data</h3>
        </div>
      </>
    );
  }

  const { growth, ratios, revenueTrend, sellerTrend, ordersByStatus, topSellers, topProducts } = data;

  const fmtGrowth = (pct: number) => {
    if (pct === 0) return "0%";
    const sign = pct > 0 ? "+" : "";
    return `${sign}${pct.toFixed(1)}%`;
  };

  const growthCards = [
    { label: "Total Sellers", value: String(growth.totalSellers), sub: `${fmtGrowth(growth.sellerGrowth)} growth (30d)`, color: "#7b2cbf" },
    { label: "Total Buyers", value: String(growth.totalBuyers), sub: "Unique emails", color: "#06b6d4" },
    { label: "Total Orders", value: String(growth.totalOrders), sub: `${fmtGrowth(growth.orderGrowth)} growth (30d)`, color: "#f59e0b" },
    { label: "GMV", value: R(growth.gmv), sub: "Gross Merchandise Value", color: "#10b981" },
  ];

  const ratioCards = [
    { label: "Conversion Rate", value: `${ratios.conversionRate.toFixed(2)}%`, sub: "Orders / Page Views (30d)", color: "#8b5cf6" },
    { label: "Avg Order Value", value: R(ratios.avgOrderValue), sub: "All completed orders", color: "#06b6d4" },
    { label: "Orders / Seller", value: ratios.ordersPerSeller.toFixed(1), sub: "All time ratio", color: "#f59e0b" },
    { label: "Seller Activation", value: `${ratios.sellerActivationRate.toFixed(1)}%`, sub: "Sellers with 1+ published product", color: "#10b981" },
  ];

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Platform Analytics</h1>
        <p className="page-header__subtitle">
          KPIs and growth metrics for scaling.
        </p>
      </div>

      {/* Growth Metrics */}
      <h3 style={{ margin: "0 0 var(--space-3)", fontSize: "1rem", fontWeight: 600 }}>Growth Metrics</h3>
      <div className="stats-grid" style={{ marginBottom: "var(--space-6)" }}>
        {growthCards.map((c) => (
          <div className="stat-card" key={c.label}>
            <div className="stat-card__label">{c.label}</div>
            <div className="stat-card__value" style={{ color: c.color }}>{c.value}</div>
            <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginTop: 4 }}>{c.sub}</div>
          </div>
        ))}
      </div>

      {/* Key Ratios */}
      <h3 style={{ margin: "0 0 var(--space-3)", fontSize: "1rem", fontWeight: 600 }}>Key Ratios</h3>
      <div className="stats-grid" style={{ marginBottom: "var(--space-6)" }}>
        {ratioCards.map((c) => (
          <div className="stat-card" key={c.label}>
            <div className="stat-card__label">{c.label}</div>
            <div className="stat-card__value" style={{ color: c.color }}>{c.value}</div>
            <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginTop: 4 }}>{c.sub}</div>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 400px), 1fr))", gap: "var(--space-4)", marginBottom: "var(--space-6)" }}>
        {/* Revenue Trend */}
        <div className="card" style={{ gridColumn: "1 / -1" }}>
          <h3 style={{ margin: "0 0 var(--space-4)" }}>Revenue Trend (Last 30 Days)</h3>
          {revenueTrend.length === 0 ? (
            <p style={{ color: "var(--color-text-muted)", textAlign: "center", padding: "var(--space-8)" }}>No data yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={revenueTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" />
                <XAxis dataKey="day" tick={{ fill: "#6b7581", fontSize: 11 }} tickFormatter={(v: string) => v.slice(5)} />
                <YAxis tick={{ fill: "#6b7581", fontSize: 11 }} />
                <Tooltip {...tooltipStyle} formatter={(value: number, name: string) => name === "revenue" ? R(value) : value} />
                <Legend />
                <Line type="monotone" dataKey="revenue" stroke="#8b5cf6" strokeWidth={2.5} name="Revenue (R)" dot={{ fill: "#8b5cf6", r: 3, strokeWidth: 0 }} />
                <Line type="monotone" dataKey="orders" stroke="#06b6d4" strokeWidth={2} name="Orders" dot={{ fill: "#06b6d4", r: 3, strokeWidth: 0 }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* New Sellers Trend */}
        <div className="card">
          <h3 style={{ margin: "0 0 var(--space-4)" }}>New Sellers (Last 30 Days)</h3>
          {sellerTrend.length === 0 ? (
            <p style={{ color: "var(--color-text-muted)", textAlign: "center", padding: "var(--space-8)" }}>No data yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={sellerTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" />
                <XAxis dataKey="day" tick={{ fill: "#6b7581", fontSize: 10 }} tickFormatter={(v: string) => v.slice(5)} />
                <YAxis tick={{ fill: "#6b7581", fontSize: 10 }} allowDecimals={false} />
                <Tooltip {...tooltipStyle} />
                <Bar dataKey="signups" fill="#ec4899" name="New Sellers" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Orders by Status */}
        <div className="card">
          <h3 style={{ margin: "0 0 var(--space-4)" }}>Orders by Status</h3>
          {ordersByStatus.length === 0 ? (
            <p style={{ color: "var(--color-text-muted)", textAlign: "center", padding: "var(--space-8)" }}>No data yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={ordersByStatus.map((s) => ({ name: STATUS_LABELS[s.status] || s.status, value: Number(s.count) }))}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={3}
                  dataKey="value"
                  label={({ name, percent }: { name: string; percent: number }) => `${name} ${(percent * 100).toFixed(0)}%`}
                >
                  {ordersByStatus.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip {...tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Top Performers */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 400px), 1fr))", gap: "var(--space-4)" }}>
        {/* Top Sellers */}
        <div className="card" style={{ overflow: "auto" }}>
          <h3 style={{ margin: "0 0 var(--space-3)" }}>Top 5 Sellers by Revenue</h3>
          {topSellers.length === 0 ? (
            <p style={{ color: "var(--color-text-muted)", textAlign: "center", padding: "var(--space-4)" }}>No data yet.</p>
          ) : (
            <table className="order-table" style={{ fontSize: "0.85rem" }}>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Store</th>
                  <th>Revenue</th>
                  <th>Orders</th>
                </tr>
              </thead>
              <tbody>
                {topSellers.map((s, i) => (
                  <tr key={s.id}>
                    <td data-label="#" style={{ fontWeight: 600, color: "#8b5cf6" }}>{i + 1}</td>
                    <td data-label="Store">{s.name || s.id}</td>
                    <td data-label="Revenue" style={{ fontWeight: 600 }}>{R(Number(s.revenue))}</td>
                    <td data-label="Orders">{s.orders}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Top Products */}
        <div className="card" style={{ overflow: "auto" }}>
          <h3 style={{ margin: "0 0 var(--space-3)" }}>Top 5 Products by Sales</h3>
          {topProducts.length === 0 ? (
            <p style={{ color: "var(--color-text-muted)", textAlign: "center", padding: "var(--space-4)" }}>No data yet.</p>
          ) : (
            <table className="order-table" style={{ fontSize: "0.85rem" }}>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Product</th>
                  <th>Sales</th>
                  <th>Revenue</th>
                </tr>
              </thead>
              <tbody>
                {topProducts.map((p, i) => (
                  <tr key={p.name}>
                    <td data-label="#" style={{ fontWeight: 600, color: "#06b6d4" }}>{i + 1}</td>
                    <td data-label="Product">{p.name}</td>
                    <td data-label="Sales" style={{ fontWeight: 600 }}>{p.sales}</td>
                    <td data-label="Revenue">{R(Number(p.revenue))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}
