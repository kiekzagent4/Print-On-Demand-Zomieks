import { useState, useEffect, useCallback } from "react";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { API_BASE } from "../../lib/api";

interface Seller {
  id: string;
  name: string;
  email: string;
  store_slug: string | null;
  kyc_status: string;
  is_email_verified: boolean | number;
  role: string;
  created_at: string;
  available_amount: number;
  pending_amount: number;
  product_count: number;
  order_count: number;
  ai_credits: number;
  ai_free_credits: number;
}

export function AdminUsersPage() {
  const { user } = useAuth();
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [editingCredits, setEditingCredits] = useState<string | null>(null);
  const [creditInput, setCreditInput] = useState("");
  const [creditError, setCreditError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Add seller modal
  const [showAddSeller, setShowAddSeller] = useState(false);
  const [addForm, setAddForm] = useState({ name: "", email: "", password: "", storeSlug: "" });
  const [addLoading, setAddLoading] = useState(false);

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<Seller | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [resetLoading, setResetLoading] = useState(false);

  // KYC reject modal
  const [rejectTarget, setRejectTarget] = useState<Seller | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const flash = (type: "ok" | "err", text: string) => {
    setActionMsg({ type, text });
    setTimeout(() => setActionMsg(null), 3000);
  };

  const fetchSellers = useCallback(async (query?: string, cursor?: string) => {
    if (!user) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query) params.set("q", query);
      if (cursor) params.set("cursor", cursor);
      const res = await fetch(`${API_BASE}/admin/sellers?${params}`, {
        headers: getAuthHeaders(user),
      });
      if (res.ok) {
        const data = await res.json();
        setSellers(cursor ? (prev) => [...prev, ...data.sellers] : data.sellers);
        setNextCursor(data.nextCursor);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { fetchSellers(); }, [fetchSellers]);

  const handleSearch = () => {
    setSellers([]);
    fetchSellers(search);
  };

  const handleSaveCredits = async (sellerId: string) => {
    if (!user) return;
    setCreditError(null);
    const balance = Math.max(0, Math.round(Number(creditInput) || 0));
    try {
      const res = await fetch(`${API_BASE}/admin/sellers/${sellerId}/credits`, {
        method: "PUT",
        headers: { ...getAuthHeaders(user), "Content-Type": "application/json" },
        body: JSON.stringify({ balance }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: "Failed" }));
        setCreditError(data.error || "Failed");
        return;
      }
      setEditingCredits(null);
      setSellers((prev) => prev.map((s) => s.id === sellerId ? { ...s, ai_credits: balance } : s));
    } catch {
      setCreditError("Network error");
    }
  };

  const handleSuspend = async (sellerId: string, suspended: boolean) => {
    if (!user) return;
    await fetch(`${API_BASE}/admin/sellers/${sellerId}/suspend`, {
      method: "PUT",
      headers: { ...getAuthHeaders(user), "Content-Type": "application/json" },
      body: JSON.stringify({ suspended }),
    });
    fetchSellers();
  };

  const handleDelete = async (sellerId: string, email: string) => {
    if (!user) return;
    if (!window.confirm(`Permanently delete seller "${email}" and ALL their data? This cannot be undone.`)) return;
    await fetch(`${API_BASE}/admin/sellers/${sellerId}`, {
      method: "DELETE",
      headers: getAuthHeaders(user),
    });
    fetchSellers();
  };

  // ── New actions ──

  const handleVerifyEmail = async (sellerId: string) => {
    if (!user) return;
    const res = await fetch(`${API_BASE}/admin/sellers/${sellerId}/verify-email`, {
      method: "PUT",
      headers: getAuthHeaders(user),
    });
    if (res.ok) {
      flash("ok", "Email verified");
      setSellers((prev) => prev.map((s) => s.id === sellerId ? { ...s, is_email_verified: 1 } : s));
    } else flash("err", "Failed to verify email");
  };

  const handleKycAction = async (sellerId: string, status: string, rejectionReason?: string) => {
    if (!user) return;
    const res = await fetch(`${API_BASE}/admin/sellers/${sellerId}/kyc`, {
      method: "PUT",
      headers: { ...getAuthHeaders(user), "Content-Type": "application/json" },
      body: JSON.stringify({ status, rejectionReason }),
    });
    if (res.ok) {
      flash("ok", `KYC ${status}`);
      setSellers((prev) => prev.map((s) => s.id === sellerId ? { ...s, kyc_status: status } : s));
      setRejectTarget(null);
      setRejectReason("");
    } else flash("err", "Failed to update KYC");
  };

  const handleResetPassword = async () => {
    if (!user || !resetTarget) return;
    if (newPassword.length < 8) { flash("err", "Password must be at least 8 characters"); return; }
    setResetLoading(true);
    const res = await fetch(`${API_BASE}/admin/sellers/${resetTarget.id}/password`, {
      method: "PUT",
      headers: { ...getAuthHeaders(user), "Content-Type": "application/json" },
      body: JSON.stringify({ password: newPassword }),
    });
    setResetLoading(false);
    if (res.ok) {
      flash("ok", `Password reset for ${resetTarget.email}`);
      setResetTarget(null);
      setNewPassword("");
    } else {
      const d = await res.json().catch(() => ({ error: "Failed" }));
      flash("err", d.error || "Failed to reset password");
    }
  };

  const handleAddSeller = async () => {
    if (!user) return;
    setAddLoading(true);
    const res = await fetch(`${API_BASE}/admin/sellers`, {
      method: "POST",
      headers: { ...getAuthHeaders(user), "Content-Type": "application/json" },
      body: JSON.stringify(addForm),
    });
    setAddLoading(false);
    if (res.ok) {
      flash("ok", `Seller "${addForm.name}" created`);
      setShowAddSeller(false);
      setAddForm({ name: "", email: "", password: "", storeSlug: "" });
      fetchSellers();
    } else {
      const d = await res.json().catch(() => ({ error: "Failed" }));
      flash("err", d.error || "Failed to create seller");
    }
  };

  const isVerified = (s: Seller) => s.is_email_verified === true || s.is_email_verified === 1;

  const badge = (color: string, bg: string, text: string) => (
    <span style={{ display: "inline-block", fontSize: "0.72rem", fontWeight: 600, padding: "2px 8px", borderRadius: 99, color, background: bg }}>{text}</span>
  );

  return (
    <>
      {/* Flash message */}
      {actionMsg && (
        <div style={{ padding: "8px 16px", background: actionMsg.type === "ok" ? "#d1fae5" : "#fef2f2", border: `1px solid ${actionMsg.type === "ok" ? "#6ee7b7" : "#fecaca"}`, borderRadius: 8, color: actionMsg.type === "ok" ? "#065f46" : "#dc2626", fontSize: "0.85rem", marginBottom: 12 }}>
          {actionMsg.text}
        </div>
      )}
      {creditError && (
        <div style={{ padding: "8px 16px", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 8, color: "#dc2626", fontSize: "0.85rem", marginBottom: 12 }}>
          {creditError}
        </div>
      )}

      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h1 className="page-header__title">Seller Management</h1>
          <p className="page-header__subtitle">View and manage all sellers on the platform.</p>
        </div>
        <button type="button" className="btn" onClick={() => setShowAddSeller(true)} style={{ whiteSpace: "nowrap" }}>
          + Add Seller
        </button>
      </div>

      {/* Search */}
      <div style={{ display: "flex", gap: "var(--space-3)", marginBottom: "var(--space-6)" }}>
        <input
          type="search"
          className="form-input"
          placeholder="Search by name, email, or store..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSearch()}
          style={{ flex: 1 }}
        />
        <button type="button" className="btn" onClick={handleSearch}>Search</button>
      </div>

      {/* Table */}
      <div className="card" style={{ overflow: "auto" }}>
        <table className="responsive-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
          <thead>
            <tr style={{ borderBottom: "2px solid var(--color-border)" }}>
              <th style={{ textAlign: "left", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Seller</th>
              <th style={{ textAlign: "left", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Store</th>
              <th style={{ textAlign: "center", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Email</th>
              <th style={{ textAlign: "center", padding: "0.75rem 0.5rem", fontWeight: 600 }}>KYC</th>
              <th style={{ textAlign: "center", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Products</th>
              <th style={{ textAlign: "center", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Orders</th>
              <th style={{ textAlign: "right", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Balance</th>
              <th style={{ textAlign: "center", padding: "0.75rem 0.5rem", fontWeight: 600 }}>AI Credits</th>
              <th style={{ textAlign: "center", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {sellers.map((s) => (
              <tr key={s.id} style={{ borderBottom: "1px solid var(--color-border)" }}>
                {/* Seller */}
                <td style={{ padding: "0.75rem 0.5rem" }}>
                  <div style={{ fontWeight: 600 }}>{s.name || "—"}</div>
                  <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>{s.email}</div>
                </td>
                {/* Store */}
                <td style={{ padding: "0.75rem 0.5rem" }}>
                  {s.store_slug ? (
                    <a href={`/store/${s.store_slug}`} target="_blank" rel="noopener noreferrer"
                      style={{ color: "var(--color-primary)", textDecoration: "none", fontSize: "0.82rem" }}>
                      /store/{s.store_slug}
                    </a>
                  ) : "—"}
                </td>
                {/* Email verification */}
                <td style={{ padding: "0.75rem 0.5rem", textAlign: "center" }}>
                  {isVerified(s) ? (
                    badge("#065f46", "#d1fae5", "Verified")
                  ) : (
                    <div style={{ display: "flex", alignItems: "center", gap: 4, justifyContent: "center" }}>
                      {badge("#92400e", "#fef3c7", "Unverified")}
                      <button type="button" onClick={() => handleVerifyEmail(s.id)}
                        style={{ fontSize: "0.7rem", color: "#7c3aed", background: "none", border: "none", cursor: "pointer", textDecoration: "underline", padding: 0 }}>
                        Verify
                      </button>
                    </div>
                  )}
                </td>
                {/* KYC */}
                <td style={{ padding: "0.75rem 0.5rem", textAlign: "center" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 4, justifyContent: "center", flexWrap: "wrap" }}>
                    {s.kyc_status === "verified" ? badge("#065f46", "#d1fae5", "Verified") :
                     s.kyc_status === "suspended" ? badge("#991b1b", "#fef2f2", "Suspended") :
                     s.kyc_status === "rejected" ? badge("#991b1b", "#fef2f2", "Rejected") :
                     badge("#92400e", "#fef3c7", "Pending")}
                    {s.kyc_status !== "verified" && s.kyc_status !== "suspended" && (
                      <button type="button" onClick={() => handleKycAction(s.id, "verified")}
                        style={{ fontSize: "0.68rem", color: "#10b981", background: "none", border: "none", cursor: "pointer", padding: 0 }}>
                        Approve
                      </button>
                    )}
                    {s.kyc_status !== "rejected" && s.kyc_status !== "suspended" && (
                      <button type="button" onClick={() => { setRejectTarget(s); setRejectReason(""); }}
                        style={{ fontSize: "0.68rem", color: "#ef4444", background: "none", border: "none", cursor: "pointer", padding: 0 }}>
                        Reject
                      </button>
                    )}
                  </div>
                </td>
                {/* Products */}
                <td style={{ padding: "0.75rem 0.5rem", textAlign: "center" }}>{s.product_count}</td>
                {/* Orders */}
                <td style={{ padding: "0.75rem 0.5rem", textAlign: "center" }}>{s.order_count}</td>
                {/* Balance */}
                <td style={{ padding: "0.75rem 0.5rem", textAlign: "right" }}>
                  <div style={{ fontWeight: 600 }}>R{Number(s.available_amount).toFixed(2)}</div>
                  <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                    +R{Number(s.pending_amount).toFixed(2)} pending
                  </div>
                </td>
                {/* AI Credits */}
                <td style={{ padding: "0.75rem 0.5rem", textAlign: "center" }}>
                  {editingCredits === s.id ? (
                    <div style={{ display: "flex", alignItems: "center", gap: 4, justifyContent: "center" }}>
                      <input type="number" min={0} value={creditInput}
                        onChange={(e) => setCreditInput(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") handleSaveCredits(s.id); if (e.key === "Escape") setEditingCredits(null); }}
                        autoFocus
                        style={{ width: 70, padding: "2px 6px", border: "1px solid var(--color-border)", borderRadius: 4, fontSize: "0.82rem", textAlign: "center" }}
                      />
                      <button type="button" className="btn-sm btn-ghost" onClick={() => handleSaveCredits(s.id)}
                        style={{ fontSize: "0.72rem", color: "#10b981", padding: "2px 4px" }}>Save</button>
                    </div>
                  ) : (
                    <button type="button" className="btn-sm btn-ghost"
                      onClick={() => { setEditingCredits(s.id); setCreditInput(String(s.ai_credits || 0)); }}
                      style={{ fontSize: "0.82rem", fontWeight: 600, cursor: "pointer" }}
                      title="Click to edit paid AI credits">
                      {(s.ai_credits || 0) + (s.ai_free_credits || 0)}
                      {(s.ai_free_credits || 0) > 0 && (
                        <span style={{ fontSize: "0.7rem", color: "var(--color-text-muted)", fontWeight: 400 }}>
                          {" "}({s.ai_free_credits} free)
                        </span>
                      )}
                    </button>
                  )}
                </td>
                {/* Actions */}
                <td style={{ padding: "0.75rem 0.5rem", textAlign: "center" }}>
                  <div style={{ display: "flex", gap: "4px", justifyContent: "center", flexWrap: "wrap" }}>
                    <button type="button" onClick={() => { setResetTarget(s); setNewPassword(""); }}
                      style={{ fontSize: "0.72rem", color: "#7c3aed", background: "none", border: "none", cursor: "pointer", padding: "2px 4px" }}>
                      Reset PW
                    </button>
                    {s.kyc_status === "suspended" ? (
                      <button type="button" onClick={() => handleSuspend(s.id, false)}
                        style={{ fontSize: "0.72rem", color: "#10b981", background: "none", border: "none", cursor: "pointer", padding: "2px 4px" }}>
                        Unsuspend
                      </button>
                    ) : (
                      <button type="button" onClick={() => handleSuspend(s.id, true)}
                        style={{ fontSize: "0.72rem", color: "#ef4444", background: "none", border: "none", cursor: "pointer", padding: "2px 4px" }}>
                        Suspend
                      </button>
                    )}
                    <button type="button" onClick={() => handleDelete(s.id, s.email)}
                      style={{ fontSize: "0.72rem", color: "#991b1b", background: "none", border: "none", cursor: "pointer", padding: "2px 4px" }}>
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {loading && <div style={{ padding: "2rem", textAlign: "center" }}><div className="spinner" /></div>}
        {!loading && sellers.length === 0 && (
          <div style={{ padding: "3rem", textAlign: "center", color: "var(--color-text-muted)" }}>No sellers found.</div>
        )}
        {nextCursor && !loading && (
          <div style={{ padding: "1rem", textAlign: "center" }}>
            <button type="button" className="btn-ghost" onClick={() => fetchSellers(search, nextCursor)}>Load More</button>
          </div>
        )}
      </div>

      {/* ── Add Seller Modal ── */}
      {showAddSeller && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={() => setShowAddSeller(false)}>
          <div className="card" style={{ width: 420, maxWidth: "90vw", padding: "1.5rem" }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginBottom: "1rem", fontSize: "1.1rem", fontWeight: 700 }}>Add Seller</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <input className="form-input" placeholder="Full name" value={addForm.name}
                onChange={(e) => setAddForm((p) => ({ ...p, name: e.target.value }))} />
              <input className="form-input" placeholder="Email" type="email" value={addForm.email}
                onChange={(e) => setAddForm((p) => ({ ...p, email: e.target.value }))} />
              <input className="form-input" placeholder="Password (min 8 chars)" type="password" value={addForm.password}
                onChange={(e) => setAddForm((p) => ({ ...p, password: e.target.value }))} />
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  <span style={{ fontSize: "0.82rem", color: "var(--color-text-muted)" }}>zomieks.com/store/</span>
                  <input className="form-input" placeholder="store-slug" value={addForm.storeSlug}
                    onChange={(e) => setAddForm((p) => ({ ...p, storeSlug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") }))}
                    style={{ flex: 1 }} />
                </div>
              </div>
            </div>
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem", justifyContent: "flex-end" }}>
              <button type="button" className="btn btn-secondary" onClick={() => setShowAddSeller(false)}>Cancel</button>
              <button type="button" className="btn" onClick={handleAddSeller} disabled={addLoading}>
                {addLoading ? "Creating..." : "Create Seller"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Reset Password Modal ── */}
      {resetTarget && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={() => setResetTarget(null)}>
          <div className="card" style={{ width: 380, maxWidth: "90vw", padding: "1.5rem" }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginBottom: "0.5rem", fontSize: "1.1rem", fontWeight: 700 }}>Reset Password</h3>
            <p style={{ fontSize: "0.85rem", color: "var(--color-text-muted)", marginBottom: "1rem" }}>
              For <strong>{resetTarget.email}</strong>
            </p>
            <input className="form-input" placeholder="New password (min 8 chars)" type="password" value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleResetPassword()}
              autoFocus />
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem", justifyContent: "flex-end" }}>
              <button type="button" className="btn btn-secondary" onClick={() => setResetTarget(null)}>Cancel</button>
              <button type="button" className="btn" onClick={handleResetPassword} disabled={resetLoading}>
                {resetLoading ? "Resetting..." : "Reset Password"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── KYC Reject Modal ── */}
      {rejectTarget && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={() => setRejectTarget(null)}>
          <div className="card" style={{ width: 380, maxWidth: "90vw", padding: "1.5rem" }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginBottom: "0.5rem", fontSize: "1.1rem", fontWeight: 700 }}>Reject KYC</h3>
            <p style={{ fontSize: "0.85rem", color: "var(--color-text-muted)", marginBottom: "1rem" }}>
              For <strong>{rejectTarget.name || rejectTarget.email}</strong>
            </p>
            <textarea className="form-input" placeholder="Rejection reason (optional)" value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)} rows={3} style={{ resize: "vertical" }} />
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem", justifyContent: "flex-end" }}>
              <button type="button" className="btn btn-secondary" onClick={() => setRejectTarget(null)}>Cancel</button>
              <button type="button" className="btn" style={{ background: "#ef4444" }}
                onClick={() => handleKycAction(rejectTarget.id, "rejected", rejectReason)}>
                Reject KYC
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
