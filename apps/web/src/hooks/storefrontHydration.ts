import type { StorefrontSettings } from "../types";
import { DEFAULT_STOREFRONT_BANNER_HEADING, DEFAULT_STOREFRONT_MENU_TITLE } from "./storefrontDefaults";

type ApplyStorefrontFieldsArgs = {
  settings: StorefrontSettings;
  setMenuLabel: (value: string) => void;
  setBannerTitle: (value: string) => void;
  setBannerImage: (value: string | null) => void;
};

export function applyStorefrontVisualFields({
  settings,
  setMenuLabel,
  setBannerTitle,
  setBannerImage
}: ApplyStorefrontFieldsArgs) {
  setMenuLabel(settings.menu?.title || DEFAULT_STOREFRONT_MENU_TITLE);
  setBannerTitle(settings.banner?.heading || DEFAULT_STOREFRONT_BANNER_HEADING);
  setBannerImage(settings.banner?.imageUrl || null);
}
