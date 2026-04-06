import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE } from "../../lib/api";
import { usePartnerAuth } from "../../context/PartnerAuthContext";

interface Balance {
  totalEarned: number;
  totalPaid: number;
  pendingWithdrawals: number;
  balanceOwed: number;
  availableForWithdrawal: number;
}

interface Payment {
  id: string; amount: number; status: string; reference: string | null; createdAt: string; paidAt: string | null;
}

interface Withdrawal {
  id: string; amount: number; bankName: string | null; accountNumberMasked: string | null;
  status: string; adminNotes: string | null; requestedAt: string; reviewedAt: string | null; createdAt: string;
}

export function PartnerFinancesPage() {
  const navigate = useNavigate();
  const { partnerToken, getHeaders, logout } = usePartnerAuth();
  const [balance, setBalance] = useState<Balance | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"overview" | "earnings" | "withdrawals" | "payments">("overview");
  const [orderEarnings, setOrderEarnings] = useState<Array<{
    id: string; orderRef: string; productName: string; partnerPrice: number;
    shippingReimbursement: number; totalEarning: number; status: string;
    assignedAt: string; completedAt: string | null;
  }>>([]);

  // Withdrawal modal
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [wdAmount, setWdAmount] = useState("");
  const [wdBankName, setWdBankName] = useState("");
  const [wdAccountNumber, setWdAccountNumber] = useState("");
  const [wdLoading, setWdLoading] = useState(false);
  const [wdError, setWdError] = useState("");
  const [wdSuccess, setWdSuccess] = useState(false);

  const fetchData = useCallback(async () => {
    if (!partnerToken) return;
    try {
      const headers = getHeaders();
      const [balRes, payRes, wdRes, ordersRes] = await Promise.all([
        fetch(`${API_BASE}/partner/balance`, { headers }),
        fetch(`${API_BASE}/partner/payments`, { headers }),
        fetch(`${API_BASE}/partner/withdrawals`, { headers }),
        fetch(`${API_BASE}/partner/orders`, { headers }),
      ]);
      if (balRes.status === 401) { logout(); navigate("/partner/login"); return; }
      const [balData, payData, wdData, ordersData] = await Promise.all([balRes.json(), payRes.json(), wdRes.json(), ordersRes.json()]);
      setBalance(balData);
      setPayments(payData.payments || []);
      setWithdrawals(wdData.withdrawals || []);
      // Map orders to earnings view
      setOrderEarnings((ordersData.orders || []).map((o: Record<string, unknown>) => ({
        id: o.id, orderRef: o.orderRef, productName: o.productName,
        partnerPrice: Number(o.partnerPrice) || 0,
        shippingReimbursement: Number(o.shippingReimbursement) || 0,
        totalEarning: Number(o.totalEarning) || 0,
        status: String(o.status), assignedAt: String(o.assignedAt),
        completedAt: o.completedAt ? String(o.completedAt) : null,
      })));
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, [partnerToken, getHeaders, logout, navigate]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const submitWithdrawal = async () => {
    const amount = parseFloat(wdAmount);
    if (!amount || amount < 100) { setWdError("Minimum withdrawal is R100."); return; }
    if (balance && amount > balance.availableForWithdrawal) { setWdError(`Maximum available: R${balance.availableForWithdrawal.toFixed(2)}`); return; }

    setWdLoading(true); setWdError("");
    try {
      const res = await fetch(`${API_BASE}/partner/withdrawals`, {
        method: "POST", headers: getHeaders(),
        body: JSON.stringify({ amount, bankName: wdBankName || undefined, accountNumber: wdAccountNumber || undefined }),
      });
      const data = await res.json();
      if (!res.ok) { setWdError(data.error || "Request failed."); return; }
      setWdSuccess(true);
      // Refresh data
      fetchData();
      setTimeout(() => { setShowWithdrawModal(false); setWdSuccess(false); setWdAmount(""); }, 2000);
    } catch { setWdError("Network error."); }
    finally { setWdLoading(false); }
  };

  const statusBadge = (status: string) => {
    const colors: Record<string, { bg: string; color: string }> = {
      requested: { bg: "rgba(245,158,11,0.1)", color: "#f59e0b" },
      approved: { bg: "rgba(59,130,246,0.1)", color: "#3b82f6" },
      paid: { bg: "rgba(16,185,129,0.1)", color: "#10b981" },
      rejected: { bg: "rgba(239,68,68,0.1)", color: "#ef4444" },
      pending: { bg: "rgba(245,158,11,0.1)", color: "#f59e0b" },
    };
    const c = colors[status] || colors.pending;
    return (
      <span style={{ padding: "3px 10px", borderRadius: 20, fontSize: "0.75rem", fontWeight: 600, background: c.bg, color: c.color }}>
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    );
  };

  if (loading) return <div style={{ padding: "3rem", textAlign: "center", color: "#9ca3af" }}>Loading...</div>;

  return (
    <div>
      <h1 style={{ fontSize: "1.5rem", fontWeight: 800, color: "#1f2937", marginBottom: "1.5rem" }}>Finances</h1>

      {/* Balance cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "1rem", marginBottom: "1.5rem" }}>
        {[
          { label: "Total Earned", value: balance?.totalEarned || 0, color: "#10b981" },
          { label: "Total Paid", value: balance?.totalPaid || 0, color: "#3b82f6" },
          { label: "Pending Withdrawals", value: balance?.pendingWithdrawals || 0, color: "#f59e0b" },
          { label: "Available", value: balance?.availableForWithdrawal || 0, color: "#7c3aed" },
        ].map((s) => (
          <div key={s.label} style={{ background: "white", borderRadius: 12, padding: "1.25rem", border: "1px solid #e5e7eb" }}>
            <div style={{ fontSize: "0.78rem", color: "#9ca3af", marginBottom: 4 }}>{s.label}</div>
            <div style={{ fontSize: "1.5rem", fontWeight: 800, color: s.color }}>R{s.value.toFixed(2)}</div>
          </div>
        ))}
      </div>

      {/* Withdraw button */}
      {balance && balance.availableForWithdrawal >= 100 && (
        <button type="button" onClick={() => setShowWithdrawModal(true)} style={{
          padding: "10px 24px", borderRadius: 10, background: "linear-gradient(135deg, #4338ca, #6366f1)",
          color: "white", border: "none", fontWeight: 700, fontSize: "0.9rem", cursor: "pointer", marginBottom: "1.5rem",
        }}>
          Request Withdrawal
        </button>
      )}

      {/* Tabs */}
      <div style={{ display: "flex", gap: 4, marginBottom: "1.5rem", background: "white", borderRadius: 10, padding: 4, border: "1px solid #e5e7eb", width: "fit-content" }}>
        {(["overview", "earnings", "withdrawals", "payments"] as const).map((tab) => (
          <button key={tab} type="button" onClick={() => setActiveTab(tab)} style={{
            padding: "8px 20px", borderRadius: 8, border: "none",
            background: activeTab === tab ? "#4338ca" : "transparent",
            color: activeTab === tab ? "white" : "#6b7280",
            fontWeight: 600, fontSize: "0.85rem", cursor: "pointer",
          }}>
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      {/* Overview */}
      {activeTab === "overview" && (
        <div style={{ background: "white", borderRadius: 12, padding: "1.5rem", border: "1px solid #e5e7eb" }}>
          <h3 style={{ fontSize: "1rem", fontWeight: 700, color: "#1f2937", marginBottom: "1rem" }}>Financial Summary</h3>
          <div style={{ fontSize: "0.88rem", lineHeight: 2, color: "#3b434c" }}>
            <div>You have earned <strong style={{ color: "#10b981" }}>R{(balance?.totalEarned || 0).toFixed(2)}</strong> from completed orders.</div>
            <div>Of this, <strong style={{ color: "#3b82f6" }}>R{(balance?.totalPaid || 0).toFixed(2)}</strong> has been paid out to you.</div>
            {(balance?.pendingWithdrawals || 0) > 0 && (
              <div><strong style={{ color: "#f59e0b" }}>R{balance!.pendingWithdrawals.toFixed(2)}</strong> is pending in withdrawal requests.</div>
            )}
            <div style={{ marginTop: 8, fontSize: "1rem" }}>
              Available for withdrawal: <strong style={{ color: "#7c3aed", fontSize: "1.2rem" }}>R{(balance?.availableForWithdrawal || 0).toFixed(2)}</strong>
            </div>
          </div>
        </div>
      )}

      {/* Per-Order Earnings */}
      {activeTab === "earnings" && (
        <div style={{ background: "white", borderRadius: 12, border: "1px solid #e5e7eb", overflow: "hidden" }}>
          {orderEarnings.length === 0 ? (
            <div style={{ padding: "3rem", textAlign: "center", color: "#9ca3af" }}>No orders yet.</div>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid #e5e7eb" }}>
                  <th style={{ padding: "12px 16px", textAlign: "left", fontSize: "0.78rem", fontWeight: 600, color: "#6b7280", textTransform: "uppercase" }}>Order</th>
                  <th style={{ padding: "12px 16px", textAlign: "left", fontSize: "0.78rem", fontWeight: 600, color: "#6b7280", textTransform: "uppercase" }}>Product</th>
                  <th style={{ padding: "12px 16px", textAlign: "right", fontSize: "0.78rem", fontWeight: 600, color: "#6b7280", textTransform: "uppercase" }}>Print Cost</th>
                  <th style={{ padding: "12px 16px", textAlign: "right", fontSize: "0.78rem", fontWeight: 600, color: "#6b7280", textTransform: "uppercase" }}>Shipping</th>
                  <th style={{ padding: "12px 16px", textAlign: "right", fontSize: "0.78rem", fontWeight: 600, color: "#6b7280", textTransform: "uppercase" }}>Total</th>
                  <th style={{ padding: "12px 16px", textAlign: "center", fontSize: "0.78rem", fontWeight: 600, color: "#6b7280", textTransform: "uppercase" }}>Status</th>
                  <th style={{ padding: "12px 16px", textAlign: "right", fontSize: "0.78rem", fontWeight: 600, color: "#6b7280", textTransform: "uppercase" }}>Date</th>
                </tr>
              </thead>
              <tbody>
                {orderEarnings.map((o) => {
                  const statusColors: Record<string, string> = { assigned: "#f59e0b", accepted: "#3b82f6", printing: "#8b5cf6", completed: "#10b981" };
                  return (
                    <tr key={o.id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                      <td style={{ padding: "12px 16px", fontSize: "0.85rem", fontFamily: "monospace", fontWeight: 600 }}>{o.orderRef}</td>
                      <td style={{ padding: "12px 16px", fontSize: "0.85rem" }}>{o.productName}</td>
                      <td style={{ padding: "12px 16px", fontSize: "0.85rem", textAlign: "right", fontWeight: 600 }}>R{o.partnerPrice.toFixed(2)}</td>
                      <td style={{ padding: "12px 16px", fontSize: "0.85rem", textAlign: "right", color: "#6b7280" }}>R{o.shippingReimbursement.toFixed(2)}</td>
                      <td style={{ padding: "12px 16px", fontSize: "0.85rem", textAlign: "right", fontWeight: 700, color: "#4338ca" }}>R{o.totalEarning.toFixed(2)}</td>
                      <td style={{ padding: "12px 16px", textAlign: "center" }}>
                        <span style={{ padding: "2px 10px", borderRadius: 12, fontSize: "0.75rem", fontWeight: 600, color: statusColors[o.status] || "#6b7280", background: `${statusColors[o.status] || "#6b7280"}15` }}>
                          {o.status}
                        </span>
                      </td>
                      <td style={{ padding: "12px 16px", fontSize: "0.78rem", color: "#9ca3af", textAlign: "right" }}>
                        {new Date(o.completedAt || o.assignedAt).toLocaleDateString("en-ZA")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Withdrawals */}
      {activeTab === "withdrawals" && (
        <div style={{ background: "white", borderRadius: 12, border: "1px solid #e5e7eb", overflow: "hidden" }}>
          {withdrawals.length === 0 ? (
            <div style={{ padding: "3rem", textAlign: "center", color: "#9ca3af" }}>No withdrawal requests yet.</div>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "#f9fafb" }}>
                  <th style={{ padding: "0.75rem 1rem", textAlign: "left", fontSize: "0.82rem", color: "#6b7280", fontWeight: 600 }}>Date</th>
                  <th style={{ padding: "0.75rem 1rem", textAlign: "left", fontSize: "0.82rem", color: "#6b7280", fontWeight: 600 }}>Amount</th>
                  <th style={{ padding: "0.75rem 1rem", textAlign: "left", fontSize: "0.82rem", color: "#6b7280", fontWeight: 600 }}>Bank</th>
                  <th style={{ padding: "0.75rem 1rem", textAlign: "left", fontSize: "0.82rem", color: "#6b7280", fontWeight: 600 }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {withdrawals.map((w) => (
                  <tr key={w.id} style={{ borderTop: "1px solid #f3f4f6" }}>
                    <td style={{ padding: "0.75rem 1rem", fontSize: "0.85rem" }}>{new Date(w.createdAt).toLocaleDateString("en-ZA")}</td>
                    <td style={{ padding: "0.75rem 1rem", fontSize: "0.85rem", fontWeight: 700 }}>R{w.amount.toFixed(2)}</td>
                    <td style={{ padding: "0.75rem 1rem", fontSize: "0.85rem", color: "#6b7280" }}>{w.bankName || "-"} {w.accountNumberMasked || ""}</td>
                    <td style={{ padding: "0.75rem 1rem" }}>
                      {statusBadge(w.status)}
                      {w.adminNotes && w.status === "rejected" && (
                        <div style={{ fontSize: "0.75rem", color: "#ef4444", marginTop: 2 }}>{w.adminNotes}</div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Payments */}
      {activeTab === "payments" && (
        <div style={{ background: "white", borderRadius: 12, border: "1px solid #e5e7eb", overflow: "hidden" }}>
          {payments.length === 0 ? (
            <div style={{ padding: "3rem", textAlign: "center", color: "#9ca3af" }}>No payments recorded yet.</div>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "#f9fafb" }}>
                  <th style={{ padding: "0.75rem 1rem", textAlign: "left", fontSize: "0.82rem", color: "#6b7280", fontWeight: 600 }}>Date</th>
                  <th style={{ padding: "0.75rem 1rem", textAlign: "left", fontSize: "0.82rem", color: "#6b7280", fontWeight: 600 }}>Amount</th>
                  <th style={{ padding: "0.75rem 1rem", textAlign: "left", fontSize: "0.82rem", color: "#6b7280", fontWeight: 600 }}>Reference</th>
                  <th style={{ padding: "0.75rem 1rem", textAlign: "left", fontSize: "0.82rem", color: "#6b7280", fontWeight: 600 }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} style={{ borderTop: "1px solid #f3f4f6" }}>
                    <td style={{ padding: "0.75rem 1rem", fontSize: "0.85rem" }}>{new Date(p.createdAt).toLocaleDateString("en-ZA")}</td>
                    <td style={{ padding: "0.75rem 1rem", fontSize: "0.85rem", fontWeight: 700 }}>R{p.amount.toFixed(2)}</td>
                    <td style={{ padding: "0.75rem 1rem", fontSize: "0.85rem", color: "#6b7280" }}>{p.reference || "-"}</td>
                    <td style={{ padding: "0.75rem 1rem" }}>{statusBadge(p.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Withdrawal Modal */}
      {showWithdrawModal && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100 }}
          onClick={() => setShowWithdrawModal(false)}>
          <div style={{ background: "white", borderRadius: 16, padding: "2rem", maxWidth: 420, width: "90%", boxShadow: "0 20px 60px rgba(0,0,0,0.15)" }}
            onClick={(e) => e.stopPropagation()}>
            <h2 style={{ fontSize: "1.2rem", fontWeight: 800, color: "#1f2937", marginBottom: "0.5rem" }}>Request Withdrawal</h2>
            <p style={{ fontSize: "0.85rem", color: "#6b7280", marginBottom: "1.5rem" }}>
              Available: <strong style={{ color: "#7c3aed" }}>R{(balance?.availableForWithdrawal || 0).toFixed(2)}</strong>
            </p>

            {wdSuccess ? (
              <div style={{ textAlign: "center", padding: "2rem 0" }}>
                <div style={{ fontSize: "2rem", marginBottom: 8 }}>✓</div>
                <div style={{ fontWeight: 700, color: "#10b981" }}>Withdrawal requested!</div>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div>
                  <label style={{ fontSize: "0.82rem", fontWeight: 600, color: "#6b7280", display: "block", marginBottom: 4 }}>Amount (ZAR)</label>
                  <input type="number" value={wdAmount} onChange={(e) => setWdAmount(e.target.value)} placeholder="e.g. 500"
                    style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #e5e7eb", fontSize: "1rem" }} />
                </div>
                <div>
                  <label style={{ fontSize: "0.82rem", fontWeight: 600, color: "#6b7280", display: "block", marginBottom: 4 }}>Bank Name</label>
                  <input type="text" value={wdBankName} onChange={(e) => setWdBankName(e.target.value)} placeholder="e.g. FNB, Standard Bank"
                    style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #e5e7eb", fontSize: "0.88rem" }} />
                </div>
                <div>
                  <label style={{ fontSize: "0.82rem", fontWeight: 600, color: "#6b7280", display: "block", marginBottom: 4 }}>Account Number</label>
                  <input type="text" value={wdAccountNumber} onChange={(e) => setWdAccountNumber(e.target.value)} placeholder="Your bank account number"
                    style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #e5e7eb", fontSize: "0.88rem" }} />
                </div>
                {wdError && <div style={{ fontSize: "0.82rem", color: "#ef4444", fontWeight: 600 }}>{wdError}</div>}
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button type="button" onClick={() => setShowWithdrawModal(false)} style={{
                    flex: 1, padding: "10px", borderRadius: 8, background: "white", border: "1px solid #e5e7eb",
                    color: "#6b7280", fontWeight: 600, cursor: "pointer",
                  }}>Cancel</button>
                  <button type="button" onClick={submitWithdrawal} disabled={wdLoading} style={{
                    flex: 1, padding: "10px", borderRadius: 8, background: "#4338ca", border: "none",
                    color: "white", fontWeight: 700, cursor: "pointer", opacity: wdLoading ? 0.6 : 1,
                  }}>
                    {wdLoading ? "Submitting..." : "Request"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
