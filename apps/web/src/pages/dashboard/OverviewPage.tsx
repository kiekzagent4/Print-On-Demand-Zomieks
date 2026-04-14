import { useEffect, useState, useMemo, memo, useRef, useCallback } from "react";
import { EditableValue } from "../../components/EditableValue";
import { SandboxChartEditor } from "../../components/SandboxChartEditor";
import {
  AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  ComposedChart, Line
} from "recharts";
import { motion } from "framer-motion";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useDashboard } from "../../context/DashboardContext";
import { API_BASE as API, authFetch } from "../../lib/api";
import { SkeletonDashboard } from "../../components/Skeleton";
import { FirstSaleSuccessPanel } from "../../components/FirstSaleSuccessPanel";
import { EmptyState } from "../../components/EmptyState";
import { tokens, brandGradient } from "../../styles/tokens";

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

/* These three constants are the chart-series palette used across the
   overview page. They now resolve from the tokens module so a brand
   refresh is a one-line change in tokens.ts. */
const ACCENT = tokens.colors.primary;
const TEAL = tokens.colors.teal;
/* Chart accent for "page views" — kept distinct from the success
   green and brand purple. The pink hue isn't in the named token
   palette (it's chart-specific), so we reference the existing chart
   ramp value verbatim and call it out here. */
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

/* ---------- localStorage helpers for dismissals (per-user, 30-day expiry) ---------- */
const ONBOARDING_DISMISSED_KEY = "zomieks_onboarding_dismissed";
const ALERT_DISMISSED_PREFIX = "zomieks_alert_dismissed_";
const DISMISS_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function userKey(key: string, userId?: string): string {
  return userId ? `${key}_${userId}` : key;
}

function isDismissed(key: string): boolean {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return false;
    if (raw === "1") return true; // legacy format
    const parsed = JSON.parse(raw) as { ts?: number };
    if (parsed.ts && Date.now() - parsed.ts > DISMISS_EXPIRY_MS) {
      localStorage.removeItem(key);
      return false;
    }
    return true;
  } catch { return false; }
}
function setDismissed(key: string) {
  try { localStorage.setItem(key, JSON.stringify({ ts: Date.now() })); } catch { /* ignore */ }
}

/* ---------- (Old OnboardingChecklist removed — replaced by /dashboard/onboarding wizard) ---------- */

/* ---------- Engagement Alert ---------- */
const EngagementAlert = memo(function EngagementAlert({
  message,
  storageKey,
  action,
}: {
  message: string;
  storageKey: string;
  action?: { label: string; onClick: () => void };
}) {
  const [dismissed, setDismissedState] = useState(() => isDismissed(storageKey));
  if (dismissed) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        padding: "12px 16px",
        marginBottom: "var(--space-3)",
        borderRadius: "var(--radius-md, 10px)",
        background: "linear-gradient(135deg, rgba(123,44,191,0.06), rgba(99,102,241,0.05))",
        border: "1px solid rgba(123,44,191,0.12)",
        fontSize: "0.88rem",
        color: "var(--color-text)",
      }}
    >
      <span style={{ flex: 1 }}>{message}</span>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
        {action && (
          <button
            onClick={action.onClick}
            style={{
              padding: "6px 14px",
              borderRadius: "var(--radius-sm, 6px)",
              border: "none",
              background: ACCENT,
              color: "#fff",
              fontSize: "0.82rem",
              fontWeight: 600,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            {action.label}
          </button>
        )}
        <button
          onClick={() => { setDismissed(storageKey); setDismissedState(true); }}
          style={{
            background: "none",
            border: "none",
            cursor: "pointer",
            color: "var(--color-text-muted)",
            fontSize: "1rem",
            padding: "2px 6px",
          }}
          title="Dismiss"
        >
          ✕
        </button>
      </div>
    </motion.div>
  );
});

export function OverviewPage() {
  const vm = useDashboard();
  const { user } = useAuth();
  const [dailyRaw, setDailyRaw] = useState<{ views: { day: string; views: number }[]; orders: { day: string; orders: number; revenue: number; earnings: number }[] }>({ views: [], orders: [] });
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [affiliateStats, setAffiliateStats] = useState<{ totalReferred: number; totalSubscribed: number; totalEarnings: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const uid = user?.id;
  const [onboardingDismissed, setOnboardingDismissed] = useState(() => isDismissed(userKey(ONBOARDING_DISMISSED_KEY, uid)));
  const isSandboxMode = !!user?.isSandbox;

  useEffect(() => {
    Promise.all([
      authFetch(`${API}/seller/analytics/daily?days=30`).then((r) => r.json()),
      authFetch(`${API}/seller/analytics/summary`).then((r) => r.json()),
      authFetch(`${API}/seller/affiliate/stats`).then((r) => r.ok ? r.json() : null).catch(() => null),
    ])
      .then(([dailyData, summaryData, affData]) => {
        setDailyRaw({ views: dailyData.views || [], orders: dailyData.orders || [] });
        setSummary(summaryData.summary || {});
        if (affData) setAffiliateStats({ totalReferred: affData.totalReferred, totalSubscribed: affData.totalSubscribed, totalEarnings: affData.totalEarnings });
      })
      .catch((err) => console.error("[OverviewPage] analytics fetch failed:", err))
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

  /* ---- Onboarding wizard redirect ---- */
  const navigate = useNavigate();
  const needsOnboarding = !isSandboxMode && user && !user.onboardingCompletedAt;
  const showOnboardingBanner = needsOnboarding && vm.products.length > 0;

  useEffect(() => {
    if (needsOnboarding && vm.products.length === 0 && !vm.loadingProducts) {
      navigate("/dashboard/onboarding", { replace: true });
    }
  }, [needsOnboarding, vm.products.length, vm.loadingProducts, navigate]);

  const publishedCount = vm.products.filter((p) => p.status === "published").length;
  const monthlyOrders = summary.orders_30d ?? 0;

  // First-sale success path: when the seller has at least one published product
  // but no orders in the last 30 days, surface the opinionated "do these three
  // things" panel and HIDE the empty zero-stat cards + empty charts. Once
  // they've made a sale, the regular dashboard returns automatically.
  const firstSaleStorageKey = userKey("zomieks_first_sale_panel_dismissed", uid);
  const [firstSaleDismissed, setFirstSaleDismissed] = useState(() => isDismissed(firstSaleStorageKey));
  const showFirstSalePanel =
    !isSandboxMode &&
    publishedCount > 0 &&
    monthlyOrders === 0 &&
    (summary.total_orders ?? 0) === 0 &&
    !firstSaleDismissed;
  const storeUrl = user?.storeSlug
    ? `${window.location.origin}/store/${user.storeSlug}`
    : "";
  const storeName = user?.name || user?.storeSlug || "your store";
  const firstPublishedProduct = vm.products.find((p) => p.status === "published");

  const [storeLinkCopied, setStoreLinkCopied] = useState(false);
  const handleCopyStoreLink = useCallback(() => {
    const link = `${window.location.origin}/store/${vm.session.id}`;
    navigator.clipboard.writeText(link)
      .then(() => { setStoreLinkCopied(true); setTimeout(() => setStoreLinkCopied(false), 2000); })
      .catch(() => {
        // Fallback for older browsers
        const el = document.createElement("textarea");
        el.value = link;
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
        setStoreLinkCopied(true);
        setTimeout(() => setStoreLinkCopied(false), 2000);
      });
  }, [vm.session.id]);

  if (loading) return <SkeletonDashboard />;

  return (
    <>
      {/* Onboarding resume banner */}
      {showOnboardingBanner && !onboardingDismissed && (
        <motion.div
          className="card"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            marginBottom: "var(--space-6)", display: "flex", alignItems: "center",
            justifyContent: "space-between", gap: 16, padding: "14px 20px",
            background: "linear-gradient(135deg, #f8f7ff, #f0fdf4)",
            border: "1px solid #ede9fe", borderRadius: "var(--radius-lg, 16px)",
          }}
        >
          <div>
            <strong style={{ fontSize: "0.9rem" }}>Continue setting up your store</strong>
            <p style={{ margin: "2px 0 0", fontSize: "0.8rem", color: "#6b7280" }}>
              Step {(user?.onboardingStep ?? 0) + 1} of 5 — pick up where you left off
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
            <Link to="/dashboard/onboarding"
              style={{
                padding: "7px 16px", borderRadius: 8, border: "none",
                background: brandGradient, color: tokens.colors.textInverse,
                fontWeight: 600, fontSize: "0.82rem", textDecoration: "none",
              }}>
              Resume
            </Link>
            <button type="button" onClick={() => {
              setDismissed(userKey(ONBOARDING_DISMISSED_KEY, uid));
              setOnboardingDismissed(true);
              authFetch(`${API}/seller/onboarding/dismiss`, { method: "POST" }).catch(() => {});
            }}
              style={{
                padding: "7px 12px", borderRadius: 8, border: "1px solid #d1d5db",
                background: "#fff", color: "#6b7280", fontSize: "0.78rem", cursor: "pointer",
              }}>
              Dismiss
            </button>
          </div>
        </motion.div>
      )}

      {/* First-sale success panel — replaces the bland "0 sales" engagement
          alert. Shown ONLY when the seller has published a product but has no
          orders yet, which is the highest-leverage moment in the journey. */}
      {showFirstSalePanel && storeUrl && (
        <FirstSaleSuccessPanel
          storeName={storeName}
          storeUrl={storeUrl}
          firstProductId={firstPublishedProduct?.id}
          variant="no-sales-yet"
          onDismiss={() => {
            setDismissed(firstSaleStorageKey);
            setFirstSaleDismissed(true);
          }}
        />
      )}

      {/* Fallback engagement alert — only when the seller has dismissed the
          full panel but still hasn't made a sale. Keeps the nudge alive
          without re-showing the heavier panel. */}
      {!isSandboxMode && publishedCount > 0 && monthlyOrders === 0 && firstSaleDismissed && (
        <EngagementAlert
          message={`You have ${publishedCount} published product${publishedCount > 1 ? "s" : ""} but 0 sales this month — share your store link!`}
          storageKey={userKey(`${ALERT_DISMISSED_PREFIX}no_sales`, uid)}
          action={{ label: storeLinkCopied ? "Copied!" : "Copy Store Link", onClick: handleCopyStoreLink }}
        />
      )}
      {!isSandboxMode && vm.storefrontTemplates.length === 0 && (vm.bannerTitle === "Welcome to My Store" || vm.bannerTitle === "Create. Sell. Scale." || vm.bannerTitle === "") && (
        <EngagementAlert
          message="Complete your store setup to start selling"
          storageKey={userKey(`${ALERT_DISMISSED_PREFIX}no_store`, uid)}
        />
      )}
      {!isSandboxMode && vm.withdrawAccount === "" && (
        <EngagementAlert
          message="Add bank details to receive payouts"
          storageKey={userKey(`${ALERT_DISMISSED_PREFIX}no_bank`, uid)}
        />
      )}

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

      {/* Fake live visitors — sandbox only */}
      <SandboxLiveVisitors />

      {/* KPI Cards — sandbox sellers can double-click to edit values.
          Hidden for fresh sellers (no products + no traffic) so the dashboard
          doesn't open with six "0" cards. Shown the moment they have anything
          measurable: a product listed, traffic, orders, or sandbox mode. */}
      {(isSandboxMode ||
        vm.products.length > 0 ||
        (summary.views_30d ?? 0) > 0 ||
        (summary.total_orders ?? 0) > 0) && (
      <div className="stats-grid" style={{ marginBottom: "var(--space-6)" }}>
        <StatCard label="Page Views (30d)" value={String(summary.views_30d ?? 0)} numericValue={summary.views_30d ?? 0} accentColor={PINK} delay={0.05} editableNode={<EditableValue section="analytics" field="views30d" value={summary.views_30d ?? 0} onSaved={(v) => setSummary((s) => ({ ...s, views_30d: v }))}>{summary.views_30d ?? 0}</EditableValue>} />
        <StatCard label="Orders (30d)" value={String(summary.orders_30d ?? 0)} numericValue={summary.orders_30d ?? 0} accentColor={TEAL} delay={0.1} editableNode={<EditableValue section="analytics" field="totalOrders" value={summary.orders_30d ?? 0} onSaved={(v) => setSummary((s) => ({ ...s, orders_30d: v }))}>{summary.orders_30d ?? 0}</EditableValue>} />
        <StatCard label="Revenue (30d)" value={`R${Number(summary.revenue_30d ?? 0).toFixed(2)}`} numericValue={Number(summary.revenue_30d ?? 0)} accentColor={ACCENT} delay={0.15} editableNode={<EditableValue section="analytics" field="totalRevenue" value={Number(summary.revenue_30d ?? 0)} onSaved={(v) => setSummary((s) => ({ ...s, revenue_30d: v }))}>{`R${Number(summary.revenue_30d ?? 0).toFixed(2)}`}</EditableValue>} />
        <StatCard label="Earnings (30d)" value={`R${Number(summary.earnings_30d ?? 0).toFixed(2)}`} numericValue={Number(summary.earnings_30d ?? 0)} accentColor={tokens.colors.amber} delay={0.2} editableNode={<EditableValue section="analytics" field="totalEarnings" value={Number(summary.earnings_30d ?? 0)} onSaved={(v) => setSummary((s) => ({ ...s, earnings_30d: v }))}>{`R${Number(summary.earnings_30d ?? 0).toFixed(2)}`}</EditableValue>} />
        <StatCard label="Total Orders" value={String(summary.total_orders ?? 0)} numericValue={summary.total_orders ?? 0} accentColor={tokens.colors.indigo} delay={0.25} editableNode={<EditableValue section="analytics" field="totalOrders" value={summary.total_orders ?? 0} onSaved={(v) => setSummary((s) => ({ ...s, total_orders: v }))}>{summary.total_orders ?? 0}</EditableValue>} />
        <StatCard label="Products Listed" value={String(summary.product_count ?? vm.products.length)} numericValue={summary.product_count ?? vm.products.length} accentColor={tokens.colors.indigo} delay={0.3} editableNode={<EditableValue section="analytics" field="totalProducts" value={summary.product_count ?? vm.products.length} onSaved={(v) => setSummary((s) => ({ ...s, product_count: v }))}>{summary.product_count ?? vm.products.length}</EditableValue>} />
      </div>
      )}

      {/* Affiliate Summary */}
      {affiliateStats && (affiliateStats.totalReferred > 0 || affiliateStats.totalEarnings > 0) && (
        <motion.div
          className="card"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          style={{ marginBottom: "var(--space-6)", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}
        >
          <div>
            <h3 style={{ margin: "0 0 4px", fontSize: "0.95rem", fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
              <span>🤝</span> Affiliate Earnings
            </h3>
            <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--color-text-muted)" }}>
              {affiliateStats.totalReferred} referred · {affiliateStats.totalSubscribed} subscribed
            </p>
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "var(--color-success)" }}>
            R{affiliateStats.totalEarnings.toFixed(2)}
          </div>
        </motion.div>
      )}

      {/* Charts are gated to sellers who have any traffic / orders OR are in
          sandbox mode. A flatline 30-day chart is worse than no chart for a
          new seller — it visually anchors them at zero. */}
      {(isSandboxMode || (summary.views_30d ?? 0) > 0 || (summary.total_orders ?? 0) > 0) && (
      <div className="overview-charts-grid" style={{ display: "grid", gap: "var(--space-6)", marginBottom: "var(--space-6)" }}>
        {/* Page Views Chart */}
        <SandboxChartEditor data={daily.map((d) => ({ date: d.day || "", views: d.views, orders: d.orders || 0, revenue: d.revenue || 0 }))} label="Page Views & Revenue Chart Data" onSaved={() => { /* saved — chart updates on next page visit */ }}>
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
        <SandboxChartEditor data={daily.map((d) => ({ date: d.day || "", views: d.views, orders: d.orders || 0, revenue: d.revenue || 0 }))} label="Revenue & Orders Chart Data" onSaved={() => { /* saved — chart updates on next page visit */ }}>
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
      )}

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
            <EmptyState
              icon="📦"
              title="No products yet"
              description="Create your first design to start selling and tracking performance."
              cta={{ label: "Create your first design", to: "/dashboard/products/design" }}
            />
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

/** Fake live visitors counter — only renders for sandbox users */
function SandboxLiveVisitors() {
  const [visitors, setVisitors] = useState(0);
  const { user: authUser } = useAuth();
  const isSandbox = !!authUser?.isSandbox;

  useEffect(() => {
    if (!isSandbox) return;
    // Start with a random number and fluctuate
    setVisitors(Math.floor(Math.random() * 5) + 2);
    const interval = setInterval(() => {
      setVisitors((prev) => {
        const change = Math.random() > 0.5 ? 1 : -1;
        return Math.max(1, Math.min(12, prev + change));
      });
    }, 3000 + Math.random() * 4000);
    return () => clearInterval(interval);
  }, [isSandbox]);

  if (!isSandbox) return null;

  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 10, padding: "10px 16px",
      background: "linear-gradient(135deg, #ecfdf5, #f0fdf4)", borderRadius: 12,
      border: "1px solid #86efac", marginBottom: "var(--space-4)",
    }}>
      <div style={{
        width: 10, height: 10, borderRadius: "50%", background: "#22c55e",
        boxShadow: "0 0 8px rgba(34,197,94,0.6)",
        animation: "pulse 2s ease-in-out infinite",
      }} />
      <span style={{ fontSize: "0.88rem", fontWeight: 600, color: "#15803d" }}>
        {visitors} visitor{visitors !== 1 ? "s" : ""} on your store right now
      </span>
      <style>{`@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }`}</style>
    </div>
  );
}
