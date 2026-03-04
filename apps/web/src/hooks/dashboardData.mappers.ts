import type { ProductInsight } from "../types";
import type { CouponSummary, ReferralSummary } from "./dashboardViewModel.types";
import { ensureArray } from "./collections";

export function mapProductInsightsById(products: ProductInsight[]): Record<string, ProductInsight> {
  const map: Record<string, ProductInsight> = {};
  for (const item of ensureArray(products)) {
    map[item.id] = item;
  }
  return map;
}

export function normalizeGrowthSummaries(payload: {
  coupons?: CouponSummary[];
  referrals?: ReferralSummary[];
}) {
  return {
    coupons: ensureArray(payload.coupons),
    referrals: ensureArray(payload.referrals)
  };
}
