import { joinApiUrl } from "./urlBuilders";

export const DASHBOARD_ENDPOINTS = {
  authSession: "/auth/session",
  products: "/products",
  kycStatus: "/kyc/status",
  sellerBalance: "/seller/balance",
  sellerSubscription: "/seller/subscription",
  sellerAnalyticsSummary: "/seller/analytics/summary",
  sellerGrowth: "/seller/growth-tools",
  sellerStorefront: "/seller/storefront",
  sellerProductInsights: "/seller/products/insights",
  sellerStorefrontTemplates: "/seller/storefront/templates"
} as const;

export type DashboardEndpoint = (typeof DASHBOARD_ENDPOINTS)[keyof typeof DASHBOARD_ENDPOINTS];

export function buildDashboardEndpointUrl(apiBaseUrl: string, endpoint: DashboardEndpoint) {
  return joinApiUrl(apiBaseUrl, endpoint);
}
