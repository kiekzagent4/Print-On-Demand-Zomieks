import React, { useEffect, useState, useMemo, useCallback } from "react";
import { useAuth } from "../../context/AuthContext";
import { useDashboard } from "../../context/DashboardContext";
import { ProFeatureGate } from "../../components/ProFeatureGate";
import { EditableValue } from "../../components/EditableValue";
import { SandboxChartEditor } from "../../components/SandboxChartEditor";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell,
  LineChart, Line, Legend, ComposedChart,
} from "recharts";
import { API_BASE, authFetch } from "../../lib/api";

/* ---------- Types ---------- */
type AnalyticsData = {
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

/* ---------- Growth-tools types ---------- */
type Campaign = {
  id: string;
  name: string;
  platform: string;
  budget: number;
  startDate: string;
  endDate: string;
  notes?: string;
  views?: number;
  orders?: number;
  revenue?: number;
  roi?: number;
  costPerOrder?: number;
};

type GrowthToolsData = {
  platformSettings: { basePrice: number; shippingFlat: number; platformFeePercent: number };
  productStats?: { avgMarkup: number };
  sellerProducts?: Array<{ id: string; name: string; basePrice: number; markup: number }>;
  tips: string[];
  goal?: { revenueTarget: number; ordersTarget: number; currentRevenue: number; currentOrders: number; projectedRevenue?: number; projectedOrders?: number };
  topProducts?: Array<{ name: string; orderCount: number }>;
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
  profit: "M23 6l-9.5 9.5-5-5L1 18M17 6h6v6",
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

/* ---------- Platform icons for campaigns ---------- */
const PLATFORM_ICONS: Record<string, string> = {
  instagram: "📷",
  facebook: "👍",
  tiktok: "🎵",
  "google ads": "🔍",
  other: "📢",
};

/* ---------- Inline style helpers ---------- */
const proSectionStyle: React.CSSProperties = {
  marginTop: "2rem",
};

const proCardStyle: React.CSSProperties = {
  background: "var(--color-surface, #fff)",
  borderRadius: 16,
  border: "1px solid rgba(123,44,191,0.15)",
  boxShadow: "0 4px 24px rgba(123,44,191,0.06), 0 1px 4px rgba(0,0,0,0.04)",
  padding: "1.5rem",
  marginBottom: "1rem",
};

const proHeadingStyle: React.CSSProperties = {
  fontSize: "1.2rem",
  fontWeight: 700,
  color: "var(--color-text, #0e1318)",
  margin: "0 0 1rem",
  display: "flex",
  alignItems: "center",
  gap: "0.5rem",
};

const proBadgeStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: "0.3rem",
  padding: "2px 10px",
  borderRadius: 100,
  background: "linear-gradient(135deg, #7b2cbf, #6366f1)",
  color: "#fff",
  fontSize: "0.65rem",
  fontWeight: 700,
  letterSpacing: "0.5px",
  textTransform: "uppercase" as const,
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "0.6rem 0.8rem",
  borderRadius: 10,
  border: "1px solid var(--color-border, #e2e8f0)",
  background: "var(--color-surface, #fff)",
  color: "var(--color-text, #0e1318)",
  fontSize: "0.85rem",
  outline: "none",
};

const inputReadOnlyStyle: React.CSSProperties = {
  ...inputStyle,
  background: "var(--color-surface-alt, #f8f9fa)",
  color: "var(--color-text-muted, #6b7581)",
  cursor: "not-allowed",
};

const btnPrimaryStyle: React.CSSProperties = {
  padding: "0.6rem 1.4rem",
  borderRadius: 10,
  border: "none",
  background: "linear-gradient(135deg, #7b2cbf, #6366f1)",
  color: "#fff",
  fontWeight: 700,
  fontSize: "0.85rem",
  cursor: "pointer",
  boxShadow: "0 4px 16px rgba(123,44,191,0.25)",
};

const btnSecondaryStyle: React.CSSProperties = {
  padding: "0.5rem 1rem",
  borderRadius: 10,
  border: "1px solid var(--color-border, #e2e8f0)",
  background: "var(--color-surface, #fff)",
  color: "var(--color-text, #0e1318)",
  fontWeight: 600,
  fontSize: "0.8rem",
  cursor: "pointer",
};

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: "0.78rem",
  fontWeight: 600,
  color: "var(--color-text-muted, #6b7581)",
  marginBottom: "0.3rem",
};

const overlayStyle: React.CSSProperties = {
  position: "absolute",
  inset: 0,
  backdropFilter: "blur(6px)",
  WebkitBackdropFilter: "blur(6px)",
  background: "rgba(255,255,255,0.6)",
  borderRadius: 16,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  zIndex: 10,
};

/* ================================================================== */
/*  Component                                                         */
/* ================================================================== */
export function AnalyticsPage() {
  const { user } = useAuth();
  const { planCode } = useDashboard();
  const isPro = planCode === "pro";

  const [data, setData] = useState<AnalyticsData | null>(null);
  const [daily, setDaily] = useState<DailyData | null>(null);
  const [advanced, setAdvanced] = useState<AdvancedData | null>(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<"7d" | "30d" | "90d">("30d");

  /* ---- Growth tools state (Pro only) ---- */
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [growthTools, setGrowthTools] = useState<GrowthToolsData | null>(null);
  const [showCampaignModal, setShowCampaignModal] = useState(false);
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);
  const [campaignForm, setCampaignForm] = useState({ name: "", platform: "instagram", budget: "", startDate: "", endDate: "", notes: "" });
  const [adSpend, setAdSpend] = useState("");
  const [markupOverride, setMarkupOverride] = useState("");
  const [marginSlider, setMarginSlider] = useState(100);
  const [selectedProductId, setSelectedProductId] = useState("");
  const [marginProductId, setMarginProductId] = useState("");
  const [estMonthlyOrders, setEstMonthlyOrders] = useState("10");
  const [goalForm, setGoalForm] = useState({ revenueTarget: "", ordersTarget: "" });
  const [savingGoal, setSavingGoal] = useState(false);
  const [savingCampaign, setSavingCampaign] = useState(false);

  const days = period === "7d" ? 7 : period === "90d" ? 90 : 30;

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [mainRes, dailyRes, advRes] = await Promise.all([
          authFetch(`${API_BASE}/seller/analytics?period=${period}`),
          authFetch(`${API_BASE}/seller/analytics/daily?days=${days}`),
          authFetch(`${API_BASE}/seller/analytics/advanced?period=${period}`),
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

  /* ---- Load growth tools data for Pro users ---- */
  useEffect(() => {
    if (!isPro) return;
    let active = true;
    const loadGrowth = async () => {
      try {
        const [campRes, gtRes] = await Promise.all([
          authFetch(`${API_BASE}/seller/campaigns`),
          authFetch(`${API_BASE}/seller/growth-tools`),
        ]);
        if (active) {
          if (campRes.ok) {
            const campData = await campRes.json() as { campaigns?: Campaign[] } | Campaign[];
            setCampaigns(Array.isArray(campData) ? campData : (campData.campaigns || []));
          }
          if (gtRes.ok) {
            const gt = await gtRes.json() as GrowthToolsData;
            setGrowthTools(gt);
            // Auto-select first product if available
            if (gt.sellerProducts && gt.sellerProducts.length > 0) {
              const first = gt.sellerProducts[0];
              setSelectedProductId(first.id);
              setMarginProductId(first.id);
              setMarkupOverride(first.markup.toFixed(0));
              setMarginSlider(Math.round(first.markup));
            } else if (gt.productStats?.avgMarkup) {
              setMarkupOverride(gt.productStats.avgMarkup.toFixed(0));
              setMarginSlider(Math.round(gt.productStats.avgMarkup));
            }
          }
        }
      } catch { /* ignore */ }
    };
    loadGrowth();
    return () => { active = false; };
  }, [isPro]);

  /* ---- Campaign CRUD ---- */
  const handleCreateCampaign = useCallback(async () => {
    if (!campaignForm.name || !campaignForm.budget) return;
    setSavingCampaign(true);
    try {
      const res = await authFetch(`${API_BASE}/seller/campaigns`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: campaignForm.name,
          platform: campaignForm.platform,
          budget: parseFloat(campaignForm.budget),
          startDate: campaignForm.startDate,
          endDate: campaignForm.endDate,
          notes: campaignForm.notes,
        }),
      });
      if (res.ok) {
        const newCamp = await res.json() as Campaign;
        setCampaigns((prev) => [...prev, newCamp]);
        setCampaignForm({ name: "", platform: "instagram", budget: "", startDate: "", endDate: "", notes: "" });
        setShowCampaignModal(false);
      }
    } catch { /* ignore */ }
    setSavingCampaign(false);
  }, [campaignForm]);

  /* ---- Save goal ---- */
  const handleSaveGoal = useCallback(async () => {
    if (!goalForm.revenueTarget && !goalForm.ordersTarget) return;
    setSavingGoal(true);
    try {
      const res = await authFetch(`${API_BASE}/seller/goals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          revenueTarget: parseFloat(goalForm.revenueTarget) || 0,
          ordersTarget: parseInt(goalForm.ordersTarget) || 0,
        }),
      });
      if (res.ok) {
        // Refresh growth tools to get updated goal
        const gtRes = await authFetch(`${API_BASE}/seller/growth-tools`);
        if (gtRes.ok) setGrowthTools(await gtRes.json() as GrowthToolsData);
      }
    } catch { /* ignore */ }
    setSavingGoal(false);
  }, [goalForm]);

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
    totalRevenue: 0, totalEarnings: 0, totalOrders: 0, totalProducts: 0,
    averageOrderValue: 0, conversionRate: 0,
    topProducts: [], revenueOverTime: [], ordersByStatus: [],
  };
  const d: DailyData = daily || { views: [], orders: [], checkouts: [] };
  const marketplaceStats = data ? (data as Record<string, unknown>).marketplace as { totalListings?: number; totalSales?: number; totalRevenue?: number; totalViews?: number } | undefined : undefined;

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

  /* ---- KPI cards definition — sandbox sellers can double-click values ---- */
  const totalPageViews = d.views.reduce((s, v) => s + v.views, 0);
  const kpis = [
    { label: "Total Sales", value: fmtMoney(a.totalRevenue), icon: Icons.revenue, color: ACCENT, field: "totalRevenue", raw: a.totalRevenue },
    { label: "Total Profit", value: fmtMoney(a.totalEarnings), icon: Icons.profit, color: "#22c55e", field: "totalEarnings", raw: a.totalEarnings },
    { label: "Total Orders", value: fmtNum(a.totalOrders), icon: Icons.orders, color: "#6366f1", field: "totalOrders", raw: a.totalOrders },
    { label: "Products Listed", value: fmtNum(a.totalProducts), icon: Icons.products, color: TEAL, field: "totalProducts", raw: a.totalProducts },
    { label: "Avg Order Value", value: fmtMoney(a.averageOrderValue), icon: Icons.avgOrder, color: ORANGE, field: "averageOrderValue", raw: a.averageOrderValue },
    { label: "Page Views", value: fmtNum(totalPageViews), icon: Icons.views, color: PINK, field: "totalViews", raw: totalPageViews },
    { label: "Conversion Rate", value: fmtPct(a.conversionRate), icon: Icons.conversion, color: "#22c55e", field: "conversionRate", raw: a.conversionRate },
  ];

  /* ---- Periods ---- */
  const periods = [
    { key: "7d" as const, label: "7 Days" },
    { key: "30d" as const, label: "30 Days" },
    { key: "90d" as const, label: "90 Days" },
  ];

  /* ---- ROI / Margin calculations ---- */
  const ps = growthTools?.platformSettings;
  const defaultBasePrice = ps?.basePrice ?? 250;
  const shippingFlat = ps?.shippingFlat ?? 100;
  const platformFeePercent = ps?.platformFeePercent ?? 15;

  // Use selected product's base price + markup, or fallback to defaults
  const selectedProduct = growthTools?.sellerProducts?.find((p) => p.id === selectedProductId);
  const basePrice = selectedProduct?.basePrice ?? defaultBasePrice;
  const markupVal = parseFloat(markupOverride) || 0;
  const adSpendVal = parseFloat(adSpend) || 0;
  const estOrders = parseInt(estMonthlyOrders) || 10;

  const roiSalePrice = basePrice + markupVal;
  // Platform fee is charged on MARKUP only (not full sale price)
  const roiFeeAmt = markupVal * (platformFeePercent / 100);
  const roiProfitPerSale = markupVal - roiFeeAmt;
  const roiBreakEven = roiProfitPerSale > 0 ? Math.ceil(adSpendVal / roiProfitPerSale) : 0;
  // Monthly profit = (profit per sale × estimated monthly orders) - ad spend
  const roiMonthlyProfit = (roiProfitPerSale * estOrders) - adSpendVal;

  const marginProduct = growthTools?.sellerProducts?.find((p) => p.id === marginProductId);
  const marginBasePrice = marginProduct?.basePrice ?? defaultBasePrice;
  const marginSalePrice = marginBasePrice + marginSlider;
  // Platform fee is on MARKUP only
  const marginFee = marginSlider * (platformFeePercent / 100);
  const marginProfit = marginSlider - marginFee;
  const marginPct = marginSalePrice > 0 ? (marginProfit / marginSalePrice) * 100 : 0;
  const marginBaseWidth = marginSalePrice > 0 ? (marginBasePrice / marginSalePrice) * 100 : 0;
  const marginFeeWidth = marginSalePrice > 0 ? (marginFee / marginSalePrice) * 100 : 0;
  const marginProfitWidth = marginSalePrice > 0 ? (Math.max(marginProfit, 0) / marginSalePrice) * 100 : 0;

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
              <span className="ana-kpi__value">
                <EditableValue section="analytics" field={k.field} value={k.raw} onSaved={() => { /* reload on next period change */ }}>
                  {k.value}
                </EditableValue>
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* ---- Revenue + Orders Combo Chart (always rendered) ---- */}
      <SandboxChartEditor data={revenueData.map((d) => ({ date: String(d.date || ""), orders: Number(d.orders || 0), revenue: Number(d.revenue || 0) }))} label="Revenue & Orders Chart" onSaved={() => window.location.reload()}>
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
      </SandboxChartEditor>

      {/* ---- Row: Page Views chart + Conversion Funnel ---- */}
      <div className="ana-row">
        {/* Page Views & Conversions (always rendered) */}
        <SandboxChartEditor data={mergedDaily.map((m) => ({ date: m.day, views: m.views, orders: m.orders }))} label="Page Views & Conversions" onSaved={() => window.location.reload()}>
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
        </SandboxChartEditor>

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

      {/* ---- Design Hub Analytics ---- */}
      {marketplaceStats && (
        <div className="ana-card ana-card--full">
          <div className="ana-card__head">
            <h3 className="ana-card__title">Design Hub</h3>
            <span className="ana-card__badge">Marketplace</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12, padding: "4px 0" }}>
            {[
              { label: "Listings", value: String(marketplaceStats.totalListings || 0), color: "#6366f1" },
              { label: "Total Sales", value: String(marketplaceStats.totalSales || 0), color: "#22c55e" },
              { label: "Revenue", value: fmtMoney(marketplaceStats.totalRevenue || 0), color: "#7c3aed" },
              { label: "Views", value: fmtNum(marketplaceStats.totalViews || 0), color: "#f59e0b" },
            ].map((s) => (
              <div key={s.label} style={{ background: "#f9fafb", borderRadius: 12, padding: "14px 16px" }}>
                <div style={{ fontSize: "0.68rem", color: "#6b7280", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>{s.label}</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 800, color: s.color }}>{s.value}</div>
              </div>
            ))}
          </div>
        </div>
      )}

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
      {/*  ADVANCED ANALYTICS — PRO GATED                              */}
      {/* ============================================================ */}
      {isPro ? (
        advanced && (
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
                        {up ? "\u2191" : "\u2193"} {Math.abs(delta).toFixed(1)}%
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
                      labelFormatter={(h: number) => `${h.toString().padStart(2, "0")}:00 \u2013 ${((h + 1) % 24).toString().padStart(2, "0")}:00`}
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
        )
      ) : (
        /* ---- FREE USER: Advanced Analytics gate ---- */
        <div style={proSectionStyle}>
          <ProFeatureGate
            icon="📈"
            title="Advanced Analytics"
            description="Unlock peak sales hours, traffic sources, top pages, customer insights, and period-over-period comparisons to supercharge your growth."
            benefits={[
              "Hourly sales heatmap",
              "Traffic source breakdown",
              "Top pages & referrers",
              "Customer retention insights",
              "Period-over-period comparison",
            ]}
            delay={0.1}
          />
        </div>
      )}

      {/* ============================================================ */}
      {/*  PRO GROWTH TOOLS                                            */}
      {/* ============================================================ */}
      <div style={{ marginTop: "2.5rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1.5rem" }}>
          <h2 style={{ margin: 0, fontSize: "1.4rem", fontWeight: 800, color: "var(--color-text, #0e1318)" }}>
            Growth Tools
          </h2>
          <span style={proBadgeStyle}>PRO</span>
        </div>

        {/* ---- 1. Campaign Tracker ---- */}
        {isPro ? (
          <div style={proCardStyle}>
            <div style={{ ...proHeadingStyle, justifyContent: "space-between" }}>
              <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                {"🎯"} Campaign Tracker
              </span>
              <button
                type="button"
                style={btnPrimaryStyle}
                onClick={() => setShowCampaignModal(true)}
              >
                + New Campaign
              </button>
            </div>

            {/* Campaign list */}
            {campaigns.length === 0 ? (
              <p style={{ color: "var(--color-text-muted)", textAlign: "center", padding: "2rem 0", fontSize: "0.9rem" }}>
                No campaigns yet. Create your first campaign to start tracking ROI.
              </p>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "1rem" }}>
                {campaigns.map((c) => {
                  const isSelected = selectedCampaign?.id === c.id;
                  return (
                    <div
                      key={c.id}
                      onClick={() => setSelectedCampaign(isSelected ? null : c)}
                      style={{
                        background: isSelected ? "rgba(123,44,191,0.04)" : "var(--color-surface-alt, #f8f9fa)",
                        border: isSelected ? "2px solid rgba(123,44,191,0.3)" : "1px solid var(--color-border, #e2e8f0)",
                        borderRadius: 12,
                        padding: "1rem",
                        cursor: "pointer",
                        transition: "all 0.2s",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.5rem" }}>
                        <span style={{ fontSize: "1.2rem" }}>{PLATFORM_ICONS[c.platform.toLowerCase()] || "📢"}</span>
                        <span style={{ fontWeight: 700, fontSize: "0.95rem", color: "var(--color-text)" }}>{c.name}</span>
                      </div>
                      <div style={{ display: "flex", gap: "1rem", fontSize: "0.8rem", color: "var(--color-text-muted)" }}>
                        <span>Budget: {fmtMoney(c.budget)}</span>
                        <span>{c.platform}</span>
                      </div>
                      {c.startDate && c.endDate && (
                        <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginTop: "0.3rem" }}>
                          {shortDate(c.startDate)} - {shortDate(c.endDate)}
                        </div>
                      )}

                      {/* Expanded stats */}
                      {isSelected && (
                        <div style={{ marginTop: "0.75rem", paddingTop: "0.75rem", borderTop: "1px solid var(--color-border, #e2e8f0)" }}>
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem", fontSize: "0.8rem" }}>
                            <div><span style={{ color: "var(--color-text-muted)" }}>Views:</span> <strong>{fmtNum(c.views ?? 0)}</strong></div>
                            <div><span style={{ color: "var(--color-text-muted)" }}>Orders:</span> <strong>{fmtNum(c.orders ?? 0)}</strong></div>
                            <div><span style={{ color: "var(--color-text-muted)" }}>Revenue:</span> <strong>{fmtMoney(c.revenue ?? 0)}</strong></div>
                            <div><span style={{ color: "var(--color-text-muted)" }}>ROI:</span> <strong style={{ color: (c.roi ?? 0) >= 0 ? "#22c55e" : "#ef4444" }}>{fmtPct(c.roi ?? 0)}</strong></div>
                            <div style={{ gridColumn: "1 / -1" }}><span style={{ color: "var(--color-text-muted)" }}>Cost/Order:</span> <strong>{fmtMoney(c.costPerOrder ?? 0)}</strong></div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* New Campaign Modal */}
            {showCampaignModal && (
              <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: "1rem" }}>
                <div style={{ background: "var(--color-surface, #fff)", borderRadius: 16, padding: "2rem", maxWidth: 480, width: "100%", boxShadow: "0 24px 80px rgba(0,0,0,0.2)" }}>
                  <h3 style={{ margin: "0 0 1.25rem", fontSize: "1.1rem", fontWeight: 700 }}>New Campaign</h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                    <div>
                      <label style={labelStyle}>Campaign Name</label>
                      <input
                        style={inputStyle}
                        value={campaignForm.name}
                        onChange={(e) => setCampaignForm({ ...campaignForm, name: e.target.value })}
                        placeholder="e.g. Summer Sale Push"
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Platform</label>
                      <select
                        style={inputStyle}
                        value={campaignForm.platform}
                        onChange={(e) => setCampaignForm({ ...campaignForm, platform: e.target.value })}
                      >
                        <option value="instagram">Instagram</option>
                        <option value="facebook">Facebook</option>
                        <option value="tiktok">TikTok</option>
                        <option value="google ads">Google Ads</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label style={labelStyle}>Budget (R)</label>
                      <input
                        style={inputStyle}
                        type="number"
                        value={campaignForm.budget}
                        onChange={(e) => setCampaignForm({ ...campaignForm, budget: e.target.value })}
                        placeholder="500"
                      />
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                      <div>
                        <label style={labelStyle}>Start Date</label>
                        <input
                          style={inputStyle}
                          type="date"
                          value={campaignForm.startDate}
                          onChange={(e) => setCampaignForm({ ...campaignForm, startDate: e.target.value })}
                        />
                      </div>
                      <div>
                        <label style={labelStyle}>End Date</label>
                        <input
                          style={inputStyle}
                          type="date"
                          value={campaignForm.endDate}
                          onChange={(e) => setCampaignForm({ ...campaignForm, endDate: e.target.value })}
                        />
                      </div>
                    </div>
                    <div>
                      <label style={labelStyle}>Notes (optional)</label>
                      <textarea
                        style={{ ...inputStyle, minHeight: 60, resize: "vertical" }}
                        value={campaignForm.notes}
                        onChange={(e) => setCampaignForm({ ...campaignForm, notes: e.target.value })}
                        placeholder="Campaign objectives, targeting notes..."
                      />
                    </div>
                  </div>
                  <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem", marginTop: "1.5rem" }}>
                    <button type="button" style={btnSecondaryStyle} onClick={() => setShowCampaignModal(false)}>Cancel</button>
                    <button type="button" style={{ ...btnPrimaryStyle, opacity: savingCampaign ? 0.6 : 1 }} onClick={handleCreateCampaign} disabled={savingCampaign}>
                      {savingCampaign ? "Saving..." : "Create Campaign"}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <ProFeatureGate
            icon="🎯"
            title="Campaign Tracker"
            description="Track your marketing campaigns, measure ROI, and see exactly which ads are driving sales to your store."
            benefits={[
              "Track spend across platforms",
              "Automatic ROI calculation",
              "Cost-per-order insights",
              "Campaign performance comparison",
            ]}
            delay={0.15}
          />
        )}

        {/* ---- 2. ROI Calculator ---- */}
        <div style={{ marginTop: "1.5rem" }}>
          {isPro ? (
            <div style={proCardStyle}>
              <h3 style={proHeadingStyle}>{"💰"} ROI Calculator</h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "1rem" }}>
                {/* Product selector */}
                {growthTools?.sellerProducts && growthTools.sellerProducts.length > 0 ? (
                  <div style={{ gridColumn: "1 / -1" }}>
                    <label style={labelStyle}>Select Product</label>
                    <select
                      style={{ ...inputStyle, cursor: "pointer" }}
                      value={selectedProductId}
                      onChange={(e) => {
                        setSelectedProductId(e.target.value);
                        const p = growthTools?.sellerProducts?.find((pr) => pr.id === e.target.value);
                        if (p) {
                          setMarkupOverride(p.markup.toFixed(0));
                          setMarginSlider(Math.round(p.markup));
                        }
                      }}
                    >
                      <option value="">— Use default base price —</option>
                      {growthTools.sellerProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} (Base: R{p.basePrice.toFixed(0)} + Markup: R{p.markup.toFixed(0)} = R{(p.basePrice + p.markup).toFixed(0)})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label style={labelStyle}>Base Price</label>
                    <input style={inputReadOnlyStyle} value={`R${basePrice.toFixed(2)}`} readOnly />
                  </div>
                )}
                {/* Read-only platform info */}
                <div>
                  <label style={labelStyle}>Base Price</label>
                  <input style={inputReadOnlyStyle} value={`R${basePrice.toFixed(2)}`} readOnly />
                </div>
                <div>
                  <label style={labelStyle}>Platform Fee (on markup)</label>
                  <input style={inputReadOnlyStyle} value={`${platformFeePercent}%`} readOnly />
                </div>
                <div>
                  <label style={labelStyle}>Shipping (buyer pays)</label>
                  <input style={inputReadOnlyStyle} value={`R${shippingFlat.toFixed(2)}`} readOnly />
                </div>
                {/* Editable */}
                <div>
                  <label style={labelStyle}>Your Markup (R)</label>
                  <input style={inputStyle} type="number" value={markupOverride} onChange={(e) => setMarkupOverride(e.target.value)} placeholder="100" />
                </div>
                <div>
                  <label style={labelStyle}>Est. Monthly Orders</label>
                  <input style={inputStyle} type="number" value={estMonthlyOrders} onChange={(e) => setEstMonthlyOrders(e.target.value)} placeholder="10" min="1" />
                </div>
                <div>
                  <label style={labelStyle}>Monthly Ad Spend (R)</label>
                  <input style={inputStyle} type="number" value={adSpend} onChange={(e) => setAdSpend(e.target.value)} placeholder="0" />
                </div>
              </div>

              {/* Calculated outputs */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "1rem", marginTop: "1.25rem", padding: "1rem", background: "rgba(123,44,191,0.03)", borderRadius: 12, border: "1px solid rgba(123,44,191,0.08)" }}>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginBottom: 4 }}>Sale Price</div>
                  <div style={{ fontSize: "1.1rem", fontWeight: 700, color: "var(--color-text)" }}>{fmtMoney(roiSalePrice)}</div>
                </div>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginBottom: 4 }}>Platform Fee</div>
                  <div style={{ fontSize: "1.1rem", fontWeight: 700, color: ORANGE }}>{fmtMoney(roiFeeAmt)}</div>
                </div>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginBottom: 4 }}>Profit/Sale</div>
                  <div style={{ fontSize: "1.1rem", fontWeight: 700, color: roiProfitPerSale >= 0 ? "#22c55e" : "#ef4444" }}>{fmtMoney(roiProfitPerSale)}</div>
                </div>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginBottom: 4 }}>Break-even Orders</div>
                  <div style={{ fontSize: "1.1rem", fontWeight: 700, color: ACCENT }}>{roiBreakEven}</div>
                </div>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginBottom: 4 }}>Est. Monthly Profit</div>
                  <div style={{ fontSize: "1.1rem", fontWeight: 700, color: roiMonthlyProfit >= 0 ? "#22c55e" : "#ef4444" }}>{fmtMoney(roiMonthlyProfit)}</div>
                </div>
              </div>

              {/* Profit zone gauge */}
              <div style={{ marginTop: "1rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.75rem", color: "var(--color-text-muted)", marginBottom: 4 }}>
                  <span>Loss zone</span>
                  <span>Profit zone</span>
                </div>
                <div style={{ height: 12, borderRadius: 6, background: "linear-gradient(90deg, #ef4444 0%, #f59e0b 40%, #22c55e 70%, #14b8a6 100%)", position: "relative" }}>
                  <div style={{
                    position: "absolute",
                    top: -4,
                    left: `${Math.min(Math.max(roiProfitPerSale > 0 ? 50 + (roiProfitPerSale / (markupVal || 1)) * 50 : 20, 2), 98)}%`,
                    width: 20, height: 20, borderRadius: "50%",
                    background: "#fff", border: "3px solid " + ACCENT,
                    boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
                    transform: "translateX(-50%)",
                  }} />
                </div>
              </div>
            </div>
          ) : (
            <ProFeatureGate
              icon="💰"
              title="ROI Calculator"
              description="Calculate your return on investment with auto-populated platform costs. See exactly how many orders you need to break even."
              benefits={[
                "Auto-populated platform costs",
                "Break-even order calculation",
                "Monthly profit projections",
                "Visual profit zone indicator",
              ]}
              delay={0.2}
            />
          )}
        </div>

        {/* ---- 3. Profit Margin Calculator ---- */}
        <div style={{ marginTop: "1.5rem" }}>
          {isPro ? (
            <div style={proCardStyle}>
              <h3 style={proHeadingStyle}>{"📉"} Profit Margin Calculator</h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "1rem", marginBottom: "1rem" }}>
                {growthTools?.sellerProducts && growthTools.sellerProducts.length > 0 ? (
                  <div style={{ gridColumn: "1 / -1" }}>
                    <label style={labelStyle}>Select Product</label>
                    <select
                      style={{ ...inputStyle, cursor: "pointer" }}
                      value={marginProductId}
                      onChange={(e) => {
                        setMarginProductId(e.target.value);
                        const p = growthTools?.sellerProducts?.find((pr) => pr.id === e.target.value);
                        if (p) setMarginSlider(Math.round(p.markup));
                      }}
                    >
                      <option value="">— Use default base price —</option>
                      {growthTools.sellerProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} (Base: R{p.basePrice.toFixed(0)})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
                <div>
                  <label style={labelStyle}>Base Price</label>
                  <input style={inputReadOnlyStyle} value={`R${marginBasePrice.toFixed(2)}`} readOnly />
                </div>
                <div>
                  <label style={labelStyle}>Platform Fee (on markup)</label>
                  <input style={inputReadOnlyStyle} value={`${platformFeePercent}%`} readOnly />
                </div>
              </div>

              {/* Markup slider */}
              <div style={{ marginBottom: "1rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <label style={{ ...labelStyle, marginBottom: 0 }}>Your Markup</label>
                  <span style={{ fontWeight: 700, color: ACCENT, fontSize: "1rem" }}>R{marginSlider}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={500}
                  value={marginSlider}
                  onChange={(e) => setMarginSlider(parseInt(e.target.value))}
                  style={{ width: "100%", accentColor: ACCENT }}
                />
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.7rem", color: "var(--color-text-muted)" }}>
                  <span>R0</span>
                  <span>R500</span>
                </div>
              </div>

              {/* Live calculations */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "1rem", marginBottom: "1rem", padding: "1rem", background: "rgba(123,44,191,0.03)", borderRadius: 12 }}>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginBottom: 4 }}>Sale Price</div>
                  <div style={{ fontSize: "1.05rem", fontWeight: 700 }}>{fmtMoney(marginSalePrice)}</div>
                </div>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginBottom: 4 }}>Platform Fee</div>
                  <div style={{ fontSize: "1.05rem", fontWeight: 700, color: ORANGE }}>{fmtMoney(marginFee)}</div>
                </div>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginBottom: 4 }}>Your Profit</div>
                  <div style={{ fontSize: "1.05rem", fontWeight: 700, color: marginProfit >= 0 ? "#22c55e" : "#ef4444" }}>{fmtMoney(marginProfit)}</div>
                </div>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginBottom: 4 }}>Margin %</div>
                  <div style={{ fontSize: "1.05rem", fontWeight: 700, color: marginPct >= 20 ? "#22c55e" : marginPct >= 10 ? ORANGE : "#ef4444" }}>{fmtPct(marginPct)}</div>
                </div>
              </div>

              {/* Visual breakdown bar */}
              <div>
                <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--color-text-muted)", marginBottom: 6 }}>Price Breakdown</div>
                <div style={{ display: "flex", height: 32, borderRadius: 8, overflow: "hidden" }}>
                  <div style={{ width: `${marginBaseWidth}%`, background: "var(--color-text-muted, #6b7581)", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: "0.7rem", fontWeight: 700, minWidth: marginBaseWidth > 10 ? "auto" : 0 }}>
                    {marginBaseWidth > 15 ? "Base" : ""}
                  </div>
                  <div style={{ width: `${marginFeeWidth}%`, background: ORANGE, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: "0.7rem", fontWeight: 700, minWidth: marginFeeWidth > 10 ? "auto" : 0 }}>
                    {marginFeeWidth > 12 ? "Fee" : ""}
                  </div>
                  <div style={{ width: `${marginProfitWidth}%`, background: "#22c55e", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: "0.7rem", fontWeight: 700, minWidth: marginProfitWidth > 10 ? "auto" : 0 }}>
                    {marginProfitWidth > 15 ? "Profit" : ""}
                  </div>
                </div>
                <div style={{ display: "flex", gap: "1rem", fontSize: "0.7rem", color: "var(--color-text-muted)", marginTop: 6 }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: "var(--color-text-muted, #6b7581)" }} /> Base Cost
                  </span>
                  <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: ORANGE }} /> Platform Fee
                  </span>
                  <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: "#22c55e" }} /> Your Profit
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <ProFeatureGate
              icon="📉"
              title="Profit Margin Calculator"
              description="Visualise your profit margins with an interactive slider. See exactly how markup, base costs, and platform fees affect your bottom line."
              benefits={[
                "Interactive markup slider",
                "Live margin percentage",
                "Visual price breakdown",
                "Auto-populated platform costs",
              ]}
              delay={0.25}
            />
          )}
        </div>

        {/* ---- 4. AI Growth Advisor ---- */}
        <div style={{ marginTop: "1.5rem" }}>
          {isPro ? (
            <div style={proCardStyle}>
              <h3 style={proHeadingStyle}>{"💡"} AI Growth Advisor</h3>
              {growthTools?.tips && growthTools.tips.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                  {growthTools.tips.map((tip, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: "0.6rem", padding: "0.75rem 1rem", background: "rgba(123,44,191,0.03)", borderRadius: 10, border: "1px solid rgba(123,44,191,0.06)" }}>
                      <span style={{ fontSize: "1.1rem", lineHeight: 1, flexShrink: 0 }}>{"💡"}</span>
                      <span style={{ fontSize: "0.88rem", color: "var(--color-text)", lineHeight: 1.6 }}>{tip}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ color: "var(--color-text-muted)", textAlign: "center", padding: "1.5rem 0", fontSize: "0.9rem" }}>
                  Sell more products to unlock personalised growth tips.
                </p>
              )}

              {/* Top products by orders */}
              {growthTools?.topProducts && growthTools.topProducts.length > 0 && (
                <div style={{ marginTop: "1.25rem", paddingTop: "1rem", borderTop: "1px solid var(--color-border, #e2e8f0)" }}>
                  <div style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--color-text)", marginBottom: "0.6rem" }}>Top Performing Products</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                    {growthTools.topProducts.map((p, i) => (
                      <div key={i} style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", padding: "0.35rem 0.75rem", borderRadius: 100, background: `${COLORS[i % COLORS.length]}14`, border: `1px solid ${COLORS[i % COLORS.length]}30`, fontSize: "0.8rem" }}>
                        <span style={{ fontWeight: 700, color: COLORS[i % COLORS.length] }}>{p.orderCount}</span>
                        <span style={{ color: "var(--color-text)" }}>{p.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <ProFeatureGate
              icon="💡"
              title="AI Growth Advisor"
              description="Get personalised AI-powered tips to grow your store based on your sales data, trends, and top-performing products."
              benefits={[
                "Personalised growth tips",
                "Data-driven recommendations",
                "Top product insights",
                "Actionable next steps",
              ]}
              delay={0.3}
            />
          )}
        </div>

        {/* ---- 5. Goal Tracker ---- */}
        <div style={{ marginTop: "1.5rem" }}>
          {isPro ? (
            <div style={proCardStyle}>
              <h3 style={proHeadingStyle}>{"🎯"} Goal Tracker</h3>
              {growthTools?.goal ? (
                <>
                  {/* Revenue goal progress */}
                  {growthTools.goal.revenueTarget > 0 && (
                    <div style={{ marginBottom: "1.25rem" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                        <span style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--color-text)" }}>Revenue Goal</span>
                        <span style={{ fontSize: "0.85rem", color: "var(--color-text-muted)" }}>
                          {fmtMoney(growthTools.goal.currentRevenue)} / {fmtMoney(growthTools.goal.revenueTarget)}
                        </span>
                      </div>
                      <div style={{ height: 14, borderRadius: 7, background: "var(--color-border-light, #e2e8f0)", overflow: "hidden" }}>
                        <div style={{
                          height: "100%",
                          borderRadius: 7,
                          background: `linear-gradient(90deg, ${ACCENT}, ${ACCENT2})`,
                          width: `${Math.min((growthTools.goal.currentRevenue / growthTools.goal.revenueTarget) * 100, 100)}%`,
                          transition: "width 0.6s ease",
                        }} />
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.73rem", color: "var(--color-text-muted)", marginTop: 4 }}>
                        <span>{fmtPct(Math.min((growthTools.goal.currentRevenue / growthTools.goal.revenueTarget) * 100, 100))} complete</span>
                        {growthTools.goal.projectedRevenue != null && (
                          <span>Projected: {fmtMoney(growthTools.goal.projectedRevenue)}</span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Orders goal progress */}
                  {growthTools.goal.ordersTarget > 0 && (
                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                        <span style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--color-text)" }}>Orders Goal</span>
                        <span style={{ fontSize: "0.85rem", color: "var(--color-text-muted)" }}>
                          {fmtNum(growthTools.goal.currentOrders)} / {fmtNum(growthTools.goal.ordersTarget)}
                        </span>
                      </div>
                      <div style={{ height: 14, borderRadius: 7, background: "var(--color-border-light, #e2e8f0)", overflow: "hidden" }}>
                        <div style={{
                          height: "100%",
                          borderRadius: 7,
                          background: `linear-gradient(90deg, ${TEAL}, #22c55e)`,
                          width: `${Math.min((growthTools.goal.currentOrders / growthTools.goal.ordersTarget) * 100, 100)}%`,
                          transition: "width 0.6s ease",
                        }} />
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.73rem", color: "var(--color-text-muted)", marginTop: 4 }}>
                        <span>{fmtPct(Math.min((growthTools.goal.currentOrders / growthTools.goal.ordersTarget) * 100, 100))} complete</span>
                        {growthTools.goal.projectedOrders != null && (
                          <span>Projected: {fmtNum(growthTools.goal.projectedOrders)} orders</span>
                        )}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                /* No goal set — show form */
                <div style={{ maxWidth: 400 }}>
                  <p style={{ fontSize: "0.88rem", color: "var(--color-text-muted)", marginBottom: "1rem" }}>
                    Set your monthly goals to track progress and stay motivated.
                  </p>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                    <div>
                      <label style={labelStyle}>Monthly Revenue Target (R)</label>
                      <input
                        style={inputStyle}
                        type="number"
                        value={goalForm.revenueTarget}
                        onChange={(e) => setGoalForm({ ...goalForm, revenueTarget: e.target.value })}
                        placeholder="e.g. 10000"
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Monthly Orders Target</label>
                      <input
                        style={inputStyle}
                        type="number"
                        value={goalForm.ordersTarget}
                        onChange={(e) => setGoalForm({ ...goalForm, ordersTarget: e.target.value })}
                        placeholder="e.g. 50"
                      />
                    </div>
                    <button
                      type="button"
                      style={{ ...btnPrimaryStyle, opacity: savingGoal ? 0.6 : 1, alignSelf: "flex-start" }}
                      onClick={handleSaveGoal}
                      disabled={savingGoal}
                    >
                      {savingGoal ? "Saving..." : "Set Goals"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <ProFeatureGate
              icon="🎯"
              title="Goal Tracker"
              description="Set monthly revenue and order goals, track your progress with visual bars, and see projected month-end estimates."
              benefits={[
                "Revenue & order goal setting",
                "Visual progress tracking",
                "Month-end projections",
                "Stay motivated and focused",
              ]}
              delay={0.35}
            />
          )}
        </div>

        {/* ---- 6–10: Pro Analytics Sections (loaded on demand) ---- */}
        {isPro && <ProAnalyticsSections />}
      </div>
    </div>
  );
}

/* ================================================================== */
/*  Pro Analytics Sections — separate component to keep main lean      */
/* ================================================================== */
function ProAnalyticsSections() {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    authFetch(`${API_BASE}/seller/pro-analytics`)
      .then((r) => r.ok ? r.json() : null)
      .then((d) => setData(d as Record<string, unknown>))
      .catch(() => null)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div style={{ display: "flex", justifyContent: "center", padding: "2rem" }}><div className="spinner" /></div>;
  if (!data) return null;

  const forecast = data.forecast as { dailyRevenue: Array<{day: string; revenue: number; orders: number}>; last30Revenue: number; dailyAverage: number; growthRate: number; projections: {days30: number; days60: number; days90: number} };
  const insights = data.customerInsights as { totalCustomers: number; repeatBuyers: number; repeatRate: number; avgOrdersPerCustomer: number; avgSpendPerCustomer: number; topCities: Array<{city: string; orders: number}>; topBuyers: Array<{email: string; orders: number; spent: number}> };
  const funnel = data.funnel as { storeViews: number; productViews: number; checkoutsStarted: number; ordersCompleted: number };
  const scorecard = data.scorecard as Array<{ id: string; name: string; grade: string; score: number; totalOrders: number; orders30d: number; totalRevenue: number; marginPct: number; markup: number }>;
  const peakHours = data.peakHours as { heatmap: number[][]; maxCount: number };
  const pricing = data.competitorPricing as { platformAvgMarkup: number; sellerAvgMarkup: number };

  const R = (n: number) => `R${n.toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const cardStyle: React.CSSProperties = { background: "white", borderRadius: 16, padding: "1.5rem", border: "1px solid rgba(0,0,0,0.06)", boxShadow: "0 1px 4px rgba(0,0,0,0.04)", marginTop: "1.5rem" };
  const headingStyle: React.CSSProperties = { fontSize: "1rem", fontWeight: 700, marginBottom: "1rem", display: "flex", alignItems: "center", gap: 8 };

  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  // Funnel step calculations
  const funnelSteps = [
    { label: "Store Views", value: funnel.storeViews, color: "#6366f1" },
    { label: "Product Views", value: funnel.productViews, color: "#8b5cf6" },
    { label: "Checkouts", value: funnel.checkoutsStarted, color: "#f59e0b" },
    { label: "Orders", value: funnel.ordersCompleted, color: "#22c55e" },
  ];
  const funnelMax = Math.max(funnel.storeViews, 1);

  const gradeColors: Record<string, string> = { A: "#22c55e", B: "#3b82f6", C: "#f59e0b", D: "#ef4444" };

  return (
    <>
      {/* ---- 6. Revenue Forecast ---- */}
      <div style={cardStyle}>
        <h3 style={headingStyle}>📈 Revenue Forecast</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12, marginBottom: 16 }}>
          {[
            { label: "Last 30 Days", value: R(forecast.last30Revenue), color: "#6366f1" },
            { label: "Daily Average", value: R(forecast.dailyAverage), color: "#8b5cf6" },
            { label: "Growth Rate", value: `${forecast.growthRate >= 0 ? "+" : ""}${forecast.growthRate}%`, color: forecast.growthRate >= 0 ? "#22c55e" : "#ef4444" },
            { label: "30-Day Forecast", value: R(forecast.projections.days30), color: "#06b6d4" },
            { label: "60-Day Forecast", value: R(forecast.projections.days60), color: "#0891b2" },
            { label: "90-Day Forecast", value: R(forecast.projections.days90), color: "#0e7490" },
          ].map((s) => (
            <div key={s.label} style={{ textAlign: "center", padding: 12, borderRadius: 10, background: `${s.color}08` }}>
              <div style={{ fontSize: "1.1rem", fontWeight: 700, color: s.color }}>{s.value}</div>
              <div style={{ fontSize: "0.72rem", color: "#6b7280", marginTop: 2 }}>{s.label}</div>
            </div>
          ))}
        </div>
        {forecast.dailyRevenue.length > 0 && (
          <div style={{ height: 120, display: "flex", alignItems: "flex-end", gap: 2 }}>
            {forecast.dailyRevenue.slice(-30).map((d, i) => {
              const maxRev = Math.max(...forecast.dailyRevenue.slice(-30).map((x) => x.revenue), 1);
              return (
                <div key={i} title={`${d.day}: ${R(d.revenue)} (${d.orders} orders)`}
                  style={{ flex: 1, height: `${Math.max((d.revenue / maxRev) * 100, 2)}%`, background: "linear-gradient(180deg, #8b5cf6, #6366f1)", borderRadius: "3px 3px 0 0", minWidth: 3 }} />
              );
            })}
          </div>
        )}
        <div style={{ fontSize: "0.72rem", color: "#9ca3af", textAlign: "center", marginTop: 4 }}>Last 30 days daily revenue</div>
      </div>

      {/* ---- 7. Customer Insights ---- */}
      <div style={cardStyle}>
        <h3 style={headingStyle}>👥 Customer Insights</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 12, marginBottom: 16 }}>
          {[
            { label: "Total Customers", value: String(insights.totalCustomers), color: "#6366f1" },
            { label: "Repeat Buyers", value: String(insights.repeatBuyers), color: "#8b5cf6" },
            { label: "Repeat Rate", value: `${insights.repeatRate}%`, color: insights.repeatRate > 20 ? "#22c55e" : "#f59e0b" },
            { label: "Avg Orders/Customer", value: String(insights.avgOrdersPerCustomer), color: "#06b6d4" },
            { label: "Avg Spend/Customer", value: R(insights.avgSpendPerCustomer), color: "#0891b2" },
          ].map((s) => (
            <div key={s.label} style={{ textAlign: "center", padding: 12, borderRadius: 10, background: `${s.color}08` }}>
              <div style={{ fontSize: "1.15rem", fontWeight: 700, color: s.color }}>{s.value}</div>
              <div style={{ fontSize: "0.72rem", color: "#6b7280", marginTop: 2 }}>{s.label}</div>
            </div>
          ))}
        </div>
        {insights.topCities.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <div style={{ fontSize: "0.82rem", fontWeight: 600, marginBottom: 8 }}>📍 Top Cities</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {insights.topCities.map((c) => (
                <span key={c.city} style={{ padding: "4px 12px", borderRadius: 20, background: "#eef2ff", fontSize: "0.8rem", fontWeight: 600, color: "#4338ca" }}>
                  {c.city} ({c.orders})
                </span>
              ))}
            </div>
          </div>
        )}
        {insights.topBuyers.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: "0.82rem", fontWeight: 600, marginBottom: 8 }}>🏆 Top Buyers</div>
            {insights.topBuyers.map((b, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid #f3f4f6", fontSize: "0.82rem" }}>
                <span style={{ color: "#6b7280" }}>{b.email}</span>
                <span><strong>{b.orders}</strong> orders · {R(b.spent)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ---- 8. Conversion Funnel ---- */}
      <div style={cardStyle}>
        <h3 style={headingStyle}>🔻 Conversion Funnel <span style={{ fontSize: "0.75rem", color: "#9ca3af", fontWeight: 400 }}>(last 30 days)</span></h3>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {funnelSteps.map((step, i) => {
            const pct = funnelMax > 0 ? (step.value / funnelMax) * 100 : 0;
            const prevValue = i > 0 ? funnelSteps[i - 1].value : 0;
            const dropOff = i > 0 && prevValue > 0 ? Math.round((1 - step.value / prevValue) * 100) : 0;
            return (
              <div key={step.label}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", marginBottom: 4 }}>
                  <span style={{ fontWeight: 600 }}>{step.label}</span>
                  <span>
                    <strong style={{ color: step.color }}>{step.value}</strong>
                    {i > 0 && dropOff > 0 && (
                      <span style={{ color: "#ef4444", fontSize: "0.75rem", marginLeft: 8 }}>↓ {dropOff}% drop</span>
                    )}
                  </span>
                </div>
                <div style={{ height: 28, borderRadius: 8, background: "#f3f4f6", overflow: "hidden" }}>
                  <div style={{
                    height: "100%", borderRadius: 8, background: step.color,
                    width: `${Math.max(pct, 2)}%`, transition: "width 0.6s ease",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    color: "white", fontSize: "0.72rem", fontWeight: 700,
                  }}>
                    {pct > 10 ? `${Math.round(pct)}%` : ""}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ---- 9. Product Scorecard ---- */}
      <div style={cardStyle}>
        <h3 style={headingStyle}>📊 Product Scorecard</h3>
        {scorecard.length === 0 ? (
          <p style={{ color: "#9ca3af", textAlign: "center", padding: "1rem 0" }}>No published products yet.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid #e5e7eb" }}>
                  <th style={{ textAlign: "left", padding: "8px 12px", fontWeight: 600, color: "#6b7280" }}>Product</th>
                  <th style={{ textAlign: "center", padding: "8px 12px", fontWeight: 600, color: "#6b7280" }}>Grade</th>
                  <th style={{ textAlign: "right", padding: "8px 12px", fontWeight: 600, color: "#6b7280" }}>Orders</th>
                  <th style={{ textAlign: "right", padding: "8px 12px", fontWeight: 600, color: "#6b7280" }}>30d</th>
                  <th style={{ textAlign: "right", padding: "8px 12px", fontWeight: 600, color: "#6b7280" }}>Revenue</th>
                  <th style={{ textAlign: "right", padding: "8px 12px", fontWeight: 600, color: "#6b7280" }}>Margin</th>
                </tr>
              </thead>
              <tbody>
                {scorecard.map((p) => (
                  <tr key={p.id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                    <td style={{ padding: "10px 12px", fontWeight: 600 }}>{p.name}</td>
                    <td style={{ padding: "10px 12px", textAlign: "center" }}>
                      <span style={{
                        display: "inline-block", width: 28, height: 28, borderRadius: "50%",
                        background: `${gradeColors[p.grade]}15`, color: gradeColors[p.grade],
                        fontWeight: 800, fontSize: "0.85rem", lineHeight: "28px", textAlign: "center",
                      }}>{p.grade}</span>
                    </td>
                    <td style={{ padding: "10px 12px", textAlign: "right", fontWeight: 600 }}>{p.totalOrders}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right", color: "#6b7280" }}>{p.orders30d}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right", fontWeight: 600, color: "#059669" }}>{R(p.totalRevenue)}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right" }}>
                      <span style={{ color: p.marginPct >= 20 ? "#22c55e" : p.marginPct >= 10 ? "#f59e0b" : "#ef4444", fontWeight: 600 }}>
                        {p.marginPct.toFixed(1)}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {/* Competitor pricing insight */}
        {pricing.platformAvgMarkup > 0 && (
          <div style={{ marginTop: 16, padding: 12, background: "#f5f3ff", borderRadius: 10, fontSize: "0.82rem", color: "#4c1d95" }}>
            💡 Your avg markup is <strong>{R(pricing.sellerAvgMarkup)}</strong> vs platform average <strong>{R(pricing.platformAvgMarkup)}</strong>.
            {pricing.sellerAvgMarkup < pricing.platformAvgMarkup
              ? ` You could increase by ${R(pricing.platformAvgMarkup - pricing.sellerAvgMarkup)} and still be competitive.`
              : ` You're above average — great margins!`}
          </div>
        )}
      </div>

      {/* ---- 10. Peak Hours Heatmap ---- */}
      <div style={cardStyle}>
        <h3 style={headingStyle}>🕐 Peak Hours Heatmap</h3>
        <p style={{ fontSize: "0.78rem", color: "#9ca3af", marginBottom: 12 }}>Shows when your orders happen. Post content and run ads during peak hours.</p>
        <div style={{ overflowX: "auto" }}>
          <div style={{ display: "grid", gridTemplateColumns: "50px repeat(24, 1fr)", gap: 2, fontSize: "0.65rem", minWidth: 600 }}>
            {/* Header row */}
            <div />
            {Array.from({ length: 24 }, (_, h) => (
              <div key={h} style={{ textAlign: "center", color: "#9ca3af", fontWeight: 600, padding: "2px 0" }}>
                {h}h
              </div>
            ))}
            {/* Data rows */}
            {DAYS.map((day, d) => (
              <>
                <div key={`label-${d}`} style={{ fontWeight: 600, color: "#6b7280", display: "flex", alignItems: "center", fontSize: "0.72rem" }}>
                  {day}
                </div>
                {peakHours.heatmap[d].map((count, h) => {
                  const intensity = peakHours.maxCount > 0 ? count / peakHours.maxCount : 0;
                  return (
                    <div key={`${d}-${h}`} title={`${day} ${h}:00 — ${count} orders`}
                      style={{
                        height: 22, borderRadius: 3,
                        background: count === 0 ? "#f9fafb" : `rgba(99, 102, 241, ${0.15 + intensity * 0.85})`,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        color: intensity > 0.5 ? "white" : "#6b7280", fontWeight: intensity > 0.3 ? 700 : 400,
                      }}>
                      {count > 0 ? count : ""}
                    </div>
                  );
                })}
              </>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
