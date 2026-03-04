type CheckoutSectionProps = {
  buyerEmail: string;
  couponCodeInput: string;
  referralCodeInput: string;
  checkoutOrderRef: string;
  checkoutProviderRef: string;
  onBuyerEmailChange: (value: string) => void;
  onCouponCodeChange: (value: string) => void;
  onReferralCodeChange: (value: string) => void;
};

export function CheckoutSection({
  buyerEmail,
  couponCodeInput,
  referralCodeInput,
  checkoutOrderRef,
  checkoutProviderRef,
  onBuyerEmailChange,
  onCouponCodeChange,
  onReferralCodeChange,
}: CheckoutSectionProps) {
  return (
    <section className="card">
      <h2>Checkout</h2>
      <label>Buyer email</label>
      <input value={buyerEmail} onChange={(event) => onBuyerEmailChange(event.target.value)} placeholder="buyer@example.com" />
      <label>Coupon code</label>
      <input value={couponCodeInput} onChange={(event) => onCouponCodeChange(event.target.value)} placeholder="Optional" />
      <label>Referral code</label>
      <input value={referralCodeInput} onChange={(event) => onReferralCodeChange(event.target.value)} placeholder="Optional" />
      {checkoutOrderRef && <p>Order reference: {checkoutOrderRef}</p>}
      {checkoutProviderRef && <p>Provider reference: {checkoutProviderRef}</p>}
    </section>
  );
}
