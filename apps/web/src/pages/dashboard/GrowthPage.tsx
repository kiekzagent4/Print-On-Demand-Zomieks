import { useDashboard } from "../../context/DashboardContext";

export function GrowthPage() {
  const vm = useDashboard();

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Referral Program</h1>
        <p className="page-header__subtitle">
          Generate a referral code and earn 5% of Zomieks' 15% platform fee on referred sales for 3 months.
        </p>
      </div>

      <div className="card">
        <h3>Referral Codes</h3>
        <p style={{ color: "var(--color-text-secondary)", fontSize: "0.9rem" }}>
          Share one code with each referred seller. If their customers buy within 3 months of activation, you earn 5% of the platform fee on each paid order.
        </p>
        <p style={{ color: "var(--color-text-secondary)", fontSize: "0.9rem", marginTop: "var(--space-2)" }}>
          Example: on a R300 sale, the platform fee is R45 and your referral reward is R2.25.
        </p>

        <div style={{ marginTop: "var(--space-4)" }}>
          <button type="button" onClick={vm.createReferralCode}>
            Generate Referral Code
          </button>
        </div>

        {vm.referrals.length > 0 && (
          <div style={{ marginTop: "var(--space-6)", overflowX: "auto" }}>
            <table className="order-table">
              <thead>
                <tr>
                  <th>Referral Code</th>
                  <th>Conversions</th>
                  <th>Reward Window</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {vm.referrals.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600, fontFamily: "var(--font-mono)" }}>{r.code}</td>
                    <td>{r.conversions_count}</td>
                    <td>3 months</td>
                    <td>
                      <span className={`badge badge--${r.active ? "published" : "draft"}`}>
                        {r.active ? "Active" : "Inactive"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
