import { useEffect, useState } from "react";
import {
  AreaChart, Area, BarChart, Bar, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { API_BASE as API } from "../../lib/api";

interface DailyStat {
  day: string;
  views?: number;
  orders?: number;
  revenue?: number;
  platform_fees?: number;
  signups?: number;
}

export function AdminDashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [daily, setDaily] = useState<DailyStat[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const headers = getAuthHeaders(user);
    Promise.all([
      fetch(`${API}/admin/analytics/summary`, { headers }).then((r) => r.json()),
      fetch(`${API}/admin/analytics/daily?days=30`, { headers }).then((r) => r.json()),
    ])
      .then(([summaryData, dailyData]) => {
        setSummary(summaryData.summary || {});
        // merge views, orders, signups into one array
        const map = new Map<string, DailyStat>();
        for (const v of dailyData.views || []) {
          const d: DailyStat = map.get(v.day) || { day: v.day };
          d.views = v.views;
          map.set(v.day, d);
        }
        for (const o of dailyData.orders || []) {
          const d: DailyStat = map.get(o.day) || { day: o.day };
          d.orders = o.orders;
          d.revenue = o.revenue;
          d.platform_fees = o.platform_fees;
          map.set(o.day, d);
        }
        for (const s of dailyData.signups || []) {
          const d: DailyStat = map.get(s.day) || { day: s.day };
          d.signups = s.signups;
          map.set(s.day, d);
        }
        setDaily([...map.values()].sort((a, b) => a.day.localeCompare(b.day)));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  const kpi = (label: string, value: string) => (
    <div className="stat-card">
      <div className="stat-card__label">{label}</div>
      <div className="stat-card__value">{value}</div>
    </div>
  );

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Admin Dashboard</h1>
        <p className="page-header__subtitle">
          Platform-wide analytics and oversight.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="stats-grid">
        {kpi("Total Sellers", String(summary.total_sellers ?? 0))}
        {kpi("New Sellers (30d)", String(summary.new_sellers_30d ?? 0))}
        {kpi("Total Orders", String(summary.total_orders ?? 0))}
        {kpi("Orders (30d)", String(summary.orders_30d ?? 0))}
        {kpi("Total Revenue", `R${Number(summary.total_revenue ?? 0).toFixed(2)}`)}
        {kpi("Revenue (30d)", `R${Number(summary.revenue_30d ?? 0).toFixed(2)}`)}
        {kpi("Platform Fees", `R${Number(summary.total_platform_fees ?? 0).toFixed(2)}`)}
        {kpi("Page Views (30d)", String(summary.views_30d ?? 0))}
      </div>

      {/* Page Views Chart */}
      <div className="card" style={{ marginBottom: "var(--space-6)" }}>
        <h3 style={{ marginBottom: "var(--space-4)" }}>Platform Page Views — 30 Days</h3>
        {loading ? (
          <p className="text-muted">Loading analytics…</p>
        ) : daily.length === 0 ? (
          <p className="text-muted">No data yet.</p>
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={daily}>
              <defs>
                <linearGradient id="adminViewsGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey="day" tick={{ fill: "#94a3b8", fontSize: 11 }} tickFormatter={(v: string) => v.slice(5)} />
              <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
              <Tooltip
                contentStyle={{ background: "#1e1e2e", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8 }}
                labelStyle={{ color: "#e2e8f0" }}
              />
              <Area type="monotone" dataKey="views" stroke="#6366f1" fill="url(#adminViewsGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Revenue & Orders Chart */}
      <div className="card" style={{ marginBottom: "var(--space-6)" }}>
        <h3 style={{ marginBottom: "var(--space-4)" }}>Revenue & Platform Fees — 30 Days</h3>
        {loading ? (
          <p className="text-muted">Loading…</p>
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={daily}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey="day" tick={{ fill: "#94a3b8", fontSize: 11 }} tickFormatter={(v: string) => v.slice(5)} />
              <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
              <Tooltip
                contentStyle={{ background: "#1e1e2e", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8 }}
                labelStyle={{ color: "#e2e8f0" }}
              />
              <Bar dataKey="revenue" fill="#8b5cf6" name="Revenue (R)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="platform_fees" fill="#22d3ee" name="Platform Fees (R)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Signups Chart */}
      <div className="card" style={{ marginBottom: "var(--space-6)" }}>
        <h3 style={{ marginBottom: "var(--space-4)" }}>New Seller Signups — 30 Days</h3>
        {loading ? (
          <p className="text-muted">Loading…</p>
        ) : (
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={daily}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey="day" tick={{ fill: "#94a3b8", fontSize: 11 }} tickFormatter={(v: string) => v.slice(5)} />
              <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} allowDecimals={false} />
              <Tooltip
                contentStyle={{ background: "#1e1e2e", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8 }}
                labelStyle={{ color: "#e2e8f0" }}
              />
              <Line type="monotone" dataKey="signups" stroke="#f472b6" strokeWidth={2} dot={{ fill: "#f472b6", r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Quick Links */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "var(--space-4)" }}>
        <div className="card" style={{ textAlign: "center" }}>
          <div style={{ fontSize: "2rem", marginBottom: "var(--space-2)" }}>🏷️</div>
          <h3>Product Pricing</h3>
          <p style={{ color: "var(--color-text-secondary)", fontSize: "0.9rem" }}>
            Set base prices for products on the platform.
          </p>
          <a href="/admin/products" style={{ fontWeight: 600 }}>Manage →</a>
        </div>
        <div className="card" style={{ textAlign: "center" }}>
          <div style={{ fontSize: "2rem", marginBottom: "var(--space-2)" }}>📋</div>
          <h3>KYC Review</h3>
          <p style={{ color: "var(--color-text-secondary)", fontSize: "0.9rem" }}>
            Review and approve seller verification requests.
          </p>
          <a href="/admin/kyc" style={{ fontWeight: 600 }}>Review →</a>
        </div>
        <div className="card" style={{ textAlign: "center" }}>
          <div style={{ fontSize: "2rem", marginBottom: "var(--space-2)" }}>📦</div>
          <h3>Orders & Print Files</h3>
          <p style={{ color: "var(--color-text-secondary)", fontSize: "0.9rem" }}>
            Manage orders and download print-ready files.
          </p>
          <a href="/admin/orders" style={{ fontWeight: 600 }}>View →</a>
        </div>
        <div className="card" style={{ textAlign: "center" }}>
          <div style={{ fontSize: "2rem", marginBottom: "var(--space-2)" }}>⚙️</div>
          <h3>Settings</h3>
          <p style={{ color: "var(--color-text-secondary)", fontSize: "0.9rem" }}>
            Platform fees, hold period, and configuration.
          </p>
          <a href="/admin/settings" style={{ fontWeight: 600 }}>Configure →</a>
        </div>
      </div>
    </>
  );
}
