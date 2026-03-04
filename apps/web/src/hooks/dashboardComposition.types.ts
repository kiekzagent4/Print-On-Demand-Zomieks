import type { useDashboardData } from "./useDashboardData";
import type { useDashboardUiState } from "./useDashboardUiState";

export type DashboardState = ReturnType<typeof useDashboardData>;
export type UiState = ReturnType<typeof useDashboardUiState>;
