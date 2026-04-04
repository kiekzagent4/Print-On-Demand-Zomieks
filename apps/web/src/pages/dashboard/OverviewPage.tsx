import { useEffect, useState, useMemo, memo, useRef, useCallback } from "react";
import { EditableValue } from "../../components/EditableValue";
import { SandboxChartEditor } from "../../components/SandboxChartEditor";
import {
  AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  ComposedChart, Line
} from "recharts";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useDashboard } from "../../context/DashboardContext";
import { API_BASE as API, authFetch } from "../../lib/api";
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
const StatCard = memo(function StatCard({ label, value, numericValue, accentColor, delay = 0, editableNode }: {
  label: string;
  value: string;
  numericValue: number;
  accentColor: string;
  delay?: number;
  editableNode?: React.ReactNode;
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
      <div className="stat-card-enhanced__value">{editableNode || displayValue}</div>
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
    Promise.all([
      authFetch(`${API}/seller/analytics/daily?days=30`).then((r) => r.json()),
      authFetch(`${API}/seller/analytics/summary`).then((r) => r.json()),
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

      {/* KPI Cards — sandbox sellers can double-click to edit values */}
      <div className="stats-grid" style={{ marginBottom: "var(--space-6)" }}>
        <StatCard label="Page Views (30d)" value={String(summary.views_30d ?? 0)} numericValue={summary.views_30d ?? 0} accentColor={PINK} delay={0.05} editableNode={<EditableValue section="analytics" field="views30d" value={summary.views_30d ?? 0} onSaved={(v) => setSummary((s) => ({ ...s, views_30d: v }))}>{summary.views_30d ?? 0}</EditableValue>} />
        <StatCard label="Orders (30d)" value={String(summary.orders_30d ?? 0)} numericValue={summary.orders_30d ?? 0} accentColor={TEAL} delay={0.1} editableNode={<EditableValue section="analytics" field="totalOrders" value={summary.orders_30d ?? 0} onSaved={(v) => setSummary((s) => ({ ...s, orders_30d: v }))}>{summary.orders_30d ?? 0}</EditableValue>} />
        <StatCard label="Revenue (30d)" value={`R${Number(summary.revenue_30d ?? 0).toFixed(2)}`} numericValue={Number(summary.revenue_30d ?? 0)} accentColor={ACCENT} delay={0.15} editableNode={<EditableValue section="analytics" field="totalRevenue" value={Number(summary.revenue_30d ?? 0)} onSaved={(v) => setSummary((s) => ({ ...s, revenue_30d: v }))}>{`R${Number(summary.revenue_30d ?? 0).toFixed(2)}`}</EditableValue>} />
        <StatCard label="Earnings (30d)" value={`R${Number(summary.earnings_30d ?? 0).toFixed(2)}`} numericValue={Number(summary.earnings_30d ?? 0)} accentColor="#f59e0b" delay={0.2} editableNode={<EditableValue section="analytics" field="totalEarnings" value={Number(summary.earnings_30d ?? 0)} onSaved={(v) => setSummary((s) => ({ ...s, earnings_30d: v }))}>{`R${Number(summary.earnings_30d ?? 0).toFixed(2)}`}</EditableValue>} />
        <StatCard label="Total Orders" value={String(summary.total_orders ?? 0)} numericValue={summary.total_orders ?? 0} accentColor="#3b82f6" delay={0.25} editableNode={<EditableValue section="analytics" field="totalOrders" value={summary.total_orders ?? 0} onSaved={(v) => setSummary((s) => ({ ...s, total_orders: v }))}>{summary.total_orders ?? 0}</EditableValue>} />
        <StatCard label="Products Listed" value={String(summary.product_count ?? vm.products.length)} numericValue={summary.product_count ?? vm.products.length} accentColor="#6366f1" delay={0.3} editableNode={<EditableValue section="analytics" field="totalProducts" value={summary.product_count ?? vm.products.length} onSaved={(v) => setSummary((s) => ({ ...s, product_count: v }))}>{summary.product_count ?? vm.products.length}</EditableValue>} />
      </div>

      <div className="overview-charts-grid" style={{ display: "grid", gap: "var(--space-6)", marginBottom: "var(--space-6)" }}>
        {/* Page Views Chart */}
        <SandboxChartEditor data={daily.map((d) => ({ date: d.dayLabel || "", views: d.views, orders: d.orders || 0, revenue: d.revenue || 0 }))} label="Page Views & Revenue Chart Data" onSaved={() => { /* saved — chart updates on next page visit */ }}>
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
        </SandboxChartEditor>

        {/* Revenue/Orders Chart */}
        <SandboxChartEditor data={daily.map((d) => ({ date: d.dayLabel || "", views: d.views, orders: d.orders || 0, revenue: d.revenue || 0 }))} label="Revenue & Orders Chart Data" onSaved={() => { /* saved — chart updates on next page visit */ }}>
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
        </SandboxChartEditor>
      </div>

      <div className="overview-charts-grid overview-charts-grid--sidebar" style={{ display: "grid", gap: "var(--space-6)" }}>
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
              Plan: <strong style={{ color: "var(--color-success)" }}>{vm.planCode === "pro" ? "PRO" : "FREE"} — {vm.listingLimit} Product Listings</strong><br/>
              Products: <strong>{vm.products.length}/{vm.listingLimit}</strong>
            </p>
            <div style={{
              padding: "0.85rem 1rem",
              background: "linear-gradient(135deg, rgba(16, 185, 129, 0.08), rgba(20, 184, 166, 0.06))",
              color: "var(--color-success)",
              borderRadius: "var(--radius-md)",
              fontSize: "0.85rem",
              border: "1px solid rgba(16, 185, 129, 0.12)",
            }}>
              {vm.planCode === "pro"
                ? "Pro plan with extended listings. 15% platform fee on seller markup."
                : `Free plan with ${vm.listingLimit} product listings. 15% platform fee on seller markup. Upgrade to Pro for more.`}
            </div>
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
