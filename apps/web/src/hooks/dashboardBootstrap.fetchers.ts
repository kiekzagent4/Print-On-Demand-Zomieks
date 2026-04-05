import type { SessionHeaders } from "./sessionHeaders.types";
import { buildDashboardEndpointUrl, DASHBOARD_ENDPOINTS, type DashboardEndpoint } from "./dashboardEndpoints";

type DashboardBootstrapResponses = {
  kycResponse: Response;
  balanceResponse: Response;
  subscriptionResponse: Response;
  analyticsResponse: Response;
  growthResponse: Response;
  storefrontResponse: Response;
  insightsResponse: Response;
};

function fetchDashboardBootstrapEndpointResponse(
  apiBaseUrl: string,
  endpoint: DashboardEndpoint,
  sessionHeaders: SessionHeaders
) {
  return fetch(buildDashboardEndpointUrl(apiBaseUrl, endpoint), { headers: sessionHeaders, credentials: "include" });
}

export async function fetchDashboardBootstrapResponses(
  apiBaseUrl: string,
  sessionHeaders: SessionHeaders
): Promise<DashboardBootstrapResponses> {
  const [kycResponse, balanceResponse, subscriptionResponse, analyticsResponse, growthResponse, storefrontResponse, insightsResponse] =
    await Promise.all([
      fetchDashboardBootstrapEndpointResponse(apiBaseUrl, DASHBOARD_ENDPOINTS.kycStatus, sessionHeaders),
      fetchDashboardBootstrapEndpointResponse(apiBaseUrl, DASHBOARD_ENDPOINTS.sellerBalance, sessionHeaders),
      fetchDashboardBootstrapEndpointResponse(apiBaseUrl, DASHBOARD_ENDPOINTS.sellerSubscription, sessionHeaders),
      fetchDashboardBootstrapEndpointResponse(apiBaseUrl, DASHBOARD_ENDPOINTS.sellerAnalyticsSummary, sessionHeaders),
      fetchDashboardBootstrapEndpointResponse(apiBaseUrl, DASHBOARD_ENDPOINTS.sellerGrowth, sessionHeaders),
      fetchDashboardBootstrapEndpointResponse(apiBaseUrl, DASHBOARD_ENDPOINTS.sellerStorefront, sessionHeaders),
      fetchDashboardBootstrapEndpointResponse(apiBaseUrl, DASHBOARD_ENDPOINTS.sellerProductInsights, sessionHeaders)
    ]);

  return {
    kycResponse,
    balanceResponse,
    subscriptionResponse,
    analyticsResponse,
    growthResponse,
    storefrontResponse,
    insightsResponse
  };
}
