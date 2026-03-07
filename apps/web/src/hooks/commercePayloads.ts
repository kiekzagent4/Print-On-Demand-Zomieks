export function buildCheckoutPayload(
  productId: string,
  buyerEmail: string,
  referralCodeInput: string
) {
  return {
    productId,
    buyerEmail,
    quantity: 1,
    referralCode: referralCodeInput || undefined
  };
}
