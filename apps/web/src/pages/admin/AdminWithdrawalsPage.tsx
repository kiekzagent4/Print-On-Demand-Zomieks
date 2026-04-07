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
  payment_reference: string | null;
  created_at: string;
  updated_at: string;
  seller_name: string | null;
  seller_email: string | null;
  seller_bank_details: string | null;
  kyc_status: string | null;
};

type BankDetails = {
  bank_name?: string;
  account_holder?: string;
  account_number?: string;
  branch_code?: string;
  account_type?: string;
};

const KYC_BADGES: Record<string, { label: string; color: string; bg: string }> = {
  verified: { label: "✓ KYC Verified", color: "#059669", bg: "#ecfdf5" },
  approved: { label: "✓ KYC Verified", color: "#059669", bg: "#ecfdf5" },
  pending: { label: "⏳ KYC Pending", color: "#d97706", bg: "#fef3c7" },
  rejected: { label: "✕ KYC Rejected", color: "#dc2626", bg: "#fef2f2" },
  not_started: { label: "○ No KYC", color: "#6b7280", bg: "#f3f4f6" },
};

const STATUS_BADGES: Record<string, { label: string; color: string; bg: string }> = {
  requested: { label: "Pending", color: "#d97706", bg: "#fef3c7" },
  processing: { label: "Processing", color: "#2563eb", bg: "#dbeafe" },
  paid: { label: "Paid", color: "#059669", bg: "#ecfdf5" },
  rejected: { label: "Rejected", color: "#dc2626", bg: "#fef2f2" },
  completed: { label: "Completed", color: "#059669", bg: "#ecfdf5" },
};

function parseBankDetails(json: string | null): BankDetails | null {
  if (!json) return null;
  try { return JSON.parse(json) as BankDetails; } catch { return null; }
}

export function AdminWithdrawalsPage() {
  const { user } = useAuth();
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  // Detail modal
  const [detailW, setDetailW] = useState<Withdrawal | null>(null);
  const [actionStatus, setActionStatus] = useState<string>("");
  const [actionNotes, setActionNotes] = useState("");
  const [actionRef, setActionRef] = useState("");
  const [processing, setProcessing] = useState(false);

  const headers = useCallback(() => getAuthHeaders(user), [user]);
  const jsonHeaders = useCallback(() => ({ ...getAuthHeaders(user), "Content-Type": "application/json" }), [user]);

  const fetchWithdrawals = useCallback(async (cursor?: string | null) => {
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter === "pending" ? "requested" : statusFilter);
    if (cursor) params.set("cursor", cursor);
    params.set("limit", "50");
    const res = await fetch(`${API}/admin/withdrawals?${params}`, { headers: headers() });
    if (!res.ok) return { withdrawals: [], nextCursor: null };
    return res.json() as Promise<{ withdrawals: Withdrawal[]; nextCursor: string | null }>;
  }, [statusFilter, headers]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchWithdrawals();
      setWithdrawals(data.withdrawals);
      setNextCursor(data.nextCursor);
    } catch { setWithdrawals([]); }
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

  const processWithdrawal = async () => {
    if (!detailW || !actionStatus) return;
    setProcessing(true);
    try {
      const res = await fetch(`${API}/admin/withdrawals/${detailW.id}/process`, {
        method: "POST", headers: jsonHeaders(),
        body: JSON.stringify({
          status: actionStatus,
          notes: actionNotes.trim() || undefined,
          paymentReference: actionRef.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({})) as { error?: string };
        alert(err.error || "Failed to process withdrawal");
      } else {
        setDetailW(null);
        load();
      }
    } catch { alert("Network error"); }
    setProcessing(false);
  };

  const exportCSV = () => {
    const rows = [["Date", "Seller", "Email", "Amount", "Status", "Bank", "Account Holder", "Account Number", "Branch Code", "Payment Ref", "Notes"]];
    for (const w of withdrawals) {
      const bank = parseBankDetails(w.seller_bank_details);
      rows.push([
        new Date(w.created_at).toLocaleDateString("en-ZA"),
        w.seller_name || "", w.seller_email || "",
        `R${w.amount.toFixed(2)}`, w.status,
        bank?.bank_name || "", bank?.account_holder || "", bank?.account_number || "", bank?.branch_code || "",
        w.payment_reference || "", w.notes || "",
      ]);
    }
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `withdrawals-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const counts = { total: withdrawals.length, pending: 0, processing: 0, paid: 0, rejected: 0 };
  for (const w of withdrawals) {
    if (w.status === "requested") counts.pending++;
    else if (w.status === "processing") counts.processing++;
    else if (w.status === "paid" || w.status === "completed") counts.paid++;
    else if (w.status === "rejected") counts.rejected++;
  }

  return (
    <>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 className="page-header__title">Withdrawals</h1>
          <p className="page-header__subtitle">Review and process seller withdrawal requests.</p>
        </div>
        <button type="button" className="btn-outline" onClick={exportCSV} style={{ fontSize: "0.82rem", whiteSpace: "nowrap" }}>
          📥 Export CSV
        </button>
      </div>

      {/* Stats */}
      <div className="stats-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", marginBottom: "var(--space-6)" }}>
        {[
          { label: "Total", value: counts.total, color: undefined },
          { label: "Pending", value: counts.pending, color: "#f59e0b" },
          { label: "Processing", value: counts.processing, color: "#2563eb" },
          { label: "Paid", value: counts.paid, color: "#10b981" },
          { label: "Rejected", value: counts.rejected, color: "#ef4444" },
        ].map((s) => (
          <div key={s.label} className="stat-card">
            <div className="stat-card__label">{s.label}</div>
            <div className="stat-card__value" style={{ color: s.color }}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Status filter */}
      <div style={{ display: "flex", gap: "var(--space-2)", marginBottom: "var(--space-4)", flexWrap: "wrap" }}>
        {["all", "pending", "processing", "paid", "rejected"].map((f) => (
          <button key={f} type="button"
            className={statusFilter === f ? "btn btn-sm" : "btn-outline btn-sm"}
            onClick={() => setStatusFilter(f)}
            style={{ textTransform: "capitalize", borderRadius: "var(--radius-md)" }}>
            {f === "pending" ? "Pending" : f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      {/* Table */}
      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-12)" }}><div className="spinner" /></div>
      ) : withdrawals.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state__icon">💸</div>
          <h3 className="empty-state__title">No withdrawal requests</h3>
          <p className="empty-state__text">Withdrawal requests from sellers will appear here.</p>
        </div>
      ) : (
        <div className="card" style={{ overflow: "auto" }}>
          <table className="order-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Seller</th>
                <th>Amount</th>
                <th>KYC</th>
                <th>Status</th>
                <th>Bank</th>
                <th>Ref</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {withdrawals.map((w) => {
                const kyc = KYC_BADGES[w.kyc_status || "not_started"] || KYC_BADGES.not_started;
                const st = STATUS_BADGES[w.status] || STATUS_BADGES.requested;
                const bank = parseBankDetails(w.seller_bank_details);
                return (
                  <tr key={w.id} style={{ cursor: "pointer" }} onClick={() => { setDetailW(w); setActionStatus(""); setActionNotes(""); setActionRef(""); }}>
                    <td style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
                      {new Date(w.created_at).toLocaleDateString("en-ZA")}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, fontSize: "0.85rem" }}>{w.seller_name || "Unknown"}</div>
                      <div style={{ fontSize: "0.72rem", color: "var(--color-text-muted)" }}>{w.seller_email}</div>
                    </td>
                    <td style={{ fontWeight: 700, fontSize: "0.92rem" }}>R{w.amount.toFixed(2)}</td>
                    <td>
                      <span style={{ padding: "2px 8px", borderRadius: 8, fontSize: "0.7rem", fontWeight: 600, background: kyc.bg, color: kyc.color }}>
                        {kyc.label}
                      </span>
                    </td>
                    <td>
                      <span style={{ padding: "3px 10px", borderRadius: 12, fontSize: "0.75rem", fontWeight: 600, background: st.bg, color: st.color }}>
                        {st.label}
                      </span>
                    </td>
                    <td style={{ fontSize: "0.78rem" }}>
                      {bank ? (
                        <div>
                          <div style={{ fontWeight: 600 }}>{bank.bank_name}</div>
                          <div style={{ color: "var(--color-text-muted)", fontSize: "0.72rem" }}>{bank.account_holder}</div>
                        </div>
                      ) : (
                        <span style={{ color: "var(--color-text-muted)" }}>{w.bank_account_masked || "—"}</span>
                      )}
                    </td>
                    <td style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
                      {w.payment_reference || "—"}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <button type="button" className="btn-outline" style={{ fontSize: "0.72rem", padding: "3px 10px" }}
                        onClick={() => { setDetailW(w); setActionStatus(""); setActionNotes(""); setActionRef(""); }}>
                        View
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {nextCursor && (
            <div style={{ display: "flex", justifyContent: "center", padding: "var(--space-4)" }}>
              <button type="button" className="btn-outline" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? "Loading..." : "Load More"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Detail Modal */}
      {detailW && (() => {
        const bank = parseBankDetails(detailW.seller_bank_details);
        const kyc = KYC_BADGES[detailW.kyc_status || "not_started"] || KYC_BADGES.not_started;
        const st = STATUS_BADGES[detailW.status] || STATUS_BADGES.requested;
        const isKycVerified = detailW.kyc_status === "verified" || detailW.kyc_status === "approved";
        const canProcess = detailW.status === "requested" || detailW.status === "processing";

        return (
          <div style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.4)", backdropFilter: "blur(4px)" }} onClick={() => setDetailW(null)} />
            <div style={{ position: "relative", background: "white", borderRadius: 16, padding: 0, maxWidth: 560, width: "95%", maxHeight: "90vh", overflow: "auto", boxShadow: "0 16px 48px rgba(0,0,0,0.2)" }}>
              {/* Header */}
              <div style={{ padding: "20px 24px", borderBottom: "1px solid #e5e7eb", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700 }}>Withdrawal Request</h3>
                  <div style={{ fontSize: "0.78rem", color: "#6b7280", marginTop: 2 }}>
                    {new Date(detailW.created_at).toLocaleDateString("en-ZA", { weekday: "short", year: "numeric", month: "short", day: "numeric" })}
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ padding: "3px 12px", borderRadius: 12, fontSize: "0.78rem", fontWeight: 600, background: st.bg, color: st.color }}>{st.label}</span>
                  <button type="button" onClick={() => setDetailW(null)} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "1.2rem", color: "#9ca3af" }}>✕</button>
                </div>
              </div>

              <div style={{ padding: "20px 24px", display: "flex", flexDirection: "column", gap: 20 }}>
                {/* Seller + Amount */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                  <div>
                    <div style={{ fontSize: "0.72rem", color: "#9ca3af", fontWeight: 600, textTransform: "uppercase", marginBottom: 4 }}>Seller</div>
                    <div style={{ fontWeight: 700 }}>{detailW.seller_name || "Unknown"}</div>
                    <div style={{ fontSize: "0.78rem", color: "#6b7280" }}>{detailW.seller_email}</div>
                    <span style={{ display: "inline-block", marginTop: 6, padding: "2px 10px", borderRadius: 8, fontSize: "0.72rem", fontWeight: 600, background: kyc.bg, color: kyc.color }}>{kyc.label}</span>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: "0.72rem", color: "#9ca3af", fontWeight: 600, textTransform: "uppercase", marginBottom: 4 }}>Amount</div>
                    <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#1f2937" }}>R{detailW.amount.toFixed(2)}</div>
                  </div>
                </div>

                {/* Bank Details */}
                <div style={{ background: "#f9fafb", borderRadius: 10, padding: 16 }}>
                  <div style={{ fontSize: "0.82rem", fontWeight: 700, marginBottom: 8 }}>🏦 Banking Details</div>
                  {bank ? (
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: "0.85rem" }}>
                      <div><span style={{ color: "#6b7280" }}>Bank:</span> <strong>{bank.bank_name}</strong></div>
                      <div><span style={{ color: "#6b7280" }}>Holder:</span> <strong>{bank.account_holder}</strong></div>
                      <div><span style={{ color: "#6b7280" }}>Account:</span> <strong style={{ fontFamily: "monospace" }}>{bank.account_number}</strong></div>
                      <div><span style={{ color: "#6b7280" }}>Branch:</span> <strong style={{ fontFamily: "monospace" }}>{bank.branch_code}</strong></div>
                      {bank.account_type && <div><span style={{ color: "#6b7280" }}>Type:</span> <strong>{bank.account_type}</strong></div>}
                    </div>
                  ) : (
                    <div style={{ color: "#d97706", fontSize: "0.85rem" }}>⚠️ No bank details saved — masked: {detailW.bank_account_masked}</div>
                  )}
                </div>

                {/* Payment Reference (if exists) */}
                {detailW.payment_reference && (
                  <div style={{ background: "#ecfdf5", borderRadius: 10, padding: 12, fontSize: "0.85rem" }}>
                    <span style={{ color: "#6b7280" }}>Payment Reference:</span> <strong style={{ color: "#059669" }}>{detailW.payment_reference}</strong>
                  </div>
                )}

                {/* Notes */}
                {detailW.notes && (
                  <div style={{ background: "#fef3c7", borderRadius: 10, padding: 12, fontSize: "0.85rem" }}>
                    <span style={{ color: "#6b7280" }}>Notes:</span> {detailW.notes}
                  </div>
                )}

                {/* KYC gate warning */}
                {canProcess && !isKycVerified && (
                  <div style={{ background: "#fef2f2", border: "1px solid #fca5a5", borderRadius: 10, padding: 12, fontSize: "0.85rem", color: "#dc2626" }}>
                    ⚠️ <strong>Cannot approve:</strong> Seller KYC is not verified. Ask seller to complete verification first.
                  </div>
                )}

                {/* Actions */}
                {canProcess && (
                  <div style={{ borderTop: "1px solid #e5e7eb", paddingTop: 16 }}>
                    <div style={{ fontSize: "0.82rem", fontWeight: 700, marginBottom: 8 }}>Process Withdrawal</div>
                    <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                      {detailW.status === "requested" && (
                        <button type="button" onClick={() => setActionStatus("processing")}
                          style={{ flex: 1, padding: "8px 14px", borderRadius: 8, border: actionStatus === "processing" ? "2px solid #2563eb" : "1px solid #d1d5db", background: actionStatus === "processing" ? "#dbeafe" : "#fff", color: "#2563eb", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                          Mark Processing
                        </button>
                      )}
                      <button type="button" onClick={() => setActionStatus("paid")}
                        disabled={!isKycVerified}
                        style={{ flex: 1, padding: "8px 14px", borderRadius: 8, border: actionStatus === "paid" ? "2px solid #059669" : "1px solid #d1d5db", background: actionStatus === "paid" ? "#ecfdf5" : "#fff", color: isKycVerified ? "#059669" : "#9ca3af", fontWeight: 600, fontSize: "0.82rem", cursor: isKycVerified ? "pointer" : "not-allowed" }}>
                        Approve & Pay
                      </button>
                      <button type="button" onClick={() => setActionStatus("rejected")}
                        style={{ flex: 1, padding: "8px 14px", borderRadius: 8, border: actionStatus === "rejected" ? "2px solid #dc2626" : "1px solid #d1d5db", background: actionStatus === "rejected" ? "#fef2f2" : "#fff", color: "#dc2626", fontWeight: 600, fontSize: "0.82rem", cursor: "pointer" }}>
                        Reject
                      </button>
                    </div>

                    {actionStatus && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        {(actionStatus === "paid" || actionStatus === "processing") && (
                          <div>
                            <label style={{ fontSize: "0.78rem", fontWeight: 600, display: "block", marginBottom: 4 }}>Payment Reference (bank transfer ref)</label>
                            <input type="text" value={actionRef} onChange={(e) => setActionRef(e.target.value)}
                              placeholder="e.g. EFT-20260407-001"
                              style={{ width: "100%", padding: "8px 12px", borderRadius: 6, border: "1px solid #d1d5db", fontSize: "0.85rem" }} />
                          </div>
                        )}
                        <div>
                          <label style={{ fontSize: "0.78rem", fontWeight: 600, display: "block", marginBottom: 4 }}>
                            {actionStatus === "rejected" ? "Rejection Reason *" : "Notes (optional)"}
                          </label>
                          <textarea value={actionNotes} onChange={(e) => setActionNotes(e.target.value)}
                            placeholder={actionStatus === "rejected" ? "Reason for rejecting..." : "Any notes..."}
                            rows={2}
                            style={{ width: "100%", padding: "8px 12px", borderRadius: 6, border: "1px solid #d1d5db", fontSize: "0.85rem", resize: "vertical" }} />
                        </div>
                        <button type="button" onClick={processWithdrawal}
                          disabled={processing || (actionStatus === "rejected" && !actionNotes.trim())}
                          style={{
                            padding: "10px 20px", borderRadius: 8, border: "none", fontWeight: 700, fontSize: "0.88rem", cursor: "pointer",
                            background: actionStatus === "paid" ? "#059669" : actionStatus === "rejected" ? "#dc2626" : "#2563eb",
                            color: "white",
                          }}>
                          {processing ? "Processing..." : actionStatus === "paid" ? "Confirm Payment" : actionStatus === "rejected" ? "Confirm Rejection" : "Set Processing"}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}
