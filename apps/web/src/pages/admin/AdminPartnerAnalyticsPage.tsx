import { useEffect, useState, useMemo } from "react";
import {
  BarChart, Bar, AreaChart, Area, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { useAuth } from "../../context/AuthContext";
import { authFetch } from "../../lib/api";
import { API_BASE as API } from "../../lib/api";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

interface Summary {
  totalPartners: number;
  activePartners: number;
  inactivePartners: number;
  totalOrders: number;
  ordersAssigned: number;
  ordersAccepted: number;
  ordersPrinting: number;
  ordersCompleted: number;
  totalSpend: number;
  totalPaid: number;
  outstandingBalance: number;
  avgFulfillmentHours: number;
  completionRate: number;
}

interface DailyPoint {
  day: string;
  orderCount: number;
  dailySpend: number;
}

interface PartnerRow {
  id: string;
  name: string;
  companyName: string | null;
  totalOrders: number;
  completedOrders: number;
  totalEarned: number;
  avgFulfillmentHours: number;
  completionRate: number;
}

interface RecentOrder {
  id: string;
  orderId: string;
  orderRef: string | null;
  status: string;
  partnerPrice: number;
  partnerName: string;
  assignedAt: string;
  acceptedAt: string | null;
  completedAt: string | null;
  notes: string | null;
}

interface RecentPayment {
  id: string;
  partnerId: string;
  partnerName: string;
  amount: number;
  status: string;
  reference: string | null;
  createdAt: string;
  paidAt: string | null;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const fmtMoney = (n: number) =>
  `R${n.toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtPct = (n: number) => `${n.toFixed(1)}%`;

const STATUS_COLORS: Record<string, string> = {
  assigned: "#f59e0b",
  accepted: "#6366f1",
  printing: "#8b5cf6",
  completed: "#22c55e",
};

const STATUS_BADGE: Record<string, string> = {
  assigned: "badge--pending",
  accepted: "badge--paid",
  printing: "badge--shipped",
  completed: "badge--delivered",
};

function buildDateRange(days: number): string[] {
  const dates: string[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-ZA", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

type SlaLevel = "green" | "yellow" | "red";

function getSlaLevel(completionRate: number, avgHours: number): SlaLevel {
  if (completionRate < 70 || avgHours > 72) return "red";
  if (completionRate < 90 || avgHours > 48) return "yellow";
  return "green";
}

const SLA_STYLES: Record<SlaLevel, { bg: string; color: string; label: string }> = {
  green: { bg: "#dcfce7", color: "#166534", label: "Meets SLA" },
  yellow: { bg: "#fef9c3", color: "#854d0e", label: "At Risk" },
  red: { bg: "#fee2e2", color: "#991b1b", label: "Below SLA" },
};

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

const EMPTY_SUMMARY: Summary = {
  totalPartners: 0, activePartners: 0, inactivePartners: 0,
  totalOrders: 0, ordersAssigned: 0, ordersAccepted: 0,
  ordersPrinting: 0, ordersCompleted: 0,
  totalSpend: 0, totalPaid: 0, outstandingBalance: 0,
  avgFulfillmentHours: 0, completionRate: 0,
};

export function AdminPartnerAnalyticsPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<Summary>(EMPTY_SUMMARY);
  const [daily, setDaily] = useState<DailyPoint[]>([]);
  const [partners, setPartners] = useState<PartnerRow[]>([]);
  const [recentOrders, setRecentOrders] = useState<RecentOrder[]>([]);
  const [recentPayments, setRecentPayments] = useState<RecentPayment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Auth handled by authFetch cookies
    authFetch(`${API}/admin/partner-analytics`, {})
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => {
        setSummary(data.summary || EMPTY_SUMMARY);
        setDaily(data.dailyTimeSeries || []);
        setPartners(data.partnerBreakdown || []);
        setRecentOrders(data.recentOrders || []);
        setRecentPayments(data.recentPayments || []);
      })
      .catch((err) => console.error("[AdminPartnerAnalytics] analytics fetch failed:", err))
      .finally(() => setLoading(false));
  }, [user]);

  /* zero-filled 30-day range for charts */
  const dailyFilled = useMemo(() => {
    const map = new Map(daily.map((d) => [d.day, d]));
    return buildDateRange(30).map((day) => ({
      day,
      orderCount: map.get(day)?.orderCount ?? 0,
      dailySpend: map.get(day)?.dailySpend ?? 0,
    }));
  }, [daily]);

  /* pie chart data */
  const statusData = useMemo(() => [
    { status: "assigned", count: summary.ordersAssigned },
    { status: "accepted", count: summary.ordersAccepted },
    { status: "printing", count: summary.ordersPrinting },
    { status: "completed", count: summary.ordersCompleted },
  ], [summary]);

  const statusTotal = summary.totalOrders;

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

  /* ---- KPI cards ---- */
  const kpiCards = [
    { icon: "🖨️", label: "Total Partners", value: String(summary.totalPartners), sub: `${summary.activePartners} active / ${summary.inactivePartners} inactive`, color: "#7b2cbf" },
    { icon: "📦", label: "Total Orders", value: String(summary.totalOrders), color: "#f59e0b" },
    { icon: "📋", label: "Assigned", value: String(summary.ordersAssigned), color: "#f97316" },
    { icon: "🔄", label: "Accepted", value: String(summary.ordersAccepted), color: "#6366f1" },
    { icon: "⚙️", label: "Printing", value: String(summary.ordersPrinting), color: "#8b5cf6" },
    { icon: "✅", label: "Completed", value: String(summary.ordersCompleted), color: "#22c55e" },
    { icon: "💰", label: "Total Spend", value: fmtMoney(summary.totalSpend), color: "#06b6d4" },
    { icon: "🏦", label: "Outstanding", value: fmtMoney(summary.outstandingBalance), color: "#ef4444" },
    { icon: "⏱️", label: "Avg Fulfillment", value: `${summary.avgFulfillmentHours.toFixed(1)}h`, color: "#14b8a6" },
    { icon: "📈", label: "Completion Rate", value: fmtPct(summary.completionRate), color: "#ec4899" },
  ];

  if (loading) {
    return (
      <>
        <div className="page-header">
          <h1 className="page-header__title">Partner Analytics</h1>
          <p className="page-header__subtitle">Comprehensive partner operations dashboard.</p>
        </div>
        <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-12)" }}>
          <div className="spinner" />
        </div>
      </>
    );
  }

  return (
    <>
      {/* Header */}
      <div className="page-header">
        <h1 className="page-header__title">Partner Analytics</h1>
        <p className="page-header__subtitle">
          Comprehensive partner operations dashboard — orders, spend, performance & payments.
        </p>
      </div>

      {/* ---- KPI Cards ---- */}
      <div className="stats-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
        {kpiCards.map((kpi) => (
          <div className="stat-card" key={kpi.label} style={{ position: "relative", overflow: "hidden" }}>
            <div style={{
              position: "absolute", top: -8, right: -8, width: 48, height: 48, borderRadius: "50%",
              background: `${kpi.color}10`, display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: "1.4rem", opacity: 0.7,
            }}>{kpi.icon}</div>
            <div className="stat-card__label">{kpi.label}</div>
            <div className="stat-card__value" style={{ color: kpi.color }}>{kpi.value}</div>
            {"sub" in kpi && kpi.sub && (
              <div style={{ fontSize: "0.7rem", color: "var(--color-text-muted)", marginTop: 2 }}>{kpi.sub}</div>
            )}
          </div>
        ))}
      </div>

      {/* ---- Orders Over Time (full width bar chart) ---- */}
      <div className="card" style={{ marginBottom: "var(--space-4)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
          <span style={{ fontSize: "1.2rem" }}>📦</span>
          <h3 style={{ margin: 0 }}>Partner Orders — 30 Days</h3>
        </div>
        {dailyFilled.every((d) => d.orderCount === 0) ? (
          <p style={{ color: "var(--color-text-muted)", textAlign: "center", padding: "var(--space-8)" }}>No order data yet.</p>
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={dailyFilled}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" />
              <XAxis dataKey="day" tick={{ fill: "#6b7581", fontSize: 11 }} tickFormatter={(v: string) => v.slice(5)} />
              <YAxis tick={{ fill: "#6b7581", fontSize: 11 }} allowDecimals={false} />
              <Tooltip {...tooltipStyle} />
              <Bar dataKey="orderCount" fill="#7b2cbf" name="Orders" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* ---- Spend + Status Distribution (2 columns) ---- */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 380px), 1fr))", gap: "var(--space-4)", marginBottom: "var(--space-4)" }}>

        {/* Partner Spend Over Time */}
        <div className="card">
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
            <span style={{ fontSize: "1.2rem" }}>💰</span>
            <h3 style={{ margin: 0 }}>Partner Spend — 30 Days</h3>
          </div>
          {dailyFilled.every((d) => d.dailySpend === 0) ? (
            <p style={{ color: "var(--color-text-muted)", textAlign: "center", padding: "var(--space-8)" }}>No spend data yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={dailyFilled}>
                <defs>
                  <linearGradient id="partnerSpendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#14b8a6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" />
                <XAxis dataKey="day" tick={{ fill: "#6b7581", fontSize: 10 }} tickFormatter={(v: string) => v.slice(5)} />
                <YAxis tick={{ fill: "#6b7581", fontSize: 10 }} />
                <Tooltip {...tooltipStyle} formatter={(val: number) => [`R${val.toFixed(2)}`, "Spend"]} />
                <Area type="monotone" dataKey="dailySpend" stroke="#14b8a6" fill="url(#partnerSpendGrad)" strokeWidth={2} name="Spend (R)" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Order Status Distribution (Donut) */}
        <div className="card">
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
            <span style={{ fontSize: "1.2rem" }}>📊</span>
            <h3 style={{ margin: 0 }}>Order Status Distribution</h3>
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
                      ? statusData.map((entry) => (
                          <Cell key={entry.status} fill={STATUS_COLORS[entry.status] || "#94a3b8"} />
                        ))
                      : <Cell fill="var(--color-border-light)" />
                    }
                  </Pie>
                  {statusTotal > 0 && (
                    <Tooltip contentStyle={tooltipStyle.contentStyle} formatter={(val: number) => [val, "Orders"]} />
                  )}
                </PieChart>
              </ResponsiveContainer>
              {/* Center label */}
              <div style={{
                position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)",
                textAlign: "center", pointerEvents: "none",
              }}>
                <div style={{ fontSize: "1.6rem", fontWeight: 700, color: "var(--color-text)" }}>{statusTotal}</div>
                <div style={{ fontSize: "0.7rem", color: "var(--color-text-muted)", textTransform: "uppercase", letterSpacing: 1 }}>Orders</div>
              </div>
            </div>
            {/* Legend */}
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {statusData.map((entry) => {
                const pct = statusTotal > 0 ? ((entry.count / statusTotal) * 100).toFixed(1) : "0.0";
                return (
                  <div key={entry.status} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={{ width: 10, height: 10, borderRadius: 3, background: STATUS_COLORS[entry.status] || "#94a3b8", flexShrink: 0 }} />
                    <span style={{ fontSize: "0.8rem", textTransform: "capitalize" }}>{entry.status}</span>
                    <span style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginLeft: "auto" }}>
                      {entry.count} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* ---- Partner Performance (horizontal bar chart) ---- */}
      {partners.length > 0 && (
        <div className="card" style={{ marginBottom: "var(--space-4)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
            <span style={{ fontSize: "1.2rem" }}>🏆</span>
            <h3 style={{ margin: 0 }}>Partner Performance — Completed Orders</h3>
          </div>
          <ResponsiveContainer width="100%" height={Math.max(160, partners.length * 48)}>
            <BarChart data={partners} layout="vertical" margin={{ left: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" />
              <XAxis type="number" tick={{ fill: "#6b7581", fontSize: 11 }} allowDecimals={false} />
              <YAxis type="category" dataKey="name" tick={{ fill: "#6b7581", fontSize: 11 }} width={120} />
              <Tooltip {...tooltipStyle} />
              <Bar dataKey="completedOrders" fill="#22c55e" name="Completed" radius={[0, 6, 6, 0]} />
              <Bar dataKey="totalOrders" fill="#e2e8f0" name="Total Assigned" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* ---- SLA Summary + Partner Leaderboard Table ---- */}
      {partners.length > 0 && (() => {
        const slaCounts = partners.reduce((acc, p) => {
          const level = getSlaLevel(p.completionRate, p.avgFulfillmentHours);
          acc[level]++;
          return acc;
        }, { green: 0, yellow: 0, red: 0 } as Record<SlaLevel, number>);

        return (
          <>
            {/* SLA Summary */}
            <div className="card" style={{ marginBottom: "var(--space-4)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
                <span style={{ fontSize: "1.2rem" }}>📋</span>
                <h3 style={{ margin: 0 }}>SLA Overview</h3>
              </div>
              <p style={{ fontSize: "0.82rem", color: "var(--color-text-secondary)", margin: "0 0 16px" }}>
                Targets: completion rate above 90% and average fulfillment under 48 hours.
              </p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
                <div style={{
                  background: "#dcfce7", borderRadius: 12, padding: "16px 20px",
                  border: "1px solid #bbf7d0", textAlign: "center",
                }}>
                  <div style={{ fontSize: "1.6rem", fontWeight: 800, color: "#166534" }}>{slaCounts.green}</div>
                  <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "#166534" }}>Meets SLA</div>
                  <div style={{ fontSize: "0.68rem", color: "#15803d", marginTop: 2 }}>Rate &gt; 90% &amp; &lt; 48h</div>
                </div>
                <div style={{
                  background: "#fef9c3", borderRadius: 12, padding: "16px 20px",
                  border: "1px solid #fde68a", textAlign: "center",
                }}>
                  <div style={{ fontSize: "1.6rem", fontWeight: 800, color: "#854d0e" }}>{slaCounts.yellow}</div>
                  <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "#854d0e" }}>At Risk</div>
                  <div style={{ fontSize: "0.68rem", color: "#a16207", marginTop: 2 }}>Rate 70-90% or 48-72h</div>
                </div>
                <div style={{
                  background: "#fee2e2", borderRadius: 12, padding: "16px 20px",
                  border: "1px solid #fecaca", textAlign: "center",
                }}>
                  <div style={{ fontSize: "1.6rem", fontWeight: 800, color: "#991b1b" }}>{slaCounts.red}</div>
                  <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "#991b1b" }}>Below SLA</div>
                  <div style={{ fontSize: "0.68rem", color: "#b91c1c", marginTop: 2 }}>Rate &lt; 70% or &gt; 72h</div>
                </div>
              </div>
            </div>

            {/* Partner Leaderboard Table */}
            <div className="card" style={{ marginBottom: "var(--space-4)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
                <span style={{ fontSize: "1.2rem" }}>🥇</span>
                <h3 style={{ margin: 0 }}>Partner Leaderboard</h3>
              </div>
              <div style={{ overflowX: "auto" }}>
                <table className="order-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Partner</th>
                      <th>Company</th>
                      <th>Completed</th>
                      <th>Total</th>
                      <th>Rate</th>
                      <th>Avg Time</th>
                      <th>SLA Score</th>
                      <th>Earned</th>
                    </tr>
                  </thead>
                  <tbody>
                    {partners.map((p, i) => {
                      const sla = getSlaLevel(p.completionRate, p.avgFulfillmentHours);
                      const slaStyle = SLA_STYLES[sla];
                      return (
                        <tr key={p.id}>
                          <td>
                            <span style={{
                              display: "inline-flex", alignItems: "center", justifyContent: "center",
                              width: 28, height: 28, borderRadius: "50%", fontSize: "0.75rem", fontWeight: 700,
                              background: i === 0 ? "#fbbf24" : i === 1 ? "#d1d5db" : i === 2 ? "#d97706" : "#f1f5f9",
                              color: i < 3 ? "#1e293b" : "#64748b",
                            }}>
                              {i + 1}
                            </span>
                          </td>
                          <td style={{ fontWeight: 600 }}>{p.name}</td>
                          <td style={{ color: "var(--color-text-secondary)" }}>{p.companyName || "—"}</td>
                          <td style={{ fontWeight: 600, color: "#22c55e" }}>{p.completedOrders}</td>
                          <td>{p.totalOrders}</td>
                          <td>
                            <span style={{
                              padding: "2px 8px", borderRadius: 12, fontSize: "0.75rem", fontWeight: 600,
                              background: slaStyle.bg, color: slaStyle.color,
                            }}>
                              {fmtPct(p.completionRate)}
                            </span>
                          </td>
                          <td>
                            <span style={{
                              color: p.avgFulfillmentHours > 72 ? "#991b1b" : p.avgFulfillmentHours > 48 ? "#854d0e" : "inherit",
                              fontWeight: p.avgFulfillmentHours > 48 ? 600 : 400,
                            }}>
                              {p.avgFulfillmentHours > 0 ? `${p.avgFulfillmentHours.toFixed(1)}h` : "—"}
                            </span>
                          </td>
                          <td>
                            <span style={{
                              padding: "3px 10px", borderRadius: 12, fontSize: "0.72rem", fontWeight: 700,
                              background: slaStyle.bg, color: slaStyle.color,
                              whiteSpace: "nowrap",
                            }}>
                              {slaStyle.label}
                            </span>
                          </td>
                          <td style={{ fontWeight: 600 }}>{fmtMoney(p.totalEarned)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        );
      })()}

      {/* ---- Recent Partner Orders Table ---- */}
      <div className="card" style={{ marginBottom: "var(--space-4)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
          <span style={{ fontSize: "1.2rem" }}>📋</span>
          <h3 style={{ margin: 0 }}>Recent Partner Orders</h3>
        </div>
        {recentOrders.length === 0 ? (
          <p style={{ color: "var(--color-text-muted)", textAlign: "center", padding: "var(--space-6)" }}>No partner orders yet.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="order-table">
              <thead>
                <tr>
                  <th>Order Ref</th>
                  <th>Partner</th>
                  <th>Status</th>
                  <th>Price</th>
                  <th>Assigned</th>
                  <th>Completed</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map((o) => (
                  <tr key={o.id}>
                    <td style={{ fontFamily: "monospace", fontSize: "0.8rem" }}>{o.orderRef || o.orderId.slice(0, 8)}</td>
                    <td style={{ fontWeight: 600 }}>{o.partnerName}</td>
                    <td>
                      <span className={`badge ${STATUS_BADGE[o.status] || ""}`} style={{ textTransform: "capitalize" }}>
                        {o.status}
                      </span>
                    </td>
                    <td>{fmtMoney(o.partnerPrice)}</td>
                    <td style={{ fontSize: "0.8rem", color: "var(--color-text-secondary)" }}>{fmtDate(o.assignedAt)}</td>
                    <td style={{ fontSize: "0.8rem", color: "var(--color-text-secondary)" }}>{fmtDate(o.completedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ---- Recent Payments Table ---- */}
      <div className="card" style={{ marginBottom: "var(--space-4)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
          <span style={{ fontSize: "1.2rem" }}>💳</span>
          <h3 style={{ margin: 0 }}>Recent Payments to Partners</h3>
        </div>
        {recentPayments.length === 0 ? (
          <p style={{ color: "var(--color-text-muted)", textAlign: "center", padding: "var(--space-6)" }}>No payments recorded yet.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="order-table">
              <thead>
                <tr>
                  <th>Partner</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Reference</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {recentPayments.map((p) => (
                  <tr key={p.id}>
                    <td style={{ fontWeight: 600 }}>{p.partnerName}</td>
                    <td style={{ fontWeight: 600 }}>{fmtMoney(p.amount)}</td>
                    <td>
                      <span className="badge badge--paid" style={{ textTransform: "capitalize" }}>{p.status}</span>
                    </td>
                    <td style={{ fontFamily: "monospace", fontSize: "0.8rem", color: "var(--color-text-secondary)" }}>
                      {p.reference || "—"}
                    </td>
                    <td style={{ fontSize: "0.8rem", color: "var(--color-text-secondary)" }}>{fmtDate(p.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
