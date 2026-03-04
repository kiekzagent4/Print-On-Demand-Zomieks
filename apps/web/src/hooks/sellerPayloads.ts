import type { BillingCycle } from "./subscription.constants";
import type { CouponDiscountType } from "./coupon.types";

export function buildUpgradePlanPayload(planCode: string, billingCycle: BillingCycle) {
  return {
    planCode,
    billingCycle
  };
}

export function buildCreateCouponPayload(newCouponCode: string, newCouponType: CouponDiscountType, newCouponValue: number) {
  return {
    code: newCouponCode,
    discountType: newCouponType,
    discountValue: newCouponValue
  };
}

export function buildSubmitKycPayload(sessionId: string) {
  return {
    providerReference: `KYC-${sessionId}`
  };
}

export function buildReviewKycPayload(sessionId: string) {
  return {
    sellerId: sessionId,
    status: "verified" as const
  };
}

export function buildWithdrawalPayload(withdrawAmount: number, withdrawAccount: string) {
  return {
    amount: withdrawAmount,
    bankAccountMasked: withdrawAccount
  };
}
