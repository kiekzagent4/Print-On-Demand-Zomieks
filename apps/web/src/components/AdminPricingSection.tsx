type AdminPricingSectionProps = {
  adminProductId: string;
  adminBasePrice: number;
  onAdminProductIdChange: (value: string) => void;
  onAdminBasePriceChange: (value: number) => void;
  onAdminUpdateProductPricing: () => void;
};

export function AdminPricingSection({
  adminProductId,
  adminBasePrice,
  onAdminProductIdChange,
  onAdminBasePriceChange,
  onAdminUpdateProductPricing
}: AdminPricingSectionProps) {
  return (
    <section className="card">
      <h2>Admin Pricing Controls</h2>
      <p>Admin can set product base price directly.</p>
      <label>Product ID</label>
      <input value={adminProductId} onChange={(event) => onAdminProductIdChange(event.target.value)} placeholder="Paste product id" />
      <label>New base price (R)</label>
      <input type="number" min={0} value={adminBasePrice} onChange={(event) => onAdminBasePriceChange(Number(event.target.value))} />
      <button type="button" onClick={onAdminUpdateProductPricing}>
        Update base price (admin)
      </button>
    </section>
  );
}
