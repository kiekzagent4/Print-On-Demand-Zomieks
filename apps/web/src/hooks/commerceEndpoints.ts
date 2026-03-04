import { joinApiUrl, joinApiUrlWithEncodedId } from "./urlBuilders";

export const COMMERCE_ENDPOINTS = {
  checkout: "/checkout",
  paymentWebhook: "/payments/ozow/webhook",
  trackOrderBase: "/orders/track",
} as const;

export type CommerceEndpoint = (typeof COMMERCE_ENDPOINTS)[keyof typeof COMMERCE_ENDPOINTS];

export function buildCheckoutUrl(apiBaseUrl: string) {
  return joinApiUrl(apiBaseUrl, COMMERCE_ENDPOINTS.checkout);
}

export function buildPaymentWebhookUrl(apiBaseUrl: string) {
  return joinApiUrl(apiBaseUrl, COMMERCE_ENDPOINTS.paymentWebhook);
}

export function buildTrackOrderUrl(apiBaseUrl: string, reference: string) {
  return joinApiUrlWithEncodedId(apiBaseUrl, COMMERCE_ENDPOINTS.trackOrderBase, reference);
}
