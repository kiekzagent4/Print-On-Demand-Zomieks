type Coupon = {
  id: string;
  code: string;
  uses_count: number;
  active: number;
};

type Referral = {
  id: string;
  code: string;
  conversions_count: number;
  active: number;
};

type GrowthSectionProps = {
  newCouponCode: string;
  newCouponType: "percent" | "flat";
  newCouponValue: number;
  coupons: Coupon[];
  referrals: Referral[];
  onNewCouponCodeChange: (value: string) => void;
  onNewCouponTypeChange: (value: "percent" | "flat") => void;
  onNewCouponValueChange: (value: number) => void;
  onCreateCoupon: () => void;
  onCreateReferralCode: () => void;
};

export function GrowthSection({
  newCouponCode,
  newCouponType,
  newCouponValue,
  coupons,
  referrals,
  onNewCouponCodeChange,
  onNewCouponTypeChange,
  onNewCouponValueChange,
  onCreateCoupon,
  onCreateReferralCode
}: GrowthSectionProps) {
  return (
    <section className="card">
      <h2>Growth: Coupons + Referrals</h2>
      <label>New coupon code</label>
      <input value={newCouponCode} onChange={(event) => onNewCouponCodeChange(event.target.value.toUpperCase())} />
      <label>Discount type</label>
      <select value={newCouponType} onChange={(event) => onNewCouponTypeChange(event.target.value as "percent" | "flat")}>
        <option value="percent">Percent</option>
        <option value="flat">Flat ZAR</option>
      </select>
      <label>Discount value</label>
      <input type="number" min={1} value={newCouponValue} onChange={(event) => onNewCouponValueChange(Number(event.target.value))} />
      <div className="actions">
        <button type="button" onClick={onCreateCoupon}>
          Create coupon
        </button>
        <button type="button" onClick={onCreateReferralCode}>
          Create referral code
        </button>
      </div>
      <h3>Coupons</h3>
      {coupons.length === 0 && <p>No coupons yet.</p>}
      {coupons.map((coupon) => (
        <p key={coupon.id}>
          {coupon.code} | uses: {coupon.uses_count} | active: {coupon.active ? "yes" : "no"}
        </p>
      ))}
      <h3>Referrals</h3>
      {referrals.length === 0 && <p>No referral codes yet.</p>}
      {referrals.map((referral) => (
        <p key={referral.id}>
          {referral.code} | conversions: {referral.conversions_count} | active: {referral.active ? "yes" : "no"}
        </p>
      ))}
    </section>
  );
}
