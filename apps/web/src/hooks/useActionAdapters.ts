import type { CouponDiscountType } from "./coupon.types";

type UseActionAdaptersArgs = {
  buyerEmail: string;
  couponCodeInput: string;
  referralCodeInput: string;
  newCouponCode: string;
  newCouponType: CouponDiscountType;
  newCouponValue: number;
  withdrawAmount: number;
  withdrawAccount: string;
  checkoutProduct: (productId: string, buyerEmail: string, couponCodeInput: string, referralCodeInput: string) => Promise<void>;
  createCoupon: (newCouponCode: string, newCouponType: CouponDiscountType, newCouponValue: number) => Promise<void>;
  requestWithdrawal: (withdrawAmount: number, withdrawAccount: string) => Promise<void>;
};

export function useActionAdapters({
  buyerEmail,
  couponCodeInput,
  referralCodeInput,
  newCouponCode,
  newCouponType,
  newCouponValue,
  withdrawAmount,
  withdrawAccount,
  checkoutProduct,
  createCoupon,
  requestWithdrawal
}: UseActionAdaptersArgs) {
  const checkoutProductForCurrentBuyer = (productId: string) =>
    checkoutProduct(productId, buyerEmail, couponCodeInput, referralCodeInput);

  const createCouponFromInputs = () => createCoupon(newCouponCode, newCouponType, newCouponValue);

  const requestWithdrawalFromInputs = () => requestWithdrawal(withdrawAmount, withdrawAccount);

  return {
    checkoutProductForCurrentBuyer,
    createCouponFromInputs,
    requestWithdrawalFromInputs
  };
}
