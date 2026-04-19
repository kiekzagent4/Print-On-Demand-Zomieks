import type { Context } from "hono";

export type ProductRecord = {
  id: string;
  sellerId: string;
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
  /** 400×400 webp storefront-card variant of the front mockup (~20× smaller
   *  than the full mockup). Null = fall back to mockupImageUrlFront. */
  mockupCardUrlFront: string | null;
  /** 800×960 webp PDP-hero variant of the front mockup. Null = fall back. */
  mockupHeroUrlFront: string | null;
  /** 1200×630 jpeg OG / social-share image (branded background + product
   *  name). Null = fall back to the hero or full mockup on social previews. */
  ogImageUrl: string | null;
  /** Thumbhash blur placeholder (base64url, ~20 bytes). Null for products
   *  published before this column shipped; the client falls back to the
   *  generic shimmer gradient in that case. */
  thumbhash: string | null;
  tshirtColor: string;
  sellableColors: string[];
  previewColor: string;
  availableSizes: string[];
  templateId: string | null;
  status: "draft" | "published";
  source: "original" | "marketplace";
  sourceTemplateId: string | null;
  createdAt: string;
  updatedAt: string;
};

export function requireDatabase(context: Context) {
  const database = context.env.DB as D1Database | undefined;
  if (!database) {
    return null;
  }
  return database;
}

export function mapProduct(row: Record<string, unknown>): ProductRecord {
  // products.base_price + .markup are integer cents in D1 — convert here so
  // every caller through mapProduct continues to see rand-denominated values.
  return {
    id: String(row.id),
    sellerId: String(row.seller_id),
    name: String(row.name),
    basePrice: Number(row.base_price) / 100,
    markup: Number(row.markup) / 100,
    designText: String(row.design_text),
    designImageUrl: row.design_image_url ? String(row.design_image_url) : null,
    designImageUrlBack: row.design_image_url_back ? String(row.design_image_url_back) : null,
    designJson: row.design_json ? String(row.design_json) : null,
    designJsonBack: row.design_json_back ? String(row.design_json_back) : null,
    mockupImageUrlFront: row.mockup_image_url_front ? String(row.mockup_image_url_front) : null,
    mockupImageUrlBack: row.mockup_image_url_back ? String(row.mockup_image_url_back) : null,
    mockupCardUrlFront: row.mockup_card_url_front ? String(row.mockup_card_url_front) : null,
    mockupHeroUrlFront: row.mockup_hero_url_front ? String(row.mockup_hero_url_front) : null,
    ogImageUrl: row.og_image_url ? String(row.og_image_url) : null,
    thumbhash: row.thumbhash ? String(row.thumbhash) : null,
    tshirtColor: String(row.tshirt_color || "White"),
    sellableColors: (() => { try { const raw = String(row.sellable_colors || '["#FFFFFF","#1A1A1A"]'); if (raw.length > 10240) return ["#FFFFFF", "#1A1A1A"]; const parsed = JSON.parse(raw); return Array.isArray(parsed) ? parsed : ["#FFFFFF", "#1A1A1A"]; } catch { return ["#FFFFFF", "#1A1A1A"]; } })(),
    previewColor: String(row.preview_color || "#1A1A1A"),
    availableSizes: (() => { try { const raw = String(row.available_sizes || '["S","M","L","XL","2XL","3XL"]'); if (raw.length > 10240) return ["S", "M", "L", "XL", "2XL", "3XL"]; const parsed = JSON.parse(raw); return Array.isArray(parsed) ? parsed : ["S", "M", "L", "XL", "2XL", "3XL"]; } catch { return ["S", "M", "L", "XL", "2XL", "3XL"]; } })(),
    templateId: row.template_id ? String(row.template_id) : null,
    description: String(row.description || ""),
    status: (String(row.status) as "draft" | "published") || "draft",
    source: String(row.source || "original") as "original" | "marketplace",
    sourceTemplateId: row.source_template_id ? String(row.source_template_id) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}
