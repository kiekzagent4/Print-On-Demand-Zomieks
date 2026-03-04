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

export function SubscriptionAnalyticsSection({ analytics, onUpgradePlan }: SubscriptionAnalyticsSectionProps) {
  return (
    <section className="card">
      <h2>Subscription + Analytics</h2>
      <p>Free: 1 listing | Pro: up to 100 listings</p>
      <div className="actions">
        <button type="button" onClick={() => onUpgradePlan("monthly")}>
          Upgrade Pro Monthly (R200)
        </button>
        <button type="button" onClick={() => onUpgradePlan("yearly")}>
          Upgrade Pro Yearly (R2000)
        </button>
      </div>
      <p>Total orders: {analytics.totalOrders}</p>
      <p>Gross sales: R{analytics.grossSales.toFixed(2)}</p>
      <p>Seller earnings: R{analytics.sellerEarnings.toFixed(2)}</p>
      <p>Total products: {analytics.totalProducts}</p>
      <p>Avg orders per product: {analytics.avgOrdersPerProduct.toFixed(2)}</p>
    </section>
  );
}
