import React, { Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { DashboardProvider } from "./context/DashboardContext";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { PublicLayout } from "./layouts/PublicLayout";
import { DashboardLayout } from "./layouts/DashboardLayout";
import { ToastProvider } from "./components/Toast";
import { CartProvider } from "./context/CartContext";
import { CartDrawer } from "./components/CartDrawer";
import { PartnerAuthProvider } from "./context/PartnerAuthContext";
import { ErrorBoundary } from "./components/ErrorBoundary";

/* ---- P1: Lazy-load all page components for route-based code splitting ---- */
const LandingPage = React.lazy(() => import("./pages/LandingPage").then(m => ({ default: m.LandingPage })));
const LoginPage = React.lazy(() => import("./pages/LoginPage").then(m => ({ default: m.LoginPage })));
const RegisterPage = React.lazy(() => import("./pages/RegisterPage").then(m => ({ default: m.RegisterPage })));
const ForgotPasswordPage = React.lazy(() => import("./pages/ForgotPasswordPage").then(m => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = React.lazy(() => import("./pages/ResetPasswordPage").then(m => ({ default: m.ResetPasswordPage })));
const AdminLoginPage = React.lazy(() => import("./pages/AdminLoginPage").then(m => ({ default: m.AdminLoginPage })));
const OverviewPage = React.lazy(() => import("./pages/dashboard/OverviewPage").then(m => ({ default: m.OverviewPage })));
const ProductsPage = React.lazy(() => import("./pages/dashboard/ProductsPage").then(m => ({ default: m.ProductsPage })));
const DesignPage = React.lazy(() => import("./pages/dashboard/DesignPage").then(m => ({ default: m.DesignPage })));
const FinancesPage = React.lazy(() => import("./pages/dashboard/FinancesPage").then(m => ({ default: m.FinancesPage })));
const AnalyticsPage = React.lazy(() => import("./pages/dashboard/AnalyticsPage").then(m => ({ default: m.AnalyticsPage })));
const WebsiteBuilderPage = React.lazy(() => import("./pages/dashboard/WebsiteBuilderPage").then(m => ({ default: m.WebsiteBuilderPage })));
const AdminDashboardPage = React.lazy(() => import("./pages/admin/AdminDashboardPage").then(m => ({ default: m.AdminDashboardPage })));
const AdminKycPage = React.lazy(() => import("./pages/admin/AdminKycPage").then(m => ({ default: m.AdminKycPage })));
const AdminOrdersPage = React.lazy(() => import("./pages/admin/AdminOrdersPage").then(m => ({ default: m.AdminOrdersPage })));
const AdminSettingsPage = React.lazy(() => import("./pages/admin/AdminSettingsPage").then(m => ({ default: m.AdminSettingsPage })));
const AdminEmailSettingsPage = React.lazy(() => import("./pages/admin/AdminEmailSettingsPage").then(m => ({ default: m.AdminEmailSettingsPage })));
const AdminOzowSettingsPage = React.lazy(() => import("./pages/admin/AdminOzowSettingsPage").then(m => ({ default: m.AdminOzowSettingsPage })));
const AdminPoliciesPage = React.lazy(() => import("./pages/admin/AdminPoliciesPage").then(m => ({ default: m.AdminPoliciesPage })));
const AdminProductTemplatesPage = React.lazy(() => import("./pages/admin/AdminProductTemplatesPage").then(m => ({ default: m.AdminProductTemplatesPage })));
const AdminThemesPage = React.lazy(() => import("./pages/admin/AdminThemesPage").then(m => ({ default: m.AdminThemesPage })));
const AdminUsersPage = React.lazy(() => import("./pages/admin/AdminUsersPage").then(m => ({ default: m.AdminUsersPage })));
const PublicStorefrontPage = React.lazy(() => import("./pages/public/PublicStorefrontPage").then(m => ({ default: m.PublicStorefrontPage })));
const TrackOrderPage = React.lazy(() => import("./pages/public/TrackOrderPage").then(m => ({ default: m.TrackOrderPage })));
const CheckoutPage = React.lazy(() => import("./pages/public/CheckoutPage").then(m => ({ default: m.CheckoutPage })));
const PolicyPage = React.lazy(() => import("./pages/public/PolicyPage").then(m => ({ default: m.PolicyPage })));
const ProductDetailPage = React.lazy(() => import("./pages/public/ProductDetailPage").then(m => ({ default: m.ProductDetailPage })));
const SettingsPage = React.lazy(() => import("./pages/dashboard/SettingsPage").then(m => ({ default: m.SettingsPage })));
const KycPage = React.lazy(() => import("./pages/dashboard/KycPage").then(m => ({ default: m.KycPage })));
const PartnerLoginPage = React.lazy(() => import("./pages/PartnerLoginPage").then(m => ({ default: m.PartnerLoginPage })));
const PartnerContractPage = React.lazy(() => import("./pages/partner/PartnerContractPage").then(m => ({ default: m.PartnerContractPage })));
const PartnerDashboardPage = React.lazy(() => import("./pages/partner/PartnerDashboardPage").then(m => ({ default: m.PartnerDashboardPage })));
const AdminPartnersPage = React.lazy(() => import("./pages/admin/AdminPartnersPage").then(m => ({ default: m.AdminPartnersPage })));
const AdminPartnerAnalyticsPage = React.lazy(() => import("./pages/admin/AdminPartnerAnalyticsPage").then(m => ({ default: m.AdminPartnerAnalyticsPage })));
const AdminAiSettingsPage = React.lazy(() => import("./pages/admin/AdminAiSettingsPage").then(m => ({ default: m.AdminAiSettingsPage })));
const CompetitionsPage = React.lazy(() => import("./pages/dashboard/CompetitionsPage").then(m => ({ default: m.CompetitionsPage })));
const AdminCompetitionsPage = React.lazy(() => import("./pages/admin/AdminCompetitionsPage").then(m => ({ default: m.AdminCompetitionsPage })));
const AdminLedgerPage = React.lazy(() => import("./pages/admin/AdminLedgerPage").then(m => ({ default: m.AdminLedgerPage })));
const AdminWithdrawalsPage = React.lazy(() => import("./pages/admin/AdminWithdrawalsPage").then(m => ({ default: m.AdminWithdrawalsPage })));
const CheckoutReturnPage = React.lazy(() => import("./pages/public/CheckoutReturnPage").then(m => ({ default: m.CheckoutReturnPage })));
const VerifyEmailPage = React.lazy(() => import("./pages/VerifyEmailPage").then(m => ({ default: m.VerifyEmailPage })));
const NotFoundPage = React.lazy(() => import("./pages/NotFoundPage").then(m => ({ default: m.NotFoundPage })));

/** Minimal loading indicator shown while lazy chunks download */
function PageFallback() {
  return (
    <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "60vh" }}>
      <div style={{ width: 32, height: 32, border: "3px solid #e5e7eb", borderTopColor: "#4f46e5", borderRadius: "50%", animation: "spin 0.6s linear infinite" }} />
      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}

/** Wraps seller/admin dashboard routes with the shared ViewModel provider */
function DashboardRoutes() {
  return (
    <DashboardProvider>
      <DashboardLayout />
    </DashboardProvider>
  );
}

export function App() {
  return (
    <AuthProvider>
      <ToastProvider>
      <CartProvider>
      <BrowserRouter>
        <CartDrawer />
        <Suspense fallback={<PageFallback />}>
        <Routes>
          {/* ---- Public routes ------------------------------------ */}
          <Route element={<ErrorBoundary><PublicLayout /></ErrorBoundary>}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/store/:storeSlug" element={<PublicStorefrontPage />} />
            <Route path="/store/:storeSlug/product/:productId" element={<ProductDetailPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/checkout/success" element={<CheckoutReturnPage state="success" />} />
            <Route path="/checkout/cancelled" element={<CheckoutReturnPage state="cancelled" />} />
            <Route path="/checkout/error" element={<CheckoutReturnPage state="error" />} />
            <Route path="/track-order" element={<TrackOrderPage />} />
            <Route path="/policies/:type" element={<PolicyPage />} />
          </Route>

          {/* ---- Auth (no layout) --------------------------------- */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/partner/login" element={<PartnerLoginPage />} />
          <Route path="/partner/contract" element={<PartnerAuthProvider><PartnerContractPage /></PartnerAuthProvider>} />
          <Route path="/partner/dashboard" element={<PartnerAuthProvider><PartnerDashboardPage /></PartnerAuthProvider>} />

          {/* ---- Seller Dashboard (protected) --------------------- */}
          <Route element={<ProtectedRoute allowedRoles={["seller", "admin"]} />}>
            <Route element={<ErrorBoundary><DashboardRoutes /></ErrorBoundary>}>
              <Route path="/dashboard" element={<OverviewPage />} />
              <Route path="/dashboard/products" element={<ProductsPage />} />
              <Route path="/dashboard/products/design" element={<DesignPage />} />
              <Route path="/dashboard/storefront" element={<WebsiteBuilderPage />} />
              <Route path="/dashboard/analytics" element={<AnalyticsPage />} />
              <Route path="/dashboard/finances" element={<FinancesPage />} />
              <Route path="/dashboard/settings" element={<SettingsPage />} />
              <Route path="/dashboard/competitions" element={<CompetitionsPage />} />
              <Route path="/dashboard/kyc" element={<KycPage />} />
            </Route>
          </Route>

          {/* ---- Admin (protected, admin only) -------------------- */}
          <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
            <Route element={<ErrorBoundary><DashboardRoutes /></ErrorBoundary>}>
              <Route path="/admin" element={<AdminDashboardPage />} />
              <Route path="/admin/products" element={<Navigate to="/admin/templates" replace />} />
              <Route path="/admin/kyc" element={<AdminKycPage />} />
              <Route path="/admin/orders" element={<AdminOrdersPage />} />
              <Route path="/admin/policies" element={<AdminPoliciesPage />} />
              <Route path="/admin/settings" element={<AdminSettingsPage />} />
              <Route path="/admin/settings/email" element={<AdminEmailSettingsPage />} />
              <Route path="/admin/settings/ozow" element={<AdminOzowSettingsPage />} />
              <Route path="/admin/templates" element={<AdminProductTemplatesPage />} />
              <Route path="/admin/themes" element={<AdminThemesPage />} />
              <Route path="/admin/users" element={<AdminUsersPage />} />
              <Route path="/admin/partners" element={<AdminPartnersPage />} />
              <Route path="/admin/partner-analytics" element={<AdminPartnerAnalyticsPage />} />
              <Route path="/admin/ai-settings" element={<AdminAiSettingsPage />} />
              <Route path="/admin/competitions" element={<AdminCompetitionsPage />} />
              <Route path="/admin/ledger" element={<AdminLedgerPage />} />
              <Route path="/admin/withdrawals" element={<AdminWithdrawalsPage />} />
            </Route>
          </Route>

          {/* ---- Catch-all → landing ----------------------------- */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </Suspense>
      </BrowserRouter>
      </CartProvider>
      </ToastProvider>
    </AuthProvider>
  );
}
