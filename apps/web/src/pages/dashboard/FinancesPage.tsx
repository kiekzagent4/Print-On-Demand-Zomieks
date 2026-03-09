import { useState, useEffect } from "react";
import { useDashboard } from "../../context/DashboardContext";
import { useAuth, getAuthHeaders } from "../../context/AuthContext";
import { API_BASE } from "../../lib/api";

interface Transaction {
  type: string;
  reference: string;
  amount: number;
  fee: number;
  status: string;
  created_at: string;
}

interface MonthlySummary {
  month: string;
  order_count: number;
  total_revenue: number;
  total_fees: number;
  total_earnings: number;
}

export function FinancesPage() {
  const vm = useDashboard();
  const { user } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [summary, setSummary] = useState<MonthlySummary[]>([]);
  const [loadingTx, setLoadingTx] = useState(true);
  const [nextCursor, setNextCursor] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const headers = getAuthHeaders(user);
    Promise.all([
      fetch(`${API_BASE}/seller/transactions`, { headers }).then((r) => r.json()),
      fetch(`${API_BASE}/seller/financial-summary`, { headers }).then((r) => r.json()),
    ]).then(([txData, sumData]) => {
      setTransactions(txData.transactions || []);
      setNextCursor(txData.nextCursor);
      setSummary(sumData.summary || []);
    }).catch(() => {}).finally(() => setLoadingTx(false));
  }, [user]);

  const loadMore = async () => {
    if (!user || !nextCursor) return;
    const res = await fetch(`${API_BASE}/seller/transactions?cursor=${nextCursor}`, {
      headers: getAuthHeaders(user),
    });
    const data = await res.json();
    setTransactions((prev) => [...prev, ...(data.transactions || [])]);
    setNextCursor(data.nextCursor);
  };

  const exportCsv = () => {
    if (!user) return;
    // Open CSV export in new tab — pass auth via query param for download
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

      {/* Transaction History */}
      <div className="card">
        <h3 style={{ marginBottom: "var(--space-4)" }}>Transaction History</h3>
        {loadingTx ? (
          <div style={{ padding: "2rem", textAlign: "center" }}><div className="spinner" /></div>
        ) : transactions.length === 0 ? (
          <div style={{ padding: "2rem", textAlign: "center", color: "var(--color-text-muted)" }}>
            No transactions yet. Earnings will appear here once you make sales.
          </div>
        ) : (
          <>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid var(--color-border)" }}>
                  <th style={{ textAlign: "left", padding: "0.65rem 0.5rem" }}>Date</th>
                  <th style={{ textAlign: "left", padding: "0.65rem 0.5rem" }}>Reference</th>
                  <th style={{ textAlign: "right", padding: "0.65rem 0.5rem" }}>Earnings</th>
                  <th style={{ textAlign: "right", padding: "0.65rem 0.5rem" }}>Fee</th>
                  <th style={{ textAlign: "center", padding: "0.65rem 0.5rem" }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx, i) => (
                  <tr key={i} style={{ borderBottom: "1px solid var(--color-border)" }}>
                    <td style={{ padding: "0.65rem 0.5rem" }}>{formatDate(tx.created_at)}</td>
                    <td style={{ padding: "0.65rem 0.5rem", fontFamily: "monospace", fontSize: "0.82rem" }}>{tx.reference}</td>
                    <td style={{ padding: "0.65rem 0.5rem", textAlign: "right", fontWeight: 600, color: "#22c55e" }}>
                      +R{Number(tx.amount).toFixed(2)}
                    </td>
                    <td style={{ padding: "0.65rem 0.5rem", textAlign: "right", color: "var(--color-text-muted)" }}>
                      -R{Number(tx.fee).toFixed(2)}
                    </td>
                    <td style={{ padding: "0.65rem 0.5rem", textAlign: "center" }}>
                      <span className={`badge badge--${tx.status === "paid" || tx.status === "completed" ? "published" : "pending"}`}>
                        {tx.status}
                      </span>
                    </td>
                  </tr>
                ))}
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
