import { useState, useEffect, useCallback } from "react";
import { useAuth } from "../../context/AuthContext";
import { authFetch } from "../../lib/api";
import { API_BASE as API } from "../../lib/api";

type PartnerWithdrawal = {
  id: string;
  partnerId: string;
  partnerName: string;
  partnerEmail: string;
  amount: number;
  bankName: string | null;
  accountNumberMasked: string | null;
  status: string;
  adminNotes: string | null;
  requestedAt: string;
  reviewedAt: string | null;
  paidAt: string | null;
  createdAt: string;
};

export function AdminPartnerWithdrawalsPage() {
  const { user } = useAuth();
  const [withdrawals, setWithdrawals] = useState<PartnerWithdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [rejectionId, setRejectionId] = useState<string | null>(null);
  const [rejectionNotes, setRejectionNotes] = useState("");
  const [processing, setProcessing] = useState<string | null>(null);

  // Auth handled by authFetch cookies
  const headers = useCallback(() => ({}), []);
  const jsonHeaders = useCallback(() => ({ "Content-Type": "application/json" }), []);

  const fetchWithdrawals = useCallback(async (cursor?: string | null) => {
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (cursor) params.set("cursor", cursor);
    params.set("limit", "50");

    const res = await authFetch(`${API}/admin/partner-withdrawals?${params.toString()}`, { headers: headers() });
    if (!res.ok) return { withdrawals: [], nextCursor: null };
    return res.json() as Promise<{ withdrawals: PartnerWithdrawal[]; nextCursor: string | null }>;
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
    } catch { /* silent */ }
    setLoadingMore(false);
  };

  const processWithdrawal = async (id: string, action: "approve" | "reject", notes?: string) => {
    setProcessing(id);
    try {
      const res = await authFetch(`${API}/admin/partner-withdrawals/${id}/process`, {
        method: "POST", headers: jsonHeaders(),
        body: JSON.stringify({ action, notes: notes || undefined }),
      });
      if (res.ok) {
        setWithdrawals((prev) => prev.map((w) =>
          w.id === id ? { ...w, status: action === "approve" ? "paid" : "rejected", adminNotes: notes || null } : w
        ));
        setRejectionId(null);
        setRejectionNotes("");
      }
    } catch { /* silent */ }
    setProcessing(null);
  };

  const statusBadge = (status: string) => {
    const colors: Record<string, { bg: string; color: string }> = {
      requested: { bg: "rgba(245,158,11,0.1)", color: "#f59e0b" },
      approved: { bg: "rgba(59,130,246,0.1)", color: "#3b82f6" },
      paid: { bg: "rgba(16,185,129,0.1)", color: "#10b981" },
      rejected: { bg: "rgba(239,68,68,0.1)", color: "#ef4444" },
    };
    const c = colors[status] || colors.requested;
    return (
      <span style={{ padding: "3px 10px", borderRadius: 20, fontSize: "0.75rem", fontWeight: 600, background: c.bg, color: c.color }}>
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    );
  };

  return (
    <div style={{ maxWidth: 1200, margin: "0 auto" }}>
      <h1 style={{ fontSize: "1.5rem", fontWeight: 800, color: "#1f2937", marginBottom: "0.5rem" }}>Partner Withdrawals</h1>
      <p style={{ fontSize: "0.88rem", color: "#6b7280", marginBottom: "1.5rem" }}>Manage withdrawal requests from printing partners.</p>

      {/* Filters */}
      <div style={{ display: "flex", gap: 8, marginBottom: "1rem", flexWrap: "wrap" }}>
        {["all", "requested", "paid", "rejected"].map((f) => (
          <button key={f} type="button" onClick={() => setStatusFilter(f)} style={{
            padding: "6px 14px", borderRadius: 20, border: "1px solid #e5e7eb",
            background: statusFilter === f ? "#4338ca" : "white",
            color: statusFilter === f ? "white" : "#6b7280",
            fontSize: "0.8rem", fontWeight: 600, cursor: "pointer",
          }}>
            {f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ padding: "3rem", textAlign: "center", color: "#9ca3af" }}>Loading...</div>
      ) : withdrawals.length === 0 ? (
        <div style={{ background: "white", borderRadius: 12, padding: "3rem", textAlign: "center", color: "#9ca3af", border: "1px solid #e5e7eb" }}>
          No withdrawal requests found.
        </div>
      ) : (
        <div style={{ background: "white", borderRadius: 12, border: "1px solid #e5e7eb", overflow: "hidden" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "#f9fafb" }}>
                <th style={{ padding: "0.75rem 1rem", textAlign: "left", fontSize: "0.82rem", color: "#6b7280", fontWeight: 600 }}>Partner</th>
                <th style={{ padding: "0.75rem 1rem", textAlign: "left", fontSize: "0.82rem", color: "#6b7280", fontWeight: 600 }}>Amount</th>
                <th style={{ padding: "0.75rem 1rem", textAlign: "left", fontSize: "0.82rem", color: "#6b7280", fontWeight: 600 }}>Bank</th>
                <th style={{ padding: "0.75rem 1rem", textAlign: "left", fontSize: "0.82rem", color: "#6b7280", fontWeight: 600 }}>Date</th>
                <th style={{ padding: "0.75rem 1rem", textAlign: "left", fontSize: "0.82rem", color: "#6b7280", fontWeight: 600 }}>Status</th>
                <th style={{ padding: "0.75rem 1rem", textAlign: "left", fontSize: "0.82rem", color: "#6b7280", fontWeight: 600 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {withdrawals.map((w) => (
                <tr key={w.id} style={{ borderTop: "1px solid #f3f4f6" }}>
                  <td style={{ padding: "0.75rem 1rem" }}>
                    <div style={{ fontWeight: 600, fontSize: "0.88rem" }}>{w.partnerName}</div>
                    <div style={{ fontSize: "0.78rem", color: "#9ca3af" }}>{w.partnerEmail}</div>
                  </td>
                  <td style={{ padding: "0.75rem 1rem", fontSize: "0.88rem", fontWeight: 700 }}>
                    R{w.amount.toFixed(2)}
                  </td>
                  <td style={{ padding: "0.75rem 1rem", fontSize: "0.85rem", color: "#6b7280" }}>
                    {w.bankName || "-"}<br />
                    <span style={{ fontSize: "0.78rem" }}>{w.accountNumberMasked || ""}</span>
                  </td>
                  <td style={{ padding: "0.75rem 1rem", fontSize: "0.85rem", color: "#6b7280" }}>
                    {new Date(w.createdAt).toLocaleDateString("en-ZA")}
                  </td>
                  <td style={{ padding: "0.75rem 1rem" }}>
                    {statusBadge(w.status)}
                    {w.adminNotes && w.status === "rejected" && (
                      <div style={{ fontSize: "0.72rem", color: "#ef4444", marginTop: 2 }}>{w.adminNotes}</div>
                    )}
                  </td>
                  <td style={{ padding: "0.75rem 1rem" }}>
                    {w.status === "requested" && (
                      <div style={{ display: "flex", gap: 6 }}>
                        <button type="button"
                          onClick={() => processWithdrawal(w.id, "approve")}
                          disabled={processing === w.id}
                          style={{
                            padding: "4px 12px", borderRadius: 6, background: "#10b981", color: "white",
                            border: "none", fontWeight: 600, fontSize: "0.78rem", cursor: "pointer",
                            opacity: processing === w.id ? 0.6 : 1,
                          }}>
                          Approve
                        </button>
                        <button type="button"
                          onClick={() => setRejectionId(w.id)}
                          disabled={processing === w.id}
                          style={{
                            padding: "4px 12px", borderRadius: 6, background: "white", color: "#ef4444",
                            border: "1px solid #ef4444", fontWeight: 600, fontSize: "0.78rem", cursor: "pointer",
                          }}>
                          Reject
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {nextCursor && (
        <div style={{ textAlign: "center", marginTop: "1rem" }}>
          <button type="button" onClick={loadMore} disabled={loadingMore} style={{
            padding: "8px 20px", borderRadius: 8, background: "white", border: "1px solid #e5e7eb",
            color: "#6b7280", fontWeight: 600, fontSize: "0.85rem", cursor: "pointer",
          }}>
            {loadingMore ? "Loading..." : "Load More"}
          </button>
        </div>
      )}

      {/* Rejection modal */}
      {rejectionId && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100 }}
          onClick={() => setRejectionId(null)}>
          <div style={{ background: "white", borderRadius: 16, padding: "2rem", maxWidth: 400, width: "90%" }}
            onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: "1.1rem", fontWeight: 700, marginBottom: "1rem" }}>Reject Withdrawal</h3>
            <textarea value={rejectionNotes} onChange={(e) => setRejectionNotes(e.target.value)}
              placeholder="Reason for rejection (optional)"
              rows={3} style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #e5e7eb", fontSize: "0.88rem", resize: "vertical", marginBottom: "1rem" }} />
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" onClick={() => setRejectionId(null)} style={{
                flex: 1, padding: "10px", borderRadius: 8, background: "white", border: "1px solid #e5e7eb",
                color: "#6b7280", fontWeight: 600, cursor: "pointer",
              }}>Cancel</button>
              <button type="button" onClick={() => processWithdrawal(rejectionId, "reject", rejectionNotes)} style={{
                flex: 1, padding: "10px", borderRadius: 8, background: "#ef4444", border: "none",
                color: "white", fontWeight: 700, cursor: "pointer",
              }}>Reject</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
