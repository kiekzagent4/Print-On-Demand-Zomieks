import { useDashboard } from "../../context/DashboardContext";

export function FinancesPage() {
  const vm = useDashboard();

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Finances</h1>
        <p className="page-header__subtitle">
          Manage your balance, KYC verification, and withdrawals.
        </p>
      </div>

      {/* Balance Cards */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-card__label">Available Balance</div>
          <div className="stat-card__value">R{vm.availableBalance.toFixed(2)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Pending Balance</div>
          <div className="stat-card__value">R{vm.pendingBalance.toFixed(2)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Total Earnings</div>
          <div className="stat-card__value">R{vm.analytics.sellerEarnings.toFixed(2)}</div>
        </div>
      </div>

      {/* KYC Verification */}
      <div className="card" style={{ marginBottom: "var(--space-6)" }}>
        <h3>KYC Verification</h3>
        <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-4)" }}>
          Complete KYC verification to enable withdrawals.
        </p>

        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-4)", marginBottom: "var(--space-4)" }}>
          <span>Status:</span>
          <span className={`badge badge--${vm.kycStatus === "verified" ? "published" : vm.kycStatus === "pending" ? "pending" : "draft"}`}>
            {vm.kycStatus}
          </span>
        </div>

        <div style={{ display: "flex", gap: "var(--space-2)" }}>
          {vm.kycStatus !== "verified" && (
            <button type="button" onClick={vm.submitKyc}>
              Submit KYC Documents
            </button>
          )}
        </div>
      </div>

      {/* Withdrawal Form */}
      <div className="card">
        <h3>Request Withdrawal</h3>
        <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-4)" }}>
          Withdraw your available balance to your linked bank account.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: "var(--space-3)", alignItems: "end" }}>
          <div>
            <label htmlFor="withdraw-amount">Amount (R)</label>
            <input
              id="withdraw-amount"
              type="number"
              min={0}
              max={vm.availableBalance}
              value={vm.withdrawAmount}
              onChange={(e) => vm.setWithdrawAmount(Number(e.target.value))}
            />
          </div>
          <div>
            <label htmlFor="withdraw-account">Bank Account / Reference</label>
            <input
              id="withdraw-account"
              type="text"
              value={vm.withdrawAccount}
              onChange={(e) => vm.setWithdrawAccount(e.target.value)}
              placeholder="Account number"
            />
          </div>
          <button
            type="button"
            className="btn-success"
            onClick={vm.requestWithdrawalFromInputs}
            disabled={vm.kycStatus !== "verified"}
          >
            Withdraw
          </button>
        </div>

        {vm.kycStatus !== "verified" && (
          <p style={{ color: "var(--color-warning)", fontSize: "0.85rem", marginTop: "var(--space-3)" }}>
            ⚠ KYC verification required before you can withdraw.
          </p>
        )}
      </div>
    </>
  );
}
