import React, { useState, useEffect, useCallback } from "react";
import { useAuth, type AuthUser } from "../../context/AuthContext";
import { authFetch } from "../../lib/api";
import { API_BASE as API } from "../../lib/api";

type KycSubmission = {
  seller_id: string;
  name: string;
  email: string;
  store_slug: string;
  kyc_status: string;
  created_at: string;
  full_name: string | null;
  id_number: string | null;
  id_document_key: string | null;
  selfie_key: string | null;
  rejection_reason: string | null;
  kyc_profile_status: string | null;
  reviewed_at: string | null;
  review_count?: number;
  rejection_count?: number;
};

/** Fetches an auth-protected image and returns a blob URL */
function AuthImage({ src, alt, style, user }: { src: string; alt: string; style?: React.CSSProperties; user: AuthUser | null }) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(src, { credentials: "include" })
      .then((r) => {
        if (!r.ok) throw new Error("Failed to fetch");
        return r.blob();
      })
      .then((blob) => {
        if (!cancelled) setBlobUrl(URL.createObjectURL(blob));
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  if (error) return <span style={{ fontSize: "0.82rem", color: "var(--color-text-muted)" }}>Failed to load</span>;
  if (!blobUrl) return <div style={{ ...style, background: "var(--color-bg-secondary)", display: "flex", alignItems: "center", justifyContent: "center" }}><div className="spinner" /></div>;
  return <img src={blobUrl} alt={alt} style={style} />;
}

function getStatusBadge(s: KycSubmission) {
  if (s.kyc_status === "verified" || s.kyc_status === "approved") return { className: "badge badge--published", label: "Verified" };
  if (s.kyc_status === "rejected") {
    // Check if seller resubmitted after rejection
    if (s.kyc_profile_status === "pending") return { className: "badge badge--pending", label: "Resubmitted" };
    return { className: "badge badge--draft", label: "Rejected" };
  }
  if (s.kyc_status === "pending" || s.kyc_profile_status === "pending") {
    const isResubmission = (s.rejection_count ?? 0) > 0;
    return { className: "badge badge--pending", label: isResubmission ? "Resubmitted" : "Pending" };
  }
  return { className: "badge badge--draft", label: "Not Started" };
}

function needsReview(s: KycSubmission): boolean {
  return (s.kyc_status === "pending" || s.kyc_profile_status === "pending") && s.kyc_status !== "verified" && s.kyc_status !== "approved";
}

export function AdminKycPage() {
  const { user } = useAuth();
  const [submissions, setSubmissions] = useState<KycSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedSeller, setExpandedSeller] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");

  useEffect(() => {
    authFetch(`${API}/admin/kyc`, {  })
      .then((r) => r.json())
      .then((data) => setSubmissions(data.submissions ?? []))
      .catch((err) => console.error("[AdminKyc] submissions fetch failed:", err))
      .finally(() => setLoading(false));
  }, [user]);

  const updateStatus = useCallback(async (sellerId: string, status: string, reason?: string) => {
    await authFetch(`${API}/admin/kyc/${sellerId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, rejectionReason: reason })
    });
    setSubmissions((prev) =>
      prev.map((s) =>
        s.seller_id === sellerId
          ? { ...s, kyc_status: status, kyc_profile_status: status, rejection_reason: reason || null, reviewed_at: new Date().toISOString() }
          : s
      )
    );
    setExpandedSeller(null);
    setRejectionReason("");
  }, [user]);

  const pendingCount = submissions.filter((s) => needsReview(s)).length;
  const verifiedCount = submissions.filter((s) => s.kyc_status === "verified" || s.kyc_status === "approved").length;
  const withDocsCount = submissions.filter((s) => s.id_document_key).length;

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
          <div style={{ position: "absolute", top: -6, right: -6, fontSize: "1.3rem", opacity: 0.5, width: 40, height: 40, borderRadius: "50%", background: "rgba(59,130,246,0.1)", display: "flex", alignItems: "center", justifyContent: "center" }}>📄</div>
          <div className="stat-card__label">With Documents</div>
          <div className="stat-card__value" style={{ color: "#3b82f6" }}>{withDocsCount}</div>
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
                  <th>Documents</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {submissions.map((s) => {
                  const hasDocs = !!s.id_document_key;
                  const isExpanded = expandedSeller === s.seller_id;
                  const badge = getStatusBadge(s);
                  const showActions = needsReview(s) && hasDocs;
                  return (
                    <React.Fragment key={s.seller_id}>
                      <tr>
                        <td style={{ fontWeight: 600 }}>
                          {s.full_name || s.name}
                          {s.id_number && (
                            <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
                              ID: {s.id_number}
                            </div>
                          )}
                        </td>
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
                          {hasDocs ? (
                            <button
                              type="button"
                              className="btn-outline"
                              style={{ fontSize: "0.75rem", padding: "3px 10px" }}
                              onClick={() => setExpandedSeller(isExpanded ? null : s.seller_id)}
                            >
                              {isExpanded ? "Hide" : "View"} Documents
                            </button>
                          ) : (
                            <span style={{ fontSize: "0.82rem", color: "var(--color-text-muted)" }}>No docs</span>
                          )}
                        </td>
                        <td>
                          <span className={badge.className}>
                            {badge.label}
                          </span>
                          {(s.rejection_count ?? 0) > 0 && s.kyc_status !== "rejected" && (
                            <div style={{ fontSize: "0.72rem", color: "var(--color-text-muted)", marginTop: 2 }}>
                              Previously rejected {s.rejection_count}x
                            </div>
                          )}
                        </td>
                        <td>
                          {showActions && (
                            <div style={{ display: "flex", gap: "var(--space-2)" }}>
                              <button type="button" className="btn-success" style={{ fontSize: "0.78rem", padding: "5px 14px", borderRadius: "var(--radius-md)" }} onClick={() => updateStatus(s.seller_id, "verified")}>
                                Approve
                              </button>
                              <button type="button" className="btn-outline" style={{ fontSize: "0.78rem", padding: "5px 14px", borderRadius: "var(--radius-md)" }} onClick={() => setExpandedSeller(s.seller_id)}>
                                Reject
                              </button>
                            </div>
                          )}
                          {(s.kyc_status === "verified" || s.kyc_status === "approved") && (
                            <span style={{ color: "var(--color-success)", fontSize: "0.82rem", fontWeight: 600 }}>Verified</span>
                          )}
                          {s.kyc_status === "rejected" && s.kyc_profile_status !== "pending" && (
                            <div>
                              <span style={{ color: "var(--color-danger)", fontSize: "0.82rem", fontWeight: 600 }}>Rejected</span>
                              {s.rejection_reason && (
                                <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginTop: 2 }}>
                                  {s.rejection_reason}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                      {isExpanded && hasDocs && (
                        <tr>
                          <td colSpan={6} style={{ background: "var(--color-bg-secondary)", padding: "var(--space-4)" }}>
                            <div style={{ display: "flex", gap: "var(--space-6)", flexWrap: "wrap", alignItems: "flex-start" }}>
                              <div>
                                <div style={{ fontWeight: 600, fontSize: "0.82rem", marginBottom: "var(--space-2)" }}>ID Document</div>
                                <AuthImage
                                  src={`${API}/admin/kyc/${s.seller_id}/document/id_document`}
                                  alt="ID Document"
                                  style={{ maxWidth: 300, maxHeight: 200, borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)" }}
                                  user={user}
                                />
                              </div>
                              <div>
                                <div style={{ fontWeight: 600, fontSize: "0.82rem", marginBottom: "var(--space-2)" }}>Selfie</div>
                                <AuthImage
                                  src={`${API}/admin/kyc/${s.seller_id}/document/selfie`}
                                  alt="Selfie"
                                  style={{ maxWidth: 300, maxHeight: 200, borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)" }}
                                  user={user}
                                />
                              </div>
                              <div style={{ flex: 1, minWidth: 200 }}>
                                <div style={{ fontWeight: 600, fontSize: "0.82rem", marginBottom: "var(--space-2)" }}>Details</div>
                                <div style={{ fontSize: "0.85rem" }}>
                                  <div><strong>Name:</strong> {s.full_name}</div>
                                  <div><strong>ID:</strong> {s.id_number}</div>
                                  {s.reviewed_at && <div><strong>Last reviewed:</strong> {new Date(s.reviewed_at).toLocaleString("en-ZA")}</div>}
                                  {(s.review_count ?? 0) > 0 && <div><strong>Review history:</strong> {s.review_count} action(s), {s.rejection_count ?? 0} rejection(s)</div>}
                                </div>

                                {s.kyc_status !== "verified" && (
                                  <div style={{ marginTop: "var(--space-4)" }}>
                                    <label className="form-label" style={{ fontSize: "0.82rem" }}>Rejection Reason (optional)</label>
                                    <textarea
                                      className="form-input"
                                      rows={2}
                                      value={rejectionReason}
                                      onChange={(e) => setRejectionReason(e.target.value)}
                                      placeholder="e.g. ID photo is blurry, please re-upload"
                                      style={{ fontSize: "0.85rem" }}
                                    />
                                    <div style={{ display: "flex", gap: "var(--space-2)", marginTop: "var(--space-3)" }}>
                                      <button type="button" className="btn-success" style={{ fontSize: "0.78rem", padding: "5px 14px" }} onClick={() => updateStatus(s.seller_id, "verified")}>
                                        Approve
                                      </button>
                                      <button type="button" className="btn" style={{ fontSize: "0.78rem", padding: "5px 14px", background: "var(--color-danger)" }} onClick={() => updateStatus(s.seller_id, "rejected", rejectionReason)}>
                                        Reject
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
