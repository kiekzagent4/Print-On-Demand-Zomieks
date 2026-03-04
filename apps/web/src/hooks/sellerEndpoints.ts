import { joinApiUrl } from "./urlBuilders";

export const SELLER_ENDPOINTS = {
  subscriptionUpgrade: "/seller/subscription/upgrade",
  coupons: "/seller/coupons",
  referrals: "/seller/referrals",
  withdrawals: "/seller/withdrawals",
  kycSubmit: "/kyc/submit",
  kycReview: "/kyc/review"
} as const;

export type SellerEndpoint = (typeof SELLER_ENDPOINTS)[keyof typeof SELLER_ENDPOINTS];

export function buildSellerEndpointUrl(apiBaseUrl: string, endpoint: SellerEndpoint) {
  return joinApiUrl(apiBaseUrl, endpoint);
}
