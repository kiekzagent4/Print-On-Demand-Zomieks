import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useDashboard } from "../../context/DashboardContext";
import { useAuth } from "../../context/AuthContext";
import { API_BASE, authFetch } from "../../lib/api";
import { EditableValue } from "../../components/EditableValue";
// Lazy-load jsPDF (~2MB) — only needed when user clicks "Download Report"
const lazyGenerateFinancialReport = async (...args: Parameters<typeof import("../../lib/generateFinancialReport").generateFinancialReport>) => {
  const { generateFinancialReport } = await import("../../lib/generateFinancialReport");
  return generateFinancialReport(...args);
};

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

interface MonthlySummary {
  month: string;
  order_count: number;
  total_revenue: number;
  total_fees: number;
  total_earnings: number;
}

function AffiliateSection() {
  const [stats, setStats] = useState<{
    referralCode: string; referralLink: string; totalReferred: number;
    totalSubscribed: number; totalEarnings: number; commissionFlat: number;
    recentCommissions: Array<{ id: string; referredName: string; amount: number; date: string }>;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    authFetch(`${API_BASE}/seller/affiliate/stats`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data) setStats(data); })
      .catch(() => {});
  }, []);

  if (!stats) return null;

  return (
    <div className="card" style={{ marginBottom: "var(--space-6)" }}>
      <h3 style={{ marginBottom: "var(--space-4)", display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ fontSize: "1.1rem" }}>&#129309;</span> Affiliate Program
      </h3>
      <p style={{ fontSize: "0.82rem", color: "var(--color-text-secondary)", marginBottom: "var(--space-4)" }}>
        Earn R{stats.commissionFlat}/month for every seller you refer who subscribes to Pro.
      </p>

      {/* Referral link */}
      <div style={{ display: "flex", gap: 8, marginBottom: "var(--space-4)" }}>
        <input type="text" readOnly value={stats.referralLink}
          style={{ flex: 1, padding: "8px 12px", borderRadius: 8, border: "1px solid var(--color-border)", fontSize: "0.82rem", background: "var(--color-surface-hover)", color: "var(--color-text)" }} />
        <button type="button" className="btn btn-sm"
          onClick={() => { navigator.clipboard.writeText(stats.referralLink).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
          {copied ? "Copied!" : "Copy"}
        </button>
      </div>

      {/* Stats grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 12, marginBottom: "var(--space-4)" }}>
        <div style={{ textAlign: "center", padding: 12, background: "var(--color-surface-hover)", borderRadius: 10 }}>
          <div style={{ fontSize: "1.3rem", fontWeight: 800, color: "var(--color-primary)" }}>{stats.totalReferred}</div>
          <div style={{ fontSize: "0.72rem", color: "var(--color-text-muted)" }}>Referred</div>
        </div>
        <div style={{ textAlign: "center", padding: 12, background: "var(--color-surface-hover)", borderRadius: 10 }}>
          <div style={{ fontSize: "1.3rem", fontWeight: 800, color: "var(--color-success)" }}>{stats.totalSubscribed}</div>
          <div style={{ fontSize: "0.72rem", color: "var(--color-text-muted)" }}>Pro Subs</div>
        </div>
        <div style={{ textAlign: "center", padding: 12, background: "var(--color-surface-hover)", borderRadius: 10 }}>
          <div style={{ fontSize: "1.3rem", fontWeight: 800, color: "var(--color-success)" }}>R{stats.totalEarnings.toFixed(2)}</div>
          <div style={{ fontSize: "0.72rem", color: "var(--color-text-muted)" }}>Earned</div>
        </div>
        <div style={{ textAlign: "center", padding: 12, background: "var(--color-surface-hover)", borderRadius: 10 }}>
          <div style={{ fontSize: "1.3rem", fontWeight: 800, color: "var(--color-primary)" }}>R{stats.commissionFlat}</div>
          <div style={{ fontSize: "0.72rem", color: "var(--color-text-muted)" }}>Per Month</div>
        </div>
      </div>

      {/* Recent commissions */}
      {stats.recentCommissions.length > 0 && (
        <div>
          <h4 style={{ fontSize: "0.78rem", fontWeight: 600, marginBottom: 8 }}>Recent Commissions</h4>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {stats.recentCommissions.map((c) => (
              <div key={c.id} style={{ display: "flex", justifyContent: "space-between", padding: "6px 10px", borderRadius: 6, background: "var(--color-surface-hover)", fontSize: "0.8rem" }}>
                <span>{c.referredName}</span>
                <span style={{ fontWeight: 600, color: "var(--color-success)" }}>+R{c.amount.toFixed(2)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function RecentEarnings() {
  const [entries, setEntries] = useState<Array<{ id: string; type: string; amount: number; description: string; created_at: string }>>([]);

  useEffect(() => {
    authFetch(`${API_BASE}/seller/transactions?limit=20`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data?.transactions) setEntries(data.transactions); })
      .catch(() => {});
  }, []);

  const incomeEntries = entries.filter((e) => e.amount > 0);
  if (incomeEntries.length === 0) return null;

  const typeLabel = (t: string) => {
    switch (t) {
      case "affiliate_commission": return "Affiliate";
      case "order_earnings": return "Sale";
      case "balance_release": return "Released";
      case "competition_prize": return "Prize";
      default: return t.replace(/_/g, " ");
    }
  };

  const typeColor = (t: string) => {
    if (t === "affiliate_commission") return "#7c3aed";
    if (t === "order_earnings") return "#10b981";
    if (t === "competition_prize") return "#f59e0b";
    return "#6b7280";
  };

  return (
    <div className="card" style={{ marginBottom: "var(--space-6)" }}>
      <h3 style={{ marginBottom: "var(--space-4)" }}>Recent Earnings</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {incomeEntries.map((e) => (
          <div key={e.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderRadius: 8, background: "var(--color-surface-hover)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: "0.68rem", fontWeight: 700, color: typeColor(e.type), background: `${typeColor(e.type)}15`, padding: "2px 8px", borderRadius: 6 }}>
                {typeLabel(e.type)}
              </span>
              <span style={{ fontSize: "0.82rem", color: "var(--color-text-secondary)" }}>{e.description}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontWeight: 700, color: "#10b981", fontSize: "0.88rem" }}>+R{e.amount.toFixed(2)}</span>
              <span style={{ fontSize: "0.68rem", color: "#9ca3af" }}>{new Date(e.created_at).toLocaleDateString("en-ZA")}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function FinancesPage() {
  const vm = useDashboard();
  const { user } = useAuth();
  const isSandbox = !!user?.isSandbox;
  const navigate = useNavigate();
  const [summary, setSummary] = useState<MonthlySummary[]>([]);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [totalWithdrawn, setTotalWithdrawn] = useState(0);
  const [marketplaceEarnings, setMarketplaceEarnings] = useState<{ totalSales: number; totalEarned: number; totalFees: number; totalRevenue: number } | null>(null);

  // Bank details
  const [bankDetails, setBankDetails] = useState<BankDetails>({
    bank_name: "", account_holder: "", account_number: "", branch_code: "", account_type: "cheque",
  });
  const [bankSaved, setBankSaved] = useState(false);
  const [bankSaving, setBankSaving] = useState(false);
  const [bankLoading, setBankLoading] = useState(true);
  const [bankError, setBankError] = useState("");
  const [summaryError, setSummaryError] = useState("");

  const loadBankDetails = useCallback(() => {
    if (!user) return;
    setBankLoading(true);
    authFetch(`${API_BASE}/bank_details`)
      .then((r) => r.json())
      .then((data) => {
        if (data.bank_details) {
          setBankDetails(data.bank_details);
          setBankSaved(true);
        }
      })
      .catch((err) => {
        console.warn("Failed to load bank details", err);
        setBankError("Failed to load bank details");
      })
      .finally(() => setBankLoading(false));
  }, [user]);

  useEffect(() => { loadBankDetails(); }, [loadBankDetails]);

  const saveBankDetails = async () => {
    if (!user) return;
    if (!bankDetails.bank_name || !bankDetails.account_holder || !bankDetails.account_number || !bankDetails.branch_code) {
      setBankError("Please fill in all required bank detail fields");
      return;
    }
    setBankSaving(true);
    setBankError("");
    try {
      const res = await authFetch(`${API_BASE}/bank_details`, {
        method: "PUT",
        body: JSON.stringify({ bank_details: JSON.stringify(bankDetails) }),
      });
      if (!res.ok) {
        let serverMsg = "";
        try {
          const body = await res.json() as { error?: string };
          serverMsg = body?.error || "";
        } catch { /* ignore parse errors */ }
        setBankError(serverMsg || `Failed to save bank details (HTTP ${res.status})`);
        console.warn("Failed to save bank details", res.status);
      } else {
        setBankSaved(true);
      }
    } catch (err) {
      console.warn("Failed to save bank details", err);
      setBankError("Failed to save bank details — check your connection");
    }
    setBankSaving(false);
  };

  useEffect(() => {
    if (!user) return;
    setLoadingSummary(true);
    authFetch(`${API_BASE}/seller/financial-summary`)
      .then((r) => r.json())
      .then((data) => {
        setSummary(data.summary || []);
        if (data.marketplace) setMarketplaceEarnings(data.marketplace);
      })
      .catch((err) => {
        console.warn("Failed to load financial summary", err);
        setSummaryError("Failed to load financial summary");
      })
      .finally(() => setLoadingSummary(false));

    // Compute total withdrawn from withdrawal history (sum of paid/completed)
    authFetch(`${API_BASE}/seller/withdrawal-history`)
      .then((r) => r.ok ? r.json() : { withdrawals: [] })
      .then((d: { withdrawals?: Array<{ amount: number; status: string }> }) => {
        const ws = d.withdrawals || [];
        const total = ws
          .filter((w) => w.status === "paid" || w.status === "completed")
          .reduce((sum, w) => sum + w.amount, 0);
        setTotalWithdrawn(total);
      })
      .catch(() => { /* ignore */ });
  }, [user]);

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
        {vm.planCode === "pro" ? (
          <button
            type="button"
            className="btn"
            style={{ whiteSpace: "nowrap" }}
            disabled={loadingSummary || summary.length === 0}
            onClick={() =>
              lazyGenerateFinancialReport({
                sellerName: user?.name || "Seller",
                summary,
                availableBalance: vm.availableBalance,
                pendingBalance: vm.pendingBalance,
                totalEarnings: vm.analytics.sellerEarnings,
              })
            }
          >
            Download PDF Report
          </button>
        ) : (
          <button
            type="button"
            className="btn"
            style={{ whiteSpace: "nowrap", opacity: 0.7 }}
            onClick={() => navigate("/dashboard/subscription")}
            title="Upgrade to Pro to download financial reports"
          >
            Download PDF Report (Pro)
          </button>
        )}
      </div>

      {/* Balance Cards */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-card__label">Available Balance</div>
          <div className="stat-card__value" style={{ color: "#22c55e" }}>
            <EditableValue section="finances" field="availableBalance" value={vm.availableBalance}>
              R{vm.availableBalance.toFixed(2)}
            </EditableValue>
          </div>
          <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginTop: "var(--space-1)" }}>
            Ready to withdraw
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Pending Balance</div>
          <div className="stat-card__value" style={{ color: "#f59e0b" }}>
            <EditableValue section="finances" field="pendingBalance" value={vm.pendingBalance}>
              R{vm.pendingBalance.toFixed(2)}
            </EditableValue>
          </div>
          <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginTop: "var(--space-1)" }}>
            Held for 14 days after each sale
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Total Earnings</div>
          <div className="stat-card__value">
            <EditableValue section="finances" field="lifetimeEarnings" value={vm.analytics.sellerEarnings}>
              R{vm.analytics.sellerEarnings.toFixed(2)}
            </EditableValue>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Total Withdrawn</div>
          <div className="stat-card__value" style={{ color: "#6366f1" }}>
            <EditableValue section="finances" field="totalWithdrawn" value={totalWithdrawn}>
              R{totalWithdrawn.toFixed(2)}
            </EditableValue>
          </div>
        </div>
      </div>

      {/* Design Hub Marketplace Earnings */}
      {marketplaceEarnings && marketplaceEarnings.totalSales > 0 && (
        <div className="card" style={{
          marginBottom: "var(--space-6)",
          background: "linear-gradient(135deg, #faf5ff 0%, #f3e8ff 100%)",
          border: "1px solid #d8b4fe",
          padding: "var(--space-5)",
        }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: "var(--space-3)" }}>
            <span style={{ fontSize: "1.5rem", lineHeight: 1 }}>🎨</span>
            <div style={{ flex: 1 }}>
              <h3 style={{ margin: 0, fontSize: "1.15rem", color: "#6b21a8" }}>Design Hub Earnings</h3>
              <p style={{ margin: "var(--space-2) 0 0", color: "#7e22ce", fontSize: "0.9rem", lineHeight: 1.5 }}>
                Digital design sales — no hold period, immediately available for withdrawal.
              </p>
              <div style={{ display: "flex", gap: "var(--space-6)", marginTop: "var(--space-3)", flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: "0.75rem", color: "#9333ea", fontWeight: 600 }}>Total Sales</div>
                  <div style={{ fontSize: "1.3rem", fontWeight: 700, color: "#6b21a8" }}>{marketplaceEarnings.totalSales}</div>
                </div>
                <div>
                  <div style={{ fontSize: "0.75rem", color: "#9333ea", fontWeight: 600 }}>Revenue</div>
                  <div style={{ fontSize: "1.3rem", fontWeight: 700, color: "#6b21a8" }}>R{marketplaceEarnings.totalRevenue.toFixed(2)}</div>
                </div>
                <div>
                  <div style={{ fontSize: "0.75rem", color: "#9333ea", fontWeight: 600 }}>Your Earnings</div>
                  <div style={{ fontSize: "1.3rem", fontWeight: 700, color: "#22c55e" }}>R{marketplaceEarnings.totalEarned.toFixed(2)}</div>
                </div>
                <div>
                  <div style={{ fontSize: "0.75rem", color: "#9333ea", fontWeight: 600 }}>Platform Fees</div>
                  <div style={{ fontSize: "1.3rem", fontWeight: 700, color: "#f59e0b" }}>R{marketplaceEarnings.totalFees.toFixed(2)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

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

      {/* Summary error */}
      {summaryError && (
        <div className="card" style={{ marginBottom: "var(--space-4)", padding: "var(--space-3)", background: "#fef2f2", border: "1px solid #fecaca", color: "#dc2626", fontSize: "0.85rem" }}>
          {summaryError}
        </div>
      )}

      {/* Affiliate Program */}
      <AffiliateSection />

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

      {/* Withdrawal History */}
      <WithdrawalHistory />

      {/* KYC, Bank Details & Withdrawal */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-4)", marginBottom: "var(--space-6)" }}>
        <div className="card">
          <h3>KYC Verification</h3>
          <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-4)" }}>
            Required for withdrawals.
          </p>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)", marginBottom: "var(--space-3)" }}>
            <span>Status:</span>
            {(vm.kycStatus === "verified" || vm.kycStatus === "approved") ? (
              <span className="badge badge--published" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                ✓ Approved
              </span>
            ) : vm.kycStatus === "pending" ? (
              <span className="badge badge--pending" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                ⏳ Pending Review
              </span>
            ) : vm.kycStatus === "rejected" ? (
              <span className="badge badge--draft" style={{ background: "#fef2f2", color: "#dc2626", display: "inline-flex", alignItems: "center", gap: 4 }}>
                ✕ Declined
              </span>
            ) : (
              <span className="badge badge--draft">Not Submitted</span>
            )}
          </div>
          {(vm.kycStatus === "verified" || vm.kycStatus === "approved") && (
            <p style={{ color: "#059669", fontSize: "0.85rem" }}>
              Your identity has been verified. You can now request withdrawals.
            </p>
          )}
          {vm.kycStatus === "pending" && (
            <p style={{ color: "#d97706", fontSize: "0.85rem" }}>
              Your documents are under review. This usually takes 1-2 business days.
            </p>
          )}
          {vm.kycStatus === "rejected" && (
            <div>
              <p style={{ color: "#dc2626", fontSize: "0.85rem", marginBottom: "var(--space-3)" }}>
                Your KYC was declined. Please resubmit with valid documents.
              </p>
              <button type="button" className="btn" onClick={() => navigate("/dashboard/kyc")} style={{ background: "#dc2626" }}>
                Retry KYC
              </button>
            </div>
          )}
          {(vm.kycStatus === "not_started" || !vm.kycStatus) && (
            <button type="button" className="btn" onClick={() => navigate("/dashboard/kyc")}>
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
              {bankSaved && !bankError && <span style={{ color: "#22c55e", fontSize: "0.85rem" }}>Bank details saved</span>}
              {bankError && <span style={{ color: "#dc2626", fontSize: "0.85rem" }}>{bankError}</span>}
            </div>
          </>
        )}
      </div>

      {/* Recent Earnings — shows all income sources including affiliate */}
      <RecentEarnings />
    </>
  );
}

/** Seller's own withdrawal history */
function WithdrawalHistory() {
  const [withdrawals, setWithdrawals] = useState<Array<{
    id: string; amount: number; bankAccountMasked: string; status: string;
    notes: string | null; paymentReference: string | null; createdAt: string;
  }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    authFetch(`${API_BASE}/seller/withdrawal-history`)
      .then((r) => r.ok ? r.json() : { withdrawals: [] })
      .then((d) => setWithdrawals((d as { withdrawals: typeof withdrawals }).withdrawals || []))
      .catch((err) => console.error("[FinancesPage] withdrawal history fetch failed:", err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return null;
  if (withdrawals.length === 0) return null;

  const statusColors: Record<string, { label: string; color: string; bg: string }> = {
    requested: { label: "Pending", color: "#d97706", bg: "#fef3c7" },
    processing: { label: "Processing", color: "#2563eb", bg: "#dbeafe" },
    paid: { label: "Paid", color: "#059669", bg: "#ecfdf5" },
    completed: { label: "Paid", color: "#059669", bg: "#ecfdf5" },
    rejected: { label: "Rejected", color: "#dc2626", bg: "#fef2f2" },
  };

  return (
    <div className="card" style={{ marginBottom: "var(--space-6)" }}>
      <h3 style={{ marginBottom: "var(--space-4)" }}>Withdrawal History</h3>
      <div style={{ overflowX: "auto" }}>
        <table className="responsive-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
          <thead>
            <tr style={{ borderBottom: "2px solid var(--color-border-light)" }}>
              <th style={{ textAlign: "left", padding: "8px 12px" }}>Date</th>
              <th style={{ textAlign: "right", padding: "8px 12px" }}>Amount</th>
              <th style={{ textAlign: "center", padding: "8px 12px" }}>Status</th>
              <th style={{ textAlign: "left", padding: "8px 12px" }}>Reference</th>
              <th style={{ textAlign: "left", padding: "8px 12px" }}>Notes</th>
            </tr>
          </thead>
          <tbody>
            {withdrawals.map((w) => {
              const sc = statusColors[w.status] || statusColors.requested;
              return (
                <tr key={w.id} style={{ borderBottom: "1px solid var(--color-border-light)" }}>
                  <td style={{ padding: "10px 12px", color: "var(--color-text-muted)" }}>
                    {new Date(w.createdAt).toLocaleDateString("en-ZA")}
                  </td>
                  <td style={{ padding: "10px 12px", textAlign: "right", fontWeight: 700 }}>
                    R{w.amount.toFixed(2)}
                  </td>
                  <td style={{ padding: "10px 12px", textAlign: "center" }}>
                    <span style={{ padding: "3px 10px", borderRadius: 12, fontSize: "0.75rem", fontWeight: 600, background: sc.bg, color: sc.color }}>
                      {sc.label}
                    </span>
                  </td>
                  <td style={{ padding: "10px 12px", fontSize: "0.82rem", fontFamily: "monospace", color: "var(--color-text-muted)" }}>
                    {w.paymentReference || "—"}
                  </td>
                  <td style={{ padding: "10px 12px", fontSize: "0.82rem", color: "var(--color-text-muted)", maxWidth: 200 }}>
                    {w.notes || "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
