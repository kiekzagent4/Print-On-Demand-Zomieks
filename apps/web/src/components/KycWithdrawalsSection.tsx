type KycWithdrawalsSectionProps = {
  kycStatus: string;
  availableBalance: number;
  pendingBalance: number;
  withdrawAmount: number;
  withdrawAccount: string;
  onWithdrawAmountChange: (value: number) => void;
  onWithdrawAccountChange: (value: string) => void;
  onSubmitKyc: () => void;
  onRequestWithdrawal: () => void;
};

export function KycWithdrawalsSection({
  kycStatus,
  availableBalance,
  pendingBalance,
  withdrawAmount,
  withdrawAccount,
  onWithdrawAmountChange,
  onWithdrawAccountChange,
  onSubmitKyc,
  onRequestWithdrawal
}: KycWithdrawalsSectionProps) {
  return (
    <section className="card">
      <h2>KYC + Withdrawals</h2>
      <p>KYC status: {kycStatus}</p>
      <p>Available balance: R{availableBalance.toFixed(2)}</p>
      <p>Pending balance: R{pendingBalance.toFixed(2)}</p>
      <div className="actions">
        <button type="button" onClick={onSubmitKyc}>
          Submit KYC
        </button>
      </div>
      <label>Withdrawal amount (R)</label>
      <input type="number" min={100} value={withdrawAmount} onChange={(event) => onWithdrawAmountChange(Number(event.target.value))} />
      <label>Bank account (masked)</label>
      <input value={withdrawAccount} onChange={(event) => onWithdrawAccountChange(event.target.value)} />
      <button type="button" onClick={onRequestWithdrawal}>
        Request withdrawal
      </button>
    </section>
  );
}
