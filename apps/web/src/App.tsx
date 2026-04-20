import React, { Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { DashboardProvider } from "./context/DashboardContext";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { PublicLayout } from "./layouts/PublicLayout";
import { DashboardLayout } from "./layouts/DashboardLayout";
import { ToastProvider } from "./components/Toast";
import { TokensStyleInjector } from "./components/TokensStyleInjector";
import { CartProvider } from "./context/CartContext";
import { CartDrawer } from "./components/CartDrawer";
// [PARTNER FEATURE HIDDEN] — see docs/PARTNER_FEATURE.md to reactivate
// import { PartnerAuthProvider } from "./context/PartnerAuthContext";
// import { PartnerDashboardLayout } from "./layouts/PartnerDashboardLayout";
import { ErrorBoundary } from "./components/ErrorBoundary";
// import { PartnerProtectedRoute } from "./components/PartnerProtectedRoute";
// PWA install prompt removed
import { OfflineBar } from "./components/OfflineBar";

/* ---- Lazy-load with retry on chunk failure (stale deploy recovery) ---- */
// Module-level fallback counter for environments where sessionStorage is
// blocked/throws (notably iOS Safari private mode). Ensures we still get one
// recovery reload on the first chunk failure instead of being stuck on the
// ChunkError UI forever.
let _chunkRetryFallback: { ts: number; count: number } | null = null;
const CHUNK_RETRY_KEY = "zomieks_chunk_retry";
const CHUNK_RETRY_WINDOW_MS = 60_000;
const CHUNK_RETRY_MAX = 3;

function readChunkRetryState(now: number): { ts: number; count: number } {
  let raw: { ts: number; count: number } | null = null;
  try { raw = JSON.parse(sessionStorage.getItem(CHUNK_RETRY_KEY) || "null"); } catch { raw = null; }
  if (!raw) raw = _chunkRetryFallback;
  return raw && now - raw.ts < CHUNK_RETRY_WINDOW_MS ? raw : { ts: now, count: 0 };
}

function writeChunkRetryState(state: { ts: number; count: number }): void {
  _chunkRetryFallback = state;
  try { sessionStorage.setItem(CHUNK_RETRY_KEY, JSON.stringify(state)); } catch { /* iOS private mode: fallback counter already set */ }
}

function clearChunkRetryState(): void {
  _chunkRetryFallback = null;
  try { sessionStorage.removeItem(CHUNK_RETRY_KEY); } catch { /* ignore */ }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function lazyRetry(factory: () => Promise<{ default: React.ComponentType<any> }>) {
  return React.lazy(() =>
    factory().catch(() => {
      // Chunk load failed — likely stale cache after redeployment.
      // Hard-reload once to pick up the new asset manifest.
      // Guard: allow reload every 60s (fresh deploys) but cap at 3 attempts per window
      // to prevent infinite reload loops when the chunk is genuinely broken.
      const now = Date.now();
      const state = readChunkRetryState(now);
      if (state.count < CHUNK_RETRY_MAX) {
        writeChunkRetryState({ ts: state.ts, count: state.count + 1 });
        window.location.reload();
      } else {
        clearChunkRetryState();
      }
      // Show error UI instead of rendering nothing
      const ChunkError: React.FC = () =>
        React.createElement("div", {
          style: { padding: "2rem", textAlign: "center" as const },
        },
          React.createElement("h2", null, "Page failed to load"),
          React.createElement("p", { style: { color: "#6b7280", marginBottom: "1rem" } },
            "This page could not be loaded. Please reload to try again."
          ),
          React.createElement("button", {
            onClick: () => { clearChunkRetryState(); window.location.reload(); },
            style: { padding: "0.5rem 1rem", borderRadius: 8, border: "1px solid #d1d5db", cursor: "pointer" },
          }, "Reload Page"),
        );
      return { default: ChunkError };
    })
  );
}

/* ---- P1: Lazy-load all page components for route-based code splitting ---- */
const LandingPage = lazyRetry(() => import("./pages/LandingPage").then(m => ({ default: m.LandingPage })));
const LoginPage = lazyRetry(() => import("./pages/LoginPage").then(m => ({ default: m.LoginPage })));
const RegisterPage = lazyRetry(() => import("./pages/RegisterPage").then(m => ({ default: m.RegisterPage })));
const ForgotPasswordPage = lazyRetry(() => import("./pages/ForgotPasswordPage").then(m => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazyRetry(() => import("./pages/ResetPasswordPage").then(m => ({ default: m.ResetPasswordPage })));
const AdminLoginPage = lazyRetry(() => import("./pages/AdminLoginPage").then(m => ({ default: m.AdminLoginPage })));
const OverviewPage = lazyRetry(() => import("./pages/dashboard/OverviewPage").then(m => ({ default: m.OverviewPage })));
const OnboardingWizard = lazyRetry(() => import("./pages/dashboard/onboarding/OnboardingWizard").then(m => ({ default: m.OnboardingWizard })));
const ProductsPage = lazyRetry(() => import("./pages/dashboard/ProductsPage").then(m => ({ default: m.ProductsPage })));
const SalesPage = lazyRetry(() => import("./pages/dashboard/SalesPage").then(m => ({ default: m.SalesPage })));
const DesignPage = lazyRetry(() => import("./pages/dashboard/DesignPage").then(m => ({ default: m.DesignPage })));
const DesignHubPage = lazyRetry(() => import("./pages/dashboard/DesignHubPage").then(m => ({ default: m.DesignHubPage })));
const DesignHubDetailPage = lazyRetry(() => import("./pages/dashboard/DesignHubDetailPage").then(m => ({ default: m.DesignHubDetailPage })));
const FinancesPage = lazyRetry(() => import("./pages/dashboard/FinancesPage").then(m => ({ default: m.FinancesPage })));
const AffiliatePage = lazyRetry(() => import("./pages/dashboard/AffiliatePage").then(m => ({ default: m.AffiliatePage })));
const CollectionsPage = lazyRetry(() => import("./pages/dashboard/CollectionsPage").then(m => ({ default: m.CollectionsPage })));
const AnalyticsPage = lazyRetry(() => import("./pages/dashboard/AnalyticsPage").then(m => ({ default: m.AnalyticsPage })));
const MyPlansPage = lazyRetry(() => import("./pages/dashboard/MyPlansPage").then(m => ({ default: m.MyPlansPage })));
const WebsiteBuilderPage = lazyRetry(() => import("./pages/dashboard/WebsiteBuilderPage").then(m => ({ default: m.WebsiteBuilderPage })));
const AdminDashboardPage = lazyRetry(() => import("./pages/admin/AdminDashboardPage").then(m => ({ default: m.AdminDashboardPage })));
const AdminKycPage = lazyRetry(() => import("./pages/admin/AdminKycPage").then(m => ({ default: m.AdminKycPage })));
const AdminOrdersPage = lazyRetry(() => import("./pages/admin/AdminOrdersPage").then(m => ({ default: m.AdminOrdersPage })));
const AdminSettingsPage = lazyRetry(() => import("./pages/admin/AdminSettingsPage").then(m => ({ default: m.AdminSettingsPage })));
const AdminEmailSettingsPage = lazyRetry(() => import("./pages/admin/AdminEmailSettingsPage").then(m => ({ default: m.AdminEmailSettingsPage })));
const AdminOzowSettingsPage = lazyRetry(() => import("./pages/admin/AdminOzowSettingsPage").then(m => ({ default: m.AdminOzowSettingsPage })));
const AdminPoliciesPage = lazyRetry(() => import("./pages/admin/AdminPoliciesPage").then(m => ({ default: m.AdminPoliciesPage })));
const AdminProductTemplatesPage = lazyRetry(() => import("./pages/admin/AdminProductTemplatesPage").then(m => ({ default: m.AdminProductTemplatesPage })));
const AdminAiMockupWizardPage = lazyRetry(() => import("./pages/admin/AdminAiMockupWizardPage").then(m => ({ default: m.AdminAiMockupWizardPage })));
const AdminThemesPage = lazyRetry(() => import("./pages/admin/AdminThemesPage").then(m => ({ default: m.AdminThemesPage })));
const AdminAffiliatePage = lazyRetry(() => import("./pages/admin/AdminAffiliatePage").then(m => ({ default: m.AdminAffiliatePage })));
const AdminUsersPage = lazyRetry(() => import("./pages/admin/AdminUsersPage").then(m => ({ default: m.AdminUsersPage })));
const AdminAdminUsersPage = lazyRetry(() => import("./pages/admin/AdminAdminUsersPage").then(m => ({ default: m.AdminAdminUsersPage })));
const AdminSandboxPage = lazyRetry(() => import("./pages/admin/AdminSandboxPage").then(m => ({ default: m.AdminSandboxPage })));
const AdminFinancesPage = lazyRetry(() => import("./pages/admin/AdminFinancesPage").then(m => ({ default: m.AdminFinancesPage })));
const AdminAnalyticsPage = lazyRetry(() => import("./pages/admin/AdminAnalyticsPage").then(m => ({ default: m.AdminAnalyticsPage })));
const PublicStorefrontPage = lazyRetry(() => import("./pages/public/PublicStorefrontPage").then(m => ({ default: m.PublicStorefrontPage })));
const TrackOrderPage = lazyRetry(() => import("./pages/public/TrackOrderPage").then(m => ({ default: m.TrackOrderPage })));
const OrderTrackingPage = lazyRetry(() => import("./pages/public/OrderTrackingPage").then(m => ({ default: m.OrderTrackingPage })));
const WishlistPage = lazyRetry(() => import("./pages/public/WishlistPage").then(m => ({ default: m.WishlistPage })));
const StoreBlogPage = lazyRetry(() => import("./pages/public/StoreBlogPage").then(m => ({ default: m.StoreBlogPage })));
const CheckoutPage = lazyRetry(() => import("./pages/public/CheckoutPage").then(m => ({ default: m.CheckoutPage })));
const PolicyPage = lazyRetry(() => import("./pages/public/PolicyPage").then(m => ({ default: m.PolicyPage })));
const ProductDetailPage = lazyRetry(() => import("./pages/public/ProductDetailPage").then(m => ({ default: m.ProductDetailPage })));
const SettingsPage = lazyRetry(() => import("./pages/dashboard/SettingsPage").then(m => ({ default: m.SettingsPage })));
const KycPage = lazyRetry(() => import("./pages/dashboard/KycPage").then(m => ({ default: m.KycPage })));
// [PARTNER FEATURE HIDDEN] — see docs/PARTNER_FEATURE.md to reactivate
// const PartnerLoginPage = lazyRetry(() => import("./pages/PartnerLoginPage").then(m => ({ default: m.PartnerLoginPage })));
// const PartnerRegisterPage = lazyRetry(() => import("./pages/PartnerRegisterPage").then(m => ({ default: m.PartnerRegisterPage })));
// const PartnerContractPage = lazyRetry(() => import("./pages/partner/PartnerContractPage").then(m => ({ default: m.PartnerContractPage })));
// const PartnerDashboardPage = lazyRetry(() => import("./pages/partner/PartnerDashboardPage").then(m => ({ default: m.PartnerDashboardPage })));
// const PartnerOrdersPage = lazyRetry(() => import("./pages/partner/PartnerOrdersPage").then(m => ({ default: m.PartnerOrdersPage })));
// const PartnerOrderDetailPage = lazyRetry(() => import("./pages/partner/PartnerOrderDetailPage").then(m => ({ default: m.PartnerOrderDetailPage })));
// const PartnerShippingPage = lazyRetry(() => import("./pages/partner/PartnerShippingPage").then(m => ({ default: m.PartnerShippingPage })));
// const PartnerFinancesPage = lazyRetry(() => import("./pages/partner/PartnerFinancesPage").then(m => ({ default: m.PartnerFinancesPage })));
// const PartnerAnalyticsPage = lazyRetry(() => import("./pages/partner/PartnerAnalyticsPage").then(m => ({ default: m.PartnerAnalyticsPage })));
// const PartnerSettingsPage = lazyRetry(() => import("./pages/partner/PartnerSettingsPage").then(m => ({ default: m.PartnerSettingsPage })));
// const PartnerProfilePage = lazyRetry(() => import("./pages/partner/PartnerProfilePage"));
// const PartnerTemplatesPage = lazyRetry(() => import("./pages/partner/PartnerTemplatesPage"));
// const PartnerTemplateEditorPage = lazyRetry(() => import("./pages/partner/PartnerTemplateEditorPage"));
// const PartnerSubscriptionPage = lazyRetry(() => import("./pages/partner/PartnerSubscriptionPage"));
// const AdminPartnersPage = lazyRetry(() => import("./pages/admin/AdminPartnersPage").then(m => ({ default: m.AdminPartnersPage })));
// const AdminPartnerAnalyticsPage = lazyRetry(() => import("./pages/admin/AdminPartnerAnalyticsPage").then(m => ({ default: m.AdminPartnerAnalyticsPage })));
const CompetitionsPage = lazyRetry(() => import("./pages/dashboard/CompetitionsPage").then(m => ({ default: m.CompetitionsPage })));
const MarketplacePage = lazyRetry(() => import("./pages/dashboard/MarketplacePage").then(m => ({ default: m.MarketplacePage })));
const AdminDesignHubPage = lazyRetry(() => import("./pages/admin/AdminDesignHubPage").then(m => ({ default: m.AdminDesignHubPage })));
const AdminCompetitionsPage = lazyRetry(() => import("./pages/admin/AdminCompetitionsPage").then(m => ({ default: m.AdminCompetitionsPage })));
const AdminLedgerPage = lazyRetry(() => import("./pages/admin/AdminLedgerPage").then(m => ({ default: m.AdminLedgerPage })));
const AdminWithdrawalsPage = lazyRetry(() => import("./pages/admin/AdminWithdrawalsPage").then(m => ({ default: m.AdminWithdrawalsPage })));
// [PARTNER FEATURE HIDDEN]
// const AdminPartnerWithdrawalsPage = lazyRetry(() => import("./pages/admin/AdminPartnerWithdrawalsPage").then(m => ({ default: m.AdminPartnerWithdrawalsPage })));
const CheckoutReturnPage = lazyRetry(() => import("./pages/public/CheckoutReturnPage").then(m => ({ default: m.CheckoutReturnPage })));
const RefundRequestPage = lazyRetry(() => import("./pages/public/RefundRequestPage").then(m => ({ default: m.RefundRequestPage })));
const ReviewSubmitPage = lazyRetry(() => import("./pages/public/ReviewSubmitPage").then(m => ({ default: m.ReviewSubmitPage })));
const AdminReviewsPage = lazyRetry(() => import("./pages/admin/AdminReviewsPage").then(m => ({ default: m.AdminReviewsPage })));
const VerifyEmailPage = lazyRetry(() => import("./pages/VerifyEmailPage").then(m => ({ default: m.VerifyEmailPage })));
const VerifyEmailRequiredPage = lazyRetry(() => import("./pages/VerifyEmailRequiredPage").then(m => ({ default: m.VerifyEmailRequiredPage })));
const NotFoundPage = lazyRetry(() => import("./pages/NotFoundPage").then(m => ({ default: m.NotFoundPage })));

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
      {/* Mounts a <style> block built from tokens.ts so the JS object
          drives the CSS variables that base.css consumes. Mounted once
          at the very top of the tree; never unmounts. */}
      <TokensStyleInjector />
      <ToastProvider>
      <CartProvider>
      <BrowserRouter>
        <CartDrawer />
        <OfflineBar />
        <Suspense fallback={<PageFallback />}>
        <Routes>
          {/* ---- Public routes ------------------------------------ */}
          <Route element={<ErrorBoundary><PublicLayout /></ErrorBoundary>}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/store/:storeSlug" element={<PublicStorefrontPage />} />
            <Route path="/store/:storeSlug/product/:productId" element={<ProductDetailPage />} />
            <Route path="/store/:storeSlug/blog" element={<StoreBlogPage />} />
            <Route path="/store/:storeSlug/blog/:postSlug" element={<StoreBlogPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/checkout/success" element={<CheckoutReturnPage state="success" />} />
            <Route path="/checkout/cancelled" element={<CheckoutReturnPage state="cancelled" />} />
            <Route path="/checkout/error" element={<CheckoutReturnPage state="error" />} />
            <Route path="/track-order" element={<TrackOrderPage />} />
            <Route path="/wishlist" element={<WishlistPage />} />
            <Route path="/track" element={<OrderTrackingPage />} />
            <Route path="/track/:orderRef" element={<OrderTrackingPage />} />
            <Route path="/refund" element={<RefundRequestPage />} />
            <Route path="/review/:token" element={<ReviewSubmitPage />} />
            <Route path="/policies/:type" element={<PolicyPage />} />
          </Route>

          {/* ---- Auth (no layout) --------------------------------- */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/verify-email-required" element={<VerifyEmailRequiredPage />} />
          {/* [PARTNER FEATURE HIDDEN] — see docs/PARTNER_FEATURE.md to reactivate
          <Route path="/partner/login" element={<PartnerLoginPage />} />
          <Route path="/partner/register" element={<PartnerRegisterPage />} />
          <Route path="/partner" element={<PartnerAuthProvider><PartnerProtectedRoute /></PartnerAuthProvider>}>
            <Route path="contract" element={<PartnerContractPage />} />
          </Route>
          <Route path="/partner/dashboard" element={<PartnerAuthProvider><PartnerProtectedRoute /></PartnerAuthProvider>}>
            <Route element={<PartnerDashboardLayout />}>
              <Route index element={<PartnerDashboardPage />} />
              <Route path="orders" element={<PartnerOrdersPage />} />
              <Route path="orders/:orderId" element={<PartnerOrderDetailPage />} />
              <Route path="shipping" element={<PartnerShippingPage />} />
              <Route path="finances" element={<PartnerFinancesPage />} />
              <Route path="analytics" element={<PartnerAnalyticsPage />} />
              <Route path="settings" element={<PartnerSettingsPage />} />
              <Route path="profile" element={<PartnerProfilePage />} />
              <Route path="templates" element={<PartnerTemplatesPage />} />
              <Route path="templates/:templateId/edit" element={<PartnerTemplateEditorPage />} />
              <Route path="subscription" element={<PartnerSubscriptionPage />} />
            </Route>
          </Route>
          */}

          {/* ---- Seller Dashboard (protected) --------------------- */}
          <Route element={<ProtectedRoute allowedRoles={["seller", "admin"]} />}>
            <Route element={<ErrorBoundary><DashboardRoutes /></ErrorBoundary>}>
              <Route path="/dashboard" element={<OverviewPage />} />
              <Route path="/dashboard/onboarding" element={<OnboardingWizard />} />
              <Route path="/dashboard/products" element={<ProductsPage />} />
              <Route path="/dashboard/sales" element={<SalesPage />} />
              <Route path="/dashboard/collections" element={<CollectionsPage />} />
              <Route path="/dashboard/products/design" element={<DesignPage />} />
              <Route path="/dashboard/storefront" element={<WebsiteBuilderPage />} />
              <Route path="/dashboard/analytics" element={<AnalyticsPage />} />
              <Route path="/dashboard/plans" element={<MyPlansPage />} />
              <Route path="/dashboard/finances" element={<FinancesPage />} />
              <Route path="/dashboard/affiliate" element={<AffiliatePage />} />
              <Route path="/dashboard/settings" element={<SettingsPage />} />
              <Route path="/dashboard/competitions" element={<CompetitionsPage />} />
              <Route path="/dashboard/marketplace" element={<MarketplacePage />} />
              <Route path="/dashboard/design-hub" element={<DesignHubPage />} />
              <Route path="/dashboard/design-hub/:designId" element={<DesignHubDetailPage />} />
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
              <Route path="/admin/reviews" element={<AdminReviewsPage />} />
              <Route path="/admin/settings" element={<AdminSettingsPage />} />
              <Route path="/admin/settings/email" element={<AdminEmailSettingsPage />} />
              <Route path="/admin/settings/ozow" element={<AdminOzowSettingsPage />} />
              <Route path="/admin/templates" element={<AdminProductTemplatesPage />} />
              <Route path="/admin/ai-mockup-wizard" element={<AdminAiMockupWizardPage />} />
              <Route path="/admin/themes" element={<AdminThemesPage />} />
              <Route path="/admin/affiliate" element={<AdminAffiliatePage />} />
              <Route path="/admin/users" element={<AdminUsersPage />} />
              {/* [PARTNER FEATURE HIDDEN]
              <Route path="/admin/partners" element={<AdminPartnersPage />} />
              <Route path="/admin/partner-analytics" element={<AdminPartnerAnalyticsPage />} />
              */}
              <Route path="/admin/competitions" element={<AdminCompetitionsPage />} />
              <Route path="/admin/ledger" element={<AdminLedgerPage />} />
              <Route path="/admin/withdrawals" element={<AdminWithdrawalsPage />} />
              {/* [PARTNER FEATURE HIDDEN] <Route path="/admin/partner-withdrawals" element={<AdminPartnerWithdrawalsPage />} /> */}
              <Route path="/admin/design-hub" element={<AdminDesignHubPage />} />
              <Route path="/admin/admin-users" element={<AdminAdminUsersPage />} />
              <Route path="/admin/finances" element={<AdminFinancesPage />} />
              <Route path="/admin/analytics" element={<AdminAnalyticsPage />} />
              <Route path="/admin/sandbox" element={<AdminSandboxPage />} />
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
