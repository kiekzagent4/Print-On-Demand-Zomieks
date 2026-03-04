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

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">KYC Review</h1>
        <p className="page-header__subtitle">
          Review and approve seller KYC verification submissions.
        </p>
      </div>

      <div className="card">
        {loading ? (
          <p style={{ color: "var(--color-text-secondary)" }}>Loading submissions…</p>
        ) : submissions.length === 0 ? (
          <p style={{ color: "var(--color-text-secondary)" }}>No KYC submissions found.</p>
        ) : (
          <div className="table-container">
            <table>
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
                    <td>{s.name}</td>
                    <td>{s.email}</td>
                    <td>{s.store_slug}</td>
                    <td>
                      <span className={`badge badge--${s.kyc_status === "verified" ? "published" : s.kyc_status === "pending" ? "pending" : "draft"}`}>
                        {s.kyc_status}
                      </span>
                    </td>
                    <td>{new Date(s.created_at).toLocaleDateString()}</td>
                    <td>
                      {s.kyc_status === "pending" && (
                        <div style={{ display: "flex", gap: "var(--space-2)" }}>
                          <button type="button" className="btn-success" style={{ fontSize: "0.8rem", padding: "4px 12px" }} onClick={() => updateStatus(s.seller_id, "verified")}>
                            Approve
                          </button>
                          <button type="button" className="btn-outline" style={{ fontSize: "0.8rem", padding: "4px 12px" }} onClick={() => updateStatus(s.seller_id, "rejected")}>
                            Reject
                          </button>
                        </div>
                      )}
                      {s.kyc_status === "verified" && <span style={{ color: "var(--color-success)" }}>✓ Verified</span>}
                      {s.kyc_status === "rejected" && <span style={{ color: "var(--color-error)" }}>✗ Rejected</span>}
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
