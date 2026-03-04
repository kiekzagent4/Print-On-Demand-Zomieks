import { createContext, useContext, type ReactNode } from "react";
import { useDashboardViewModel } from "../hooks/useDashboardViewModel";
import type { DashboardViewModel } from "../hooks/dashboardViewModel.types";

const DashboardContext = createContext<DashboardViewModel | null>(null);

export function DashboardProvider({ children }: { children: ReactNode }) {
  const vm = useDashboardViewModel();
  return (
    <DashboardContext.Provider value={vm}>{children}</DashboardContext.Provider>
  );
}

export function useDashboard(): DashboardViewModel {
  const ctx = useContext(DashboardContext);
  if (!ctx) throw new Error("useDashboard must be used within <DashboardProvider>");
  return ctx;
}
