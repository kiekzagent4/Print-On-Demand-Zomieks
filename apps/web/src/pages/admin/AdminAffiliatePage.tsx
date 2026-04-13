import { useState, useEffect } from "react";
import { authFetch, API_BASE } from "../../lib/api";

type AffiliateOverview = {
  totalPaid: number;
  totalCount: number;
  commissionFlat: number;
  proMonthly: number;
  topReferrers: Array<{ referrer_seller_id: string; name: string; email: string; referrals: number; earned: number }>;
  recentCommissions: Array<{ id: string; commission_amount: number; created_at: string; referrer_name: string; referred_name: string }>;
};

export function AdminAffiliatePage() {
  const [data, setData] = useState<AffiliateOverview | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    authFetch(`${API_BASE}/admin/affiliate/overview`)
      .then((r) => r.ok ? r.json() : null)
      .then((d) => { if (d) setData(d); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div style={{ padding: "3rem", textAlign: "center" }}><div className="spinner" /></div>;

  if (!data) return <div style={{ padding: "2rem", color: "#9ca3af" }}>Failed to load affiliate data.</div>;

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Affiliate Program</h1>
        <p className="page-header__subtitle">
          Sellers earn R{data.commissionFlat}/month per referred Pro subscriber. Pro plan: R{data.proMonthly}/month.
        </p>
      </div>

      {/* KPI Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16, marginBottom: "var(--space-6)" }}>
        <div className="card" style={{ textAlign: "center", padding: "1.5rem" }}>
          <div style={{ fontSize: "2rem", fontWeight: 800, color: "#10b981" }}>R{data.totalPaid.toFixed(2)}</div>
          <div style={{ fontSize: "0.78rem", color: "#6b7280" }}>Total Commissions Paid</div>
        </div>
        <div className="card" style={{ textAlign: "center", padding: "1.5rem" }}>
          <div style={{ fontSize: "2rem", fontWeight: 800, color: "#6366f1" }}>{data.totalCount}</div>
          <div style={{ fontSize: "0.78rem", color: "#6b7280" }}>Commission Payments</div>
        </div>
        <div className="card" style={{ textAlign: "center", padding: "1.5rem" }}>
          <div style={{ fontSize: "2rem", fontWeight: 800, color: "#7c3aed" }}>R{data.commissionFlat}</div>
          <div style={{ fontSize: "0.78rem", color: "#6b7280" }}>Per Referral / Month</div>
        </div>
        <div className="card" style={{ textAlign: "center", padding: "1.5rem" }}>
          <div style={{ fontSize: "2rem", fontWeight: 800, color: "#f59e0b" }}>R{data.proMonthly}</div>
          <div style={{ fontSize: "0.78rem", color: "#6b7280" }}>Pro Plan Price</div>
        </div>
      </div>

      {/* Top Referrers */}
      <div className="card" style={{ marginBottom: "var(--space-6)" }}>
        <h3 style={{ marginBottom: 16 }}>Top Referrers</h3>
        {data.topReferrers.length > 0 ? (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid #e5e7eb" }}>
                  <th style={{ textAlign: "left", padding: "8px 12px", fontWeight: 600, color: "#6b7280", fontSize: "0.75rem" }}>Seller</th>
                  <th style={{ textAlign: "left", padding: "8px 12px", fontWeight: 600, color: "#6b7280", fontSize: "0.75rem" }}>Email</th>
                  <th style={{ textAlign: "right", padding: "8px 12px", fontWeight: 600, color: "#6b7280", fontSize: "0.75rem" }}>Referrals</th>
                  <th style={{ textAlign: "right", padding: "8px 12px", fontWeight: 600, color: "#6b7280", fontSize: "0.75rem" }}>Earned</th>
                </tr>
              </thead>
              <tbody>
                {data.topReferrers.map((r) => (
                  <tr key={r.referrer_seller_id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                    <td style={{ padding: "10px 12px", fontWeight: 600 }}>{r.name}</td>
                    <td style={{ padding: "10px 12px", color: "#6b7280" }}>{r.email}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right" }}>{r.referrals}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right", fontWeight: 600, color: "#10b981" }}>R{Number(r.earned).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p style={{ color: "#9ca3af", textAlign: "center", padding: "2rem" }}>No referrals yet.</p>
        )}
      </div>

      {/* Recent Commissions */}
      <div className="card">
        <h3 style={{ marginBottom: 16 }}>Recent Commissions</h3>
        {data.recentCommissions.length > 0 ? (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid #e5e7eb" }}>
                  <th style={{ textAlign: "left", padding: "8px 12px", fontWeight: 600, color: "#6b7280", fontSize: "0.75rem" }}>Referrer</th>
                  <th style={{ textAlign: "left", padding: "8px 12px", fontWeight: 600, color: "#6b7280", fontSize: "0.75rem" }}>Referred</th>
                  <th style={{ textAlign: "right", padding: "8px 12px", fontWeight: 600, color: "#6b7280", fontSize: "0.75rem" }}>Amount</th>
                  <th style={{ textAlign: "right", padding: "8px 12px", fontWeight: 600, color: "#6b7280", fontSize: "0.75rem" }}>Date</th>
                </tr>
              </thead>
              <tbody>
                {data.recentCommissions.map((c) => (
                  <tr key={c.id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                    <td style={{ padding: "10px 12px" }}>{c.referrer_name}</td>
                    <td style={{ padding: "10px 12px" }}>{c.referred_name}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right", fontWeight: 600, color: "#10b981" }}>R{Number(c.commission_amount).toFixed(2)}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right", color: "#9ca3af" }}>{new Date(c.created_at).toLocaleDateString("en-ZA")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p style={{ color: "#9ca3af", textAlign: "center", padding: "2rem" }}>No commissions paid yet.</p>
        )}
      </div>
    </>
  );
}
