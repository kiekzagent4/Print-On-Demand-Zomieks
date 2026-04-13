/* ------------------------------------------------------------------ *
 *  Item 26: Google Shopping Feed                                       *
 *  Auto-generates Google Merchant Center XML feed from published       *
 *  products. Update once in Google Merchant, always in sync.           *
 * ------------------------------------------------------------------ */

import { Hono } from "hono";
import { requireDatabase } from "./db";

interface FeedProduct {
  id: string;
  name: string;
  description: string;
  price: number;
  sale_price?: number;
  mockup_url: string;
  seller_slug: string;
  product_type?: string;
  color?: string;
  in_stock: number;
}

/** Escape XML special characters. */
function escXml(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Generate Google Merchant Center XML feed. */
function generateGoogleFeed(
  products: FeedProduct[],
  siteBaseUrl: string,
  storeName: string = "Zomieks POD",
): string {
  const lines: string[] = [];
  lines.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  lines.push(`<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">`);
  lines.push(`<channel>`);
  lines.push(`  <title>${escXml(storeName)}</title>`);
  lines.push(`  <link>${escXml(siteBaseUrl)}</link>`);
  lines.push(`  <description>Print-on-demand custom apparel from South African creators</description>`);

  for (const p of products) {
    const productUrl = `${siteBaseUrl}/${p.seller_slug}/product/${p.id}`;
    const imgUrl = p.mockup_url.startsWith("http") ? p.mockup_url : `${siteBaseUrl}${p.mockup_url}`;
    const price = p.price.toFixed(2);
    const availability = p.in_stock > 0 ? "in stock" : "out of stock";

    lines.push(`  <item>`);
    lines.push(`    <g:id>${escXml(p.id)}</g:id>`);
    lines.push(`    <g:title>${escXml(p.name)}</g:title>`);
    lines.push(`    <g:description>${escXml(p.description || p.name)}</g:description>`);
    lines.push(`    <g:link>${escXml(productUrl)}</g:link>`);
    lines.push(`    <g:image_link>${escXml(imgUrl)}</g:image_link>`);
    lines.push(`    <g:availability>${availability}</g:availability>`);
    lines.push(`    <g:price>${price} ZAR</g:price>`);
    if (p.sale_price !== undefined && p.sale_price > 0 && p.sale_price < p.price) {
      lines.push(`    <g:sale_price>${p.sale_price.toFixed(2)} ZAR</g:sale_price>`);
    }
    lines.push(`    <g:brand>${escXml(storeName)}</g:brand>`);
    lines.push(`    <g:condition>new</g:condition>`);
    lines.push(`    <g:google_product_category>Apparel &amp; Accessories &gt; Clothing</g:google_product_category>`);
    if (p.product_type) {
      lines.push(`    <g:product_type>${escXml(p.product_type)}</g:product_type>`);
    }
    if (p.color) {
      lines.push(`    <g:color>${escXml(p.color)}</g:color>`);
    }
    lines.push(`    <g:shipping>`);
    lines.push(`      <g:country>ZA</g:country>`);
    lines.push(`      <g:service>Standard</g:service>`);
    lines.push(`      <g:price>60.00 ZAR</g:price>`);
    lines.push(`    </g:shipping>`);
    lines.push(`  </item>`);
  }

  lines.push(`</channel>`);
  lines.push(`</rss>`);
  return lines.join("\n");
}

export const googleShoppingRouter = new Hono<{
  Bindings: { SITE_BASE_URL?: string; DB?: D1Database };
}>();

/**
 * GET /products.xml — Google Shopping feed
 * Submit this URL to Google Merchant Center.
 */
googleShoppingRouter.get("/products.xml", async (c) => {
  try {
    const db = requireDatabase(c);
    if (!db) return c.text("Database not configured", 503);
    const siteBaseUrl = c.env.SITE_BASE_URL || "https://www.zomieks.com";

    // Fetch all published products from active sellers
    const result = await db
      .prepare(`
        SELECT p.id, p.name, p.description, p.price, p.sale_price,
               p.mockup_image_url_front as mockup_url,
               p.tshirt_color as color,
               s.store_slug as seller_slug,
               p.inventory as in_stock,
               'T-Shirt' as product_type
        FROM products p
        JOIN sellers s ON s.user_id = p.seller_id
        WHERE p.is_published = 1
          AND p.deleted_at IS NULL
          AND s.store_slug IS NOT NULL
        ORDER BY p.created_at DESC
        LIMIT 10000
      `)
      .all<FeedProduct>();

    const products = result.results || [];
    const xml = generateGoogleFeed(products, siteBaseUrl);

    return new Response(xml, {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=3600", // cache 1 hour
      },
    });
  } catch (err) {
    console.error("[google-shopping] Feed generation failed:", err);
    return c.json({ error: "Feed generation failed" }, 500);
  }
});
