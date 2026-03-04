import { useActionAdapters } from "./useActionAdapters";
import { useCommerceActions } from "./useCommerceActions";
import { useCommonHookArgs, type CommonHookArgs } from "./useCommonHookArgs";
import { useProductActions } from "./useProductActions";
import { useSellerActions } from "./useSellerActions";
import { useStorefrontActions } from "./useStorefrontActions";
import type { DashboardState, UiState } from "./dashboardComposition.types";

type CommerceArgs = Parameters<typeof useCommerceActions>[0];
type SellerArgs = Parameters<typeof useSellerActions>[0];
type ProductArgs = Parameters<typeof useProductActions>[0];
type StorefrontArgs = Parameters<typeof useStorefrontActions>[0];
type AdapterArgs = Parameters<typeof useActionAdapters>[0];

export function useDashboardActionGraph(apiBaseUrl: string, dashboard: DashboardState, uiState: UiState) {
  const commonArgs: CommonHookArgs = useCommonHookArgs(apiBaseUrl, dashboard.setErrorMessage);

  const sharedEndpointActionArgs = {
    apiBaseUrl: commonArgs.apiBaseUrl,
    sessionHeaders: dashboard.sessionHeaders,
    onError: commonArgs.onError
  };

  const sharedMutationActionArgs = {
    ...sharedEndpointActionArgs,
    clearError: commonArgs.clearError
  };

  const sharedBalanceRefreshArgs = {
    refreshBalance: dashboard.refreshBalance
  };

  const commerceArgs: CommerceArgs = {
    ...sharedEndpointActionArgs,
  };
  const commerceActions = useCommerceActions(commerceArgs);

  const sellerArgs: SellerArgs = {
    ...sharedMutationActionArgs,
    sessionId: dashboard.session.id,
    setPlanCode: dashboard.setPlanCode,
    setListingLimit: dashboard.setListingLimit,
    setKycStatus: dashboard.setKycStatus,
    refreshGrowth: dashboard.refreshGrowth,
    ...sharedBalanceRefreshArgs
  };
  const sellerActions = useSellerActions(sellerArgs);

  const productArgs: ProductArgs = {
    ...sharedMutationActionArgs,
    products: dashboard.products,
    listingLimit: dashboard.listingLimit,
    adminProductId: uiState.adminProductId,
    adminBasePrice: uiState.adminBasePrice,
    setProducts: dashboard.setProducts,
    refreshProducts: dashboard.refreshProducts
  };
  const productActions = useProductActions(productArgs);

  const storefrontArgs: StorefrontArgs = {
    ...sharedMutationActionArgs,
    menuLabel: uiState.menuLabel,
    bannerTitle: uiState.bannerTitle,
    bannerImage: uiState.bannerImage,
    templateName: uiState.templateName,
    publicSellerId: uiState.publicSellerId,
    defaultTemplates: dashboard.defaultTemplates,
    setMenuLabel: uiState.setMenuLabel,
    setBannerTitle: uiState.setBannerTitle,
    setBannerImage: uiState.setBannerImage,
    setPublicStorefront: uiState.setPublicStorefront,
    refreshTemplates: dashboard.refreshTemplates
  };
  const storefrontActions = useStorefrontActions(storefrontArgs);

  const adapterArgs: AdapterArgs = {
    buyerEmail: uiState.buyerEmail,
    couponCodeInput: uiState.couponCodeInput,
    referralCodeInput: uiState.referralCodeInput,
    newCouponCode: uiState.newCouponCode,
    newCouponType: uiState.newCouponType,
    newCouponValue: uiState.newCouponValue,
    withdrawAmount: uiState.withdrawAmount,
    withdrawAccount: uiState.withdrawAccount,
    checkoutProduct: commerceActions.checkoutProduct,
    createCoupon: sellerActions.createCoupon,
    requestWithdrawal: sellerActions.requestWithdrawal
  };
  const adapters = useActionAdapters(adapterArgs);

  return {
    commerceActions,
    sellerActions,
    productActions,
    storefrontActions,
    adapters
  };
}

export type DashboardActionGraph = ReturnType<typeof useDashboardActionGraph>;
