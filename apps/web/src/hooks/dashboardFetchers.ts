import type { SessionHeaders } from "./sessionHeaders.types";
import { fetchJsonIfOk } from "../lib/apiClient";
import { buildDashboardEndpointUrl, type DashboardEndpoint } from "./dashboardEndpoints";

export function fetchDashboardEndpointIfOk<T>(
  apiBaseUrl: string,
  endpoint: DashboardEndpoint,
  sessionHeaders: SessionHeaders
) {
  return fetchJsonIfOk<T>(buildDashboardEndpointUrl(apiBaseUrl, endpoint), {
    headers: sessionHeaders,
    credentials: "include",
  });
}
