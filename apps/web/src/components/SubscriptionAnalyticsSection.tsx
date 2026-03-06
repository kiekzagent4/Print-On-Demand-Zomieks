import type { BillingCycle } from "../hooks/subscription.constants";

type Analytics = {
  totalOrders: number;
  grossSales: number;
  sellerEarnings: number;
  totalProducts: number;
  avgOrdersPerProduct: number;
};

type SubscriptionAnalyticsSectionProps = {
  analytics: Analytics;
  onUpgradePlan: (billingCycle: BillingCycle) => void;
};

export function SubscriptionAnalyticsSection({ analytics }: SubscriptionAnalyticsSectionProps) {
  return (
    <section className="card">
      <h2>Plan &amp; Analytics</h2>
      <p style={{ color: "var(--color-success)", fontWeight: 600, marginBottom: "0.5rem" }}>
        ✅ Free Plan — Unlimited Products
      </p>
      <p style={{ fontSize: "0.85rem", color: "var(--color-text-secondary)", marginBottom: "1rem" }}>
        15% platform fee on each sale. No monthly charges.
      </p>
      <p>Total orders: {analytics.totalOrders}</p>
      <p>Gross sales: R{analytics.grossSales.toFixed(2)}</p>
      <p>Seller earnings: R{analytics.sellerEarnings.toFixed(2)}</p>
      <p>Total products: {analytics.totalProducts}</p>
      <p>Avg orders per product: {analytics.avgOrdersPerProduct.toFixed(2)}</p>
    </section>
  );
}
