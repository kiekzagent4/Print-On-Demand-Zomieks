import { useEffect, useState, useMemo } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { useAuth } from "../../context/AuthContext";
import { authFetch } from "../../lib/api";
import { API_BASE as API } from "../../lib/api";

interface FinancesData {
  overview: {
    totalRevenue: number;
    platformFeeRevenue: number;
    totalSellerPayouts: number;
    netPlatformProfit: number;
    pendingPayouts: number;
  };
  ozow: {
    totalTransactions: number;
    successRate: number;
    failed: number;
    avgTransactionValue: number;
    estimatedOzowFees: number;
  };
  monthly: Array<{
    month: string;
    revenue: number;
    platform_fees: number;
    seller_payouts: number;
    order_count: number;
  }>;
  orderBreakdown: Array<{
    order_ref: string;
    product_price: number;
    base_cost: number;
    markup: number;
    platform_fee: number;
    seller_earnings: number;
    shipping_amount: number;
    actual_shipping_cost: number;
    shipping_markup: number;
    ozow_fee_estimate: number;
    net_profit: number;
    created_at: string;
  }>;
  costs: {
    partnerPrintingCosts: number;
    shippingCosts: number;
    shippingProfit: number;
    aiGenerationCosts: number;
  };
  marketplace?: {
    totalSales: number;
    totalRevenue: number;
    totalPlatformFees: number;
    totalSellerPayouts: number;
  };
  marketplaceMonthly?: Array<{
    month: string;
    revenue: number;
    platformFees: number;
    sellerPayouts: number;
    salesCount: number;
  }>;
  margins?: {
    totalPartnerCosts: number;
    totalPlatformMarkup: number;
    avgMarginPerOrder: number;
    marginByProductType: Array<{
      product_type: string;
      order_count: number;
      total_partner_cost: number;
      total_platform_markup: number;
      total_revenue: number;
      avg_margin_pct: number;
    }>;
  };
}

const R = (n: number) => `R ${n.toFixed(2)}`;

export function AdminFinancesPage() {
  const { user } = useAuth();
  const [data, setData] = useState<FinancesData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Auth handled by authFetch cookies
    authFetch(`${API}/admin/finances`, {})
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
          <h1 className="page-header__title">Platform Finances</h1>
          <p className="page-header__subtitle">Comprehensive financial overview.</p>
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
          <h1 className="page-header__title">Platform Finances</h1>
          <p className="page-header__subtitle">Comprehensive financial overview.</p>
        </div>
        <div className="empty-state">
          <div className="empty-state__icon">--</div>
          <h3 className="empty-state__title">Failed to load financial data</h3>
        </div>
      </>
    );
  }

  const { overview, ozow, monthly, orderBreakdown, costs, marketplace, marketplaceMonthly, margins } = data;

  const overviewCards = [
    { label: "Total Revenue", value: R(overview.totalRevenue), color: "#8b5cf6" },
    { label: "Platform Fee Revenue", value: R(overview.platformFeeRevenue), color: "#06b6d4" },
    { label: "Total Seller Payouts", value: R(overview.totalSellerPayouts), color: "#f59e0b" },
    { label: "Net Platform Profit", value: R(overview.netPlatformProfit), color: "#10b981" },
    { label: "Pending Payouts", value: R(overview.pendingPayouts), color: "#ef4444" },
  ];

  const marketplaceCards = marketplace ? [
    { label: "Design Hub Sales", value: String(marketplace.totalSales), color: "#a855f7" },
    { label: "Design Hub Revenue", value: R(marketplace.totalRevenue), color: "#d946ef" },
    { label: "Design Hub Fees", value: R(marketplace.totalPlatformFees), color: "#8b5cf6" },
    { label: "Design Hub Payouts", value: R(marketplace.totalSellerPayouts), color: "#f59e0b" },
  ] : [];

  const ozowCards = [
    { label: "Total Transactions", value: String(ozow.totalTransactions), color: "#7b2cbf" },
    { label: "Success Rate", value: `${ozow.successRate.toFixed(1)}%`, color: "#16a34a" },
    { label: "Failed / Cancelled", value: String(ozow.failed), color: "#ef4444" },
    { label: "Avg Transaction Value", value: R(ozow.avgTransactionValue), color: "#6366f1" },
    { label: "Est. Ozow Fees (1.5%)", value: R(ozow.estimatedOzowFees), color: "#f97316" },
  ];

  const costCards = [
    // { label: "Partner Printing Costs", value: R(costs.partnerPrintingCosts), color: "#ef4444" }, // [PARTNER FEATURE HIDDEN]
    { label: "Shipping Costs", value: R(costs.shippingCosts), color: "#f59e0b" },
    { label: "Shipping Profit", value: R(costs.shippingProfit), color: "#10b981" },
    { label: "AI Generation Revenue", value: R(costs.aiGenerationCosts), color: "#8b5cf6" },
  ];

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Platform Finances</h1>
        <p className="page-header__subtitle">
          Comprehensive financial overview and per-sale breakdown.
        </p>
      </div>

      {/* Overview Cards */}
      <h3 style={{ margin: "0 0 var(--space-3)", fontSize: "1rem", fontWeight: 600 }}>Revenue Overview</h3>
      <div className="stats-grid" style={{ marginBottom: "var(--space-6)" }}>
        {overviewCards.map((c) => (
          <div className="stat-card" key={c.label}>
            <div className="stat-card__label">{c.label}</div>
            <div className="stat-card__value" style={{ color: c.color }}>{c.value}</div>
          </div>
        ))}
      </div>

      {/* Design Hub Marketplace */}
      {marketplaceCards.length > 0 && (
        <>
          <h3 style={{ margin: "0 0 var(--space-3)", fontSize: "1rem", fontWeight: 600 }}>Design Hub Revenue</h3>
          <div className="stats-grid" style={{ marginBottom: "var(--space-6)" }}>
            {marketplaceCards.map((c) => (
              <div className="stat-card" key={c.label}>
                <div className="stat-card__label">{c.label}</div>
                <div className="stat-card__value" style={{ color: c.color }}>{c.value}</div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Ozow Transaction Stats */}
      <h3 style={{ margin: "0 0 var(--space-3)", fontSize: "1rem", fontWeight: 600 }}>Ozow Transaction Stats</h3>
      <div className="stats-grid" style={{ marginBottom: "var(--space-6)" }}>
        {ozowCards.map((c) => (
          <div className="stat-card" key={c.label}>
            <div className="stat-card__label">{c.label}</div>
            <div className="stat-card__value" style={{ color: c.color }}>{c.value}</div>
          </div>
        ))}
      </div>

      {/* Monthly Revenue Chart */}
      <div className="card" style={{ marginBottom: "var(--space-6)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
          <h3 style={{ margin: 0 }}>Monthly Revenue (Last 12 Months)</h3>
        </div>
        {monthly.length === 0 ? (
          <p style={{ color: "var(--color-text-muted)", textAlign: "center", padding: "var(--space-8)" }}>No data yet.</p>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={monthly}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" />
              <XAxis dataKey="month" tick={{ fill: "#6b7581", fontSize: 11 }} />
              <YAxis tick={{ fill: "#6b7581", fontSize: 11 }} />
              <Tooltip {...tooltipStyle} formatter={(value: number) => R(value)} />
              <Legend />
              <Bar dataKey="revenue" fill="#8b5cf6" name="Revenue" radius={[4, 4, 0, 0]} />
              <Bar dataKey="platform_fees" fill="#06b6d4" name="Platform Fees" radius={[4, 4, 0, 0]} />
              <Bar dataKey="seller_payouts" fill="#f59e0b" name="Seller Payouts" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Per-Sale Breakdown */}
      <div className="card" style={{ marginBottom: "var(--space-6)", overflow: "auto" }}>
        <h3 style={{ margin: "0 0 var(--space-3)" }}>Per-Sale Breakdown (Last 50 Orders)</h3>
        {orderBreakdown.length === 0 ? (
          <p style={{ color: "var(--color-text-muted)", textAlign: "center", padding: "var(--space-8)" }}>No completed orders yet.</p>
        ) : (
          <table className="order-table" style={{ fontSize: "0.8rem" }}>
            <thead>
              <tr>
                <th>Order Ref</th>
                <th>Product Price</th>
                <th>Base Cost</th>
                <th>Markup</th>
                <th>Platform Fee</th>
                <th>Seller Earnings</th>
                <th>Shipping</th>
                <th>Ozow Fee Est.</th>
                <th>Net Profit</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {orderBreakdown.map((o) => (
                <tr key={o.order_ref}>
                  <td data-label="Order Ref" style={{ fontFamily: "monospace", fontSize: "0.75rem" }}>{o.order_ref}</td>
                  <td data-label="Product Price">{R(Number(o.product_price || 0))}</td>
                  <td data-label="Base Cost">{R(Number(o.base_cost || 0))}</td>
                  <td data-label="Markup">{R(Number(o.markup || 0))}</td>
                  <td data-label="Platform Fee" style={{ color: "#06b6d4" }}>{R(Number(o.platform_fee || 0))}</td>
                  <td data-label="Seller Earnings" style={{ color: "#f59e0b" }}>{R(Number(o.seller_earnings || 0))}</td>
                  <td data-label="Shipping">{R(Number(o.shipping_amount || 0))}</td>
                  <td data-label="Ozow Fee Est." style={{ color: "#f97316" }}>{R(Number(o.ozow_fee_estimate || 0))}</td>
                  <td data-label="Net Profit" style={{ fontWeight: 600, color: Number(o.net_profit || 0) >= 0 ? "#16a34a" : "#ef4444" }}>
                    {R(Number(o.net_profit || 0))}
                  </td>
                  <td data-label="Date" style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                    {new Date(o.created_at).toLocaleDateString("en-ZA")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* [PARTNER FEATURE HIDDEN] — Partner Margin Tracking section
      {margins && (
        <>
          <h3 style={{ margin: "0 0 var(--space-3)", fontSize: "1rem", fontWeight: 600 }}>Partner Cost & Margin Tracking</h3>
          <div className="stats-grid" style={{ marginBottom: "var(--space-4)" }}>
            <div className="stat-card">
              <div className="stat-card__label">Total Partner Costs</div>
              <div className="stat-card__value" style={{ color: "#ef4444" }}>{R(margins.totalPartnerCosts)}</div>
            </div>
            <div className="stat-card">
              <div className="stat-card__label">Total Platform Markup</div>
              <div className="stat-card__value" style={{ color: "#10b981" }}>{R(margins.totalPlatformMarkup)}</div>
            </div>
            <div className="stat-card">
              <div className="stat-card__label">Avg Margin per Order</div>
              <div className="stat-card__value" style={{ color: "#6366f1" }}>{margins.avgMarginPerOrder.toFixed(1)}%</div>
            </div>
          </div>

          {margins.marginByProductType.length > 0 && (
            <div className="card" style={{ marginBottom: "var(--space-6)", overflow: "auto" }}>
              <h4 style={{ margin: "0 0 var(--space-3)", fontSize: "0.92rem" }}>Margin by Product Type</h4>
              <table className="order-table" style={{ fontSize: "0.82rem" }}>
                <thead>
                  <tr>
                    <th>Product Type</th>
                    <th>Orders</th>
                    <th>Partner Cost</th>
                    <th>Platform Markup</th>
                    <th>Total Revenue</th>
                    <th>Avg Margin</th>
                  </tr>
                </thead>
                <tbody>
                  {margins.marginByProductType.map((m) => (
                    <tr key={m.product_type}>
                      <td style={{ fontWeight: 600, textTransform: "capitalize" }}>{m.product_type.replace(/_/g, " ")}</td>
                      <td>{m.order_count}</td>
                      <td style={{ color: "#ef4444" }}>{R(m.total_partner_cost)}</td>
                      <td style={{ color: "#10b981" }}>{R(m.total_platform_markup)}</td>
                      <td style={{ fontWeight: 600 }}>{R(m.total_revenue)}</td>
                      <td>
                        <span style={{
                          padding: "3px 8px", borderRadius: 6, fontSize: "0.8rem", fontWeight: 600,
                          background: m.avg_margin_pct > 30 ? "#ecfdf5" : m.avg_margin_pct > 15 ? "#fef3c7" : "#fef2f2",
                          color: m.avg_margin_pct > 30 ? "#059669" : m.avg_margin_pct > 15 ? "#d97706" : "#dc2626",
                        }}>
                          {m.avg_margin_pct.toFixed(1)}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      */}

      {/* Cost Analysis */}
      <h3 style={{ margin: "0 0 var(--space-3)", fontSize: "1rem", fontWeight: 600 }}>Cost Analysis</h3>
      <div className="stats-grid">
        {costCards.map((c) => (
          <div className="stat-card" key={c.label}>
            <div className="stat-card__label">{c.label}</div>
            <div className="stat-card__value" style={{ color: c.color }}>{c.value}</div>
          </div>
        ))}
      </div>
    </>
  );
}
