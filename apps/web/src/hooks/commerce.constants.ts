export const TRACK_ORDER_LOOKUP_STATUS = "Looking up order...";
export const TRACK_ORDER_NOT_FOUND_STATUS = "Not found";
export const TRACK_ORDER_NOT_FOUND_MESSAGE = "Unable to find order right now.";

export const CHECKOUT_AWAITING_PAYMENT_STATUS = "awaiting_payment";
export const PAYMENT_PAID_STATUS = "paid";
export const PAYMENT_FAILED_STATUS = "failed";
export const PAYMENT_FAILED_ORDER_STATUS = "payment_failed";
export const FULFILLMENT_PROCESSING_STATUS = "processing";

export const FULFILLMENT_EVENT_PROCESSING = "processing";
export const FULFILLMENT_EVENT_PRINTED = "printed";
export const FULFILLMENT_EVENT_SHIPPED = "shipped";
export const FULFILLMENT_EVENT_DELIVERED = "delivered";
export const FULFILLMENT_EVENT_EXCEPTION = "exception";

export type PaymentStatus = typeof PAYMENT_PAID_STATUS | typeof PAYMENT_FAILED_STATUS;

export type FulfillmentEventType =
  | typeof FULFILLMENT_EVENT_PROCESSING
  | typeof FULFILLMENT_EVENT_PRINTED
  | typeof FULFILLMENT_EVENT_SHIPPED
  | typeof FULFILLMENT_EVENT_DELIVERED
  | typeof FULFILLMENT_EVENT_EXCEPTION;
