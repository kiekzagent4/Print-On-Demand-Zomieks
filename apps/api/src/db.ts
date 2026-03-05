import type { Context } from "hono";

export type ProductRecord = {
  id: string;
  sellerId: string;
  name: string;
  basePrice: number;
  markup: number;
  designText: string;
  designImageUrl: string | null;
  designJson: string | null;
  tshirtColor: string;
  status: "draft" | "published";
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
  return {
    id: String(row.id),
    sellerId: String(row.seller_id),
    name: String(row.name),
    basePrice: Number(row.base_price),
    markup: Number(row.markup),
    designText: String(row.design_text),
    designImageUrl: row.design_image_url ? String(row.design_image_url) : null,
    designJson: row.design_json ? String(row.design_json) : null,
    tshirtColor: String(row.tshirt_color || "White"),
    status: (String(row.status) as "draft" | "published") || "draft",
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}
