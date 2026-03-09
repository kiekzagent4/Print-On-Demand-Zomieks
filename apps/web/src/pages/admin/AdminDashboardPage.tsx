import { useEffect, useState, useMemo } from "react";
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

interface ReferralStats {
  totalCommissionsPaid: number;
  activeReferralRelationships: number;
  topReferrers: Array<{ name: string; code: string; referral_count: number; total_earned: number }>;
}

export function AdminDashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [daily, setDaily] = useState<DailyStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [referralStats, setReferralStats] = useState<ReferralStats | null>(null);
  const [releaseMsg, setReleaseMsg] = useState("");
  const [releasing, setReleasing] = useState(false);

  useEffect(() => {
    const headers = getAuthHeaders(user);
    Promise.all([
      fetch(`${API}/admin/analytics/summary`, { headers }).then((r) => r.json()),
      fetch(`${API}/admin/analytics/daily?days=30`, { headers }).then((r) => r.json()),
    ])
      .then(([summaryData, dailyData]) => {
        setSummary(summaryData.summary || {});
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

    // Fetch referral stats
    fetch(`${API}/admin/referrals`, { headers })
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data) setReferralStats(data); })
      .catch(() => {});
  }, [user]);

  const handleReleasePending = async () => {
    setReleasing(true);
    setReleaseMsg("");
    try {
      const headers = { ...getAuthHeaders(user), "Content-Type": "application/json" };
      const res = await fetch(`${API}/admin/release-pending`, { method: "POST", headers });
      const data = await res.json();
      if (res.ok) {
        setReleaseMsg(`Released ${data.releasedOrders} orders, R${data.totalAmount.toFixed(2)} moved to available.`);
      } else {
        setReleaseMsg(data.error || "Failed.");
      }
    } catch {
      setReleaseMsg("Error releasing balances.");
    } finally {
      setReleasing(false);
    }
  };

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

  const kpiCards = [
    { icon: "👥", label: "Total Sellers", value: String(summary.total_sellers ?? 0), color: "#7b2cbf" },
    { icon: "🆕", label: "New Sellers (30d)", value: String(summary.new_sellers_30d ?? 0), color: "#6366f1" },
    { icon: "📦", label: "Total Orders", value: String(summary.total_orders ?? 0), color: "#f59e0b" },
    { icon: "🛒", label: "Orders (30d)", value: String(summary.orders_30d ?? 0), color: "#10b981" },
    { icon: "💰", label: "Total Revenue", value: `R${Number(summary.total_revenue ?? 0).toFixed(2)}`, color: "#8b5cf6" },
    { icon: "📈", label: "Revenue (30d)", value: `R${Number(summary.revenue_30d ?? 0).toFixed(2)}`, color: "#22c55e" },
    { icon: "🏦", label: "Platform Fees", value: `R${Number(summary.total_platform_fees ?? 0).toFixed(2)}`, color: "#06b6d4" },
    { icon: "👁", label: "Page Views (30d)", value: String(summary.views_30d ?? 0), color: "#ec4899" },
  ];

  const quickLinks = [
    { icon: "🏷️", title: "Product Pricing", description: "Set base prices for products on the platform.", href: "/admin/products" },
    { icon: "📋", title: "KYC Review", description: "Review and approve seller verification requests.", href: "/admin/kyc" },
    { icon: "📦", title: "Orders & Print Files", description: "Manage orders and download print-ready files.", href: "/admin/orders" },
    { icon: "⚙️", title: "Settings", description: "Platform fees, hold period, and configuration.", href: "/admin/settings" },
  ];

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Admin Dashboard</h1>
        <p className="page-header__subtitle">
          Platform-wide analytics and oversight.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="stats-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        {kpiCards.map((kpi) => (
          <div className="stat-card" key={kpi.label} style={{ position: "relative", overflow: "hidden" }}>
            <div style={{
              position: "absolute", top: -8, right: -8, width: 48, height: 48, borderRadius: "50%",
              background: `${kpi.color}10`, display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: "1.4rem", opacity: 0.7,
            }}>{kpi.icon}</div>
            <div className="stat-card__label">{kpi.label}</div>
            <div className="stat-card__value" style={{ color: kpi.color }}>{kpi.value}</div>
          </div>
        ))}
      </div>

      {/* Charts Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 400px), 1fr))", gap: "var(--space-4)", marginBottom: "var(--space-6)" }}>
        {/* Page Views Chart */}
        <div className="card" style={{ gridColumn: "1 / -1" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
            <span style={{ fontSize: "1.2rem" }}>👁</span>
            <h3 style={{ margin: 0 }}>Platform Page Views — 30 Days</h3>
          </div>
          {loading ? (
            <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-8)" }}>
              <div className="spinner" />
            </div>
          ) : daily.length === 0 ? (
            <p style={{ color: "var(--color-text-muted)", textAlign: "center", padding: "var(--space-8)" }}>No data yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={daily}>
                <defs>
                  <linearGradient id="adminViewsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7b2cbf" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#7b2cbf" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" />
                <XAxis dataKey="day" tick={{ fill: "#6b7581", fontSize: 11 }} tickFormatter={(v: string) => v.slice(5)} />
                <YAxis tick={{ fill: "#6b7581", fontSize: 11 }} />
                <Tooltip {...tooltipStyle} />
                <Area type="monotone" dataKey="views" stroke="#7b2cbf" fill="url(#adminViewsGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Revenue & Fees Chart */}
        <div className="card">
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
            <span style={{ fontSize: "1.2rem" }}>💰</span>
            <h3 style={{ margin: 0 }}>Revenue & Fees — 30d</h3>
          </div>
          {loading ? (
            <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-8)" }}>
              <div className="spinner" />
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={daily}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" />
                <XAxis dataKey="day" tick={{ fill: "#6b7581", fontSize: 10 }} tickFormatter={(v: string) => v.slice(5)} />
                <YAxis tick={{ fill: "#6b7581", fontSize: 10 }} />
                <Tooltip {...tooltipStyle} />
                <Bar dataKey="revenue" fill="#8b5cf6" name="Revenue (R)" radius={[6, 6, 0, 0]} />
                <Bar dataKey="platform_fees" fill="#06b6d4" name="Platform Fees (R)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Signups Chart */}
        <div className="card">
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
            <span style={{ fontSize: "1.2rem" }}>🆕</span>
            <h3 style={{ margin: 0 }}>New Signups — 30d</h3>
          </div>
          {loading ? (
            <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-8)" }}>
              <div className="spinner" />
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={daily}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" />
                <XAxis dataKey="day" tick={{ fill: "#6b7581", fontSize: 10 }} tickFormatter={(v: string) => v.slice(5)} />
                <YAxis tick={{ fill: "#6b7581", fontSize: 10 }} allowDecimals={false} />
                <Tooltip {...tooltipStyle} />
                <Line type="monotone" dataKey="signups" stroke="#ec4899" strokeWidth={2.5} dot={{ fill: "#ec4899", r: 3.5, strokeWidth: 0 }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Referral Program Stats */}
      {referralStats && (
        <div className="card" style={{ marginBottom: "var(--space-6)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
            <span style={{ fontSize: "1.2rem" }}>🔗</span>
            <h3 style={{ margin: 0 }}>Referral Program</h3>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "var(--space-4)", marginBottom: "var(--space-4)" }}>
            <div>
              <div style={{ fontSize: "0.8rem", color: "var(--color-text-muted)" }}>Commissions Paid</div>
              <div style={{ fontSize: "1.3rem", fontWeight: 700, color: "#10b981" }}>R{referralStats.totalCommissionsPaid.toFixed(2)}</div>
            </div>
            <div>
              <div style={{ fontSize: "0.8rem", color: "var(--color-text-muted)" }}>Active Relationships</div>
              <div style={{ fontSize: "1.3rem", fontWeight: 700, color: "#7c3aed" }}>{referralStats.activeReferralRelationships}</div>
            </div>
          </div>
          {referralStats.topReferrers.length > 0 && (
            <>
              <h4 style={{ fontSize: "0.9rem", marginBottom: "var(--space-2)" }}>Top Referrers</h4>
              <table className="order-table" style={{ fontSize: "0.85rem" }}>
                <thead>
                  <tr>
                    <th>Seller</th>
                    <th>Code</th>
                    <th>Referrals</th>
                    <th>Earned</th>
                  </tr>
                </thead>
                <tbody>
                  {referralStats.topReferrers.map((r) => (
                    <tr key={r.code}>
                      <td>{r.name || "—"}</td>
                      <td style={{ fontFamily: "var(--font-mono)" }}>{r.code}</td>
                      <td>{r.referral_count}</td>
                      <td style={{ color: "#10b981", fontWeight: 600 }}>R{Number(r.total_earned).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      )}

      {/* Balance Release */}
      <div className="card" style={{ marginBottom: "var(--space-6)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-3)" }}>
          <span style={{ fontSize: "1.2rem" }}>🔓</span>
          <h3 style={{ margin: 0 }}>Release Pending Balances</h3>
        </div>
        <p style={{ color: "var(--color-text-secondary)", fontSize: "0.85rem", marginBottom: "var(--space-3)" }}>
          Move seller funds from pending to available for orders past the hold period.
        </p>
        <button type="button" className="btn" onClick={handleReleasePending} disabled={releasing}>
          {releasing ? "Releasing..." : "Release Eligible Balances"}
        </button>
        {releaseMsg && (
          <p style={{ marginTop: "var(--space-2)", fontSize: "0.85rem", color: releaseMsg.includes("Error") || releaseMsg.includes("Failed") ? "var(--color-danger)" : "var(--color-success)" }}>
            {releaseMsg}
          </p>
        )}
      </div>

      {/* Quick Links */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-4)" }}>
        {quickLinks.map((link) => (
          <a
            key={link.href}
            href={link.href}
            className="card"
            style={{
              textAlign: "center", textDecoration: "none", color: "inherit",
              transition: "transform 0.25s, box-shadow 0.25s",
            }}
          >
            <div style={{ fontSize: "2.2rem", marginBottom: "var(--space-2)" }}>{link.icon}</div>
            <h3 style={{ margin: "0 0 var(--space-1)" }}>{link.title}</h3>
            <p style={{ color: "var(--color-text-secondary)", fontSize: "0.85rem", margin: 0 }}>
              {link.description}
            </p>
            <span style={{
              display: "inline-block", marginTop: "var(--space-3)",
              fontWeight: 600, fontSize: "0.85rem", color: "var(--color-primary)",
            }}>
              Manage →
            </span>
          </a>
        ))}
      </div>
    </>
  );
}
