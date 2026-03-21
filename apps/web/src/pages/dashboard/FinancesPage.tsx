import { useState, useEffect, useCallback } from "react";
import { useDashboard } from "../../context/DashboardContext";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { API_BASE } from "../../lib/api";

interface BankDetails {
  bank_name: string;
  account_holder: string;
  account_number: string;
  branch_code: string;
  account_type: string;
}

const SA_BANKS = [
  "ABSA",
  "Capitec",
  "FNB (First National Bank)",
  "Nedbank",
  "Standard Bank",
  "African Bank",
  "Bidvest Bank",
  "Discovery Bank",
  "Investec",
  "TymeBank",
];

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

  // Bank details
  const [bankDetails, setBankDetails] = useState<BankDetails>({
    bank_name: "", account_holder: "", account_number: "", branch_code: "", account_type: "cheque",
  });
  const [bankSaved, setBankSaved] = useState(false);
  const [bankSaving, setBankSaving] = useState(false);
  const [bankLoading, setBankLoading] = useState(true);

  const loadBankDetails = useCallback(() => {
    if (!user) return;
    const headers = getAuthHeaders(user);
    setBankLoading(true);
    fetch(`${API_BASE}/bank_details`, { headers })
      .then((r) => r.json())
      .then((data) => {
        if (data.bank_details) {
          setBankDetails(data.bank_details);
          setBankSaved(true);
        }
      })
      .catch(() => {})
      .finally(() => setBankLoading(false));
  }, [user]);

  useEffect(() => { loadBankDetails(); }, [loadBankDetails]);

  const saveBankDetails = async () => {
    if (!user) return;
    if (!bankDetails.bank_name || !bankDetails.account_holder || !bankDetails.account_number || !bankDetails.branch_code) return;
    setBankSaving(true);
    try {
      const headers = getAuthHeaders(user);
      await fetch(`${API_BASE}/bank_details`, {
        method: "PUT",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ bank_details: JSON.stringify(bankDetails) }),
      });
      setBankSaved(true);
    } catch { /* handled by UI */ }
    setBankSaving(false);
  };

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

  const exportCsv = async () => {
    if (!user) return;
    try {
      const headers = getAuthHeaders(user);
      const resp = await fetch(`${API_BASE}/seller/transactions/export`, { headers });
      if (!resp.ok) return;
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `zomieks-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch { /* download failed silently */ }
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
          <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginTop: "var(--space-1)" }}>
            Ready to withdraw
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Pending Balance</div>
          <div className="stat-card__value" style={{ color: "#f59e0b" }}>R{vm.pendingBalance.toFixed(2)}</div>
          <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginTop: "var(--space-1)" }}>
            Held for 14 days after each sale
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Total Earnings</div>
          <div className="stat-card__value">R{vm.analytics.sellerEarnings.toFixed(2)}</div>
        </div>
      </div>

      {/* 14-Day Hold Explanation */}
      {vm.pendingBalance > 0 && (
        <div className="card" style={{
          marginBottom: "var(--space-6)",
          background: "linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)",
          border: "2px solid #f59e0b",
          padding: "var(--space-5)",
        }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: "var(--space-3)" }}>
            <span style={{ fontSize: "1.5rem", lineHeight: 1 }}>&#9201;</span>
            <div>
              <h3 style={{ margin: 0, fontSize: "1.15rem", color: "#92400e" }}>14-Day Refund Hold Period</h3>
              <p style={{ margin: "var(--space-2) 0 0", color: "#78350f", fontSize: "0.9rem", lineHeight: 1.5 }}>
                Earnings from each sale are held for <strong>14 days</strong> before becoming available for withdrawal.
                This protects buyers who may request a refund within the 14-day window.
                Once the hold period passes, your pending balance automatically moves to your available balance.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Monthly Summary */}
      {summary.length > 0 && (
        <div className="card" style={{ marginBottom: "var(--space-6)" }}>
          <h3 style={{ marginBottom: "var(--space-4)" }}>Monthly Summary</h3>
          <div style={{ overflowX: "auto" }}>
            <table className="responsive-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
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

      {/* KYC, Bank Details & Withdrawal */}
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
          {!bankSaved && !bankLoading && (
            <p style={{ color: "#f59e0b", fontSize: "0.85rem", marginBottom: "var(--space-2)" }}>
              Please save your bank details below before requesting a withdrawal.
            </p>
          )}
          <div style={{ display: "flex", gap: "var(--space-2)", marginTop: "var(--space-3)" }}>
            <input id="withdraw-amount" type="number" className="form-input" min={0} max={vm.availableBalance}
              value={vm.withdrawAmount} onChange={(e) => vm.setWithdrawAmount(Number(e.target.value))}
              placeholder="Amount (R)" style={{ flex: 1 }} />
            <button type="button" className="btn-success" onClick={vm.requestWithdrawalFromInputs}
              disabled={vm.kycStatus !== "verified" || !bankSaved}>
              Withdraw
            </button>
          </div>
        </div>
      </div>

      {/* Bank Details Form */}
      <div className="card" style={{ marginBottom: "var(--space-6)" }}>
        <h3 style={{ marginBottom: "var(--space-4)" }}>Bank Details</h3>
        {bankLoading ? (
          <div style={{ padding: "1rem", textAlign: "center" }}><div className="spinner" /></div>
        ) : (
          <>
            <div className="bank-form-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)" }}>
              <div>
                <label htmlFor="bank-name">Bank Name</label>
                <select id="bank-name" className="form-input" value={bankDetails.bank_name}
                  onChange={(e) => setBankDetails({ ...bankDetails, bank_name: e.target.value })}>
                  <option value="">Select bank...</option>
                  {SA_BANKS.map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="account-holder">Account Holder Name</label>
                <input id="account-holder" type="text" className="form-input" value={bankDetails.account_holder}
                  onChange={(e) => setBankDetails({ ...bankDetails, account_holder: e.target.value })}
                  placeholder="Full name as on account" />
              </div>
              <div>
                <label htmlFor="account-number">Account Number</label>
                <input id="account-number" type="text" className="form-input" value={bankDetails.account_number}
                  onChange={(e) => setBankDetails({ ...bankDetails, account_number: e.target.value })}
                  placeholder="e.g. 1234567890" />
              </div>
              <div>
                <label htmlFor="branch-code">Branch Code</label>
                <input id="branch-code" type="text" className="form-input" value={bankDetails.branch_code}
                  onChange={(e) => setBankDetails({ ...bankDetails, branch_code: e.target.value })}
                  placeholder="e.g. 250655" />
              </div>
              <div>
                <label htmlFor="account-type">Account Type</label>
                <select id="account-type" className="form-input" value={bankDetails.account_type}
                  onChange={(e) => setBankDetails({ ...bankDetails, account_type: e.target.value })}>
                  <option value="cheque">Cheque / Current</option>
                  <option value="savings">Savings</option>
                </select>
              </div>
            </div>
            <div style={{ marginTop: "var(--space-4)", display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
              <button type="button" className="btn" onClick={saveBankDetails} disabled={bankSaving}>
                {bankSaving ? "Saving..." : bankSaved ? "Update Bank Details" : "Save Bank Details"}
              </button>
              {bankSaved && <span style={{ color: "#22c55e", fontSize: "0.85rem" }}>Bank details saved</span>}
            </div>
          </>
        )}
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
            <table className="responsive-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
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
