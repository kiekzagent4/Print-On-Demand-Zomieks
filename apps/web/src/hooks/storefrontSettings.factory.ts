import type { StorefrontSettings } from "../types";

type BuildStorefrontSettingsArgs = {
  menuLabel: string;
  bannerTitle: string;
  bannerImage: string | null;
};

export function buildStorefrontSettings({
  menuLabel,
  bannerTitle,
  bannerImage
}: BuildStorefrontSettingsArgs): StorefrontSettings {
  return {
    menu: { title: menuLabel, links: ["Home", "Products", "Track Order"] },
    banner: { heading: bannerTitle, imageUrl: bannerImage },
    products: { layout: "grid", showReviews: true },
    footer: { trackOrderEnabled: true, socialLinks: ["instagram", "tiktok"] }
  };
}
