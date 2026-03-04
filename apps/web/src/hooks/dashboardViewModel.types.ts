import type { Product, ProductInsight, PublicStorefront, StorefrontTemplate } from "../types";
import type { FulfillmentEventType, PaymentStatus } from "./commerce.constants";
import type { CouponDiscountType } from "./coupon.types";
import type { BillingCycle } from "./subscription.constants";

export type SessionUser = {
  id: string;
  role: "buyer" | "seller" | "admin";
  email?: string;
};

export type AnalyticsSummary = {
  totalOrders: number;
  grossSales: number;
  sellerEarnings: number;
  totalProducts: number;
  avgOrdersPerProduct: number;
};

export type CouponSummary = {
  id: string;
  code: string;
  uses_count: number;
  active: number;
};

export type ReferralSummary = {
  id: string;
  code: string;
  conversions_count: number;
  active: number;
};

type SetValue<T> = (value: T) => void;

export type DashboardViewModel = {
  session: SessionUser;
  products: Product[];
  loadingProducts: boolean;
  errorMessage: string;
  kycStatus: string;
  availableBalance: number;
  pendingBalance: number;
  planCode: string;
  listingLimit: number;
  analytics: AnalyticsSummary;
  coupons: CouponSummary[];
  referrals: ReferralSummary[];
  productInsights: Record<string, ProductInsight>;
  defaultTemplates: StorefrontTemplate[];
  storefrontTemplates: StorefrontTemplate[];
  trackOrderRef: string;
  trackOrderResult: string;
  trackOrderStatus: string;
  checkoutOrderRef: string;
  checkoutProviderRef: string;
  menuLabel: string;
  bannerTitle: string;
  bannerImage: string | null;
  buyerEmail: string;
  couponCodeInput: string;
  referralCodeInput: string;
  withdrawAmount: number;
  withdrawAccount: string;
  newCouponCode: string;
  newCouponType: CouponDiscountType;
  newCouponValue: number;
  adminProductId: string;
  adminBasePrice: number;
  templateName: string;
  publicSellerId: string;
  publicStorefront: PublicStorefront | null;
  totalPotentialProfit: number;
  setMenuLabel: SetValue<string>;
  setBannerTitle: SetValue<string>;
  setBuyerEmail: SetValue<string>;
  setCouponCodeInput: SetValue<string>;
  setReferralCodeInput: SetValue<string>;
  setNewCouponCode: SetValue<string>;
  setNewCouponType: SetValue<CouponDiscountType>;
  setNewCouponValue: SetValue<number>;
  setAdminProductId: SetValue<string>;
  setAdminBasePrice: SetValue<number>;
  setWithdrawAmount: SetValue<number>;
  setWithdrawAccount: SetValue<string>;
  setTemplateName: SetValue<string>;
  setTrackOrderRef: SetValue<string>;
  setPublicSellerId: SetValue<string>;
  saveStorefrontSettings: () => Promise<void>;
  uploadBannerAsset: (file: File) => Promise<void>;
  saveTemplate: () => Promise<void>;
  applyTemplate: (templateId: string) => Promise<void>;
  loadPublicStorefront: () => Promise<void>;
  addProduct: () => Promise<string | null>;
  updateProductMarkup: (id: string, markup: number) => void;
  saveProduct: (product: Product) => Promise<void>;
  removeProduct: (id: string) => Promise<void>;
  uploadDesignAsset: (blob: Blob) => Promise<string | null>;
  publishProduct: (product: Product, publish: boolean) => Promise<void>;
  adminUpdateProductPricing: () => Promise<void>;
  checkoutProductForCurrentBuyer: (productId: string) => Promise<void>;
  trackOrder: () => Promise<void>;
  upgradePlan: (billingCycle: BillingCycle) => Promise<void>;
  createCouponFromInputs: () => Promise<void>;
  createReferralCode: () => Promise<void>;
  submitKyc: () => Promise<void>;
  requestWithdrawalFromInputs: () => Promise<void>;
};
