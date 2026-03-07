import { useState, useEffect } from "react";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { API_BASE as API } from "../../lib/api";

type KycSubmission = {
  seller_id: string;
  name: string;
  email: string;
  store_slug: string;
  kyc_status: string;
  created_at: string;
};

export function AdminKycPage() {
  const { user } = useAuth();
  const [submissions, setSubmissions] = useState<KycSubmission[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API}/admin/kyc`, { headers: getAuthHeaders(user) })
      .then((r) => r.json())
      .then((data) => setSubmissions(data.submissions ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  const updateStatus = async (sellerId: string, status: string) => {
    await fetch(`${API}/admin/kyc/${sellerId}`, {
      method: "PUT",
      headers: { ...getAuthHeaders(user), "Content-Type": "application/json" },
      body: JSON.stringify({ status })
    });
    setSubmissions((prev) =>
      prev.map((s) => (s.seller_id === sellerId ? { ...s, kyc_status: status } : s))
    );
  };

  const pendingCount = submissions.filter((s) => s.kyc_status === "pending").length;
  const verifiedCount = submissions.filter((s) => s.kyc_status === "verified").length;

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">KYC Review</h1>
        <p className="page-header__subtitle">
          Review and approve seller KYC verification submissions.
        </p>
      </div>

      {/* KYC Stats */}
      <div className="stats-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", marginBottom: "var(--space-6)" }}>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div style={{ position: "absolute", top: -6, right: -6, fontSize: "1.3rem", opacity: 0.5, width: 40, height: 40, borderRadius: "50%", background: "rgba(245,158,11,0.1)", display: "flex", alignItems: "center", justifyContent: "center" }}>⏳</div>
          <div className="stat-card__label">Pending</div>
          <div className="stat-card__value" style={{ color: "#f59e0b" }}>{pendingCount}</div>
        </div>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div style={{ position: "absolute", top: -6, right: -6, fontSize: "1.3rem", opacity: 0.5, width: 40, height: 40, borderRadius: "50%", background: "rgba(16,185,129,0.1)", display: "flex", alignItems: "center", justifyContent: "center" }}>✓</div>
          <div className="stat-card__label">Verified</div>
          <div className="stat-card__value" style={{ color: "#10b981" }}>{verifiedCount}</div>
        </div>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div style={{ position: "absolute", top: -6, right: -6, fontSize: "1.3rem", opacity: 0.5, width: 40, height: 40, borderRadius: "50%", background: "rgba(123,44,191,0.1)", display: "flex", alignItems: "center", justifyContent: "center" }}>👥</div>
          <div className="stat-card__label">Total Sellers</div>
          <div className="stat-card__value">{submissions.length}</div>
        </div>
      </div>

      <div className="card">
        {loading ? (
          <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-8)" }}>
            <div className="spinner" />
          </div>
        ) : submissions.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state__icon">📋</div>
            <h3 className="empty-state__title">No KYC submissions</h3>
            <p className="empty-state__text">Sellers will appear here when they register.</p>
          </div>
        ) : (
          <div className="table-container">
            <table className="order-table">
              <thead>
                <tr>
                  <th>Seller</th>
                  <th>Email</th>
                  <th>Store</th>
                  <th>Status</th>
                  <th>Submitted</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {submissions.map((s) => (
                  <tr key={s.seller_id}>
                    <td style={{ fontWeight: 600 }}>{s.name}</td>
                    <td style={{ fontSize: "0.85rem" }}>{s.email}</td>
                    <td>
                      <span style={{
                        fontFamily: "var(--font-mono)", fontSize: "0.8rem",
                        padding: "2px 8px", borderRadius: "var(--radius-sm)",
                        background: "var(--color-primary-light)", color: "var(--color-primary)",
                      }}>
                        {s.store_slug}
                      </span>
                    </td>
                    <td>
                      <span className={`badge badge--${s.kyc_status === "verified" ? "published" : s.kyc_status === "pending" ? "pending" : "draft"}`}>
                        {s.kyc_status === "verified" ? "✓ Verified" : s.kyc_status === "pending" ? "⏳ Pending" : "✗ Rejected"}
                      </span>
                    </td>
                    <td style={{ fontSize: "0.82rem", color: "var(--color-text-muted)" }}>
                      {new Date(s.created_at).toLocaleDateString("en-ZA")}
                    </td>
                    <td>
                      {s.kyc_status === "pending" && (
                        <div style={{ display: "flex", gap: "var(--space-2)" }}>
                          <button type="button" className="btn-success" style={{ fontSize: "0.78rem", padding: "5px 14px", borderRadius: "var(--radius-md)" }} onClick={() => updateStatus(s.seller_id, "verified")}>
                            ✓ Approve
                          </button>
                          <button type="button" className="btn-outline" style={{ fontSize: "0.78rem", padding: "5px 14px", borderRadius: "var(--radius-md)" }} onClick={() => updateStatus(s.seller_id, "rejected")}>
                            ✗ Reject
                          </button>
                        </div>
                      )}
                      {s.kyc_status === "verified" && (
                        <span style={{ color: "var(--color-success)", fontSize: "0.82rem", fontWeight: 600 }}>✓ Verified</span>
                      )}
                      {s.kyc_status === "rejected" && (
                        <span style={{ color: "var(--color-danger)", fontSize: "0.82rem", fontWeight: 600 }}>✗ Rejected</span>
                      )}
                    </td>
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
