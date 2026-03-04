import type { Dispatch, SetStateAction } from "react";
import type { ProductInsight } from "../types";
import type {
  BalanceResponse,
  GrowthResponse,
  InsightsResponse,
  KycStatusResponse,
  ProductsResponse,
  SubscriptionResponse,
  TemplatesResponse
} from "./dashboardApi.types";
import type { Product, StorefrontTemplate } from "../types";
import type { AnalyticsSummary } from "./dashboardViewModel.types";
import type { CouponSummary, ReferralSummary } from "./dashboardViewModel.types";
import { mapProductInsightsById, normalizeGrowthSummaries } from "./dashboardData.mappers";
import { ensureArray } from "./collections";

export function applyBalancePayload(
  payload: BalanceResponse,
  setAvailableBalance: Dispatch<SetStateAction<number>>,
  setPendingBalance: Dispatch<SetStateAction<number>>
) {
  setAvailableBalance(payload.availableAmount);
  setPendingBalance(payload.pendingAmount);
}

export function applyGrowthPayload(
  payload: GrowthResponse,
  setCoupons: Dispatch<SetStateAction<CouponSummary[]>>,
  setReferrals: Dispatch<SetStateAction<ReferralSummary[]>>
) {
  const growth = normalizeGrowthSummaries(payload);
  setCoupons(growth.coupons);
  setReferrals(growth.referrals);
}

export function applyInsightsPayload(
  payload: InsightsResponse,
  setProductInsights: Dispatch<SetStateAction<Record<string, ProductInsight>>>
) {
  setProductInsights(mapProductInsightsById(ensureArray(payload.products)));
}

export function applyTemplatesPayload(
  payload: TemplatesResponse,
  setDefaultTemplates: Dispatch<SetStateAction<StorefrontTemplate[]>>,
  setStorefrontTemplates: Dispatch<SetStateAction<StorefrontTemplate[]>>
) {
  setDefaultTemplates(ensureArray(payload.defaults));
  setStorefrontTemplates(ensureArray(payload.templates));
}

export function applyKycStatusPayload(payload: KycStatusResponse, setKycStatus: Dispatch<SetStateAction<string>>) {
  setKycStatus(payload.status);
}

export function applySubscriptionPayload(
  payload: SubscriptionResponse,
  setPlanCode: Dispatch<SetStateAction<string>>,
  setListingLimit: Dispatch<SetStateAction<number>>
) {
  setPlanCode(payload.planCode);
  setListingLimit(payload.listingLimit);
}

export function applyAnalyticsPayload(payload: AnalyticsSummary, setAnalytics: Dispatch<SetStateAction<AnalyticsSummary>>) {
  setAnalytics(payload);
}

export function applyProductsPayload(
  payload: ProductsResponse,
  initialProducts: Product[],
  setProducts: Dispatch<SetStateAction<Product[]>>
) {
  setProducts(payload.products.length > 0 ? payload.products : initialProducts);
}
