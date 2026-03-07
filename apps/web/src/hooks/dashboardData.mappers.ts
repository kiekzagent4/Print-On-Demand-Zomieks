import type { ProductInsight } from "../types";
import type { ReferralSummary } from "./dashboardViewModel.types";
import { ensureArray } from "./collections";

export function mapProductInsightsById(products: ProductInsight[]): Record<string, ProductInsight> {
  const map: Record<string, ProductInsight> = {};
  for (const item of ensureArray(products)) {
    map[item.id] = item;
  }
  return map;
}

export function normalizeGrowthSummaries(payload: {
  referrals?: ReferralSummary[];
}) {
  return {
    referrals: ensureArray(payload.referrals)
  };
}
