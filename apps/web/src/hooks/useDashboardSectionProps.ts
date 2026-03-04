import type { DashboardViewModel } from "./dashboardViewModel.types";
import { StorefrontEditorSection } from "../components/StorefrontEditorSection";
import { StorefrontTemplatesSection } from "../components/StorefrontTemplatesSection";
import { ProductsSection } from "../components/ProductsSection";
import { CheckoutSection } from "../components/CheckoutSection";
import { SubscriptionAnalyticsSection } from "../components/SubscriptionAnalyticsSection";
import { GrowthSection } from "../components/GrowthSection";
import { AdminPricingSection } from "../components/AdminPricingSection";
import { KycWithdrawalsSection } from "../components/KycWithdrawalsSection";
import { TrackOrderFooterSection } from "../components/TrackOrderFooterSection";
import { PublicStorefrontSection } from "../components/PublicStorefrontSection";

type StorefrontEditorProps = Parameters<typeof StorefrontEditorSection>[0];
type StorefrontTemplatesProps = Parameters<typeof StorefrontTemplatesSection>[0];
type ProductsProps = Parameters<typeof ProductsSection>[0];
type CheckoutProps = Parameters<typeof CheckoutSection>[0];
type SubscriptionProps = Parameters<typeof SubscriptionAnalyticsSection>[0];
type GrowthProps = Parameters<typeof GrowthSection>[0];
type AdminProps = Parameters<typeof AdminPricingSection>[0];
type KycProps = Parameters<typeof KycWithdrawalsSection>[0];
type TrackOrderProps = Parameters<typeof TrackOrderFooterSection>[0];
type PublicStorefrontProps = Parameters<typeof PublicStorefrontSection>[0];

export type DashboardSectionProps = {
  storefrontEditor: StorefrontEditorProps;
  storefrontTemplates: StorefrontTemplatesProps;
  products: ProductsProps;
  checkout: CheckoutProps;
  subscriptionAnalytics: SubscriptionProps;
  growth: GrowthProps;
  adminPricing: AdminProps;
  kycWithdrawals: KycProps;
  trackOrderFooter: TrackOrderProps;
  publicStorefront: PublicStorefrontProps;
};

function mapStorefrontEditorProps(vm: DashboardViewModel): StorefrontEditorProps {
  return {
    menuLabel: vm.menuLabel,
    bannerTitle: vm.bannerTitle,
    bannerImage: vm.bannerImage,
    onMenuLabelChange: vm.setMenuLabel,
    onBannerTitleChange: vm.setBannerTitle,
    onSaveStorefront: vm.saveStorefrontSettings,
    onUploadBanner: vm.uploadBannerAsset
  };
}

function mapStorefrontTemplatesProps(vm: DashboardViewModel): StorefrontTemplatesProps {
  return {
    templateName: vm.templateName,
    defaultTemplates: vm.defaultTemplates,
    storefrontTemplates: vm.storefrontTemplates,
    onTemplateNameChange: vm.setTemplateName,
    onSaveTemplate: vm.saveTemplate,
    onApplyTemplate: vm.applyTemplate
  };
}

function mapProductsProps(vm: DashboardViewModel): ProductsProps {
  return {
    sessionId: vm.session.id,
    sessionRole: vm.session.role,
    planCode: vm.planCode,
    listingLimit: vm.listingLimit,
    products: vm.products,
    productInsights: vm.productInsights,
    loadingProducts: vm.loadingProducts,
    errorMessage: vm.errorMessage,
    totalPotentialProfit: vm.totalPotentialProfit,
    onAddProduct: vm.addProduct,
    onUpdateProductMarkup: vm.updateProductMarkup,
    onCheckoutProduct: vm.checkoutProductForCurrentBuyer,
    onSaveProduct: vm.saveProduct,
    onRemoveProduct: vm.removeProduct
  };
}

function mapCheckoutProps(vm: DashboardViewModel): CheckoutProps {
  return {
    buyerEmail: vm.buyerEmail,
    couponCodeInput: vm.couponCodeInput,
    referralCodeInput: vm.referralCodeInput,
    checkoutOrderRef: vm.checkoutOrderRef,
    checkoutProviderRef: vm.checkoutProviderRef,
    onBuyerEmailChange: vm.setBuyerEmail,
    onCouponCodeChange: vm.setCouponCodeInput,
    onReferralCodeChange: vm.setReferralCodeInput
  };
}

function mapSubscriptionProps(vm: DashboardViewModel): SubscriptionProps {
  return {
    analytics: vm.analytics,
    onUpgradePlan: vm.upgradePlan
  };
}

function mapGrowthProps(vm: DashboardViewModel): GrowthProps {
  return {
    newCouponCode: vm.newCouponCode,
    newCouponType: vm.newCouponType,
    newCouponValue: vm.newCouponValue,
    coupons: vm.coupons,
    referrals: vm.referrals,
    onNewCouponCodeChange: vm.setNewCouponCode,
    onNewCouponTypeChange: vm.setNewCouponType,
    onNewCouponValueChange: vm.setNewCouponValue,
    onCreateCoupon: vm.createCouponFromInputs,
    onCreateReferralCode: vm.createReferralCode
  };
}

function mapAdminProps(vm: DashboardViewModel): AdminProps {
  return {
    adminProductId: vm.adminProductId,
    adminBasePrice: vm.adminBasePrice,
    onAdminProductIdChange: vm.setAdminProductId,
    onAdminBasePriceChange: vm.setAdminBasePrice,
    onAdminUpdateProductPricing: vm.adminUpdateProductPricing
  };
}

function mapKycProps(vm: DashboardViewModel): KycProps {
  return {
    kycStatus: vm.kycStatus,
    availableBalance: vm.availableBalance,
    pendingBalance: vm.pendingBalance,
    withdrawAmount: vm.withdrawAmount,
    withdrawAccount: vm.withdrawAccount,
    onWithdrawAmountChange: vm.setWithdrawAmount,
    onWithdrawAccountChange: vm.setWithdrawAccount,
    onSubmitKyc: vm.submitKyc,
    onRequestWithdrawal: vm.requestWithdrawalFromInputs
  };
}

function mapTrackOrderProps(vm: DashboardViewModel): TrackOrderProps {
  return {
    trackOrderRef: vm.trackOrderRef,
    trackOrderStatus: vm.trackOrderStatus,
    trackOrderResult: vm.trackOrderResult,
    onTrackOrderRefChange: vm.setTrackOrderRef,
    onTrackOrder: vm.trackOrder
  };
}

function mapPublicStorefrontProps(vm: DashboardViewModel): PublicStorefrontProps {
  return {
    publicSellerId: vm.publicSellerId,
    publicStorefront: vm.publicStorefront,
    onPublicSellerIdChange: vm.setPublicSellerId,
    onLoadPublicStorefront: vm.loadPublicStorefront
  };
}

export function mapDashboardSectionProps(vm: DashboardViewModel): DashboardSectionProps {
  return {
    storefrontEditor: mapStorefrontEditorProps(vm),
    storefrontTemplates: mapStorefrontTemplatesProps(vm),
    products: mapProductsProps(vm),
    checkout: mapCheckoutProps(vm),
    subscriptionAnalytics: mapSubscriptionProps(vm),
    growth: mapGrowthProps(vm),
    adminPricing: mapAdminProps(vm),
    kycWithdrawals: mapKycProps(vm),
    trackOrderFooter: mapTrackOrderProps(vm),
    publicStorefront: mapPublicStorefrontProps(vm)
  };
}
