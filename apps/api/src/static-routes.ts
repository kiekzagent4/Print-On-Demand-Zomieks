import { Hono } from "hono";
import { requireDatabase } from "./db";

type Env = {
  PLATFORM_FEE_PERCENT: string;
  DEFAULT_CURRENCY: string;
  WITHDRAWAL_MIN_ZAR?: string;
  OZOW_CALLBACK_SECRET?: string;
  OZOW_SITE_CODE?: string;
  OZOW_PRIVATE_KEY?: string;
  OZOW_API_KEY?: string;
  OZOW_IS_TEST?: string;
  API_BASE_URL?: string;
  SITE_BASE_URL?: string;
  JWT_SECRET?: string;
  RESEND_API_KEY?: string;
  ENABLE_DEV_HTTP_ROUTES?: string;
  TURNSTILE_SECRET_KEY?: string;
  DB?: D1Database;
  ASSETS?: R2Bucket;
  CONFIG_CACHE?: KVNamespace;
};

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

export const staticRoutesRouter = new Hono<{ Bindings: Env; Variables: Variables }>();

// Public: robots.txt — with per-AI-crawler blocks and honeypot path disallow
staticRoutesRouter.get("/robots.txt", (context) => {
  const host = context.req.header("host") || "zomieks.com";
  const body = [
    "# General crawlers",
    "User-agent: *",
    "Allow: /",
    "Disallow: /dashboard",
    "Disallow: /admin",
    "Disallow: /api/",
    "Disallow: /api/v1/internal/",
    "",
    "# AI content-training crawlers — not permitted",
    "User-agent: GPTBot",
    "Disallow: /",
    "",
    "User-agent: ChatGPT-User",
    "Disallow: /",
    "",
    "User-agent: OAI-SearchBot",
    "Disallow: /",
    "",
    "User-agent: Google-Extended",
    "Disallow: /",
    "",
    "User-agent: CCBot",
    "Disallow: /",
    "",
    "User-agent: anthropic-ai",
    "Disallow: /",
    "",
    "User-agent: Claude-Web",
    "Disallow: /",
    "",
    "User-agent: PerplexityBot",
    "Disallow: /",
    "",
    "User-agent: YouBot",
    "Disallow: /",
    "",
    "User-agent: Bytespider",
    "Disallow: /",
    "",
    "User-agent: Diffbot",
    "Disallow: /",
    "",
    "User-agent: Amazonbot",
    "Disallow: /",
    "",
    "User-agent: Firecrawl",
    "Disallow: /",
    "",
    "User-agent: AhrefsBot",
    "Disallow: /",
    "",
    "User-agent: SemrushBot",
    "Disallow: /",
    "",
    "User-agent: DotBot",
    "Disallow: /",
    "",
    "User-agent: MJ12bot",
    "Disallow: /",
    "",
    "User-agent: DataForSeoBot",
    "Disallow: /",
    "",
    `Sitemap: https://${host}/sitemap.xml`,
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain" } });
});

// Public: sitemap.xml (dynamic from database)
staticRoutesRouter.get("/sitemap.xml", async (context) => {
  const database = requireDatabase(context);
  const host = context.req.header("host") || "zomieks.com";
  const baseUrl = `https://${host}`;

  let urls = `  <url><loc>${baseUrl}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>\n`;
  urls += `  <url><loc>${baseUrl}/track-order</loc><changefreq>monthly</changefreq><priority>0.3</priority></url>\n`;

  if (database) {
    try {
      const stores = await database.prepare("SELECT store_slug FROM sellers WHERE store_slug IS NOT NULL").all();
      for (const row of (stores.results || []) as { store_slug: string }[]) {
        urls += `  <url><loc>${baseUrl}/store/${row.store_slug}</loc><changefreq>daily</changefreq><priority>0.8</priority></url>\n`;
      }
      const products = await database.prepare(
        "SELECT p.id, s.store_slug FROM products p JOIN sellers s ON s.id = p.seller_id WHERE p.status = 'published' AND s.store_slug IS NOT NULL"
      ).all();
      for (const row of (products.results || []) as { id: string; store_slug: string }[]) {
        urls += `  <url><loc>${baseUrl}/store/${row.store_slug}/product/${row.id}</loc><changefreq>weekly</changefreq><priority>0.7</priority></url>\n`;
      }
    } catch (err) { console.error("[static-routes:sitemap] DB query failed:", (err as Error)?.message || err); }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}</urlset>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml", "Cache-Control": "public, s-maxage=3600" } });
});

// Server-side OG meta tags for social sharing (crawlers don't run JS)
staticRoutesRouter.get("/og/product/:sellerId/:productId", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.text("Not found", 404);

  const { sellerId, productId } = context.req.param();
  const host = context.req.header("host") || "www.zomieks.com";
  const baseUrl = `https://${host}`;

  try {
    const row = await database.prepare(
      `SELECT p.name, p.base_price, p.markup, p.mockup_image_url_front, p.design_image_url,
              s.name AS seller_name, s.store_slug
       FROM products p
       JOIN sellers s ON s.id = p.seller_id
       WHERE p.id = ?1 AND s.id = ?2 AND p.status = 'published'`
    ).bind(productId, sellerId).first<Record<string, unknown>>();

    if (!row) return context.text("Not found", 404);

    const price = (Number(row.base_price) + Number(row.markup)).toFixed(2);
    const image = String(row.mockup_image_url_front || row.design_image_url || "");
    const title = `${row.name} — R${price}`;
    const description = `${row.name} — R${price} at ${row.seller_name}. Premium custom t-shirt on Zomieks.`;
    const productUrl = `${baseUrl}/store/${row.store_slug}/product/${productId}`;

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(String(title))}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta property="og:title" content="${escapeHtml(String(title))}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:image" content="${escapeHtml(image)}">
  <meta property="og:url" content="${escapeHtml(productUrl)}">
  <meta property="og:type" content="product">
  <meta property="og:site_name" content="Zomieks">
  <meta property="product:price:amount" content="${price}">
  <meta property="product:price:currency" content="ZAR">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(String(title))}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${escapeHtml(image)}">
  <script>window.location.href="${escapeHtml(productUrl)}";</script>
</head>
<body><p>Redirecting to <a href="${escapeHtml(productUrl)}">${escapeHtml(String(row.name))}</a>...</p></body>
</html>`;

    return new Response(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, s-maxage=3600, max-age=300",
      },
    });
  } catch {
    return context.text("Not found", 404);
  }
});

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

staticRoutesRouter.get("/health", (context) => {
  return context.json({
    ok: true,
    service: "zomieks-api",
    region: "south-africa",
    currency: context.env.DEFAULT_CURRENCY
  });
});

staticRoutesRouter.post("/pricing/calculate", async (context) => {
  const payload = (await context.req.json()) as {
    basePrice: number;
    markup: number;
  };

  const salePrice = payload.basePrice + payload.markup;
  const feePercent = Number(context.env.PLATFORM_FEE_PERCENT || "15");
  const platformFee = salePrice * (feePercent / 100);
  const sellerPayout = salePrice - platformFee;

  return context.json({
    salePrice,
    platformFee,
    sellerPayout,
    currency: context.env.DEFAULT_CURRENCY
  });
});
