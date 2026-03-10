import { useState, useEffect } from "react";
import { useDashboard } from "../../context/DashboardContext";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { API_BASE } from "../../lib/api";

interface LedgerEntry {
  id: string;
  type: string;
  amount: number;
  balance_after: number | null;
  reference_type: string | null;
  reference_id: string | null;
  description: string;
  created_at: string;
}

interface MonthlySummary {
  month: string;
  order_count: number;
  total_revenue: number;
  total_fees: number;
  total_earnings: number;
}

const TYPE_CONFIG: Record<string, { label: string; color: string; sign: string }> = {
  order_earning: { label: "Order Earning", color: "#22c55e", sign: "+" },
  balance_release: { label: "Balance Released", color: "#22c55e", sign: "+" },
  referral_commission: { label: "Referral Commission", color: "#10b981", sign: "+" },
  withdrawal_reversal: { label: "Withdrawal Reversed", color: "#22c55e", sign: "+" },
  withdrawal: { label: "Withdrawal", color: "#ef4444", sign: "" },
  withdrawal_paid: { label: "Withdrawal Paid", color: "#ef4444", sign: "" },
  theme_purchase: { label: "Theme Purchase", color: "#8b5cf6", sign: "" },
  subscription_payment: { label: "Subscription", color: "#3b82f6", sign: "" },
  refund_deduction: { label: "Refund", color: "#f97316", sign: "" },
};

function getTypeConfig(type: string) {
  return TYPE_CONFIG[type] || { label: type, color: "var(--color-text-secondary)", sign: "" };
}

const TYPE_FILTERS = [
  { value: "", label: "All" },
  { value: "order_earning", label: "Earnings" },
  { value: "balance_release", label: "Releases" },
  { value: "withdrawal", label: "Withdrawals" },
  { value: "theme_purchase", label: "Themes" },
  { value: "subscription_payment", label: "Subscriptions" },
  { value: "refund_deduction", label: "Refunds" },
  { value: "referral_commission", label: "Referrals" },
];

export function FinancesPage() {
  const vm = useDashboard();
  const { user } = useAuth();
  const [transactions, setTransactions] = useState<LedgerEntry[]>([]);
  const [summary, setSummary] = useState<MonthlySummary[]>([]);
  const [loadingTx, setLoadingTx] = useState(true);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState("");

  const fetchTransactions = (filter: string, cursor?: string) => {
    if (!user) return;
    const headers = getAuthHeaders(user);
    let url = `${API_BASE}/seller/transactions?limit=50`;
    if (filter) url += `&type=${filter}`;
    if (cursor) url += `&cursor=${cursor}`;
    return fetch(url, { headers }).then((r) => r.json());
  };

  useEffect(() => {
    if (!user) return;
    const headers = getAuthHeaders(user);
    setLoadingTx(true);
    Promise.all([
      fetchTransactions(typeFilter),
      fetch(`${API_BASE}/seller/financial-summary`, { headers }).then((r) => r.json()),
    ]).then(([txData, sumData]) => {
      setTransactions(txData?.transactions || []);
      setNextCursor(txData?.nextCursor || null);
      setSummary(sumData.summary || []);
    }).catch(() => {}).finally(() => setLoadingTx(false));
  }, [user, typeFilter]);

  const loadMore = async () => {
    if (!user || !nextCursor) return;
    const data = await fetchTransactions(typeFilter, nextCursor);
    setTransactions((prev) => [...prev, ...(data?.transactions || [])]);
    setNextCursor(data?.nextCursor || null);
  };

  const exportCsv = () => {
    if (!user) return;
    const headers = getAuthHeaders(user);
    const authToken = headers.Authorization?.replace("Bearer ", "") || "";
    window.open(`${API_BASE}/seller/transactions/export?token=${authToken}`, "_blank");
  };

  const formatDate = (d: string) => new Date(d).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" });
  const formatMonth = (m: string) => {
    const [y, mo] = m.split("-");
    return new Date(Number(y), Number(mo) - 1).toLocaleDateString("en-ZA", { month: "long", year: "numeric" });
  };

  return (
    <>
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
        <div>
          <h1 className="page-header__title">Finances</h1>
          <p className="page-header__subtitle">Track your earnings, fees, and withdrawals.</p>
        </div>
        <button type="button" className="btn-ghost" onClick={exportCsv}
          style={{ fontSize: "0.85rem", display: "flex", alignItems: "center", gap: "0.4rem" }}>
          Export CSV
        </button>
      </div>

      {/* Balance Cards */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-card__label">Available Balance</div>
          <div className="stat-card__value" style={{ color: "#22c55e" }}>R{vm.availableBalance.toFixed(2)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Pending Balance</div>
          <div className="stat-card__value" style={{ color: "#f59e0b" }}>R{vm.pendingBalance.toFixed(2)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Total Earnings</div>
          <div className="stat-card__value">R{vm.analytics.sellerEarnings.toFixed(2)}</div>
        </div>
      </div>

      {/* Monthly Summary */}
      {summary.length > 0 && (
        <div className="card" style={{ marginBottom: "var(--space-6)" }}>
          <h3 style={{ marginBottom: "var(--space-4)" }}>Monthly Summary</h3>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid var(--color-border)" }}>
                  <th style={{ textAlign: "left", padding: "0.65rem 0.5rem" }}>Month</th>
                  <th style={{ textAlign: "center", padding: "0.65rem 0.5rem" }}>Orders</th>
                  <th style={{ textAlign: "right", padding: "0.65rem 0.5rem" }}>Revenue</th>
                  <th style={{ textAlign: "right", padding: "0.65rem 0.5rem" }}>Fees</th>
                  <th style={{ textAlign: "right", padding: "0.65rem 0.5rem" }}>Earnings</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((s) => (
                  <tr key={s.month} style={{ borderBottom: "1px solid var(--color-border)" }}>
                    <td style={{ padding: "0.65rem 0.5rem", fontWeight: 600 }}>{formatMonth(s.month)}</td>
                    <td style={{ padding: "0.65rem 0.5rem", textAlign: "center" }}>{s.order_count}</td>
                    <td style={{ padding: "0.65rem 0.5rem", textAlign: "right" }}>R{Number(s.total_revenue).toFixed(2)}</td>
                    <td style={{ padding: "0.65rem 0.5rem", textAlign: "right", color: "var(--color-text-muted)" }}>-R{Number(s.total_fees).toFixed(2)}</td>
                    <td style={{ padding: "0.65rem 0.5rem", textAlign: "right", fontWeight: 700, color: "#22c55e" }}>R{Number(s.total_earnings).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* KYC & Withdrawal */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-4)", marginBottom: "var(--space-6)" }}>
        <div className="card">
          <h3>KYC Verification</h3>
          <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-4)" }}>
            Required for withdrawals.
          </p>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
            <span>Status:</span>
            <span className={`badge badge--${vm.kycStatus === "verified" ? "published" : vm.kycStatus === "pending" ? "pending" : "draft"}`}>
              {vm.kycStatus}
            </span>
          </div>
          {vm.kycStatus !== "verified" && (
            <button type="button" className="btn" onClick={vm.submitKyc} style={{ marginTop: "var(--space-3)" }}>
              Submit KYC
            </button>
          )}
        </div>

        <div className="card">
          <h3>Request Withdrawal</h3>
          <div style={{ display: "flex", gap: "var(--space-2)", marginTop: "var(--space-3)" }}>
            <input id="withdraw-amount" type="number" className="form-input" min={0} max={vm.availableBalance}
              value={vm.withdrawAmount} onChange={(e) => vm.setWithdrawAmount(Number(e.target.value))}
              placeholder="Amount (R)" style={{ flex: 1 }} />
            <input id="withdraw-account" type="text" className="form-input"
              value={vm.withdrawAccount} onChange={(e) => vm.setWithdrawAccount(e.target.value)}
              placeholder="Bank account" style={{ flex: 1 }} />
            <button type="button" className="btn-success" onClick={vm.requestWithdrawalFromInputs}
              disabled={vm.kycStatus !== "verified"}>
              Withdraw
            </button>
          </div>
        </div>
      </div>

      {/* Ledger / Transaction History */}
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-4)" }}>
          <h3>Ledger</h3>
          <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
            {TYPE_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => { setTypeFilter(f.value); setTransactions([]); setNextCursor(null); }}
                style={{
                  padding: "0.3rem 0.7rem",
                  borderRadius: "999px",
                  border: typeFilter === f.value ? "2px solid var(--color-primary)" : "1px solid var(--color-border)",
                  background: typeFilter === f.value ? "var(--color-primary)" : "transparent",
                  color: typeFilter === f.value ? "#fff" : "var(--color-text-secondary)",
                  fontSize: "0.78rem",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        {loadingTx ? (
          <div style={{ padding: "2rem", textAlign: "center" }}><div className="spinner" /></div>
        ) : transactions.length === 0 ? (
          <div style={{ padding: "2rem", textAlign: "center", color: "var(--color-text-muted)" }}>
            No transactions yet. Financial activity will appear here.
          </div>
        ) : (
          <>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid var(--color-border)" }}>
                  <th style={{ textAlign: "left", padding: "0.65rem 0.5rem" }}>Date</th>
                  <th style={{ textAlign: "left", padding: "0.65rem 0.5rem" }}>Type</th>
                  <th style={{ textAlign: "left", padding: "0.65rem 0.5rem" }}>Description</th>
                  <th style={{ textAlign: "right", padding: "0.65rem 0.5rem" }}>Amount</th>
                  <th style={{ textAlign: "right", padding: "0.65rem 0.5rem" }}>Balance</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => {
                  const cfg = getTypeConfig(tx.type);
                  const isCredit = tx.amount >= 0;
                  return (
                    <tr key={tx.id} style={{ borderBottom: "1px solid var(--color-border)" }}>
                      <td style={{ padding: "0.65rem 0.5rem", whiteSpace: "nowrap" }}>{formatDate(tx.created_at)}</td>
                      <td style={{ padding: "0.65rem 0.5rem" }}>
                        <span style={{
                          display: "inline-block",
                          padding: "0.15rem 0.5rem",
                          borderRadius: "999px",
                          fontSize: "0.75rem",
                          fontWeight: 600,
                          background: `${cfg.color}18`,
                          color: cfg.color,
                        }}>
                          {cfg.label}
                        </span>
                      </td>
                      <td style={{ padding: "0.65rem 0.5rem", color: "var(--color-text-secondary)", maxWidth: "220px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {tx.description}
                      </td>
                      <td style={{ padding: "0.65rem 0.5rem", textAlign: "right", fontWeight: 600, color: isCredit ? "#22c55e" : "#ef4444" }}>
                        {isCredit ? "+" : ""}R{Math.abs(tx.amount).toFixed(2)}
                      </td>
                      <td style={{ padding: "0.65rem 0.5rem", textAlign: "right", color: "var(--color-text-muted)", fontSize: "0.82rem" }}>
                        {tx.balance_after != null ? `R${Number(tx.balance_after).toFixed(2)}` : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {nextCursor && (
              <div style={{ padding: "1rem", textAlign: "center" }}>
                <button type="button" className="btn-ghost" onClick={loadMore}>Load More</button>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
