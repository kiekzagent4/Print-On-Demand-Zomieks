/**
 * Unit tests for db.ts — mapProduct and requireDatabase
 */
import { describe, it, expect } from "vitest";
import { mapProduct } from "../db";

describe("mapProduct", () => {
  it("should map a database row to a ProductRecord", () => {
    // products.base_price + .markup are stored as integer cents in D1;
    // mapProduct converts them to rand-denominated floats for the frontend.
    const row = {
      id: "prod-123",
      seller_id: "seller-456",
      name: "Test Shirt",
      base_price: 15000, // 150.00 ZAR in cents
      markup: 5000,       // 50.00 ZAR in cents
      design_text: "Custom Text",
      design_image_url: "https://example.com/image.png",
      design_json: '{"objects":[]}',
      tshirt_color: "Black",
      status: "published",
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-02T00:00:00Z",
    };

    const result = mapProduct(row);

    expect(result).toEqual({
      id: "prod-123",
      sellerId: "seller-456",
      name: "Test Shirt",
      description: "",
      basePrice: 150,
      markup: 50,
      designText: "Custom Text",
      designImageUrl: "https://example.com/image.png",
      designImageUrlBack: null,
      designJson: '{"objects":[]}',
      designJsonBack: null,
      mockupImageUrlFront: null,
      mockupImageUrlBack: null,
      // Plan-added buyer-surface URL variants — all null for a row that
      // predates the preset-variant rollout. 0064 → mockup_card/hero,
      // 0065 → og_image, 0063 → thumbhash.
      mockupCardUrlFront: null,
      mockupHeroUrlFront: null,
      ogImageUrl: null,
      thumbhash: null,
      tshirtColor: "Black",
      sellableColors: ["#FFFFFF", "#1A1A1A"],
      previewColor: "#1A1A1A",
      availableSizes: ["S", "M", "L", "XL", "2XL", "3XL"],
      templateId: null,
      status: "published",
      source: "original",
      sourceTemplateId: null,
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-02T00:00:00Z",
    });
  });

  it("should handle null design_image_url and design_json", () => {
    const row = {
      id: "prod-1",
      seller_id: "s-1",
      name: "Basic Shirt",
      base_price: 100,
      markup: 30,
      design_text: "Hello",
      design_image_url: null,
      design_json: null,
      tshirt_color: "White",
      status: "draft",
      created_at: "2026-01-01",
      updated_at: "2026-01-01",
    };

    const result = mapProduct(row);
    expect(result.designImageUrl).toBeNull();
    expect(result.designJson).toBeNull();
  });

  it("should default tshirtColor to 'White' when missing", () => {
    const row = {
      id: "prod-1",
      seller_id: "s-1",
      name: "Shirt",
      base_price: 100,
      markup: 30,
      design_text: "Test",
      design_image_url: null,
      design_json: null,
      tshirt_color: "",
      status: "draft",
      created_at: "2026-01-01",
      updated_at: "2026-01-01",
    };

    const result = mapProduct(row);
    expect(result.tshirtColor).toBe("White");
  });

  it("should convert numeric values correctly", () => {
    // Storage is integer cents; display is rand.
    const row = {
      id: "prod-1",
      seller_id: "s-1",
      name: "Shirt",
      base_price: "19999", // 199.99 ZAR in cents, as string (D1 REAL cast may return string)
      markup: "4999",       // 49.99 ZAR in cents
      design_text: "Test",
      design_image_url: null,
      design_json: null,
      tshirt_color: "Red",
      status: "published",
      created_at: "2026-01-01",
      updated_at: "2026-01-01",
    };

    const result = mapProduct(row as any);
    expect(result.basePrice).toBe(199.99);
    expect(result.markup).toBe(49.99);
  });

  it("should handle undefined design_image_url", () => {
    const row = {
      id: "prod-1",
      seller_id: "s-1",
      name: "Shirt",
      base_price: 100,
      markup: 30,
      design_text: "Test",
      design_image_url: undefined,
      design_json: undefined,
      tshirt_color: "Navy",
      status: "draft",
      created_at: "2026-01-01",
      updated_at: "2026-01-01",
    };

    const result = mapProduct(row as any);
    expect(result.designImageUrl).toBeNull();
    expect(result.designJson).toBeNull();
  });
});
