import type { DashboardViewModel } from "./dashboardViewModel.types";
import type { DashboardActionGraph } from "./useDashboardActionGraph";
import type { DashboardState, UiState } from "./dashboardComposition.types";

type BuildDashboardViewModelArgs = {
  dashboard: DashboardState;
  uiState: UiState;
  actionGraph: DashboardActionGraph;
  totalPotentialProfit: number;
};

export function buildDashboardViewModel({
  dashboard,
  uiState,
  actionGraph,
  totalPotentialProfit
}: BuildDashboardViewModelArgs): DashboardViewModel {
  const { commerceActions, sellerActions, productActions, storefrontActions, adapters } = actionGraph;

  const dashboardStateFields = {
    session: dashboard.session,
    products: dashboard.products,
    loadingProducts: dashboard.loadingProducts,
    errorMessage: dashboard.errorMessage,
    kycStatus: dashboard.kycStatus,
    availableBalance: dashboard.availableBalance,
    pendingBalance: dashboard.pendingBalance,
    planCode: dashboard.planCode,
    listingLimit: dashboard.listingLimit,
    analytics: dashboard.analytics,
    coupons: dashboard.coupons,
    referrals: dashboard.referrals,
    productInsights: dashboard.productInsights,
    defaultTemplates: dashboard.defaultTemplates,
    storefrontTemplates: dashboard.storefrontTemplates
  };

  const commerceStateFields = {
    trackOrderRef: commerceActions.trackOrderRef,
    trackOrderResult: commerceActions.trackOrderResult,
    trackOrderStatus: commerceActions.trackOrderStatus,
    checkoutOrderRef: commerceActions.checkoutOrderRef,
    checkoutProviderRef: commerceActions.checkoutProviderRef
  };

  const uiInputFields = {
    menuLabel: uiState.menuLabel,
    bannerTitle: uiState.bannerTitle,
    bannerImage: uiState.bannerImage,
    buyerEmail: uiState.buyerEmail,
    couponCodeInput: uiState.couponCodeInput,
    referralCodeInput: uiState.referralCodeInput,
    withdrawAmount: uiState.withdrawAmount,
    withdrawAccount: uiState.withdrawAccount,
    newCouponCode: uiState.newCouponCode,
    newCouponType: uiState.newCouponType,
    newCouponValue: uiState.newCouponValue,
    adminProductId: uiState.adminProductId,
    adminBasePrice: uiState.adminBasePrice,
    templateName: uiState.templateName,
    publicSellerId: uiState.publicSellerId,
    publicStorefront: uiState.publicStorefront
  };

  const uiSetterFields = {
    setMenuLabel: uiState.setMenuLabel,
    setBannerTitle: uiState.setBannerTitle,
    setBuyerEmail: uiState.setBuyerEmail,
    setCouponCodeInput: uiState.setCouponCodeInput,
    setReferralCodeInput: uiState.setReferralCodeInput,
    setNewCouponCode: uiState.setNewCouponCode,
    setNewCouponType: uiState.setNewCouponType,
    setNewCouponValue: uiState.setNewCouponValue,
    setAdminProductId: uiState.setAdminProductId,
    setAdminBasePrice: uiState.setAdminBasePrice,
    setWithdrawAmount: uiState.setWithdrawAmount,
    setWithdrawAccount: uiState.setWithdrawAccount,
    setTemplateName: uiState.setTemplateName,
    setTrackOrderRef: commerceActions.setTrackOrderRef,
    setPublicSellerId: uiState.setPublicSellerId
  };

  const storefrontActionFields = {
    saveStorefrontSettings: storefrontActions.saveStorefrontSettings,
    uploadBannerAsset: storefrontActions.uploadBannerAsset,
    saveTemplate: storefrontActions.saveTemplate,
    applyTemplate: storefrontActions.applyTemplate,
    loadPublicStorefront: storefrontActions.loadPublicStorefront
  };

  const productActionFields = {
    addProduct: productActions.addProduct,
    updateProductMarkup: productActions.updateProductMarkup,
    saveProduct: productActions.saveProduct,
    removeProduct: productActions.removeProduct,
    uploadDesignAsset: productActions.uploadDesignAsset,
    publishProduct: productActions.publishProduct,
    adminUpdateProductPricing: productActions.adminUpdateProductPricing
  };

  const commerceActionFields = {
    trackOrder: commerceActions.trackOrder
  };

  const sellerActionFields = {
    upgradePlan: sellerActions.upgradePlan,
    createReferralCode: sellerActions.createReferralCode,
    submitKyc: sellerActions.submitKyc
  };

  const adapterActionFields = {
    checkoutProductForCurrentBuyer: adapters.checkoutProductForCurrentBuyer,
    createCouponFromInputs: adapters.createCouponFromInputs,
    requestWithdrawalFromInputs: adapters.requestWithdrawalFromInputs
  };

  return {
    ...dashboardStateFields,
    ...commerceStateFields,
    ...uiInputFields,
    totalPotentialProfit,
    ...uiSetterFields,
    ...storefrontActionFields,
    ...productActionFields,
    ...commerceActionFields,
    ...sellerActionFields,
    ...adapterActionFields
  };
}
