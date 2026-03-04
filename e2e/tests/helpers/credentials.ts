/**
 * Test credentials — mirrors CREDENTIALS.md
 */
export const SELLER = {
  email: "demo@zomieks.co.za",
  password: "seller123",
  name: "Demo Seller",
  dashboardUrl: "/dashboard",
} as const;

export const ADMIN = {
  email: "admin@zomieks.co.za",
  passphrase: "zomieks-admin-2026",
  name: "Admin",
  dashboardUrl: "/admin",
} as const;

export const API_BASE = process.env.E2E_API_BASE || "http://127.0.0.1:8787";
