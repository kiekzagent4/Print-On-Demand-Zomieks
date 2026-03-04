import { useEffect, useMemo } from "react";

type ProductLike = {
  markup: number;
};

export function useDashboardDerivedState(
  sessionId: string,
  setPublicSellerId: (value: string) => void,
  products: ProductLike[]
) {
  useEffect(() => {
    setPublicSellerId(sessionId);
  }, [sessionId, setPublicSellerId]);

  const totalPotentialProfit = useMemo(
    () => products.reduce((total, product) => total + product.markup, 0),
    [products]
  );

  return {
    totalPotentialProfit
  };
}
