import { useState, useEffect, useCallback } from "react";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { API_BASE as API } from "../../lib/api";

type Withdrawal = {
  id: string;
  seller_id: string;
  amount: number;
  bank_account_masked: string;
  status: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
  seller_name: string | null;
  seller_email: string | null;
};

export function AdminWithdrawalsPage() {
  const { user } = useAuth();
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [rejectionId, setRejectionId] = useState<string | null>(null);
  const [rejectionNotes, setRejectionNotes] = useState("");

  const headers = useCallback(() => getAuthHeaders(user), [user]);
  const jsonHeaders = useCallback(() => ({ ...getAuthHeaders(user), "Content-Type": "application/json" }), [user]);

  const fetchWithdrawals = useCallback(async (cursor?: string | null) => {
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (cursor) params.set("cursor", cursor);
    params.set("limit", "50");

    const res = await fetch(`${API}/admin/withdrawals?${params.toString()}`, { headers: headers() });
    if (!res.ok) return { withdrawals: [], nextCursor: null };
    return res.json() as Promise<{ withdrawals: Withdrawal[]; nextCursor: string | null }>;
  }, [statusFilter, headers]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchWithdrawals();
      setWithdrawals(data.withdrawals);
      setNextCursor(data.nextCursor);
    } catch {
      setWithdrawals([]);
      setNextCursor(null);
    }
    setLoading(false);
  }, [fetchWithdrawals]);

  useEffect(() => { load(); }, [load]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const data = await fetchWithdrawals(nextCursor);
      setWithdrawals((prev) => [...prev, ...data.withdrawals]);
      setNextCursor(data.nextCursor);
    } catch { /* ignore */ }
    setLoadingMore(false);
  };

  const processWithdrawal = async (id: string, status: "paid" | "rejected", notes?: string) => {
    await fetch(`${API}/admin/withdrawals/${id}/process`, {
      method: "POST",
      headers: jsonHeaders(),
      body: JSON.stringify({ status, notes: notes || undefined }),
    });
    setRejectionId(null);
    setRejectionNotes("");
    load();
  };

  const pendingCount = withdrawals.filter((w) => w.status === "requested").length;
  const paidCount = withdrawals.filter((w) => w.status === "paid").length;
  const rejectedCount = withdrawals.filter((w) => w.status === "rejected").length;

  const statusClass = (status: string) =>
    `badge badge--${({ requested: "pending", paid: "published", rejected: "cancelled" }[status]) ?? "draft"}`;

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Withdrawals</h1>
        <p className="page-header__subtitle">
          Review and process seller withdrawal requests.
        </p>
      </div>

      {/* Stats */}
      <div className="stats-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", marginBottom: "var(--space-6)" }}>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div className="stat-card__label">Total</div>
          <div className="stat-card__value">{withdrawals.length}</div>
        </div>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div className="stat-card__label">Pending</div>
          <div className="stat-card__value" style={{ color: "#f59e0b" }}>{pendingCount}</div>
        </div>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div className="stat-card__label">Paid</div>
          <div className="stat-card__value" style={{ color: "#10b981" }}>{paidCount}</div>
        </div>
        <div className="stat-card" style={{ position: "relative", overflow: "hidden" }}>
          <div className="stat-card__label">Rejected</div>
          <div className="stat-card__value" style={{ color: "#ef4444" }}>{rejectedCount}</div>
        </div>
      </div>

      {/* Status filter */}
      <div style={{
        display: "flex", gap: "var(--space-2)", marginBottom: "var(--space-4)", flexWrap: "wrap",
        padding: "var(--space-2)", background: "rgba(255,255,255,0.3)", borderRadius: "var(--radius-lg)",
        backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)",
      }}>
        {["all", "requested", "paid", "rejected"].map((f) => (
          <button
            key={f}
            type="button"
            className={statusFilter === f ? "btn btn-sm" : "btn-outline btn-sm"}
            onClick={() => setStatusFilter(f)}
            style={{ textTransform: "capitalize", borderRadius: "var(--radius-md)" }}
          >
            {f === "requested" ? "pending" : f}
          </button>
        ))}
      </div>

      {/* Table */}
      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-12)" }}>
          <div className="spinner" />
        </div>
      ) : withdrawals.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state__icon">💸</div>
          <h3 className="empty-state__title">No withdrawal requests</h3>
          <p className="empty-state__text">Withdrawal requests from sellers will appear here.</p>
        </div>
      ) : (
        <div className="card" style={{ overflow: "auto" }}>
          <div className="table-container">
            <table className="order-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Seller</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Bank Details</th>
                  <th>Notes</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {withdrawals.map((w) => (
                  <tr key={w.id}>
                    <td data-label="Date" style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
                      {new Date(w.created_at).toLocaleDateString("en-ZA")}
                    </td>
                    <td data-label="Seller">
                      <div style={{ fontWeight: 600, fontSize: "0.85rem" }}>{w.seller_name || "Unknown"}</div>
                      {w.seller_email && (
                        <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>{w.seller_email}</div>
                      )}
                    </td>
                    <td data-label="Amount" style={{ fontWeight: 600 }}>R {w.amount.toFixed(2)}</td>
                    <td data-label="Status">
                      <span className={statusClass(w.status)}>
                        {w.status === "requested" ? "pending" : w.status}
                      </span>
                    </td>
                    <td data-label="Bank" style={{ fontSize: "0.82rem", fontFamily: "var(--font-mono)" }}>
                      {w.bank_account_masked || "—"}
                    </td>
                    <td data-label="Notes" style={{ fontSize: "0.82rem", color: "var(--color-text-muted)", maxWidth: 200 }}>
                      {w.notes || "—"}
                    </td>
                    <td>
                      {w.status === "requested" ? (
                        <div style={{ display: "flex", gap: "var(--space-2)" }}>
                          <button
                            type="button"
                            className="btn-success"
                            style={{ fontSize: "0.78rem", padding: "5px 14px", borderRadius: "var(--radius-md)" }}
                            onClick={() => processWithdrawal(w.id, "paid")}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="btn-outline"
                            style={{ fontSize: "0.78rem", padding: "5px 14px", borderRadius: "var(--radius-md)" }}
                            onClick={() => { setRejectionId(w.id); setRejectionNotes(""); }}
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span style={{ fontSize: "0.82rem", color: "var(--color-text-muted)" }}>—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Load More */}
          {nextCursor && (
            <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-4)" }}>
              <button
                type="button"
                className="btn-outline"
                onClick={loadMore}
                disabled={loadingMore}
                style={{ fontSize: "0.85rem" }}
              >
                {loadingMore ? "Loading..." : "Load More"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Rejection Modal */}
      {rejectionId && (
        <div style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.4)", backdropFilter: "blur(4px)" }} onClick={() => setRejectionId(null)} />
          <div style={{
            position: "relative", background: "var(--color-bg, white)", borderRadius: "var(--radius-lg)", padding: "24px",
            maxWidth: 480, width: "90%", maxHeight: "80vh", overflow: "auto",
            boxShadow: "0 16px 48px rgba(0,0,0,0.15)",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: "1.1rem" }}>Reject Withdrawal</h3>
              <button type="button" onClick={() => setRejectionId(null)} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "1.2rem", color: "var(--color-text-muted)" }}>X</button>
            </div>
            <p style={{ color: "var(--color-text-muted)", fontSize: "0.85rem", marginBottom: 12 }}>
              Provide a reason for rejecting this withdrawal. The amount will be returned to the seller's available balance.
            </p>
            <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 600, display: "block", marginBottom: 4 }}>
              Rejection Reason
            </label>
            <textarea
              className="form-input"
              rows={3}
              value={rejectionNotes}
              onChange={(e) => setRejectionNotes(e.target.value)}
              placeholder="e.g. Bank details are incorrect, please update and try again"
              style={{ width: "100%", fontSize: "0.85rem", resize: "vertical" }}
            />
            <div style={{ display: "flex", gap: 8, marginTop: 16, justifyContent: "flex-end" }}>
              <button type="button" className="btn-outline btn-sm" onClick={() => setRejectionId(null)}>Cancel</button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => processWithdrawal(rejectionId, "rejected", rejectionNotes)}
                disabled={!rejectionNotes.trim()}
                style={{ background: "#ef4444", color: "white" }}
              >
                Reject Withdrawal
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
