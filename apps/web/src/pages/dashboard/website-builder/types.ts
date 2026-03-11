/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */
export type ThemeData = {
  storeName: string;
  storeSlug: string | null;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  fontFamily: string;
  templateId: string;
  gradientEnabled: boolean;
  backgroundPattern: string;
  heroSubtitle: string;
  heroCtaText: string;
  productsTitle: string;
  faviconUrl: string | null;
  seoDescription: string;
  ogImageUrl: string | null;
  menuStyle: string;
  footerStyle: string;
  footerTagline: string;
  cardStyle: string;
  cardShadow: string;
  bannerOverlay: number;
  heroCtaText2?: string;
  heroCtaLink2?: string;
};

export type SectionSettings = {
  menu: { title: string; links: string[] };
  banner: { heading: string; imageUrl: string | null; heroType?: string; videoUrl?: string; slideshowImages?: string[] };
  products: { layout: string; showReviews: boolean };
  footer: { trackOrderEnabled: boolean; socialLinks: string[]; layoutBgColor?: string; layoutTextColor?: string; bgColor?: string; textColor?: string; newsletterEnabled?: boolean; socialMediaLinks?: { instagram?: string; tiktok?: string; twitter?: string; facebook?: string }; footerColumns?: { title: string; links: { label: string; url: string }[] }[] };
  announcement?: { enabled: boolean; text: string; link: string };
};

export type PaidThemeConfig = {
  countdownEnabled?: boolean;
  countdownEndDate?: string;
  countdownLabel?: string;
  animationStyle?: string;
  socialProofEnabled?: boolean;
  socialProofInterval?: number;
  marqueeText?: string;
  marqueeSpeed?: number;
  particleType?: string;
  particleDensity?: number;
  featuredProductId?: string;
  conversionBarEnabled?: boolean;
  conversionBarText?: string;
};

export type ActivePanel = "template" | "colors" | "hero" | "products" | "footer" | "seo" | "effects" | null;
export type ViewportSize = "desktop" | "tablet" | "mobile";

export type HistoryEntry = { theme: ThemeData; sections: SectionSettings };
