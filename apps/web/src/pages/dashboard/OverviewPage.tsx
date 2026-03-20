import { useEffect, useState, useMemo, memo, useRef } from "react";
import {
  AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  ComposedChart, Line
} from "recharts";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { useDashboard } from "../../context/DashboardContext";
import { API_BASE as API } from "../../lib/api";
import { SkeletonDashboard } from "../../components/Skeleton";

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
  background: "rgba(255,255,255,0.92)",
  backdropFilter: "blur(12px)",
  border: "1px solid var(--color-border)",
  borderRadius: 12,
  color: "var(--color-text)",
  fontSize: "0.8rem",
  boxShadow: "0 8px 32px rgba(0,0,0,0.12)",
  padding: "8px 12px",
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

/* ---------- Animated counter hook ---------- */
function useCountUp(target: number, duration = 800): number {
  const [value, setValue] = useState(0);
  const prevTarget = useRef(0);
  useEffect(() => {
    const start = prevTarget.current;
    prevTarget.current = target;
    if (target === 0 && start === 0) return;
    const startTime = performance.now();
    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
      setValue(Math.round(start + (target - start) * eased));
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [target, duration]);
  return value;
}

/* ---------- Enhanced Stat Card ---------- */
const StatCard = memo(function StatCard({ label, value, numericValue, accentColor, delay = 0 }: {
  label: string;
  value: string;
  numericValue: number;
  accentColor: string;
  delay?: number;
}) {
  const count = useCountUp(numericValue);
  const isRand = value.startsWith("R");
  const displayValue = isRand ? `R${count.toFixed(2)}` : String(count);

  return (
    <motion.div
      className="stat-card-enhanced hover-lift"
      style={{ "--stat-accent": accentColor } as React.CSSProperties}
      initial={{ opacity: 0, y: 20, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.4, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="stat-card-enhanced__label">{label}</div>
      <div className="stat-card-enhanced__value">{displayValue}</div>
    </motion.div>
  );
});

/* ---------- Quick Action ---------- */
function QuickAction({ icon, label, to, delay = 0 }: { icon: string; label: string; to: string; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      <Link to={to} className="quick-action-btn" style={{ textDecoration: "none" }}>
        <div className="quick-action-btn__icon">{icon}</div>
        <span>{label}</span>
      </Link>
    </motion.div>
  );
}

const stagger = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.08 } },
};

export function OverviewPage() {
  const vm = useDashboard();
  const { user } = useAuth();
  const [dailyRaw, setDailyRaw] = useState<{ views: { day: string; views: number }[]; orders: { day: string; orders: number; revenue: number; earnings: number }[] }>({ views: [], orders: [] });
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

  if (loading) return <SkeletonDashboard />;

  return (
    <>
      {/* Quick Actions */}
      <motion.div
        initial="hidden"
        animate="visible"
        variants={stagger}
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
          gap: "var(--space-3)",
          marginBottom: "var(--space-6)",
        }}
      >
        <QuickAction icon="🎨" label="Create Design" to="/dashboard/products/design" delay={0} />
        <QuickAction icon="🏪" label="Edit Store" to="/dashboard/storefront" delay={0.06} />
        <QuickAction icon="📊" label="Analytics" to="/dashboard/analytics" delay={0.12} />
        <QuickAction icon="💰" label="Finances" to="/dashboard/finances" delay={0.18} />
      </motion.div>

      {/* KPI Cards */}
      <div className="stats-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", marginBottom: "var(--space-6)" }}>
        <StatCard label="Page Views (30d)" value={String(summary.views_30d ?? 0)} numericValue={summary.views_30d ?? 0} accentColor={PINK} delay={0.05} />
        <StatCard label="Orders (30d)" value={String(summary.orders_30d ?? 0)} numericValue={summary.orders_30d ?? 0} accentColor={TEAL} delay={0.1} />
        <StatCard label="Revenue (30d)" value={`R${Number(summary.revenue_30d ?? 0).toFixed(2)}`} numericValue={Number(summary.revenue_30d ?? 0)} accentColor={ACCENT} delay={0.15} />
        <StatCard label="Earnings (30d)" value={`R${Number(summary.earnings_30d ?? 0).toFixed(2)}`} numericValue={Number(summary.earnings_30d ?? 0)} accentColor="#f59e0b" delay={0.2} />
        <StatCard label="Total Orders" value={String(summary.total_orders ?? vm.analytics.totalOrders)} numericValue={summary.total_orders ?? vm.analytics.totalOrders} accentColor="#3b82f6" delay={0.25} />
        <StatCard label="Products Listed" value={String(summary.product_count ?? vm.products.length)} numericValue={summary.product_count ?? vm.products.length} accentColor="#6366f1" delay={0.3} />
      </div>

      <div className="overview-charts-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-6)", marginBottom: "var(--space-6)" }}>
        {/* Page Views Chart */}
        <motion.div
          className="card card-interactive"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <h3 style={{ marginBottom: "var(--space-4)", display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: PINK, display: "inline-block" }} />
            Page Views — Last 30 Days
          </h3>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={daily} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="viewsGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={PINK} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={PINK} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" />
              <XAxis dataKey="dayLabel" stroke="var(--color-text-muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis stroke="var(--color-text-muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={TT_STYLE}
                formatter={(val: number) => [val, "Views"]}
              />
              <Area type="monotone" dataKey="views" stroke={PINK} fill="url(#viewsGrad)" strokeWidth={2.5} activeDot={{ r: 6, strokeWidth: 2, stroke: "#fff", fill: PINK }} />
            </AreaChart>
          </ResponsiveContainer>
        </motion.div>

        {/* Revenue/Orders Chart */}
        <motion.div
          className="card card-interactive"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <h3 style={{ marginBottom: "var(--space-4)", display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: ACCENT, display: "inline-block" }} />
            Revenue & Orders — Last 30 Days
          </h3>
          <ResponsiveContainer width="100%" height={260}>
            <ComposedChart data={daily} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={ACCENT} stopOpacity={0.8} />
                  <stop offset="100%" stopColor={ACCENT} stopOpacity={0.4} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" />
              <XAxis dataKey="dayLabel" stroke="var(--color-text-muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis yAxisId="left" stroke="var(--color-text-muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(v: number) => `R${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`}/>
              <YAxis yAxisId="right" orientation="right" stroke="var(--color-text-muted)" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={TT_STYLE}
                formatter={(val: number, name: string) => [name === "Revenue" ? `R${val.toFixed(2)}` : val, name]}
              />
              <Bar yAxisId="left" dataKey="revenue" fill="url(#revenueGrad)" name="Revenue" radius={[4, 4, 0, 0]} maxBarSize={40} />
              <Line yAxisId="right" type="monotone" dataKey="orders" stroke={TEAL} strokeWidth={2.5} name="Orders" dot={false} activeDot={{ r: 6, strokeWidth: 2, stroke: "#fff", fill: TEAL }} />
            </ComposedChart>
          </ResponsiveContainer>
        </motion.div>
      </div>

      <div className="overview-charts-grid" style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: "var(--space-6)" }}>
        {/* Actions & Status */}
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
          {/* Subscription & Plan */}
          <motion.div
            className="card card-interactive"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.45, duration: 0.5 }}
          >
            <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: "1.2rem" }}>🎉</span> Your Plan
            </h3>
            <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-4)", fontSize: "0.9rem" }}>
              Plan: <strong style={{ color: "var(--color-success)" }}>FREE — Unlimited Products</strong><br/>
              Products: <strong>{vm.products.length}</strong>
            </p>
            <div style={{
              padding: "0.85rem 1rem",
              background: "linear-gradient(135deg, rgba(16, 185, 129, 0.08), rgba(20, 184, 166, 0.06))",
              color: "var(--color-success)",
              borderRadius: "var(--radius-md)",
              fontSize: "0.85rem",
              border: "1px solid rgba(16, 185, 129, 0.12)",
            }}>
              Unlimited product listings. We only charge a 15% platform fee on seller markup.
            </div>
          </motion.div>

          {/* KYC Status */}
          <motion.div
            className="card card-interactive"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.55, duration: 0.5 }}
          >
            <h3 style={{ marginBottom: "var(--space-4)" }}>KYC Verification</h3>
            <div style={{ display: "flex", alignItems: "center", gap: "1rem", marginBottom: "var(--space-4)" }}>
              <div style={{
                width: 48, height: 48, borderRadius: "var(--radius-lg)",
                background: vm.kycStatus === "verified"
                  ? "linear-gradient(135deg, rgba(16, 185, 129, 0.12), rgba(20, 184, 166, 0.08))"
                  : "linear-gradient(135deg, rgba(245, 158, 11, 0.12), rgba(249, 115, 22, 0.08))",
                color: vm.kycStatus === "verified" ? "var(--color-success)" : "var(--color-warning)",
                display: "flex", alignItems: "center", justifyContent: "center",
                transition: "transform 0.3s ease",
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
              <button type="button" className="btn-outline btn-sm btn-shimmer" onClick={vm.submitKyc} style={{ width: "100%" }}>
                Submit For Verification
              </button>
            )}
          </motion.div>
        </div>

        {/* Product Analytics */}
        <motion.div
          className="card card-interactive"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5, duration: 0.5 }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-4)" }}>
            <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: "1rem" }}>📦</span> Product Performance
            </h3>
            <span className="badge badge--published" style={{ animation: "slide-up-fade 0.4s ease forwards" }}>
              {vm.products.length} Products
            </span>
          </div>

          {vm.products.length === 0 ? (
            <div className="empty-state-enhanced">
              <div className="empty-state-enhanced__icon">📦</div>
              <h4 className="empty-state-enhanced__title">No products yet</h4>
              <p className="empty-state-enhanced__desc">
                Create your first design to start selling and tracking performance.
              </p>
              <Link to="/dashboard/products/design" className="btn btn-shimmer" style={{ textDecoration: "none" }}>
                Create Your First Design
              </Link>
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="order-table responsive-table">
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
                        <td style={{ color: "var(--color-success)", fontWeight: 700 }}>R{(insight?.seller_earnings ?? 0).toFixed(2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {vm.products.length > 8 && (
                <div style={{ textAlign: "center", marginTop: "1rem" }}>
                  <Link to="/dashboard/products" style={{ color: "var(--color-primary)", fontSize: "0.9rem", textDecoration: "none", fontWeight: 600 }}>
                    View All Products →
                  </Link>
                </div>
              )}
            </div>
          )}
        </motion.div>
      </div>
    </>
  );
}
