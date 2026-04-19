import { useMemo } from "react";
import { useDashboardData } from "./useDashboardData";
import { useDashboardActionGraph } from "./useDashboardActionGraph";
import { useDashboardDerivedState } from "./useDashboardDerivedState";
import { useDashboardUiState } from "./useDashboardUiState";
import type { DashboardViewModel } from "./dashboardViewModel.types";
import { buildDashboardViewModel } from "./buildDashboardViewModel";
import { DASHBOARD_API_BASE_URL_FALLBACK, INITIAL_PRODUCTS } from "./dashboard.constants";

export function useDashboardViewModel(): DashboardViewModel {
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || DASHBOARD_API_BASE_URL_FALLBACK;

  const uiState = useDashboardUiState();

  const dashboard = useDashboardData({
    apiBaseUrl,
    initialProducts: INITIAL_PRODUCTS,
    onStorefrontLoaded: uiState.handleStorefrontLoaded
  });

  const actionGraph = useDashboardActionGraph(apiBaseUrl, dashboard, uiState);

  const { totalPotentialProfit } = useDashboardDerivedState(
    dashboard.session.id,
    uiState.setPublicSellerId,
    dashboard.products
  );

  // Keep the VM identity stable across renders when the inputs haven't
  // changed — otherwise the context value rebuilds every render and forces
  // every `useDashboard()` consumer to re-render.
  return useMemo(
    () => buildDashboardViewModel({ dashboard, uiState, actionGraph, totalPotentialProfit }),
    [dashboard, uiState, actionGraph, totalPotentialProfit],
  );
}
