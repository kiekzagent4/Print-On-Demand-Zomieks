export type Product = {
  id: string;
  name: string;
  description: string;
  basePrice: number;
  markup: number;
  designText: string;
  designImageUrl: string | null;
  designImageUrlBack: string | null;
  designJson: string | null;
  designJsonBack: string | null;
  mockupImageUrlFront: string | null;
  mockupImageUrlBack: string | null;
  /** 400×400 webp storefront-card variant of the front mockup. Null = fall
   *  back to mockupImageUrlFront on the storefront grid. */
  mockupCardUrlFront?: string | null;
  /** 800×960 webp PDP-hero variant of the front mockup. Null = fall back. */
  mockupHeroUrlFront?: string | null;
  /** 1200×630 branded OG / social-share card. Preferred for og:image when set. */
  ogImageUrl?: string | null;
  /** Base64url-encoded Thumbhash (~20 bytes) for instant-load blur placeholders.
   *  Null for products published before the column landed. */
  thumbhash?: string | null;
  tshirtColor: string;
  sellableColors: string[];
  previewColor: string;
  availableSizes: string[];
  templateId: string | null;
  status: "draft" | "published";
  source?: "original" | "marketplace";
  sourceTemplateId?: string | null;
  tags?: string[];
  collectionIds?: string[];
  partnerId?: string | null;
  partnerTemplateId?: string | null;
};

export type ProductInsight = {
  id: string;
  order_count: number;
  gross_sales: number;
  seller_earnings: number;
  review_count: number;
  avg_rating: number | null;
};

export type StorefrontSettings = {
  menu: { title: string; links: string[] };
  banner: { heading: string; imageUrl: string | null };
  products: { layout: string; showReviews: boolean };
  footer: { trackOrderEnabled: boolean; socialLinks: string[]; layoutBgColor?: string; layoutTextColor?: string; bgColor?: string; textColor?: string };
};

export type StorefrontTemplate = {
  id: string;
  name: string;
  settings: StorefrontSettings;
};

export type PublicStorefront = {
  sellerId: string;
  settings: StorefrontSettings;
  products: Array<{
    id: string;
    name: string;
    basePrice: number;
    markup: number;
    salePrice: number;
    designImageUrl: string | null;
    designImageUrlBack: string | null;
    mockupImageUrlFront: string | null;
    mockupImageUrlBack: string | null;
    /** 400×400 webp storefront card (preferred over mockupImageUrlFront on the tile). */
    mockupCardUrlFront?: string | null;
    /** 800×960 webp PDP hero (preferred over mockupImageUrlFront on the PDP). */
    mockupHeroUrlFront?: string | null;
    /** 1200×630 branded OG / social-share card. */
    ogImageUrl?: string | null;
    /** Optional Thumbhash for instant-load blur placeholder on storefront tiles. */
    thumbhash?: string | null;
    tshirtColor: string;
    sellableColors: string[];
    previewColor: string;
  }>;
};
