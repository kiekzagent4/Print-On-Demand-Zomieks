import type { SessionHeaders } from "./sessionHeaders.types";
import { withAdminJsonContentType, withJsonContentType } from "./requestHeaders";
import { PRO_LISTING_LIMIT, PRO_PLAN_CODE, type BillingCycle } from "./subscription.constants";
import { KYC_STATUS_PENDING, KYC_STATUS_VERIFIED } from "./kyc.constants";
import { readErrorMessage } from "../lib/apiClient";
import type { CouponDiscountType } from "./coupon.types";
import {
  SELLER_COUPON_CREATION_FAILED_ERROR,
  SELLER_KYC_SUBMIT_FAILED_ERROR,
  SELLER_KYC_VERIFY_FAILED_ERROR,
  SELLER_REFERRAL_CREATION_FAILED_ERROR,
  SELLER_UPGRADE_FAILED_ERROR,
  SELLER_WITHDRAWAL_FAILED_ERROR
} from "./actionErrors.constants";
import {
  buildCreateCouponPayload,
  buildReviewKycPayload,
  buildSubmitKycPayload,
  buildUpgradePlanPayload,
  buildWithdrawalPayload
} from "./sellerPayloads";
import { buildSellerEndpointUrl, SELLER_ENDPOINTS, type SellerEndpoint } from "./sellerEndpoints";
import type { AsyncVoid } from "./async.types";
import { runMutation } from "./mutationRunner";

type UseSellerActionsArgs = {
  apiBaseUrl: string;
  sessionHeaders: SessionHeaders;
  sessionId: string;
  onError: (message: string) => void;
  clearError: () => void;
  setPlanCode: (value: string) => void;
  setListingLimit: (value: number) => void;
  setKycStatus: (value: string) => void;
  refreshGrowth: AsyncVoid;
  refreshBalance: AsyncVoid;
};

export function useSellerActions({
  apiBaseUrl,
  sessionHeaders,
  sessionId,
  onError,
  clearError,
  setPlanCode,
  setListingLimit,
  setKycStatus,
  refreshGrowth,
  refreshBalance
}: UseSellerActionsArgs) {
  const sellerEndpointUrl = (endpoint: SellerEndpoint) => buildSellerEndpointUrl(apiBaseUrl, endpoint);

  const upgradePlan = async (billingCycle: BillingCycle) => {
    await runMutation({
      request: () =>
        fetch(sellerEndpointUrl(SELLER_ENDPOINTS.subscriptionUpgrade), {
          method: "POST",
          headers: withJsonContentType(sessionHeaders),
          body: JSON.stringify(buildUpgradePlanPayload(PRO_PLAN_CODE, billingCycle))
        }),
      errorMessage: SELLER_UPGRADE_FAILED_ERROR,
      onError,
      onSuccess: () => {
        setPlanCode(PRO_PLAN_CODE);
        setListingLimit(PRO_LISTING_LIMIT);
        clearError();
      }
    });
  };

  const createCoupon = async (newCouponCode: string, newCouponType: CouponDiscountType, newCouponValue: number) => {
    await runMutation({
      request: () =>
        fetch(sellerEndpointUrl(SELLER_ENDPOINTS.coupons), {
          method: "POST",
          headers: withJsonContentType(sessionHeaders),
          body: JSON.stringify(buildCreateCouponPayload(newCouponCode, newCouponType, newCouponValue))
        }),
      errorMessage: SELLER_COUPON_CREATION_FAILED_ERROR,
      onError,
      onSuccess: refreshGrowth
    });
  };

  const createReferralCode = async () => {
    await runMutation({
      request: () =>
        fetch(sellerEndpointUrl(SELLER_ENDPOINTS.referrals), {
          method: "POST",
          headers: withJsonContentType(sessionHeaders),
          body: JSON.stringify({})
        }),
      errorMessage: SELLER_REFERRAL_CREATION_FAILED_ERROR,
      onError,
      onSuccess: refreshGrowth
    });
  };

  const submitKyc = async () => {
    await runMutation({
      request: () =>
        fetch(sellerEndpointUrl(SELLER_ENDPOINTS.kycSubmit), {
          method: "POST",
          headers: withJsonContentType(sessionHeaders),
          body: JSON.stringify(buildSubmitKycPayload(sessionId))
        }),
      errorMessage: SELLER_KYC_SUBMIT_FAILED_ERROR,
      onError,
      onSuccess: () => setKycStatus(KYC_STATUS_PENDING)
    });
  };

  const requestWithdrawal = async (withdrawAmount: number, withdrawAccount: string) => {
    await runMutation({
      request: () =>
        fetch(sellerEndpointUrl(SELLER_ENDPOINTS.withdrawals), {
          method: "POST",
          headers: withJsonContentType(sessionHeaders),
          body: JSON.stringify(buildWithdrawalPayload(withdrawAmount, withdrawAccount))
        }),
      errorMessage: (response) => readErrorMessage(response, SELLER_WITHDRAWAL_FAILED_ERROR),
      onError,
      onSuccess: async () => {
        clearError();
        await refreshBalance();
      }
    });
  };

  return {
    upgradePlan,
    createCoupon,
    createReferralCode,
    submitKyc,
    requestWithdrawal
  };
}
