type UseActionAdaptersArgs = {
  buyerEmail: string;
  referralCodeInput: string;
  withdrawAmount: number;
  withdrawAccount: string;
  checkoutProduct: (productId: string, buyerEmail: string, referralCodeInput: string) => Promise<void>;
  requestWithdrawal: (withdrawAmount: number, withdrawAccount: string) => Promise<void>;
};

export function useActionAdapters({
  buyerEmail,
  referralCodeInput,
  withdrawAmount,
  withdrawAccount,
  checkoutProduct,
  requestWithdrawal
}: UseActionAdaptersArgs) {
  const checkoutProductForCurrentBuyer = (productId: string) =>
    checkoutProduct(productId, buyerEmail, referralCodeInput);

  const requestWithdrawalFromInputs = () => requestWithdrawal(withdrawAmount, withdrawAccount);

  return {
    checkoutProductForCurrentBuyer,
    requestWithdrawalFromInputs
  };
}
