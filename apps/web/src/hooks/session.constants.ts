import type { SessionUser } from "./dashboardViewModel.types";

export const DEFAULT_PUBLIC_SELLER_ID = "";

export const DEFAULT_SESSION_USER: SessionUser = {
  id: DEFAULT_PUBLIC_SELLER_ID,
  role: "seller"
};
