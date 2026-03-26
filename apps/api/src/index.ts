import { Hono } from "hono";
import { cors } from "hono/cors";
import { attachUserContext, getUserContext } from "./auth";
import { requireDatabase } from "./db";
import { ordersRouter } from "./orders";
import { paymentWebhooksRouter } from "./payment-webhooks";
import { adminOrdersRouter } from "./admin-orders";
import { payoutsRouter } from "./payouts";
import { billingRouter } from "./billing";
// Growth/referral router removed
import { storefrontRouter } from "./storefront";
import { insightsRouter } from "./insights";
import { adminRouter } from "./admin";
import { assetsRouter } from "./assets";
import { analyticsRouter } from "./analytics";
import { fulfillmentRouter } from "./fulfillment";
import { themesRouter } from "./themes";
import { aiGenerationRouter } from "./ai-generation";
import { notificationsRouter } from "./notifications";
import { handleScheduled } from "./scheduled";
import { runAutoMigrations } from "./auto-migrate";
import { partnerAuthRouter } from "./partner-auth";
import { partnerAdminRouter } from "./partner-admin";
import { partnerApiRouter } from "./partner-api";
import { competitionsRouter } from "./competitions";
import { stockPhotosRouter } from "./stock-photos";
import { designMarketplaceRouter } from "./design-marketplace";
import { collectionsRouter } from "./collections";
import { campaignsRouter } from "./campaigns";
import {
  securityHeaders,
  checkRateLimit,
  getRateLimitTier,
  isKnownBot,
  detectBotFingerprint,
  isIpBlocked,
  blockIp,
  checkRequestVelocity,
  tarpit,
  logSecurityEvent,
} from "./security";
import { edgeCacheMiddleware } from "./cache";
import { staticRoutesRouter } from "./static-routes";
import { devRoutesRouter } from "./dev-routes";
import { authRoutesRouter } from "./auth-routes/index";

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
  PEXELS_API_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  CF_API_TOKEN?: string;
  CF_ACCOUNT_ID?: string;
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
  allowHeaders: ["Content-Type", "Authorization", "Cache-Control"],
  credentials: true,
  maxAge: 86400,
}));

// Security headers on all responses
app.use("*", securityHeaders());

// Content-Type validation: reject POST/PUT/PATCH without proper Content-Type
// (skip multipart form-data for file uploads and webhook endpoints)
app.use("*", async (context, next) => {
  const method = context.req.method;
  if (method === "POST" || method === "PUT" || method === "PATCH") {
    const ct = context.req.header("content-type") || "";
    const path = context.req.path;
    // Allow multipart (file uploads), form-urlencoded (webhooks), and CSP reports
    if (!ct.includes("application/json") && !ct.includes("multipart/form-data") && !ct.includes("application/x-www-form-urlencoded") && !ct.includes("application/csp-report") && path !== "/csp-report") {
      return context.json({ error: "Content-Type must be application/json." }, 415);
    }
  }
  return next();
});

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
  // Skip bot protection for auth endpoints — protected by Turnstile.
  // Skip for authenticated dashboard routes (/seller/*, /admin/*) — these
  // require a valid JWT and have their own rate limiter. Running KV-based
  // velocity checks on every dashboard API call adds 100-400ms latency.
  if (path === "/health" || path === "/csp-report") return next();
  if (path.startsWith("/admin/auth/") || path.startsWith("/auth/")) return next();
  if (path.startsWith("/seller/") || path.startsWith("/admin/")) return next();

  // Local dev: skip bot protection (Vite proxy lacks browser fingerprint headers)
  if (ip === "unknown" || ip === "127.0.0.1") return next();

  // 1. Check persistent KV IP blocklist (survives across worker instances)
  if (context.env.CONFIG_CACHE) {
    const blocked = await isIpBlocked(ip, context.env.CONFIG_CACHE);
    if (blocked) {
      logSecurityEvent("ip_blocked", ip, ua, path);
      await tarpit(1_500); // slow down repeat offenders
      return context.json({ error: "Forbidden" }, 403);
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
    return context.json({ error: "Forbidden" }, 403);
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
  if (!(await checkRequestVelocity(ip, 5_000, 15, context.env.CONFIG_CACHE))) {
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
// Authenticated users use fast in-memory rate limiting (no KV latency).
// Only unauthenticated public routes use KV for cross-instance consistency.
app.use("*", async (context, next) => {
  const tier = getRateLimitTier(context.req.path, context.req.method);
  if (tier) {
    const user = getUserContext(context);
    const identifier = user?.id || context.req.header("cf-connecting-ip") || "unknown";
    // Authenticated users: in-memory only (no KV). Unauthenticated: KV-backed.
    const kvStore = user?.id ? undefined : context.env.CONFIG_CACHE;
    if (!(await checkRateLimit(`${tier.key}:${identifier}`, tier.max, 60_000, kvStore))) {
      return context.json(
        { error: "Too many requests. Please try again later." },
        429,
        { "Retry-After": "60" },
      );
    }
  }

  // Tighter rate limit for unauthenticated public GET requests (30/min).
  const isAuthenticated = !!getUserContext(context)?.id;
  if (!isAuthenticated && context.req.method === "GET") {
    const ip = context.req.header("cf-connecting-ip") || "unknown";
    if (!(await checkRateLimit(`pubread:${ip}`, 30, 60_000, context.env.CONFIG_CACHE))) {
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

// Startup env var warnings — runs once on first request
let envChecked = false;
app.use("*", async (context, next) => {
  if (!envChecked) {
    envChecked = true;
    const env = context.env as Record<string, unknown>;
    const critical = [
      "RESEND_API_KEY",
      "OZOW_SITE_CODE",
      "OZOW_PRIVATE_KEY",
      "TURNSTILE_SECRET_KEY",
      "JWT_SECRET",
    ];
    const siteUrl = String(env.SITE_BASE_URL || "");
    const isProduction = siteUrl.includes("zomieks.com");
    for (const key of critical) {
      if (!env[key]) {
        if (isProduction) {
          console.error(`[env] CRITICAL: Missing required env var in production: ${key}`);
        } else {
          console.warn(`[env] WARNING: Missing critical env var: ${key}`);
        }
      }
    }
  }
  await next();
});

// Auto-migration: runs once on first request if tables are missing.
// Uses a promise lock to prevent concurrent requests from running migrations twice.
let autoMigrationPromise: Promise<void> | null = null;
let autoMigrationDone = false;
app.use("*", async (context, next) => {
  if (autoMigrationDone) return next();
  if (!autoMigrationPromise) {
    autoMigrationPromise = (async () => {
      const database = context.env.DB as D1Database | undefined;
      if (!database) { autoMigrationDone = true; return; }
      try {
        console.log("[auto-migrate] Running idempotent migrations...");
        await runAutoMigrations(database, context.env as unknown as Record<string, string>, context.env.CONFIG_CACHE);
        console.log("[auto-migrate] Done.");
        autoMigrationDone = true;
      } catch (e) {
        console.error("[auto-migrate] Failed:", e);
        autoMigrationPromise = null; // allow retry on next request
      }
    })();
  }
  await autoMigrationPromise;
  return next();
});

// ── Load Ozow config from D1 if Worker secrets are not set ────────────────
// This allows the admin settings page to be the single source of truth for
// Ozow credentials, without requiring `wrangler secret put`.
import { isOzowConfigLoaded, markOzowConfigLoaded } from "./ozow-config-cache";
app.use("*", async (context, next) => {
  if (isOzowConfigLoaded()) return next();
  const env = context.env as Record<string, unknown>;
  const database = context.env.DB as D1Database | undefined;
  if (!database) {
    markOzowConfigLoaded();
    return next();
  }
  try {
    const row = await database
      .prepare(`SELECT value FROM sys_settings WHERE key = 'ozow_config'`)
      .first<{ value: string }>();
    if (row?.value) {
      const cfg = JSON.parse(row.value) as Record<string, unknown>;
      // Strict check: only false means live mode (handles string "false" from legacy data too)
      const isTest = cfg.ozow_is_test !== false && cfg.ozow_is_test !== "false";

      // Select test or live keys based on the admin toggle
      const siteCode = (isTest ? cfg.ozow_test_site_code : cfg.ozow_live_site_code) as string | undefined;
      const privateKey = (isTest ? cfg.ozow_test_private_key : cfg.ozow_live_private_key) as string | undefined;
      const apiKey = (isTest ? cfg.ozow_test_api_key : cfg.ozow_live_api_key) as string | undefined;

      // DB config ALWAYS overrides Worker secrets so the admin panel is the single source of truth.
      // We set env vars unconditionally (even to empty string) to prevent stale wrangler secrets
      // from the wrong mode leaking through.
      env.OZOW_SITE_CODE = siteCode || "";
      env.OZOW_PRIVATE_KEY = privateKey || "";
      env.OZOW_API_KEY = apiKey || "";
      env.OZOW_IS_TEST = isTest ? "true" : "false";
      console.log(`[ozow-config] Loaded Ozow credentials from D1 (mode: ${isTest ? "test" : "live"}, siteCode: ${(siteCode || "").substring(0, 4)}...)`);
    }
  } catch (e) {
    console.warn("[ozow-config] Failed to load from D1:", (e as Error)?.message || e);
  }
  markOzowConfigLoaded();
  await next();
});

// ── Mount extracted route modules ──────────────────────────────────────────
app.route("/", staticRoutesRouter);
app.route("/", devRoutesRouter);
app.route("/", authRoutesRouter);

// ── Mount feature routers ──────────────────────────────────────────────────
app.route("/", ordersRouter);
app.route("/", paymentWebhooksRouter);
app.route("/", adminOrdersRouter);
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
app.route("/", stockPhotosRouter);
app.route("/", designMarketplaceRouter);
app.route("/", collectionsRouter);
app.route("/", campaignsRouter);

export default {
  fetch: app.fetch,
  scheduled: async (event: ScheduledEvent, env: Env, ctx: ExecutionContext) => {
    ctx.waitUntil(handleScheduled(env));
  },
};
