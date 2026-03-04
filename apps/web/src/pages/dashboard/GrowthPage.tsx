import { useDashboard } from "../../context/DashboardContext";

export function GrowthPage() {
  const vm = useDashboard();

  return (
    <>
      <div className="page-header">
        <h1 className="page-header__title">Growth & Marketing</h1>
        <p className="page-header__subtitle">
          Create coupons and referral links to boost sales.
        </p>
      </div>

      {/* Coupons */}
      <div className="card" style={{ marginBottom: "var(--space-6)" }}>
        <h3>Coupon Codes</h3>
        <p style={{ color: "var(--color-text-secondary)", fontSize: "0.9rem" }}>
          Create discount coupons for your customers.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr auto", gap: "var(--space-3)", alignItems: "end", marginTop: "var(--space-4)" }}>
          <div>
            <label htmlFor="coupon-code">Code</label>
            <input
              id="coupon-code"
              type="text"
              value={vm.newCouponCode}
              onChange={(e) => vm.setNewCouponCode(e.target.value)}
              placeholder="SUMMER20"
            />
          </div>
          <div>
            <label htmlFor="coupon-type">Type</label>
            <select
              id="coupon-type"
              value={vm.newCouponType}
              onChange={(e) => vm.setNewCouponType(e.target.value as typeof vm.newCouponType)}
            >
              <option value="percent">Percent</option>
              <option value="flat">Flat Amount</option>
            </select>
          </div>
          <div>
            <label htmlFor="coupon-value">Value</label>
            <input
              id="coupon-value"
              type="number"
              min={0}
              value={vm.newCouponValue}
              onChange={(e) => vm.setNewCouponValue(Number(e.target.value))}
            />
          </div>
          <button type="button" onClick={vm.createCouponFromInputs}>
            Create
          </button>
        </div>

        {/* Existing coupons */}
        {vm.coupons.length > 0 && (
          <div style={{ marginTop: "var(--space-6)", overflowX: "auto" }}>
            <table className="order-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Uses</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {vm.coupons.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontWeight: 600, fontFamily: "var(--font-mono)" }}>{c.code}</td>
                    <td>{c.uses_count}</td>
                    <td>
                      <span className={`badge badge--${c.active ? "published" : "draft"}`}>
                        {c.active ? "Active" : "Inactive"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Referrals */}
      <div className="card">
        <h3>Referral Links</h3>
        <p style={{ color: "var(--color-text-secondary)", fontSize: "0.9rem" }}>
          Share referral codes with others. Earn when they make sales.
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
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {vm.referrals.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600, fontFamily: "var(--font-mono)" }}>{r.code}</td>
                    <td>{r.conversions_count}</td>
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
