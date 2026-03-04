import { useCallback, useState } from "react";
import type { PublicStorefront, StorefrontSettings } from "../types";
import { applyStorefrontVisualFields } from "./storefrontHydration";
import type { CouponDiscountType } from "./coupon.types";
import {
  DEFAULT_ADMIN_BASE_PRICE,
  DEFAULT_ADMIN_PRODUCT_ID,
  DEFAULT_BANNER_TITLE,
  DEFAULT_BUYER_EMAIL,
  DEFAULT_COUPON_CODE_INPUT,
  DEFAULT_MENU_LABEL,
  DEFAULT_NEW_COUPON_CODE,
  DEFAULT_NEW_COUPON_TYPE,
  DEFAULT_NEW_COUPON_VALUE,
  DEFAULT_PUBLIC_SELLER_ID,
  DEFAULT_REFERRAL_CODE_INPUT,
  DEFAULT_TEMPLATE_NAME,
  DEFAULT_WITHDRAW_ACCOUNT,
  DEFAULT_WITHDRAW_AMOUNT
} from "./dashboardUi.defaults";

export function useDashboardUiState() {
  const [menuLabel, setMenuLabel] = useState(DEFAULT_MENU_LABEL);
  const [bannerTitle, setBannerTitle] = useState(DEFAULT_BANNER_TITLE);
  const [bannerImage, setBannerImage] = useState<string | null>(null);
  const [buyerEmail, setBuyerEmail] = useState(DEFAULT_BUYER_EMAIL);
  const [couponCodeInput, setCouponCodeInput] = useState(DEFAULT_COUPON_CODE_INPUT);
  const [referralCodeInput, setReferralCodeInput] = useState(DEFAULT_REFERRAL_CODE_INPUT);
  const [withdrawAmount, setWithdrawAmount] = useState(DEFAULT_WITHDRAW_AMOUNT);
  const [withdrawAccount, setWithdrawAccount] = useState(DEFAULT_WITHDRAW_ACCOUNT);
  const [newCouponCode, setNewCouponCode] = useState(DEFAULT_NEW_COUPON_CODE);
  const [newCouponType, setNewCouponType] = useState<CouponDiscountType>(DEFAULT_NEW_COUPON_TYPE);
  const [newCouponValue, setNewCouponValue] = useState(DEFAULT_NEW_COUPON_VALUE);
  const [adminProductId, setAdminProductId] = useState(DEFAULT_ADMIN_PRODUCT_ID);
  const [adminBasePrice, setAdminBasePrice] = useState(DEFAULT_ADMIN_BASE_PRICE);
  const [templateName, setTemplateName] = useState(DEFAULT_TEMPLATE_NAME);
  const [publicSellerId, setPublicSellerId] = useState(DEFAULT_PUBLIC_SELLER_ID);
  const [publicStorefront, setPublicStorefront] = useState<PublicStorefront | null>(null);

  const handleStorefrontLoaded = useCallback((settings: StorefrontSettings) => {
    applyStorefrontVisualFields({
      settings,
      setMenuLabel,
      setBannerTitle,
      setBannerImage
    });
  }, []);

  return {
    menuLabel,
    setMenuLabel,
    bannerTitle,
    setBannerTitle,
    bannerImage,
    setBannerImage,
    buyerEmail,
    setBuyerEmail,
    couponCodeInput,
    setCouponCodeInput,
    referralCodeInput,
    setReferralCodeInput,
    withdrawAmount,
    setWithdrawAmount,
    withdrawAccount,
    setWithdrawAccount,
    newCouponCode,
    setNewCouponCode,
    newCouponType,
    setNewCouponType,
    newCouponValue,
    setNewCouponValue,
    adminProductId,
    setAdminProductId,
    adminBasePrice,
    setAdminBasePrice,
    templateName,
    setTemplateName,
    publicSellerId,
    setPublicSellerId,
    publicStorefront,
    setPublicStorefront,
    handleStorefrontLoaded
  };
}
