import { Hono } from "hono";
import { cors } from "hono/cors";
import { attachUserContext, getUserContext, requireRole } from "./auth";
import { mapProduct, requireDatabase } from "./db";
import { ordersRouter } from "./orders";
import { payoutsRouter } from "./payouts";
import { billingRouter } from "./billing";
// Growth/referral router removed
import { storefrontRouter } from "./storefront";
import { insightsRouter } from "./insights";
import { adminRouter } from "./admin";
import { assetsRouter } from "./assets";
import { analyticsRouter } from "./analytics";
import { fulfillmentRouter } from "./fulfillment";
import { sendEmail, welcomeEmail, passwordResetEmail } from "./email";
import { themesRouter } from "./themes";
import { aiGenerationRouter } from "./ai-generation";
import { notificationsRouter } from "./notifications";
import { handleScheduled } from "./scheduled";
import { runAutoMigrations } from "./auto-migrate";
import { partnerAuthRouter } from "./partner-auth";
import { partnerAdminRouter } from "./partner-admin";
import { partnerApiRouter } from "./partner-api";
import { competitionsRouter } from "./competitions";
import {
  hashPassword,
  verifyPassword,
  createJWT,
  createRefreshToken,
  verifyRefreshToken,
  securityHeaders,
  checkRateLimit,
  getRateLimitTier,
  isValidEmail,
  sanitizeText,
  auditLog,
  verifyTurnstile,
  isKnownBot,
  detectBotFingerprint,
  isIpBlocked,
  blockIp,
  checkRequestVelocity,
  tarpit,
  logSecurityEvent,
} from "./security";
import { edgeCacheMiddleware } from "./cache";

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

const app = new Hono<{ Bindings: Env; Variables: Variables }>();

function ensureDevHttpRoutesEnabled(context: { env: Env }) {
  if (context.env.ENABLE_DEV_HTTP_ROUTES === "true") {
    return null;
  }
  return new Response("Not Found", { status: 404 });
}

// Request timing middleware — logs duration for performance monitoring
app.use("*", async (context, next) => {
  const start = Date.now();
  await next();
  const duration = Date.now() - start;
  context.res.headers.set("Server-Timing", `total;dur=${duration}`);
  if (duration > 1000) {
    console.log(`[SLOW] ${context.req.method} ${context.req.path} took ${duration}ms`);
  }
});

// CORS — restrict to known origins (auto-allows dev containers)
app.use("*", cors({
  origin: (origin) => {
    // Production domains
    const allowed = [
      "http://localhost:5173",
      "http://localhost:4173",
      "http://127.0.0.1:5173",
      "http://127.0.0.1:4173",
      "https://zomieks.com",
      "https://www.zomieks.com",
      "https://zomieks.co.za",
      "https://www.zomieks.co.za",
      "https://zomieks-pod.pages.dev",
    ];
    if (allowed.includes(origin)) return origin;

    // GitHub Codespaces — *.app.github.dev / *.github.dev
    if (origin.endsWith(".app.github.dev") || origin.endsWith(".github.dev")) return origin;
    // Gitpod
    if (origin.endsWith(".gitpod.io")) return origin;
    // CodeSandbox
    if (origin.endsWith(".csb.app") || origin.endsWith(".codesandbox.io")) return origin;

    return "";
  },
  allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowHeaders: ["Content-Type", "Authorization"],
  credentials: true,
  maxAge: 86400,
}));

// Security headers on all responses
app.use("*", securityHeaders());

// Edge cache for public GET routes (Cloudflare Workers Cache API)
app.use("*", edgeCacheMiddleware());

// ── Anti-Crawler & Bot Protection Middleware ────────────────────────────────
// Blocks AI scrapers, known crawlers, and suspicious HTTP clients.
// Runs after edge-cache (so CDN hits are still served) but before user-context
// extraction (so we skip the DB lookup for blocked requests entirely).
app.use("*", async (context, next) => {
  const ip = context.req.header("cf-connecting-ip") || "unknown";
  const ua = context.req.header("user-agent") || "";
  const path = context.req.path;

  // Always allow the health endpoint so uptime monitors are not affected
  if (path === "/health" || path === "/csp-report") return next();

  // 1. Check persistent KV IP blocklist (survives across worker instances)
  if (context.env.CONFIG_CACHE) {
    const blocked = await isIpBlocked(ip, context.env.CONFIG_CACHE);
    if (blocked) {
      logSecurityEvent("ip_blocked", ip, ua, path);
      await tarpit(1_500); // slow down repeat offenders
      return context.text("Forbidden", 403);
    }
  }

  // 2. Block known AI/scraper user agents, then persist the IP block
  if (isKnownBot(ua)) {
    logSecurityEvent("bot_ua_blocked", ip, ua, path);
    if (context.env.CONFIG_CACHE) {
      // Block for 1 hour so re-tries with a different UA are also caught
      await blockIp(ip, context.env.CONFIG_CACHE, "bot_ua", 3_600);
    }
    await tarpit(2_000); // waste the crawler's connection slot
    return context.text("Forbidden", 403);
  }

  // 3. Bot fingerprint check on data-bearing routes
  //    (only applied where real content would be scraped)
  const isDataRoute =
    path.startsWith("/stores/") ||
    path.startsWith("/seller/") ||
    path.startsWith("/orders") ||
    path.startsWith("/products");
  if (isDataRoute && detectBotFingerprint(context.req.raw.headers)) {
    logSecurityEvent("fingerprint_blocked", ip, ua, path);
    return context.json({ error: "Forbidden" }, 403);
  }

  // 4. Burst / velocity detection (>15 requests in 5 s from same IP)
  if (!checkRequestVelocity(ip)) {
    logSecurityEvent("velocity_blocked", ip, ua, path);
    if (context.env.CONFIG_CACHE) {
      await blockIp(ip, context.env.CONFIG_CACHE, "velocity", 1_800); // 30-min block
    }
    return context.json(
      { error: "Too many requests. Please try again later." },
      429,
      { "Retry-After": "60" },
    );
  }

  await next();

  // 9. X-Robots-Tag on every API response — instructs AI indexers to stay out
  context.res.headers.set("X-Robots-Tag", "noai, noimageai, noindex, nosnippet");
});

// CSP violation reports (logged only, for monitoring during report-only mode)
app.post("/csp-report", async (context) => {
  try {
    const report = await context.req.json();
    console.log("[CSP Report]", JSON.stringify(report));
  } catch {
    console.log("[CSP Report] Could not parse report body");
  }
  return new Response(null, { status: 204 });
});

// ── Honeypot Trap ────────────────────────────────────────────────────────────
// This path is listed as Disallow in robots.txt so well-behaved bots never
// visit it. Any request here is a strong signal of a scraper or path-guesser.
// Accessing it triggers a 24-hour IP block stored in KV.
app.get("/api/v1/internal/data-export", async (context) => {
  const ip = context.req.header("cf-connecting-ip") || "unknown";
  const ua = context.req.header("user-agent") || "";
  logSecurityEvent("honeypot_triggered", ip, ua, "/api/v1/internal/data-export");
  if (context.env.CONFIG_CACHE) {
    await blockIp(ip, context.env.CONFIG_CACHE, "honeypot", 86_400);
  }
  // Return a realistic-looking 401 so the scraper doesn't know it's a trap
  return context.json({ error: "Unauthorized" }, 401);
});

app.use("*", attachUserContext);

// Tiered rate limiting middleware
app.use("*", async (context, next) => {
  const tier = getRateLimitTier(context.req.path, context.req.method);
  if (tier) {
    // Use IP for unauthenticated, user ID for authenticated
    const user = getUserContext(context);
    const identifier = user?.id || context.req.header("cf-connecting-ip") || "unknown";
    if (!checkRateLimit(`${tier.key}:${identifier}`, tier.max)) {
      const retryAfter = 60; // seconds
      return context.json(
        { error: "Too many requests. Please try again later." },
        429,
        { "Retry-After": String(retryAfter) },
      );
    }
  }

  // Feature 6: Tighter rate limit for unauthenticated public GET requests (30/min).
  // Authenticated users keep the existing 200/min limit via their user-ID bucket.
  // This significantly raises the cost for unauthenticated scrapers.
  const isAuthenticated = !!getUserContext(context)?.id;
  if (!isAuthenticated && context.req.method === "GET") {
    const ip = context.req.header("cf-connecting-ip") || "unknown";
    if (!checkRateLimit(`pubread:${ip}`, 30)) {
      return context.json(
        { error: "Too many requests. Please try again later." },
        429,
        { "Retry-After": "60" },
      );
    }
  }

  await next();
});

// Global error handler — log details server-side, return safe message to clients
app.onError((err, c) => {
  console.error("[API Error]", err.message, err.stack);
  return c.json({ error: "An internal error occurred. Please try again later." }, 500);
});

// Public: robots.txt — with per-AI-crawler blocks and honeypot path disallow
app.get("/robots.txt", (context) => {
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
app.get("/sitemap.xml", async (context) => {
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
    } catch { /* skip DB errors, still return static urls */ }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}</urlset>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml", "Cache-Control": "public, s-maxage=3600" } });
});

// Auto-migration: runs once on first request if tables are missing
let autoMigrationDone = false;
app.use("*", async (context, next) => {
  if (autoMigrationDone) return next();
  autoMigrationDone = true;
  const database = context.env.DB as D1Database | undefined;
  if (!database) return next();
  try {
    await database.prepare("SELECT 1 FROM sellers LIMIT 1").first();
  } catch {
    console.log("[auto-migrate] Tables missing, applying migrations...");
    try {
      await runAutoMigrations(database);
      console.log("[auto-migrate] Done.");
    } catch (e) {
      console.error("[auto-migrate] Failed:", e);
      autoMigrationDone = false; // retry next request
    }
  }
  return next();
});

app.get("/health", (context) => {
  return context.json({
    ok: true,
    service: "zomieks-api",
    region: "south-africa",
    currency: context.env.DEFAULT_CURRENCY
  });
});

// DEV-ONLY: Apply missing ALTER TABLE migrations via HTTP
app.post("/dev/migrate", async (context) => {
  const disabled = ensureDevHttpRoutesEnabled(context);
  if (disabled) return disabled;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "No DB" }, 503);

  const alterStatements = [
    "ALTER TABLE seller_assets ADD COLUMN data_base64 TEXT",
    "ALTER TABLE products ADD COLUMN sellable_colors TEXT DEFAULT '[\"#FFFFFF\",\"#1A1A1A\"]'",
    "ALTER TABLE products ADD COLUMN preview_color TEXT DEFAULT '#1A1A1A'",
    "ALTER TABLE orders ADD COLUMN tshirt_color TEXT DEFAULT '#FFFFFF'",
    "ALTER TABLE orders ADD COLUMN buyer_name TEXT DEFAULT NULL",
    "ALTER TABLE orders ADD COLUMN buyer_phone TEXT DEFAULT NULL",
    "ALTER TABLE orders ADD COLUMN shipping_address TEXT DEFAULT NULL",
    "ALTER TABLE products ADD COLUMN design_json TEXT DEFAULT NULL",
    "ALTER TABLE sellers ADD COLUMN reset_token TEXT DEFAULT NULL",
    "ALTER TABLE sellers ADD COLUMN reset_token_expires DATETIME DEFAULT NULL",
    "ALTER TABLE sellers ADD COLUMN is_email_verified BOOLEAN DEFAULT FALSE",
    "ALTER TABLE sellers ADD COLUMN email_verification_token TEXT DEFAULT NULL",
    "ALTER TABLE sellers ADD COLUMN kyc_status TEXT DEFAULT 'pending'",
    "ALTER TABLE sellers ADD COLUMN bank_details TEXT",
    "ALTER TABLE admin_users ADD COLUMN passphrase_hash TEXT",
    "ALTER TABLE admin_users ADD COLUMN name TEXT DEFAULT 'Admin'",
    "ALTER TABLE sellers ADD COLUMN paid_theme_config TEXT DEFAULT '{}'",
  ];

  const createStatements = [
    `CREATE TABLE IF NOT EXISTS sys_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
    `INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('smtp_host', 'smtp.secureserver.net')`,
    `INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('smtp_port', '465')`,
    `INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('smtp_user', 'info@zomieks.com')`,
    `INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('smtp_pass', '')`,
    `INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('ozow_site_code', '')`,
    `INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('ozow_private_key', '')`,
    `INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('ozow_api_key', '')`,
    `INSERT OR IGNORE INTO sys_settings (key, value) VALUES ('ozow_is_test', 'true')`,
    `CREATE TABLE IF NOT EXISTS product_templates (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS product_views (id TEXT PRIMARY KEY, template_id TEXT NOT NULL REFERENCES product_templates(id) ON DELETE CASCADE, view_name TEXT NOT NULL, mockup_url TEXT NOT NULL, safezone_json TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS fabric_palettes (id TEXT PRIMARY KEY, template_id TEXT NOT NULL REFERENCES product_templates(id) ON DELETE CASCADE, color_name TEXT NOT NULL, hex_code TEXT, texture_url TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS theme_catalog (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', is_free INTEGER NOT NULL DEFAULT 1, price_zar REAL NOT NULL DEFAULT 0, preview_gradient TEXT NOT NULL DEFAULT '', features_json TEXT DEFAULT '[]', sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS seller_theme_purchases (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), seller_id TEXT NOT NULL, theme_id TEXT NOT NULL, amount_zar REAL NOT NULL, payment_provider TEXT DEFAULT 'ozow', payment_ref TEXT, status TEXT NOT NULL DEFAULT 'pending', purchased_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (seller_id) REFERENCES sellers(id) ON DELETE CASCADE, UNIQUE(seller_id, theme_id))`,
    `CREATE INDEX IF NOT EXISTS idx_stp_seller ON seller_theme_purchases(seller_id)`,
    `CREATE INDEX IF NOT EXISTS idx_stp_theme ON seller_theme_purchases(theme_id)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('starter', 'Starter', 'Clean and simple', 1, 0, 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', '[]', 1)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('bold', 'Bold', 'High contrast layout', 1, 0, 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)', '[]', 2)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('minimal', 'Minimal', 'Elegant whitespace design', 1, 0, 'linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)', '[]', 3)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('vibrant', 'Vibrant', 'Energetic streetwear vibe', 1, 0, 'linear-gradient(135deg, #ffecd2 0%, #fcb69f 100%)', '[]', 4)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('luxury', 'Luxury', 'Premium dark with gold', 1, 0, 'linear-gradient(135deg, #1a1a2e 0%, #c9a84c 100%)', '[]', 5)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('retro', 'Retro', 'Vintage warm palette', 1, 0, 'linear-gradient(135deg, #f4845f 0%, #f25c54 100%)', '[]', 6)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('neon', 'Neon', 'Dark mode neon glow', 1, 0, 'linear-gradient(135deg, #0d0d0d 0%, #ff00ff 100%)', '[]', 7)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('earthy', 'Earthy', 'Natural organic feel', 1, 0, 'linear-gradient(135deg, #606c38 0%, #dda15e 100%)', '[]', 8)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('pastel', 'Pastel', 'Soft dreamy aesthetic', 1, 0, 'linear-gradient(135deg, #fbc2eb 0%, #a6c1ee 100%)', '[]', 9)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('tech', 'Tech', 'Clean tech startup look', 1, 0, 'linear-gradient(135deg, #0f172a 0%, #1e40af 100%)', '[]', 10)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('flash-drop', 'Flash Drop', 'Urgency-driven with countdown timer', 0, 249, 'linear-gradient(135deg, #dc2626 0%, #f59e0b 100%)', '["countdown","urgency-badges"]', 11)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('parallax-pro', 'Parallax Pro', 'Depth and motion with parallax', 0, 199, 'linear-gradient(135deg, #e0f2fe 0%, #0284c7 100%)', '["parallax","scroll-animations"]', 12)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('social-proof', 'Social Proof', 'Trust-building purchase notifications', 0, 249, 'linear-gradient(135deg, #10b981 0%, #6ee7b7 100%)', '["social-toast","trust-badges"]', 13)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('spotlight', 'Spotlight', 'Cinematic featured product hero', 0, 349, 'linear-gradient(135deg, #0f172a 0%, #f59e0b 100%)', '["featured-product","hover-zoom"]', 14)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('glassmorphic', 'Glassmorphic', 'Frosted glass with animated gradients', 0, 299, 'linear-gradient(135deg, #a855f7 0%, #6366f1 100%)', '["glass-cards","animated-bg"]', 15)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('motion-grid', 'Motion Grid', 'Scroll-triggered animations', 0, 199, 'linear-gradient(135deg, #1e293b 0%, #60a5fa 100%)', '["scroll-animations","stagger"]', 16)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('convert-pro', 'Convert Pro', 'Maximum conversion with urgency', 0, 499, 'linear-gradient(135deg, #f97316 0%, #1e293b 100%)', '["conversion-bar","countdown","quick-add"]', 17)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('editorial', 'Editorial', 'Magazine-style elegant typography', 0, 299, 'linear-gradient(135deg, #faf5ff 0%, #7c3aed 100%)', '["magazine-layout","drop-caps"]', 18)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('streetwear', 'Streetwear', 'Urban drops with marquee ticker', 0, 249, 'linear-gradient(135deg, #18181b 0%, #22d3ee 100%)', '["marquee","hover-invert","drop-badges"]', 19)`,
    `INSERT OR IGNORE INTO theme_catalog (id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order) VALUES ('seasonal', 'Seasonal', 'Animated particles and decorations', 0, 349, 'linear-gradient(135deg, #065f46 0%, #fbbf24 100%)', '["particles","seasonal-badge"]', 20)`,
    `CREATE TABLE IF NOT EXISTS webhook_processed (idempotency_key TEXT PRIMARY KEY, endpoint TEXT NOT NULL, status_code INTEGER NOT NULL DEFAULT 200, processed_at TEXT NOT NULL DEFAULT (datetime('now')), payload_json TEXT)`,
    `CREATE INDEX IF NOT EXISTS idx_webhook_processed_endpoint ON webhook_processed(endpoint)`,
    "ALTER TABLE orders ADD COLUMN tshirt_size TEXT DEFAULT 'M'",
  ];

  const results: string[] = [];
  for (const sql of alterStatements) {
    try {
      await database.prepare(sql).run();
      results.push("OK: " + sql.substring(0, 60));
    } catch (e: unknown) {
      const msg = (e as Error).message;
      if (msg.includes("duplicate column")) {
        results.push("SKIP (exists): " + sql.substring(0, 60));
      } else {
        results.push("ERR: " + msg);
      }
    }
  }
  for (const sql of createStatements) {
    try {
      await database.prepare(sql).run();
      results.push("OK: " + sql.substring(0, 60));
    } catch (e: unknown) {
      results.push("ERR: " + (e as Error).message);
    }
  }
  return context.json({ migrated: true, results });
});

// DEV-ONLY: Apply seed data via HTTP (remove in production)
app.post("/dev/seed", async (context) => {
  const disabled = ensureDevHttpRoutesEnabled(context);
  if (disabled) return disabled;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "No DB" }, 503);

  const seedStatements = [
    `INSERT OR IGNORE INTO sellers (id, email, role, store_slug, name, created_at) VALUES ('seed-seller-001', 'demo@zomieks.co.za', 'seller', 'demo-store', 'Demo Store', '2026-01-01T08:00:00Z')`,
    `UPDATE sellers SET primary_color = '#7b2cbf', secondary_color = '#5a189a', font_family = 'Inter', template_id = 'starter', gradient_enabled = 1, hero_subtitle = 'Premium Black & White tees, made to order in South Africa.', hero_cta_text = 'Shop Now', products_title = 'Our Collection' WHERE id = 'seed-seller-001'`,
    `INSERT OR IGNORE INTO seller_balances (seller_id, available_amount, pending_amount) VALUES ('seed-seller-001', 1250.00, 350.00)`,
    `INSERT OR IGNORE INTO kyc_profiles (seller_id, status) VALUES ('seed-seller-001', 'verified')`,
    `INSERT OR IGNORE INTO storefront_settings (seller_id, menu_json, banner_json, products_json, footer_json, template_id, primary_color, secondary_color, font_family) VALUES ('seed-seller-001', '{"title":"The Monochrome Collective","links":["Home","Products","Track Order"]}', '{"heading":"Bold prints. Two colours. Endless style.","imageUrl":null}', '{"layout":"grid","showReviews":false}', '{"trackOrderEnabled":true,"socialLinks":[],"layoutBgColor":"#111827","layoutTextColor":"#ffffff"}', 'starter', '#7b2cbf', '#5a189a', 'Inter')`,
    `INSERT OR IGNORE INTO products (id, seller_id, name, base_price, markup, design_text, design_image_url, tshirt_color, status, created_at, updated_at) VALUES ('prod-seed-white-01', 'seed-seller-001', 'Classic White Logo Tee', 120.00, 80.00, '{"canvasJson":"{}","tshirtColor":"#FFFFFF"}', NULL, 'White', 'published', '2026-01-10T09:00:00Z', '2026-01-10T09:00:00Z')`,
    `INSERT OR IGNORE INTO products (id, seller_id, name, base_price, markup, design_text, design_image_url, tshirt_color, status, created_at, updated_at) VALUES ('prod-seed-black-01', 'seed-seller-001', 'Minimal Black Chest Tee', 120.00, 90.00, '{"canvasJson":"{}","tshirtColor":"#1A1A1A"}', NULL, 'Black', 'published', '2026-01-11T10:00:00Z', '2026-01-11T10:00:00Z')`,
    `INSERT OR IGNORE INTO products (id, seller_id, name, base_price, markup, design_text, design_image_url, tshirt_color, status, created_at, updated_at) VALUES ('prod-seed-white-02', 'seed-seller-001', 'White Statement Tee', 120.00, 100.00, '{"canvasJson":"{}","tshirtColor":"#FFFFFF"}', NULL, 'White', 'published', '2026-01-15T11:00:00Z', '2026-01-15T11:00:00Z')`,
    `INSERT OR IGNORE INTO products (id, seller_id, name, base_price, markup, design_text, design_image_url, tshirt_color, status, created_at, updated_at) VALUES ('prod-seed-black-02', 'seed-seller-001', 'Black Oversized Drop Tee', 130.00, 95.00, '{"canvasJson":"{}","tshirtColor":"#1A1A1A"}', NULL, 'Black', 'published', '2026-01-20T12:00:00Z', '2026-01-20T12:00:00Z')`,
    `INSERT OR IGNORE INTO products (id, seller_id, name, base_price, markup, design_text, design_image_url, tshirt_color, status, created_at, updated_at) VALUES ('prod-seed-white-draft', 'seed-seller-001', 'Untitled White Design', 120.00, 60.00, '{"canvasJson":"{}","tshirtColor":"#FFFFFF"}', NULL, 'White', 'draft', '2026-02-01T08:00:00Z', '2026-02-01T08:00:00Z')`,
    `INSERT OR IGNORE INTO orders (id, order_ref, product_id, seller_id, buyer_email, quantity, unit_price, subtotal, platform_fee, seller_amount, currency, status, fulfillment_status, created_at, updated_at) VALUES ('order-seed-001', 'ZPD-000001', 'prod-seed-white-01', 'seed-seller-001', 'customer1@example.com', 1, 200.00, 200.00, 30.00, 170.00, 'ZAR', 'paid', 'fulfilled', '2026-02-05T09:30:00Z', '2026-02-05T09:30:00Z')`,
    `INSERT OR IGNORE INTO orders (id, order_ref, product_id, seller_id, buyer_email, quantity, unit_price, subtotal, platform_fee, seller_amount, currency, status, fulfillment_status, created_at, updated_at) VALUES ('order-seed-002', 'ZPD-000002', 'prod-seed-black-01', 'seed-seller-001', 'customer2@example.com', 2, 210.00, 420.00, 63.00, 357.00, 'ZAR', 'paid', 'in_production', '2026-02-10T14:00:00Z', '2026-02-10T14:00:00Z')`,
    `INSERT OR IGNORE INTO orders (id, order_ref, product_id, seller_id, buyer_email, quantity, unit_price, subtotal, platform_fee, seller_amount, currency, status, fulfillment_status, created_at, updated_at) VALUES ('order-seed-003', 'ZPD-000003', 'prod-seed-white-02', 'seed-seller-001', 'customer3@example.com', 1, 220.00, 220.00, 33.00, 187.00, 'ZAR', 'paid', 'shipped', '2026-02-18T10:15:00Z', '2026-02-18T10:15:00Z')`,
    `INSERT OR IGNORE INTO orders (id, order_ref, product_id, seller_id, buyer_email, quantity, unit_price, subtotal, platform_fee, seller_amount, currency, status, fulfillment_status, created_at, updated_at) VALUES ('order-seed-004', 'ZPD-000004', 'prod-seed-black-02', 'seed-seller-001', 'customer4@example.com', 1, 225.00, 225.00, 33.75, 191.25, 'ZAR', 'pending_payment', 'awaiting_payment', '2026-02-28T16:45:00Z', '2026-02-28T16:45:00Z')`,
    `INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('hold_period_days', '7')`,
    `INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('platform_fee_percent', '15')`,
    `INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('withdrawal_min_zar', '100')`,
    `INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('supported_colors', 'White,Black')`,
    `INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('supported_garments', 'Unisex Crew Neck Tee')`,
    `INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('shipping_flat_zar', '100')`,
    `INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('vat_rate_percent', '15')`,
    `INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('base_price_zar', '231')`,

  ];

  const results: string[] = [];
  for (const sql of seedStatements) {
    try {
      await database.prepare(sql).run();
      results.push("OK");
    } catch (e: unknown) {
      results.push(`ERR: ${(e as Error).message}`);
    }
  }

  // Hash password for demo seller
  try {
    const pw = await hashPassword("seller123");
    await database.prepare("UPDATE sellers SET password_hash = ?1 WHERE id = ?2").bind(pw, "seed-seller-001").run();
    results.push("Password hashed OK");
  } catch (e: unknown) {
    results.push(`Password hash ERR: ${(e as Error).message}`);
  }

  // Create admin user
  try {
    const adminPw = await hashPassword("zomieks-admin-2026");
    await database.prepare(`INSERT OR IGNORE INTO admin_users (id, email, passphrase, passphrase_hash, created_at) VALUES ('admin-001', 'admin@zomieks.co.za', '', ?1, '2026-01-01T00:00:00Z')`).bind(adminPw).run();
    results.push("Admin user OK");
  } catch (e: unknown) {
    results.push(`Admin user ERR: ${(e as Error).message}`);
  }

  return context.json({ seeded: true, results });
});

app.post("/pricing/calculate", async (context) => {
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

app.route("/", ordersRouter);
app.route("/", payoutsRouter);
app.route("/", billingRouter);
// growthRouter removed (referral system disabled)
app.route("/", storefrontRouter);
app.route("/", insightsRouter);
app.route("/", adminRouter);
app.route("/", assetsRouter);
app.route("/", analyticsRouter);
app.route("/", themesRouter);
app.route("/", aiGenerationRouter);
app.route("/", notificationsRouter);
app.route("/fulfillment", fulfillmentRouter);
app.route("/", partnerAuthRouter);
app.route("/", partnerAdminRouter);
app.route("/", partnerApiRouter);
app.route("/", competitionsRouter);

app.get("/auth/session", async (context) => {
  const user = getUserContext(context);

  // Validate the seller still exists in DB (catches stale sessions after DB reset)
  let isEmailVerified = false;
  if (user.role === "seller" && user.id !== "guest-user") {
    const database = requireDatabase(context);
    if (database) {
      const sellerRow = await database
        .prepare("SELECT id, is_email_verified FROM sellers WHERE id = ?1")
        .bind(user.id)
        .first<Record<string, unknown>>();
      if (!sellerRow) {
        return context.json({ error: "Account no longer exists. Please log out and register again.", valid: false }, 404);
      }
      isEmailVerified = !!sellerRow.is_email_verified;
    }
  }

  return context.json({
    user: { ...user, isEmailVerified },
    valid: true,
    saOnly: true
  });
});

/* ------------------------------------------------------------------ */
/* Auth: Seller register                                               */
/* ------------------------------------------------------------------ */
app.post("/auth/register", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  // Rate limit: 3 registrations per IP per hour
  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!checkRateLimit(`register:${ip}`, 3, 60 * 60 * 1000)) {
    return context.json({ error: "Too many requests. Please try again later." }, 429);
  }

  const body = (await context.req.json()) as {
    name: string;
    email: string;
    password: string;
    storeSlug: string;
    turnstileToken?: string;
  };

  // Verify Cloudflare Turnstile token (skipped if secret key not configured)
  const turnstileValid = await verifyTurnstile(
    body.turnstileToken,
    context.env.TURNSTILE_SECRET_KEY,
    context.req.header("cf-connecting-ip") || undefined,
  );
  if (!turnstileValid) {
    return context.json({ error: "Bot verification failed. Please try again." }, 403);
  }

  if (!body.name?.trim() || !body.email?.trim() || !body.storeSlug?.trim()) {
    return context.json({ error: "Name, email and store URL are required." }, 400);
  }

  if (!body.password || body.password.length < 8) {
    return context.json({ error: "Password must be at least 8 characters." }, 400);
  }
  if (!/[A-Z]/.test(body.password)) {
    return context.json({ error: "Password must contain at least one uppercase letter." }, 400);
  }
  if (!/[0-9]/.test(body.password)) {
    return context.json({ error: "Password must contain at least one number." }, 400);
  }

  const email = body.email.trim().toLowerCase();
  if (!isValidEmail(email)) {
    return context.json({ error: "Please enter a valid email address." }, 400);
  }

  const name = sanitizeText(body.name.trim());
  const slug = body.storeSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
  if (slug.length < 3 || slug.length > 40) {
    return context.json({ error: "Store URL must be 3-40 characters (letters, numbers, hyphens)." }, 400);
  }

  // Check slug uniqueness
  const existing = await database
    .prepare("SELECT id FROM sellers WHERE store_slug = ?1")
    .bind(slug)
    .first();
  if (existing) {
    return context.json({ error: "That store URL is already taken." }, 409);
  }

  // Check email uniqueness
  const emailExists = await database
    .prepare("SELECT id FROM sellers WHERE email = ?1")
    .bind(email)
    .first();
  if (emailExists) {
    return context.json({ error: "An account with this email already exists." }, 409);
  }

  // Hash password
  const passwordHash = await hashPassword(body.password);

  const id = crypto.randomUUID();

  await database
    .prepare(
      `INSERT INTO sellers (id, email, role, name, store_slug, password_hash)
       VALUES (?1, ?2, 'seller', ?3, ?4, ?5)`
    )
    .bind(id, email, name, slug, passwordHash)
    .run();

  // Auto-create free subscription
  await database
    .prepare(
      `INSERT OR IGNORE INTO seller_subscriptions (seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit)
       VALUES (?1, 'free', 'active', 'monthly', 0, 5)`
    )
    .bind(id)
    .run();

  // Auto-create default storefront settings so the store page works immediately
  await database
    .prepare(
      `INSERT OR IGNORE INTO storefront_settings (seller_id, menu_json, banner_json, products_json, footer_json)
       VALUES (?1, ?2, ?3, ?4, ?5)`
    )
    .bind(
      id,
      JSON.stringify({ title: name, links: ["Home", "Products", "Track Order"] }),
      JSON.stringify({ heading: "Welcome to " + name + "!", imageUrl: null }),
      JSON.stringify({ layout: "grid", showReviews: false }),
      JSON.stringify({ trackOrderEnabled: true, socialLinks: [], layoutBgColor: "#111827", layoutTextColor: "#ffffff" })
    )
    .run();

  // Issue JWT + refresh token
  const jwtSecret = context.env.JWT_SECRET;
  if (!jwtSecret) return context.json({ error: "Server misconfiguration." }, 500);
  const token = await createJWT({ sub: id, role: "seller", email, name, storeSlug: slug }, jwtSecret);
  const refreshToken = await createRefreshToken({ sub: id, role: "seller" }, jwtSecret);

  // Send welcome email (fire and forget)
  const welcome = welcomeEmail(name);
  welcome.to = email;
  sendEmail(welcome, context.env.RESEND_API_KEY).catch(() => {});

  return context.json({
    user: { id, email, role: "seller", name, storeSlug: slug },
    token,
    refreshToken,
  }, 201);
});

/* ------------------------------------------------------------------ */
/* Auth: Seller login                                                  */
/* ------------------------------------------------------------------ */
app.post("/auth/login", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  // Rate limit: 5 login attempts per IP per 15 minutes
  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!checkRateLimit(`login:${ip}`, 5, 15 * 60 * 1000)) {
    return context.json({ error: "Too many login attempts. Please wait 15 minutes." }, 429);
  }

  const body = (await context.req.json()) as { email: string; password: string; turnstileToken?: string };

  // Verify Cloudflare Turnstile token (skipped if secret key not configured)
  const turnstileValid = await verifyTurnstile(
    body.turnstileToken,
    context.env.TURNSTILE_SECRET_KEY,
    context.req.header("cf-connecting-ip") || undefined,
  );
  if (!turnstileValid) {
    return context.json({ error: "Bot verification failed. Please try again." }, 403);
  }

  if (!body.email?.trim()) {
    return context.json({ error: "Email is required." }, 400);
  }

  const seller = await database
    .prepare("SELECT id, email, name, store_slug, password_hash FROM sellers WHERE email = ?1")
    .bind(body.email.trim().toLowerCase())
    .first<Record<string, unknown>>();

  if (!seller) {
    return context.json({ error: "Invalid email or password." }, 401);
  }

  // Verify password if hash exists, otherwise allow first-login auto-hash
  const storedHash = seller.password_hash ? String(seller.password_hash) : null;
  if (storedHash) {
    if (!body.password) {
      return context.json({ error: "Password is required." }, 400);
    }
    const valid = await verifyPassword(body.password, storedHash);
    if (!valid) {
      return context.json({ error: "Invalid email or password." }, 401);
    }
  } else if (body.password) {
    // No hash stored yet — auto-hash on first login (dev seed compat)
    const hashed = await hashPassword(body.password);
    await database
      .prepare("UPDATE sellers SET password_hash = ?1 WHERE id = ?2")
      .bind(hashed, String(seller.id))
      .run();
  }

  const userData = {
    id: String(seller.id),
    email: String(seller.email),
    role: "seller" as const,
    name: String(seller.name || seller.email),
    storeSlug: seller.store_slug ? String(seller.store_slug) : undefined,
  };

  // Issue JWT + refresh token
  const jwtSecret = context.env.JWT_SECRET;
  if (!jwtSecret) return context.json({ error: "Server misconfiguration." }, 500);
  const token = await createJWT(
    { sub: userData.id, role: "seller", email: userData.email, name: userData.name, storeSlug: userData.storeSlug },
    jwtSecret,
  );
  const refreshToken = await createRefreshToken({ sub: userData.id, role: "seller" }, jwtSecret);

  return context.json({ user: userData, token, refreshToken });
});

/* ------------------------------------------------------------------ */
/* Auth: Forgot / Reset Password                                      */
/* ------------------------------------------------------------------ */
app.post("/auth/forgot-password", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const body = (await context.req.json()) as { email?: string };
  if (!body.email?.trim()) {
    return context.json({ error: "Email is required." }, 400);
  }

  const email = body.email.trim().toLowerCase();
  const seller = await database
    .prepare("SELECT id, name FROM sellers WHERE email = ?1")
    .bind(email)
    .first<{ id: string; name: string }>();

  if (seller) {
    const token = crypto.randomUUID();
    const expires = new Date(Date.now() + 1000 * 60 * 60).toISOString(); // 1 hour

    await database
      .prepare("UPDATE sellers SET reset_token = ?1, reset_token_expires = ?2 WHERE id = ?3")
      .bind(token, expires, seller.id)
      .run();

    const resetUrl = `https://zomieks.co.za/reset-password?token=${token}`;
    const resetEmail = passwordResetEmail(seller.name || "there", resetUrl);
    resetEmail.to = email;
    sendEmail(resetEmail, context.env.RESEND_API_KEY).catch(() => {});
  }

  return context.json({ ok: true, message: "If that email is registered, we've sent a reset link." });
});

app.post("/auth/reset-password", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const body = (await context.req.json()) as { token?: string; newPassword?: string };
  if (!body.token || !body.newPassword || body.newPassword.length < 8) {
    return context.json({ error: "Invalid token or password too short (min 8 chars)." }, 400);
  }
  if (!/[A-Z]/.test(body.newPassword)) {
    return context.json({ error: "Password must contain at least one uppercase letter." }, 400);
  }
  if (!/[0-9]/.test(body.newPassword)) {
    return context.json({ error: "Password must contain at least one number." }, 400);
  }

  const seller = await database
    .prepare("SELECT id FROM sellers WHERE reset_token = ?1 AND reset_token_expires > CURRENT_TIMESTAMP")
    .bind(body.token)
    .first<Record<string, unknown>>();

  if (!seller) {
    return context.json({ error: "Invalid or expired token." }, 400);
  }

  const passwordHash = await hashPassword(body.newPassword);

  await database
    .prepare("UPDATE sellers SET password_hash = ?1, reset_token = NULL, reset_token_expires = NULL WHERE id = ?2")
    .bind(passwordHash, seller.id)
    .run();

  return context.json({ ok: true, message: "Password has been reset successfully." });
});

/* ------------------------------------------------------------------ */
/* Auth: Admin login (separate, with passphrase)                       */
/* ------------------------------------------------------------------ */
app.post("/admin/auth/login", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  // Rate limit: 5 admin login attempts per IP per minute
  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!checkRateLimit(`admin-login:${ip}`, 5)) {
    return context.json({ error: "Too many login attempts. Please wait." }, 429);
  }

  const body = (await context.req.json()) as { email: string; passphrase: string };
  if (!body.email?.trim() || !body.passphrase?.trim()) {
    return context.json({ error: "Email and passphrase are required." }, 400);
  }

  // Try hashed passphrase first, fall back to plain text for migration
  const admin = await database
    .prepare("SELECT id, email, passphrase, passphrase_hash FROM admin_users WHERE email = ?1")
    .bind(body.email.trim().toLowerCase())
    .first<Record<string, unknown>>();

  if (!admin) {
    return context.json({ error: "Invalid admin credentials." }, 401);
  }

  let authenticated = false;
  const storedHash = admin.passphrase_hash ? String(admin.passphrase_hash) : null;
  if (storedHash) {
    authenticated = await verifyPassword(body.passphrase, storedHash);
  } else {
    // Auto-migrate: verify against plaintext passphrase, then hash and store
    const plaintext = admin.passphrase ? String(admin.passphrase) : null;
    if (plaintext && plaintext === body.passphrase) {
      authenticated = true;
      // Hash the passphrase and persist so plaintext is never needed again
      const hashed = await hashPassword(body.passphrase);
      await database
        .prepare("UPDATE admin_users SET passphrase_hash = ?1, passphrase = '' WHERE id = ?2")
        .bind(hashed, String(admin.id))
        .run();
    }
  }

  if (!authenticated) {
    return context.json({ error: "Invalid admin credentials." }, 401);
  }

  // Issue JWT + refresh token
  const jwtSecret = context.env.JWT_SECRET;
  if (!jwtSecret) return context.json({ error: "Server misconfiguration." }, 500);
  const token = await createJWT(
    { sub: String(admin.id), role: "admin", email: String(admin.email), name: "Admin" },
    jwtSecret,
  );
  const refreshToken = await createRefreshToken({ sub: String(admin.id), role: "admin" }, jwtSecret);

  // Audit log
  await auditLog(database, String(admin.id), "admin_login", "admin", String(admin.id));

  return context.json({
    user: {
      id: String(admin.id),
      email: String(admin.email),
      role: "admin",
      name: String(admin.name || "Admin"),
    },
    token,
    refreshToken,
  });
});

/* ------------------------------------------------------------------ */
/* Auth: Refresh token endpoint                                        */
/* ------------------------------------------------------------------ */
app.post("/auth/refresh", async (context) => {
  const jwtSecret = context.env.JWT_SECRET;
  if (!jwtSecret) return context.json({ error: "Server misconfiguration." }, 500);

  const body = (await context.req.json()) as { refreshToken: string };
  if (!body.refreshToken) {
    return context.json({ error: "Refresh token is required." }, 400);
  }

  const payload = await verifyRefreshToken(body.refreshToken, jwtSecret);
  if (!payload) {
    return context.json({ error: "Invalid or expired refresh token." }, 401);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  // Look up the user to get full profile for the new access token
  if (payload.role === "admin") {
    const admin = await database
      .prepare("SELECT id, email FROM admin_users WHERE id = ?1")
      .bind(payload.sub)
      .first<Record<string, unknown>>();
    if (!admin) return context.json({ error: "User not found." }, 401);

    const token = await createJWT(
      { sub: String(admin.id), role: "admin", email: String(admin.email), name: "Admin" },
      jwtSecret,
    );
    return context.json({ token });
  }

  // Seller refresh
  const seller = await database
    .prepare("SELECT id, email, name, store_slug FROM sellers WHERE id = ?1")
    .bind(payload.sub)
    .first<Record<string, unknown>>();
  if (!seller) return context.json({ error: "User not found." }, 401);

  const token = await createJWT(
    {
      sub: String(seller.id),
      role: "seller",
      email: String(seller.email),
      name: String(seller.name || seller.email),
      storeSlug: seller.store_slug ? String(seller.store_slug) : undefined,
    },
    jwtSecret,
  );
  return context.json({ token });
});

/* ------------------------------------------------------------------ */
/* Auth: Check slug availability                                       */
/* ------------------------------------------------------------------ */
app.get("/auth/check-slug/:slug", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const slug = context.req.param("slug").toLowerCase().replace(/[^a-z0-9-]/g, "");
  const existing = await database
    .prepare("SELECT id FROM sellers WHERE store_slug = ?1")
    .bind(slug)
    .first();

  return context.json({ available: !existing, slug });
});

/* ------------------------------------------------------------------ */
/* Seller: Product templates (public catalog for design tool)          */
/* ------------------------------------------------------------------ */
app.get("/seller/templates", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const templates = (await database
    .prepare(`SELECT id, name, description, base_price_zar FROM product_templates ORDER BY name ASC`)
    .all()).results || [];

  const views = (await database
    .prepare(`SELECT id, template_id, view_name, mockup_url, safezone_json FROM product_views ORDER BY created_at ASC`)
    .all()).results || [];

  const colors = (await database
    .prepare(`SELECT id, template_id, color_name, hex_code FROM fabric_palettes ORDER BY created_at ASC`)
    .all()).results || [];

  const sizes = (await database
    .prepare(`SELECT id, template_id, size_code, display_name, sort_order FROM template_sizes ORDER BY sort_order ASC`)
    .all()).results || [];

  const result = (templates as Record<string, unknown>[]).map((t) => ({
    id: String(t.id),
    name: String(t.name),
    description: t.description ? String(t.description) : null,
    basePriceZar: t.base_price_zar ? Number(t.base_price_zar) : null,
    views: (views as Record<string, unknown>[])
      .filter((v) => v.template_id === t.id)
      .map((v) => ({
        id: String(v.id),
        viewName: String(v.view_name),
        mockupUrl: String(v.mockup_url),
        safezoneJson: v.safezone_json ? String(v.safezone_json) : null,
      })),
    colors: (colors as Record<string, unknown>[])
      .filter((c) => c.template_id === t.id)
      .map((c) => ({
        id: String(c.id),
        colorName: String(c.color_name),
        hexCode: String(c.hex_code),
      })),
    sizes: (sizes as Record<string, unknown>[])
      .filter((s) => s.template_id === t.id)
      .map((s) => ({
        id: String(s.id),
        sizeCode: String(s.size_code),
        displayName: String(s.display_name),
      })),
  }));

  return context.json({ templates: result });
});

app.get("/products", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const result = await database
    .prepare(
      `
      SELECT id, seller_id, name, base_price, markup, design_text, design_image_url, design_image_url_back, design_json, design_json_back, mockup_image_url_front, mockup_image_url_back, tshirt_color, sellable_colors, preview_color, status, created_at, updated_at
      FROM products
      WHERE seller_id = ?1
      ORDER BY updated_at DESC
      `
    )
    .bind(user.id)
    .all();

  const rows = (result.results || []).map((row) => mapProduct(row as Record<string, unknown>));
  return context.json({ products: rows });
});

app.post("/products", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const payload = (await context.req.json()) as {
    name: string;
    description?: string;
    basePrice: number;
    markup: number;
    designText?: string;
    designImageUrl?: string | null;
    designImageUrlBack?: string | null;
    designJson?: string | null;
    designJsonBack?: string | null;
    mockupImageUrlFront?: string | null;
    mockupImageUrlBack?: string | null;
    tshirtColor?: string;
    sellableColors?: string;
    previewColor?: string;
    availableSizes?: string;
    templateId?: string | null;
    status?: "draft" | "published";
  };

  // Input validation
  if (!payload.name || typeof payload.name !== "string" || payload.name.trim().length === 0 || payload.name.length > 200) {
    return context.json({ error: "Product name must be 1-200 characters." }, 400);
  }
  if (typeof payload.basePrice !== "number" || !isFinite(payload.basePrice) || payload.basePrice < 0) {
    return context.json({ error: "Base price must be a non-negative number." }, 400);
  }
  if (typeof payload.markup !== "number" || !isFinite(payload.markup) || payload.markup < 0) {
    return context.json({ error: "Markup must be a non-negative number." }, 400);
  }
  if (payload.status && payload.status !== "draft" && payload.status !== "published") {
    return context.json({ error: "Status must be 'draft' or 'published'." }, 400);
  }

  const id = crypto.randomUUID();

  // P8: Batch upsert writes + reads into fewer round-trips
  await database.batch([
    database
      .prepare(`INSERT OR IGNORE INTO sellers (id, email, role) VALUES (?1, ?2, 'seller')`)
      .bind(user.id, `${user.id}@zomieks.local`),
    database
      .prepare(`INSERT OR IGNORE INTO seller_subscriptions (seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit) VALUES (?1, 'free', 'active', 'monthly', 0, 5)`)
      .bind(user.id),
  ]);

  const [subscription, productCount] = await database.batch([
    database.prepare(`SELECT listing_limit FROM seller_subscriptions WHERE seller_id = ?1`).bind(user.id),
    database.prepare(`SELECT COUNT(*) as count FROM products WHERE seller_id = ?1`).bind(user.id),
  ]);

  const listingLimit = Number((subscription.results[0] as Record<string, unknown>)?.listing_limit || 1);
  if (Number((productCount.results[0] as Record<string, unknown>)?.count || 0) >= listingLimit) {
    return context.json({ error: `Listing limit reached (${listingLimit}). Upgrade plan to add more.` }, 400);
  }

  await database
    .prepare(
      `INSERT INTO products (id, seller_id, name, description, base_price, markup, design_text, design_image_url, design_image_url_back, design_json, design_json_back, mockup_image_url_front, mockup_image_url_back, tshirt_color, sellable_colors, preview_color, available_sizes, template_id, status)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19)`
    )
    .bind(
      id, user.id, payload.name, payload.description || "",
      payload.basePrice, payload.markup,
      payload.designText || "", payload.designImageUrl || null,
      payload.designImageUrlBack || null,
      payload.designJson || null, payload.designJsonBack || null,
      payload.mockupImageUrlFront || null, payload.mockupImageUrlBack || null,
      payload.tshirtColor || "#1A1A1A", payload.sellableColors || '["#FFFFFF","#1A1A1A"]',
      payload.previewColor || "#1A1A1A",
      payload.availableSizes || '["S","M","L","XL","2XL","3XL"]',
      payload.templateId || null,
      payload.status || "draft"
    )
    .run();

  return context.json({ id }, 201);
});

app.patch("/products/:id", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const id = context.req.param("id");
  const payload = (await context.req.json()) as {
    name: string;
    description?: string;
    basePrice: number;
    markup: number;
    designText?: string;
    designImageUrl?: string | null;
    designImageUrlBack?: string | null;
    designJson?: string | null;
    designJsonBack?: string | null;
    mockupImageUrlFront?: string | null;
    mockupImageUrlBack?: string | null;
    tshirtColor?: string;
    sellableColors?: string;
    previewColor?: string;
    availableSizes?: string;
    templateId?: string | null;
    status?: "draft" | "published";
  };

  // Input validation
  if (!payload.name || typeof payload.name !== "string" || payload.name.trim().length === 0 || payload.name.length > 200) {
    return context.json({ error: "Product name must be 1-200 characters." }, 400);
  }
  if (typeof payload.basePrice !== "number" || !isFinite(payload.basePrice) || payload.basePrice < 0) {
    return context.json({ error: "Base price must be a non-negative number." }, 400);
  }
  if (typeof payload.markup !== "number" || !isFinite(payload.markup) || payload.markup < 0) {
    return context.json({ error: "Markup must be a non-negative number." }, 400);
  }
  if (payload.status && payload.status !== "draft" && payload.status !== "published") {
    return context.json({ error: "Status must be 'draft' or 'published'." }, 400);
  }

  // Save previous design_json for version history (Feature 14)
  if (payload.designJson) {
    await database
      .prepare(`UPDATE products SET design_json_previous = design_json WHERE id = ?1 AND seller_id = ?2`)
      .bind(id, user.id)
      .run();
  }

  const result = await database
    .prepare(
      `
      UPDATE products
      SET name = ?1,
          description = ?2,
          base_price = ?3,
          markup = ?4,
          design_text = ?5,
          design_image_url = ?6,
          design_image_url_back = ?7,
          design_json = ?8,
          design_json_back = ?9,
          mockup_image_url_front = ?10,
          mockup_image_url_back = ?11,
          tshirt_color = ?12,
          sellable_colors = ?13,
          preview_color = ?14,
          available_sizes = ?15,
          template_id = ?16,
          status = ?17,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?18 AND seller_id = ?19
      `
    )
    .bind(
      payload.name,
      payload.description || "",
      payload.basePrice,
      payload.markup,
      payload.designText || "",
      payload.designImageUrl || null,
      payload.designImageUrlBack || null,
      payload.designJson || null,
      payload.designJsonBack || null,
      payload.mockupImageUrlFront || null,
      payload.mockupImageUrlBack || null,
      payload.tshirtColor || "#1A1A1A",
      payload.sellableColors || '["#FFFFFF","#1A1A1A"]',
      payload.previewColor || "#1A1A1A",
      payload.availableSizes || '["S","M","L","XL","2XL","3XL"]',
      payload.templateId || null,
      payload.status || "draft",
      id,
      user.id
    )
    .run();

  if (!result.success) {
    return context.json({ error: "Unable to update product." }, 400);
  }

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Seller profile endpoints                                            */
/* ------------------------------------------------------------------ */
app.get("/seller/profile", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const seller = await database
    .prepare("SELECT name, email, store_slug, kyc_status, created_at FROM sellers WHERE id = ?1")
    .bind(user.id)
    .first();

  if (!seller) return context.json({ error: "Seller not found" }, 404);
  return context.json({ profile: seller });
});

app.put("/seller/profile", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const body = await context.req.json<{ name?: string }>();
  if (body.name) {
    const sanitized = sanitizeText(body.name).slice(0, 100);
    await database.prepare("UPDATE sellers SET name = ?1 WHERE id = ?2").bind(sanitized, user.id).run();
  }
  return context.json({ ok: true });
});

app.put("/seller/change-password", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!checkRateLimit(`change-pw:${ip}`, 5)) {
    return context.json({ error: "Too many attempts. Try again later." }, 429);
  }

  const body = await context.req.json<{ currentPassword: string; newPassword: string }>();
  if (!body.currentPassword || !body.newPassword) {
    return context.json({ error: "Both current and new passwords required." }, 400);
  }
  if (body.newPassword.length < 8) {
    return context.json({ error: "New password must be at least 8 characters." }, 400);
  }

  const seller = await database.prepare("SELECT password_hash FROM sellers WHERE id = ?1").bind(user.id).first<Record<string, unknown>>();
  if (!seller?.password_hash) return context.json({ error: "Account not found." }, 404);

  const valid = await verifyPassword(body.currentPassword, String(seller.password_hash));
  if (!valid) return context.json({ error: "Current password is incorrect." }, 403);

  const newHash = await hashPassword(body.newPassword);
  await database.prepare("UPDATE sellers SET password_hash = ?1 WHERE id = ?2").bind(newHash, user.id).run();
  return context.json({ ok: true });
});

app.delete("/products/:id", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const id = context.req.param("id");

  const result = await database
    .prepare(
      `
      DELETE FROM products
      WHERE id = ?1 AND seller_id = ?2
      `
    )
    .bind(id, user.id)
    .run();

  if (!result.meta.changes) {
    return context.json({ error: "Product not found or not owned by you." }, 404);
  }

  return context.json({ ok: true });
});

// Seller transaction history (from ledger)
app.get("/seller/transactions", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const limit = Math.min(Number(context.req.query("limit") || 50), 100);
  const cursor = context.req.query("cursor");
  const typeFilter = context.req.query("type");

  let query = `SELECT id, type, amount, balance_after, reference_type, reference_id, description, created_at
               FROM ledger_entries WHERE seller_id = ?1`;
  const binds: unknown[] = [user.id];
  let bindIdx = 2;

  if (typeFilter) {
    query += ` AND type = ?${bindIdx}`;
    binds.push(typeFilter);
    bindIdx++;
  }

  if (cursor) {
    query += ` AND created_at < ?${bindIdx}`;
    binds.push(cursor);
    bindIdx++;
  }
  query += ` ORDER BY created_at DESC LIMIT ?${bindIdx}`;
  binds.push(limit + 1);

  const result = await database.prepare(query).bind(...binds).all();
  const rows = result.results || [];
  const hasMore = rows.length > limit;
  const transactions = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? String((transactions[transactions.length - 1] as Record<string, unknown>).created_at) : null;

  return context.json({ transactions, nextCursor });
});

// Seller financial summary
app.get("/seller/financial-summary", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const result = await database.prepare(
    `SELECT strftime('%Y-%m', created_at) AS month,
            COUNT(*) AS order_count,
            SUM(subtotal) AS total_revenue,
            SUM(platform_fee) AS total_fees,
            SUM(seller_amount) AS total_earnings
     FROM orders
     WHERE seller_id = ?1 AND status IN ('paid', 'completed', 'shipped', 'delivered')
     GROUP BY strftime('%Y-%m', created_at)
     ORDER BY month DESC
     LIMIT 12`
  ).bind(user.id).all();

  return context.json({ summary: result.results || [] });
});

// CSV export (from ledger)
app.get("/seller/transactions/export", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const result = await database.prepare(
    `SELECT type, description, amount, balance_after, reference_type, reference_id, created_at
     FROM ledger_entries WHERE seller_id = ?1
     ORDER BY created_at DESC`
  ).bind(user.id).all();

  const rows = result.results || [];
  let csv = "Date,Type,Description,Amount,Balance After,Reference Type,Reference ID\n";
  for (const r of rows as Record<string, unknown>[]) {
    const desc = String(r.description || "").replace(/,/g, ";");
    csv += `${r.created_at},${r.type},"${desc}",${r.amount},${r.balance_after || ""},${r.reference_type || ""},${r.reference_id || ""}\n`;
  }

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="zomieks-ledger-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
});

// Admin: platform-wide ledger view
app.get("/admin/ledger", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const limit = Math.min(Number(context.req.query("limit") || 50), 100);
  const cursor = context.req.query("cursor");
  const sellerId = context.req.query("seller_id");
  const typeFilter = context.req.query("type");

  let query = `SELECT l.id, l.seller_id, s.name AS seller_name, l.type, l.amount, l.balance_after,
                      l.reference_type, l.reference_id, l.description, l.created_at
               FROM ledger_entries l
               LEFT JOIN sellers s ON s.id = l.seller_id
               WHERE 1=1`;
  const binds: unknown[] = [];
  let bindIdx = 1;

  if (sellerId) {
    query += ` AND l.seller_id = ?${bindIdx}`;
    binds.push(sellerId);
    bindIdx++;
  }
  if (typeFilter) {
    query += ` AND l.type = ?${bindIdx}`;
    binds.push(typeFilter);
    bindIdx++;
  }
  if (cursor) {
    query += ` AND l.created_at < ?${bindIdx}`;
    binds.push(cursor);
    bindIdx++;
  }

  query += ` ORDER BY l.created_at DESC LIMIT ?${bindIdx}`;
  binds.push(limit + 1);

  const result = await database.prepare(query).bind(...binds).all();
  const rows = result.results || [];
  const hasMore = rows.length > limit;
  const entries = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? String((entries[entries.length - 1] as Record<string, unknown>).created_at) : null;

  return context.json({ entries, nextCursor });
});

export default {
  fetch: app.fetch,
  scheduled: async (event: ScheduledEvent, env: Env, ctx: ExecutionContext) => {
    ctx.waitUntil(handleScheduled(env));
  },
};
