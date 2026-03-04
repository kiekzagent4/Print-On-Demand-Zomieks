export function buildCheckoutPayload(
  productId: string,
  buyerEmail: string,
  couponCodeInput: string,
  referralCodeInput: string
) {
  return {
    productId,
    buyerEmail,
    quantity: 1,
    couponCode: couponCodeInput || undefined,
    referralCode: referralCodeInput || undefined
  };
}
