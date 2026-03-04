import { useState } from "react";
import type { SessionHeaders } from "./sessionHeaders.types";
import { withJsonContentType } from "./requestHeaders";
import {
  CHECKOUT_AWAITING_PAYMENT_STATUS,
  TRACK_ORDER_LOOKUP_STATUS,
  TRACK_ORDER_NOT_FOUND_MESSAGE,
  TRACK_ORDER_NOT_FOUND_STATUS,
} from "./commerce.constants";
import { formatTrackOrderResult, getTrackOrderDisplayStatus, type TrackOrderPayload } from "./trackOrder.formatters";
import type { CheckoutResponse } from "./actionApi.types";
import { buildCheckoutPayload } from "./commercePayloads";
import { buildCheckoutUrl, buildTrackOrderUrl } from "./commerceEndpoints";
import { readJsonIfOk } from "../lib/apiClient";
import { ensureResponseOk } from "./responseGuards";
import {
  COMMERCE_CHECKOUT_FAILED_ERROR,
} from "./actionErrors.constants";

type UseCommerceActionsArgs = {
  apiBaseUrl: string;
  sessionHeaders: SessionHeaders;
  onError: (message: string) => void;
};

export function useCommerceActions({
  apiBaseUrl,
  sessionHeaders,
  onError,
}: UseCommerceActionsArgs) {
  const getTrackOrderReference = (reference: string) => {
    const trimmedReference = reference.trim();
    return trimmedReference || null;
  };

  const setTrackOrderNotFoundState = () => {
    setTrackOrderResult(TRACK_ORDER_NOT_FOUND_MESSAGE);
    setTrackOrderStatus(TRACK_ORDER_NOT_FOUND_STATUS);
  };

  const applyCheckoutTrackingState = (orderRef: string, providerReference: string) => {
    setCheckoutOrderRef(orderRef);
    setCheckoutProviderRef(providerReference);
    setTrackOrderRef(orderRef);
    setTrackOrderStatus(CHECKOUT_AWAITING_PAYMENT_STATUS);
  };

  const [trackOrderRef, setTrackOrderRef] = useState("");
  const [trackOrderResult, setTrackOrderResult] = useState<string>("");
  const [trackOrderStatus, setTrackOrderStatus] = useState<string>("");
  const [checkoutOrderRef, setCheckoutOrderRef] = useState("");
  const [checkoutProviderRef, setCheckoutProviderRef] = useState("");

  const trackOrder = async () => {
    const trackReference = getTrackOrderReference(trackOrderRef);
    if (!trackReference) return;

    setTrackOrderStatus(TRACK_ORDER_LOOKUP_STATUS);
    const response = await fetch(buildTrackOrderUrl(apiBaseUrl, trackReference));
    const payload = await readJsonIfOk<TrackOrderPayload>(response);
    if (!payload) {
      setTrackOrderNotFoundState();
      return;
    }

    setTrackOrderStatus(getTrackOrderDisplayStatus(payload));
    setTrackOrderResult(formatTrackOrderResult(payload));
  };

  const checkoutProduct = async (productId: string, buyerEmail: string, couponCodeInput: string, referralCodeInput: string) => {
    const response = await fetch(buildCheckoutUrl(apiBaseUrl), {
      method: "POST",
      headers: withJsonContentType(sessionHeaders),
      body: JSON.stringify(buildCheckoutPayload(productId, buyerEmail, couponCodeInput, referralCodeInput))
    });

    if (!ensureResponseOk(response, onError, COMMERCE_CHECKOUT_FAILED_ERROR)) {
      return;
    }

    const payload = await readJsonIfOk<CheckoutResponse>(response);
    if (!payload) {
      onError(COMMERCE_CHECKOUT_FAILED_ERROR);
      return;
    }

    applyCheckoutTrackingState(payload.orderRef, payload.providerReference);
  };

  return {
    trackOrderRef,
    setTrackOrderRef,
    trackOrderResult,
    trackOrderStatus,
    checkoutOrderRef,
    checkoutProviderRef,
    trackOrder,
    checkoutProduct,
  };
}
