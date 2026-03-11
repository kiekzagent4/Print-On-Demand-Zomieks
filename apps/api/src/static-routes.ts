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
  const host = context.req.header("host") || "zomieks.co.za";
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
  const host = context.req.header("host") || "zomieks.co.za";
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
