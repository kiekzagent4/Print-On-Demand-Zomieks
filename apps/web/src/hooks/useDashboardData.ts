import { useEffect, useState } from "react";
import type { Product, ProductInsight, StorefrontSettings, StorefrontTemplate } from "../types";
import { readJson, readJsonIfOk } from "../lib/apiClient";
import type { AnalyticsSummary, ReferralSummary, SessionUser } from "./dashboardViewModel.types";
import type { SessionHeaders } from "./sessionHeaders.types";
import { FREE_LISTING_LIMIT, FREE_PLAN_CODE } from "./subscription.constants";
import { KYC_STATUS_NOT_STARTED } from "./kyc.constants";
import type {
  BalanceResponse,
  GrowthResponse,
  InsightsResponse,
  KycStatusResponse,
  ProductsResponse,
  SessionResponse,
  SubscriptionResponse,
  TemplatesResponse
} from "./dashboardApi.types";
import {
  applyAnalyticsPayload,
  applyBalancePayload,
  applyGrowthPayload,
  applyInsightsPayload,
  applyKycStatusPayload,
  applyProductsPayload,
  applySubscriptionPayload,
  applyTemplatesPayload
} from "./dashboardData.appliers";
import { DEFAULT_SESSION_USER } from "./session.constants";
import { DASHBOARD_PRODUCTS_LOCAL_MODE_ERROR } from "./actionErrors.constants";
import type { SellerStorefrontResponse } from "./storefrontApi.types";
import { buildDashboardEndpointUrl, DASHBOARD_ENDPOINTS, type DashboardEndpoint } from "./dashboardEndpoints";
import { fetchDashboardEndpointIfOk } from "./dashboardFetchers";
import { fetchDashboardBootstrapResponses } from "./dashboardBootstrap.fetchers";

type UseDashboardDataArgs = {
  apiBaseUrl: string;
  initialProducts: Product[];
  onStorefrontLoaded: (settings: StorefrontSettings) => void;
};

/**
 * Cookie-based auth puts credentials on every fetch — so there's no header
 * payload to thread through. Export a single frozen empty object so every
 * call site shares the same identity (no effect re-runs, no wasted renders).
 */
const EMPTY_SESSION_HEADERS: SessionHeaders = Object.freeze({}) as SessionHeaders;

export function useDashboardData({ apiBaseUrl, initialProducts, onStorefrontLoaded }: UseDashboardDataArgs) {
  const [session, setSession] = useState<SessionUser>(DEFAULT_SESSION_USER);
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [kycStatus, setKycStatus] = useState(KYC_STATUS_NOT_STARTED);
  const [availableBalance, setAvailableBalance] = useState(0);
  const [pendingBalance, setPendingBalance] = useState(0);
  const [planCode, setPlanCode] = useState(FREE_PLAN_CODE);
  const [listingLimit, setListingLimit] = useState(FREE_LISTING_LIMIT);
  const [currentPeriodEnd, setCurrentPeriodEnd] = useState<string | null>(null);
  const [subscriptionStatus, setSubscriptionStatus] = useState("active");
  const [analytics, setAnalytics] = useState<AnalyticsSummary>({
    totalOrders: 0,
    grossSales: 0,
    sellerEarnings: 0,
    totalProducts: 0,
    avgOrdersPerProduct: 0
  });
  const [referrals, setReferrals] = useState<ReferralSummary[]>([]);
  const [productInsights, setProductInsights] = useState<Record<string, ProductInsight>>({});
  const [defaultTemplates, setDefaultTemplates] = useState<StorefrontTemplate[]>([]);
  const [storefrontTemplates, setStorefrontTemplates] = useState<StorefrontTemplate[]>([]);

  const applyIfPresent = <TPayload>(payload: TPayload | null | undefined, onPayload: (value: TPayload) => void) => {
    if (payload) {
      onPayload(payload);
    }
  };

  // Auth is cookie-based (credentials: "include") — no Authorization header.
  // Use the shared frozen constant so effect deps that include this identity
  // don't re-fire on every render.
  const sessionHeaders = EMPTY_SESSION_HEADERS;

  const refreshProducts = async () => {
    setLoadingProducts(true);
    try {
      const response = await fetch(buildDashboardEndpointUrl(apiBaseUrl, DASHBOARD_ENDPOINTS.products), {
        headers: sessionHeaders,
        credentials: "include",
      });
      if (!response.ok) {
        // Try to extract a more specific error from the response
        let serverMsg = "";
        try {
          const body = await response.json() as { error?: string };
          serverMsg = body?.error || "";
        } catch { /* ignore parse errors */ }
        setProducts(initialProducts);
        setErrorMessage(serverMsg || DASHBOARD_PRODUCTS_LOCAL_MODE_ERROR);
        return;
      }

      const payload = await readJson<ProductsResponse>(response);

      applyProductsPayload(payload, initialProducts, setProducts);
      setErrorMessage("");
    } finally {
      setLoadingProducts(false);
    }
  };

  const refreshDashboardPayload = async <TPayload>(endpoint: DashboardEndpoint, onPayload: (payload: TPayload) => void) => {
    const payload = await fetchDashboardEndpointIfOk<TPayload>(apiBaseUrl, endpoint, sessionHeaders);
    applyIfPresent(payload, onPayload);
  };

  const refreshBalance = async () => {
    await refreshDashboardPayload<BalanceResponse>(DASHBOARD_ENDPOINTS.sellerBalance, (payload) =>
      applyBalancePayload(payload, setAvailableBalance, setPendingBalance)
    );
  };

  const refreshInsights = async () => {
    await refreshDashboardPayload<InsightsResponse>(DASHBOARD_ENDPOINTS.sellerProductInsights, (payload) =>
      applyInsightsPayload(payload, setProductInsights)
    );
  };

  const refreshGrowth = async () => {
    await refreshDashboardPayload<GrowthResponse>(DASHBOARD_ENDPOINTS.sellerGrowth, (payload) =>
      applyGrowthPayload(payload, setReferrals)
    );
  };

  const refreshKycStatus = async () => {
    await refreshDashboardPayload<KycStatusResponse>(DASHBOARD_ENDPOINTS.kycStatus, (payload) =>
      applyKycStatusPayload(payload, setKycStatus)
    );
  };

  const refreshTemplates = async () => {
    await refreshDashboardPayload<TemplatesResponse>(DASHBOARD_ENDPOINTS.sellerStorefrontTemplates, (payload) =>
      applyTemplatesPayload(payload, setDefaultTemplates, setStorefrontTemplates)
    );
  };

  useEffect(() => {
    const loadSession = async () => {
      const payload = await fetchDashboardEndpointIfOk<SessionResponse>(
        apiBaseUrl,
        DASHBOARD_ENDPOINTS.authSession,
        sessionHeaders
      );
      applyIfPresent(payload, (sessionPayload) => setSession(sessionPayload.user));
    };

    const loadDashboard = async () => {
      const applyBootstrapPayload = async <TPayload>(
        response: Response,
        onPayload: (payload: TPayload) => void
      ) => {
        const payload = await readJsonIfOk<TPayload>(response);
        applyIfPresent(payload, onPayload);
      };

      const {
        kycResponse,
        balanceResponse,
        subscriptionResponse,
        analyticsResponse,
        growthResponse,
        storefrontResponse,
        insightsResponse
      } = await fetchDashboardBootstrapResponses(apiBaseUrl, sessionHeaders);

      // Apply all payloads in parallel — no dependencies between them
      await Promise.all([
        applyBootstrapPayload<KycStatusResponse>(kycResponse, (payload) => applyKycStatusPayload(payload, setKycStatus)),
        applyBootstrapPayload<BalanceResponse>(balanceResponse, (payload) =>
          applyBalancePayload(payload, setAvailableBalance, setPendingBalance)
        ),
        applyBootstrapPayload<SubscriptionResponse>(subscriptionResponse, (payload) =>
          applySubscriptionPayload(payload, setPlanCode, setListingLimit, setCurrentPeriodEnd, setSubscriptionStatus)
        ),
        applyBootstrapPayload<AnalyticsSummary>(analyticsResponse, (payload) => applyAnalyticsPayload(payload, setAnalytics)),
        applyBootstrapPayload<GrowthResponse>(growthResponse, (payload) => applyGrowthPayload(payload, setReferrals)),
        applyBootstrapPayload<SellerStorefrontResponse>(storefrontResponse, onStorefrontLoaded),
        applyBootstrapPayload<InsightsResponse>(insightsResponse, (payload) => applyInsightsPayload(payload, setProductInsights)),
        refreshTemplates(),
      ]);
    };

    void loadSession().catch((err) => {
      console.warn("Dashboard: failed to load session", err);
      setErrorMessage("Failed to load session — using defaults");
    });
    void refreshProducts().catch((err) => {
      console.warn("Dashboard: failed to load products", err);
      setErrorMessage("Failed to load products — using defaults");
    });
    void loadDashboard().catch((err) => {
      console.warn("Dashboard: failed to load dashboard data", err);
      setErrorMessage("Failed to load dashboard data — some features may be unavailable");
    });
  }, [apiBaseUrl, sessionHeaders, onStorefrontLoaded]);

  return {
    session,
    sessionHeaders,
    products,
    setProducts,
    loadingProducts,
    errorMessage,
    setErrorMessage,
    kycStatus,
    setKycStatus,
    availableBalance,
    pendingBalance,
    planCode,
    setPlanCode,
    listingLimit,
    setListingLimit,
    currentPeriodEnd,
    subscriptionStatus,
    analytics,
    referrals,
    productInsights,
    defaultTemplates,
    storefrontTemplates,
    refreshBalance,
    refreshInsights,
    refreshGrowth,
    refreshTemplates,
    refreshProducts,
    refreshKycStatus
  };
}
