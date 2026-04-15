import { useState, useEffect, useCallback } from "react";
import { useAuth } from "../../context/AuthContext";
import { API_BASE, authFetch } from "../../lib/api";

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
  plan_code?: string;
}

export function AdminUsersPage() {
  const { user } = useAuth();
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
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

  // Generic confirm modal. Replaces window.confirm(), which Chrome silently
  // auto-dismisses after a user ticks "Prevent this page from creating
  // additional dialogs" — that's why Delete / Assign Pro appeared to do
  // nothing: the handler's `if (!window.confirm(...)) return` short-circuited
  // without a visible prompt. A React modal can't be blocked this way.
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    destructive?: boolean;
    onConfirm: () => void;
  } | null>(null);

  const confirmAction = useCallback(
    (opts: { title: string; message: string; confirmLabel: string; destructive?: boolean; onConfirm: () => void }) =>
      setConfirmState(opts),
    [],
  );

  const flash = (type: "ok" | "err", text: string) => {
    setActionMsg({ type, text });
    setTimeout(() => setActionMsg(null), 4000);
  };

  // Uniform error logger — surfaces failures in DevTools AND sends to the
  // /client-error sink so production admin-action regressions show up
  // server-side without having to reach for a screen-share.
  const logActionFailure = useCallback((action: string, details: unknown) => {
    console.error(`[AdminUsersPage] ${action} failed`, details);
    try {
      const payload = JSON.stringify({
        message: `[admin-action] ${action} failed`,
        stack: details instanceof Error ? details.stack : String(details).slice(0, 2000),
        componentStack: `AdminUsersPage | details=${JSON.stringify(details).slice(0, 500)}`,
        url: typeof window !== "undefined" ? window.location.href : "",
        userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
      });
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        navigator.sendBeacon(`${API_BASE}/client-error`, payload);
      }
    } catch { /* never let reporting throw */ }
  }, []);

  const fetchSellers = useCallback(async (query?: string, cursor?: string) => {
    if (!user) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query) params.set("q", query);
      if (cursor) params.set("cursor", cursor);
      const res = await authFetch(`${API_BASE}/admin/sellers?${params}`, {
        
      });
      if (res.ok) {
        const data = await res.json();
        if (cursor) {
          setSellers((prev) => [...prev, ...data.sellers]);
        } else {
          setSellers(data.sellers);
        }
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

  const handleSuspend = async (sellerId: string, suspended: boolean) => {
    if (!user) return;
    try {
      const res = await authFetch(`${API_BASE}/admin/sellers/${sellerId}/suspend`, {
        method: "PUT",
        body: JSON.stringify({ suspended }),
      });
      if (res.ok) {
        flash("ok", suspended ? "Seller suspended" : "Seller unsuspended");
        fetchSellers();
      } else {
        const err = await res.json().catch(() => ({}));
        const msg = (err as { error?: string }).error || `Failed to update seller (status ${res.status})`;
        logActionFailure("suspend", { status: res.status, response: err });
        flash("err", msg);
      }
    } catch (e) {
      logActionFailure("suspend", e);
      flash("err", "Network error — see console for details");
    }
  };

  const doDelete = async (sellerId: string, email: string) => {
    if (!user) return;
    try {
      const res = await authFetch(`${API_BASE}/admin/sellers/${sellerId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        flash("ok", `Seller "${email}" deleted`);
        fetchSellers();
      } else {
        const err = await res.json().catch(() => ({}));
        const msg = (err as { error?: string }).error || `Failed to delete seller (status ${res.status})`;
        logActionFailure("delete", { status: res.status, response: err });
        flash("err", msg);
      }
    } catch (e) {
      logActionFailure("delete", e);
      flash("err", "Network error — see console for details");
    }
  };

  const handleDelete = (sellerId: string, email: string) => {
    if (!user) return;
    confirmAction({
      title: "Delete seller permanently?",
      message: `This will delete "${email}" and ALL their data (orders, payments, products, designs). This cannot be undone.`,
      confirmLabel: "Delete permanently",
      destructive: true,
      onConfirm: () => { void doDelete(sellerId, email); },
    });
  };

  // ── New actions ──

  const handleVerifyEmail = async (sellerId: string) => {
    if (!user) return;
    const res = await authFetch(`${API_BASE}/admin/sellers/${sellerId}/verify-email`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
    });
    if (res.ok) {
      flash("ok", "Email verified");
      setSellers((prev) => prev.map((s) => s.id === sellerId ? { ...s, is_email_verified: 1 } : s));
    } else flash("err", "Failed to verify email");
  };

  const handleKycAction = async (sellerId: string, status: string, rejectionReason?: string) => {
    if (!user) return;
    const res = await authFetch(`${API_BASE}/admin/sellers/${sellerId}/kyc`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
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
    const res = await authFetch(`${API_BASE}/admin/sellers/${resetTarget.id}/password`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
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

  const doAssignPlan = async (sellerId: string, plan_code: "free" | "pro") => {
    if (!user) return;
    try {
      const res = await authFetch(`${API_BASE}/admin/sellers/${sellerId}/plan`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan_code }),
      });
      if (res.ok) {
        flash("ok", plan_code === "pro" ? "Seller upgraded to Pro" : "Seller downgraded to Free");
        setSellers((prev) => prev.map((s) => s.id === sellerId ? { ...s, plan_code } : s));
      } else {
        const d = await res.json().catch(() => ({ error: "Failed" }));
        const msg = (d as { error?: string }).error || `Failed to update plan (status ${res.status})`;
        logActionFailure("assign-plan", { status: res.status, response: d });
        flash("err", msg);
      }
    } catch (e) {
      logActionFailure("assign-plan", e);
      flash("err", "Network error — see console for details");
    }
  };

  const handleAssignPlan = (sellerId: string, plan_code: "free" | "pro") => {
    if (!user) return;
    confirmAction({
      title: plan_code === "pro" ? "Upgrade seller to Pro?" : "Downgrade seller to Free?",
      message: plan_code === "pro"
        ? "The seller will immediately get access to all Pro features."
        : "The seller will lose access to Pro features on their next session.",
      confirmLabel: plan_code === "pro" ? "Upgrade to Pro" : "Downgrade to Free",
      onConfirm: () => { void doAssignPlan(sellerId, plan_code); },
    });
  };

  const handleAddSeller = async () => {
    if (!user) return;
    setAddLoading(true);
    const res = await authFetch(`${API_BASE}/admin/sellers`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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
      {/* Flash message — fixed at top of viewport so it's always visible
          regardless of how far the admin has scrolled down the sellers table. */}
      {actionMsg && (
        <div
          role="status"
          style={{
            position: "fixed",
            top: 16,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 100,
            padding: "10px 20px",
            background: actionMsg.type === "ok" ? "#d1fae5" : "#fef2f2",
            border: `1px solid ${actionMsg.type === "ok" ? "#6ee7b7" : "#fecaca"}`,
            borderRadius: 8,
            color: actionMsg.type === "ok" ? "#065f46" : "#dc2626",
            fontSize: "0.9rem",
            fontWeight: 500,
            boxShadow: "0 8px 24px rgba(15,23,42,0.12)",
            maxWidth: "90vw",
          }}
        >
          {actionMsg.text}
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
              <th style={{ textAlign: "center", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Plan</th>
              <th style={{ textAlign: "center", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Products</th>
              <th style={{ textAlign: "center", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Orders</th>
              <th style={{ textAlign: "right", padding: "0.75rem 0.5rem", fontWeight: 600 }}>Balance</th>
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
                    {(s.kyc_status === "verified" || s.kyc_status === "approved") ? badge("#065f46", "#d1fae5", "Verified") :
                     s.kyc_status === "suspended" ? badge("#991b1b", "#fef2f2", "Suspended") :
                     s.kyc_status === "rejected" ? badge("#991b1b", "#fef2f2", "Rejected") :
                     badge("#92400e", "#fef3c7", "Pending")}
                    {s.kyc_status !== "verified" && s.kyc_status !== "approved" && s.kyc_status !== "suspended" && (
                      <button type="button" onClick={() => handleKycAction(s.id, "approved")}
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
                {/* Plan */}
                <td style={{ padding: "0.75rem 0.5rem", textAlign: "center" }}>
                  {(s.plan_code || "free") === "pro"
                    ? badge("#5b21b6", "#ede9fe", "Pro")
                    : badge("#475569", "#f1f5f9", "Free")}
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
                    {(s.plan_code || "free") === "pro" ? (
                      <button type="button" onClick={() => handleAssignPlan(s.id, "free")}
                        style={{ fontSize: "0.72rem", color: "#64748b", background: "none", border: "none", cursor: "pointer", padding: "2px 4px" }}>
                        Downgrade
                      </button>
                    ) : (
                      <button type="button" onClick={() => handleAssignPlan(s.id, "pro")}
                        style={{ fontSize: "0.72rem", color: "#7c3aed", background: "none", border: "none", cursor: "pointer", padding: "2px 4px", fontWeight: 600 }}>
                        Assign Pro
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

      {/* ── Generic Confirm Modal ──
          Used by handleDelete and handleAssignPlan. Replaces window.confirm,
          which Chrome auto-dismisses after the user ticks "Prevent this page
          from creating additional dialogs" — that was silently making Delete
          and Assign Pro do nothing. */}
      {confirmState && (
        <div
          role="dialog"
          aria-modal="true"
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 1001, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={() => setConfirmState(null)}
        >
          <div
            className="card"
            style={{ width: 420, maxWidth: "90vw", padding: "1.5rem" }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ marginBottom: "0.5rem", fontSize: "1.1rem", fontWeight: 700 }}>
              {confirmState.title}
            </h3>
            <p style={{ marginBottom: "1.25rem", fontSize: "0.9rem", color: "var(--color-text-muted, #475569)", lineHeight: 1.5 }}>
              {confirmState.message}
            </p>
            <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmState(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn"
                style={confirmState.destructive ? { background: "#dc2626", color: "#fff", border: "none" } : undefined}
                onClick={() => {
                  const onConfirm = confirmState.onConfirm;
                  setConfirmState(null);
                  onConfirm();
                }}
              >
                {confirmState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
