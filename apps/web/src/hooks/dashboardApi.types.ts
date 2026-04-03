import type { Product, ProductInsight, StorefrontTemplate } from "../types";
import type { ReferralSummary, SessionUser } from "./dashboardViewModel.types";

export type SessionResponse = {
  user: SessionUser;
};

export type ProductsResponse = {
  products: Product[];
};

export type BalanceResponse = {
  availableAmount: number;
  pendingAmount: number;
};

export type SubscriptionResponse = {
  planCode: string;
  listingLimit: number;
  currentPeriodEnd: string | null;
  /** API returns "status"; aliased to subscriptionStatus in applier */
  status: string;
};

export type GrowthResponse = {
  referrals: ReferralSummary[];
};

export type InsightsResponse = {
  products: ProductInsight[];
};

export type TemplatesResponse = {
  defaults: StorefrontTemplate[];
  templates: StorefrontTemplate[];
};

export type KycStatusResponse = {
  status: string;
};
