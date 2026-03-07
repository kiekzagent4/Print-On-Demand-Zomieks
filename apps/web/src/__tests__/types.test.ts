/**
 * Unit tests for types.ts — Product, StorefrontSettings, etc.
 *
 * These tests validate runtime type-checking patterns and
 * ensure the shapes we rely on throughout the app are correct.
 */
import { describe, it, expect } from "vitest";
import type {
  Product,
  ProductInsight,
  StorefrontSettings,
  StorefrontTemplate,
  PublicStorefront,
} from "../types";

describe("Product type", () => {
  it("should create a valid Product object", () => {
    const product: Product = {
      id: "prod-1",
      name: "Test Shirt",
      basePrice: 150,
      markup: 50,
      designText: "My Design",
      designImageUrl: null,
      designJson: null,
      tshirtColor: "Black",
      sellableColors: ["Black", "White", "Navy"],
      previewColor: "Black",
      status: "draft",
    };

    expect(product.id).toBe("prod-1");
    expect(product.name).toBe("Test Shirt");
    expect(product.basePrice + product.markup).toBe(200);
    expect(product.status).toBe("draft");
    expect(product.sellableColors).toHaveLength(3);
  });

  it("should support published status", () => {
    const product: Product = {
      id: "prod-2",
      name: "Published Shirt",
      basePrice: 180,
      markup: 70,
      designText: "",
      designImageUrl: "https://example.com/img.png",
      designJson: '{"objects":[]}',
      tshirtColor: "White",
      sellableColors: ["White"],
      previewColor: "White",
      status: "published",
    };

    expect(product.status).toBe("published");
    expect(product.designImageUrl).not.toBeNull();
    expect(product.designJson).not.toBeNull();
  });
});

describe("ProductInsight type", () => {
  it("should create a valid ProductInsight", () => {
    const insight: ProductInsight = {
      id: "prod-1",
      order_count: 10,
      gross_sales: 2000,
      seller_earnings: 1700,
      review_count: 3,
      avg_rating: 4.5,
    };

    expect(insight.order_count).toBe(10);
    expect(insight.seller_earnings).toBeLessThan(insight.gross_sales);
    expect(insight.avg_rating).toBe(4.5);
  });

  it("should allow null avg_rating", () => {
    const insight: ProductInsight = {
      id: "prod-1",
      order_count: 0,
      gross_sales: 0,
      seller_earnings: 0,
      review_count: 0,
      avg_rating: null,
    };

    expect(insight.avg_rating).toBeNull();
  });
});

describe("StorefrontSettings type", () => {
  it("should create valid storefront settings", () => {
    const settings: StorefrontSettings = {
      menu: { title: "My Store", links: ["About", "Contact"] },
      banner: { heading: "Welcome!", imageUrl: null },
      products: { layout: "grid", showReviews: true },
      footer: {
        trackOrderEnabled: true,
        socialLinks: ["https://instagram.com/store"],
      },
    };

    expect(settings.menu.title).toBe("My Store");
    expect(settings.banner.imageUrl).toBeNull();
    expect(settings.products.layout).toBe("grid");
    expect(settings.footer.trackOrderEnabled).toBe(true);
    expect(settings.footer.socialLinks).toHaveLength(1);
  });

  it("should support optional color fields in footer", () => {
    const settings: StorefrontSettings = {
      menu: { title: "Store", links: [] },
      banner: { heading: "Hello", imageUrl: null },
      products: { layout: "list", showReviews: false },
      footer: {
        trackOrderEnabled: false,
        socialLinks: [],
        layoutBgColor: "#000",
        layoutTextColor: "#FFF",
        bgColor: "#111",
        textColor: "#EEE",
      },
    };

    expect(settings.footer.layoutBgColor).toBe("#000");
    expect(settings.footer.textColor).toBe("#EEE");
  });
});

describe("StorefrontTemplate type", () => {
  it("should create a valid template", () => {
    const template: StorefrontTemplate = {
      id: "tpl-1",
      name: "Classic",
      settings: {
        menu: { title: "Store", links: [] },
        banner: { heading: "Welcome", imageUrl: null },
        products: { layout: "grid", showReviews: true },
        footer: { trackOrderEnabled: true, socialLinks: [] },
      },
    };

    expect(template.id).toBe("tpl-1");
    expect(template.name).toBe("Classic");
    expect(template.settings.products.layout).toBe("grid");
  });
});

describe("PublicStorefront type", () => {
  it("should create a valid public storefront", () => {
    const storefront: PublicStorefront = {
      sellerId: "seller-1",
      settings: {
        menu: { title: "Store", links: [] },
        banner: { heading: "Hi!", imageUrl: null },
        products: { layout: "grid", showReviews: false },
        footer: { trackOrderEnabled: true, socialLinks: [] },
      },
      products: [
        {
          id: "prod-1",
          name: "T-Shirt",
          basePrice: 150,
          markup: 50,
          salePrice: 200,
          designImageUrl: null,
          tshirtColor: "Black",
          sellableColors: ["Black"],
          previewColor: "Black",
        },
      ],
    };

    expect(storefront.sellerId).toBe("seller-1");
    expect(storefront.products).toHaveLength(1);
    expect(storefront.products[0].salePrice).toBe(
      storefront.products[0].basePrice + storefront.products[0].markup
    );
  });
});
