import type { BillingCycle } from "./subscription.constants";

export function buildUpgradePlanPayload(planCode: string, billingCycle: BillingCycle) {
  return {
    planCode,
    billingCycle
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
