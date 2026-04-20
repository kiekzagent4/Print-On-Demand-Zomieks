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
import { notificationsRouter } from "./notifications";
import { handleScheduled } from "./scheduled";
import { runAutoMigrations, MIGRATION_VERSION } from "./auto-migrate";
import { partnerAuthRouter } from "./partner-auth";
import { partnerAdminRouter } from "./partner-admin";
import { partnerApiRouter } from "./partner-api";
import { competitionsRouter } from "./competitions";
import { stockPhotosRouter } from "./stock-photos";
import { designMarketplaceRouter } from "./design-marketplace";
import { collectionsRouter } from "./collections";
import { campaignsRouter } from "./campaigns";
import { marketplaceRouter } from "./marketplace";
import { googleShoppingRouter } from "./google-shopping";
import {
  securityHeaders,
  checkRateLimit,
  getRateLimitTier,
  isKnownBot,
  detectBotFingerprint,
  blockIp,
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
  /** OpenAI API key for the admin AI Mockup Wizard (gpt-image-1).
   *  Set via `wrangler secret put OPENAI_API_KEY` in prod, or a line in
   *  apps/api/.dev.vars for local. Endpoints 503 cleanly when unset. */
  OPENAI_API_KEY?: string;
  DB?: D1Database;
  ASSETS?: R2Bucket;
  CONFIG_CACHE?: KVNamespace;
};

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
  requestId: string;
  cspNonce: string;
};

/** RFC-4122-ish unique request ID (8-char prefix is enough for log correlation) */
function generateRequestId(): string {
  return crypto.randomUUID();
}

const app = new Hono<{ Bindings: Env; Variables: Variables }>();

// Request-ID + timing middleware — attaches a correlation ID to every request
// so server logs, client error responses, and slow-request warnings can be tied
// back to a single failure.
app.use("*", async (context, next) => {
  // Honour an inbound X-Request-Id if the caller supplied one (useful for tracing
  // across CDN / Cloudflare Access), otherwise mint a fresh UUID.
  const inboundId = context.req.header("x-request-id");
  const requestId = inboundId && /^[A-Za-z0-9._\-]{8,128}$/.test(inboundId)
    ? inboundId
    : generateRequestId();
  context.set("requestId", requestId);
  const start = Date.now();
  await next();
  const duration = Date.now() - start;
  context.res.headers.set("Server-Timing", `total;dur=${duration}`);
  context.res.headers.set("X-Request-Id", requestId);
  if (duration > 1000) {
    console.log(`[SLOW] ${requestId} ${context.req.method} ${context.req.path} took ${duration}ms`);
  }
});

// CORS — restrict to known origins (auto-allows dev containers)
app.use("*", cors({
  origin: (origin) => {
    // Same-origin / server-to-server / curl requests omit the Origin header.
    // Returning "" here disables CORS headers (safe default) and — critically —
    // avoids crashing on origin.endsWith(...) when origin is undefined.
    if (!origin) return "";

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

// Content-Type validation + request-size cap.
// - 25MB limit for file-upload routes, 5MB for everything else
// - Prefer Content-Length, but if missing/absent (chunked Transfer-Encoding), wrap
//   the body stream so any byte over the cap short-circuits the request with 413
//   before it reaches a handler that tries to read the entire body.
app.use("*", async (context, next) => {
  const method = context.req.method;
  const path = context.req.path;
  const isUpload = path.includes("/assets") || path.includes("/upload") || path.includes("/products");
  const maxSize = isUpload ? 25 * 1024 * 1024 : 5 * 1024 * 1024;

  // Content-Type gate (POST/PUT/PATCH only)
  if (method === "POST" || method === "PUT" || method === "PATCH") {
    const ct = context.req.header("content-type") || "";
    if (
      !ct.includes("application/json") &&
      !ct.includes("multipart/form-data") &&
      !ct.includes("application/x-www-form-urlencoded") &&
      !ct.includes("application/csp-report") &&
      path !== "/csp-report" &&
      // Audit #54: /client-error is hit with sendBeacon (text/plain) during
      // page unload — don't 415 legitimate error reports.
      path !== "/client-error" &&
      // /auth/logout is a bodyless POST whose only job is to clear cookies.
      // Requiring application/json here was silently 415'ing sign-out
      // requests from clients that didn't set the header (our own older
      // bundles + third-party/webview clients), leaving refresh cookies
      // alive and the user effectively still logged in.
      path !== "/auth/logout"
    ) {
      return context.json({ error: "Content-Type must be application/json." }, 415);
    }
  }

  // Fast path: Content-Length is declared
  const declaredLen = parseInt(context.req.header("content-length") || "0", 10);
  if (declaredLen > maxSize) {
    return context.json({ error: `Request body too large (max ${isUpload ? "25MB" : "5MB"}).` }, 413);
  }

  // Slow path: chunked / Transfer-Encoding with no Content-Length.
  // Replace the raw request's body with a byte-counting stream. If the client
  // exceeds maxSize mid-stream, controller.error() aborts the request and any
  // downstream .json() / .formData() will throw, which the global error handler
  // converts to a safe 500. (We cannot easily return 413 after headers are sent.)
  const raw = context.req.raw;
  const hasBody = method !== "GET" && method !== "HEAD" && raw.body !== null;
  const hasDeclaredLen = !!context.req.header("content-length");
  if (hasBody && !hasDeclaredLen) {
    let received = 0;
    const reader = raw.body!.getReader();
    const capped = new ReadableStream<Uint8Array>({
      async pull(controller) {
        const { done, value } = await reader.read();
        if (done) { controller.close(); return; }
        received += value.byteLength;
        if (received > maxSize) {
          controller.error(new Error("request_body_too_large"));
          try { await reader.cancel(); } catch { /* noop */ }
          return;
        }
        controller.enqueue(value);
      },
      cancel(reason) { return reader.cancel(reason); },
    });
    const cappedReq = new Request(raw.url, {
      method: raw.method,
      headers: raw.headers,
      body: capped,
      redirect: raw.redirect,
      // @ts-expect-error — Cloudflare Workers accepts duplex on Request
      duplex: "half",
    });
    // Replace the underlying request so downstream handlers see the capped body.
    Object.defineProperty(context.req, "raw", { value: cappedReq, configurable: true });
  }

  return next();
});

// ── CSRF defense (finding #7) ──────────────────────────────────────────────
// The API is cookie-authenticated with SameSite=Lax/Strict. This adds a
// second layer: mutating methods (POST/PUT/PATCH/DELETE) must carry an
// Origin or Referer header whose origin is in the allow-list. Same-origin
// fetches from the SPA always include these; cross-site form submissions
// from a malicious page either omit Origin (older browsers) or send a
// different one. Webhook + server-to-server routes that don't set Origin
// are exempted by path prefix.
const CSRF_ALLOWED_ORIGINS = new Set([
  "http://localhost:5173", "http://localhost:4173",
  "http://127.0.0.1:5173", "http://127.0.0.1:4173",
  "https://zomieks.com", "https://www.zomieks.com",
  "https://zomieks-pod.pages.dev",
]);
function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  if (CSRF_ALLOWED_ORIGINS.has(origin)) return true;
  if (origin.endsWith(".app.github.dev") || origin.endsWith(".github.dev")) return true;
  if (origin.endsWith(".gitpod.io")) return true;
  if (origin.endsWith(".csb.app") || origin.endsWith(".codesandbox.io")) return true;
  if (origin.endsWith(".zomieks-pod.pages.dev")) return true; // preview deploys
  return false;
}
app.use("*", async (context, next) => {
  const method = context.req.method;
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return next();

  const path = context.req.path;
  // Exempt server-to-server / webhook paths that legitimately omit Origin,
  // plus telemetry endpoints whose bodies are diagnostic-only and can't be
  // used to abuse auth state.
  const isExempt =
    path.startsWith("/payments/webhook") ||
    path.startsWith("/partners/webhook") ||
    path.startsWith("/csp-report") ||
    path === "/client-error" ||
    path === "/health";
  if (isExempt) return next();

  const origin = context.req.header("origin");
  const referer = context.req.header("referer");
  let refererOrigin: string | null = null;
  if (referer) {
    try { refererOrigin = new URL(referer).origin; } catch { refererOrigin = null; }
  }

  // Accept if Origin OR Referer matches. Both absent = block on mutating method.
  if (!origin && !refererOrigin) {
    return context.json({ error: "Origin required." }, 403);
  }
  if (origin && !isAllowedOrigin(origin)) {
    return context.json({ error: "Cross-origin request blocked." }, 403);
  }
  if (!origin && refererOrigin && !isAllowedOrigin(refererOrigin)) {
    return context.json({ error: "Cross-origin request blocked." }, 403);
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
  if (path === "/health" || path === "/csp-report") return next();

  // Skip ALL bot protection for public-facing routes that buyers/visitors use.
  // These must always be accessible — blocking real users breaks storefronts.
  // IMPORTANT: /admin/* is NOT in this list. Admin auth (/admin/auth/*) is
  // explicitly exempted so admins can log in, but the rest of the admin API
  // surface must stay bot-protected.
  const isPublicRoute =
    path.startsWith("/stores/") ||
    path.startsWith("/auth/") ||
    path.startsWith("/admin/auth/") ||
    path.startsWith("/seller/") ||
    path.startsWith("/products") ||
    path.startsWith("/checkout") ||
    path.startsWith("/pricing-settings") ||
    path.startsWith("/available-colors") ||
    path.startsWith("/policies") ||
    path.startsWith("/payments/") ||
    path.startsWith("/orders/track") ||
    path.startsWith("/bundle-assets/") ||
    path.startsWith("/assets/") ||
    path.startsWith("/templates/");
  if (isPublicRoute) return next();

  // Local dev: skip bot protection (Vite proxy lacks browser fingerprint headers)
  if (ip === "unknown" || ip === "127.0.0.1") return next();

  // 1. Block known AI/scraper user agents (static list)
  if (isKnownBot(ua)) {
    logSecurityEvent("bot_ua_blocked", ip, ua, path);
    return context.json({ error: "Forbidden" }, 403);
  }

  // 2. Bot fingerprint check on remaining non-public routes
  if (detectBotFingerprint(context.req.raw.headers)) {
    logSecurityEvent("fingerprint_blocked", ip, ua, path);
    return context.json({ error: "Forbidden" }, 403);
  }

  // X-Robots-Tag is set by securityHeaders() on every response, including
  // short-circuits (403/429/413), so it doesn't belong here.
  await next();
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

// Client-side error beacons — the SPA uses navigator.sendBeacon (text/plain)
// during page unload to report uncaught errors. Exempted from the content-type
// gate above; here we just log and ack so the browser doesn't surface 404s.
app.post("/client-error", async (context) => {
  try {
    const body = await context.req.text();
    // Truncate to avoid log bloat; real observability should use a proper sink.
    console.log("[Client Error]", body.slice(0, 2000));
  } catch {
    // sendBeacon bodies can be weird (Blob, FormData); don't throw.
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

// CSRF guard — rejects state-changing requests whose Origin/Referer doesn't
// match our allow-list. See csrf.ts for the threat model + exemptions.
import { csrfGuard } from "./csrf";
app.use("*", csrfGuard);

// Tiered rate limiting middleware.
// Both authenticated and unauthenticated requests now use KV so limits are
// enforced consistently across Worker isolates. Per-isolate Maps were silently
// allowing auth'd users routed to multiple isolates to exceed the configured
// per-minute caps. KV adds a few ms of latency but that's a fair trade for
// correctness, and checkRateLimit falls back to the in-memory map when the
// KV namespace binding is missing (e.g. local dev without CONFIG_CACHE).
app.use("*", async (context, next) => {
  const tier = getRateLimitTier(context.req.path, context.req.method);
  if (tier) {
    const user = getUserContext(context);
    const isRealUser = !!user?.id && user.id !== "guest-user";
    const identifier = isRealUser ? user.id : (context.req.header("cf-connecting-ip") || "unknown");
    const kvStore = context.env.CONFIG_CACHE;
    if (!(await checkRateLimit(`${tier.key}:${identifier}`, tier.max, 60_000, kvStore))) {
      return context.json(
        { error: "Too many requests. Please try again later." },
        429,
        { "Retry-After": "60" },
      );
    }
  }

  // Tighter rate limit for unauthenticated public GET requests (30/min).
  const user = getUserContext(context);
  const isAuthenticated = !!user?.id && user.id !== "guest-user";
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

// Global error handler — log details server-side with the request ID, and
// return a safe message that includes the same ID so users can report issues.
app.onError((err, c) => {
  const requestId = (c.get("requestId") as string | undefined) ?? "unknown";
  // Streaming body cap throws request_body_too_large; surface it as 413.
  if (err instanceof Error && err.message === "request_body_too_large") {
    return c.json({ error: "Request body too large.", requestId }, 413);
  }
  // In production, avoid logging stack traces (source paths, code structure).
  // Dev keeps full traces for easier debugging.
  const siteUrl = String((c.env as Record<string, unknown>).SITE_BASE_URL || "");
  const isProduction = siteUrl.includes("zomieks.com");
  if (isProduction) {
    console.error(`[API Error] ${requestId}`, err.message);
  } else {
    console.error(`[API Error] ${requestId}`, err.message, err.stack);
  }
  return c.json(
    { error: "An internal error occurred. Please try again later.", requestId },
    500,
  );
});

// Startup env var warnings — runs once per isolate. Emits a single deduped line
// per missing var so repeated cold starts don't flood the logs.
// Production-environment safety gate. Runs once per isolate cold-start.
//
// In production (SITE_BASE_URL points at zomieks.com / zomieks.co.za):
//   - Any of these conditions cause the worker to refuse every request with a
//     503, forcing the operator to fix config before traffic can reach handlers:
//       * JWT_SECRET is the public example value → sessions can be forged
//       * TURNSTILE_SECRET_KEY is unset → CAPTCHA silently passes, bots walk in
//       * ENABLE_DEV_HTTP_ROUTES === "true" → dev routes would be live in prod
//   - Missing non-critical secrets (Ozow, Resend) log a warning but allow
//     traffic, since checkout/email endpoints already handle absence gracefully.
// In dev, everything is downgraded to a warning so local development doesn't
// need every secret set.
const DEV_JWT_EXAMPLE = "dev-only-change-in-production-32chars!";
let envChecked = false;
let envFailReason: string | null = null;
app.use("*", async (context, next) => {
  if (!envChecked) {
    envChecked = true;
    const env = context.env as Record<string, unknown>;
    const siteUrl = String(env.SITE_BASE_URL || "");
    const isProduction = siteUrl.includes("zomieks.com") || siteUrl.includes("zomieks.co.za");

    const warnMissing = ["RESEND_API_KEY", "OZOW_SITE_CODE", "OZOW_PRIVATE_KEY"]
      .filter((key) => !env[key]);
    if (warnMissing.length > 0) {
      const payload = JSON.stringify({
        type: "ENV_CHECK",
        level: isProduction ? "warning" : "info",
        missing: warnMissing,
        env: isProduction ? "production" : "dev",
        ts: new Date().toISOString(),
      });
      console.warn(payload);
    }

    if (isProduction) {
      const failures: string[] = [];
      if (!env.JWT_SECRET || env.JWT_SECRET === DEV_JWT_EXAMPLE) {
        failures.push("JWT_SECRET is missing or set to the public example value");
      }
      if (!env.TURNSTILE_SECRET_KEY) {
        failures.push("TURNSTILE_SECRET_KEY is missing — CAPTCHA would silently pass");
      }
      if (env.ENABLE_DEV_HTTP_ROUTES === "true") {
        failures.push("ENABLE_DEV_HTTP_ROUTES is 'true' in production");
      }
      if (failures.length > 0) {
        envFailReason = failures.join("; ");
        console.error(JSON.stringify({
          type: "ENV_CHECK",
          level: "critical",
          failures,
          env: "production",
          action: "refusing to serve traffic until fixed",
          ts: new Date().toISOString(),
        }));
      }
    }
  }
  if (envFailReason) {
    return context.json(
      { error: "service_misconfigured", detail: "Operator action required. See worker logs." },
      503,
    );
  }
  await next();
});

// Auto-migration: runs once on first request if tables are missing.
//
// State model:
//   - `autoMigrationDone` is an in-isolate cache. Cloudflare spawns many
//     isolates; each one cold-starts with this at `false`. That's OK because
//     runAutoMigrations is idempotent (CREATE TABLE IF NOT EXISTS, ALTER
//     guarded by schema probes).
//   - To avoid every new isolate paying the same migration cost on cold
//     start, we also stamp a short-lived "done" flag in KV. Any isolate that
//     sees the KV flag skips the D1 round-trips entirely.
//   - In-isolate `autoMigrationPromise` serialises concurrent requests in the
//     same isolate so the work runs at most once per isolate.
//   - `autoMigrationBroken` + backoff give a circuit breaker so a permanently
//     failing migration doesn't hammer D1 on every request.
const AUTO_MIGRATE_MAX_ATTEMPTS = 5;
const AUTO_MIGRATE_BACKOFF_MS = [1_000, 5_000, 15_000, 60_000, 300_000]; // 1s, 5s, 15s, 1m, 5m
// The stamp VALUE is MIGRATION_VERSION. On bump, the comparison below fails
// and fresh isolates fall through to runAutoMigrations which picks up new
// statements. Prior incarnation stored a timestamp and short-circuited any
// time a non-empty value was present — meant MIGRATION_VERSION bumps silently
// did nothing (0063/0064/0065/0066 all had to be applied via D1 MCP as a
// workaround during session 2026-04-19 until this fix landed).
const AUTO_MIGRATE_KV_KEY = "auto_migrate:done";
const AUTO_MIGRATE_KV_TTL_SECONDS = 24 * 60 * 60; // 24h; KV evicts naturally
let autoMigrationPromise: Promise<void> | null = null;
let autoMigrationDone = false;
let autoMigrationAttempts = 0;
let autoMigrationNextRetryAt = 0;
let autoMigrationBroken = false;
app.use("*", async (context, next) => {
  if (autoMigrationDone) return next();
  // Circuit breaker: after AUTO_MIGRATE_MAX_ATTEMPTS, stop retrying and let
  // requests through. Downstream handlers will fail with clearer errors than
  // a migration loop would produce.
  if (autoMigrationBroken) return next();
  // Still in backoff window — don't start a new attempt yet.
  if (Date.now() < autoMigrationNextRetryAt) return next();

  // Cross-isolate short-circuit via KV. Short-circuit ONLY when the stamp
  // matches the current MIGRATION_VERSION — a bump there causes every
  // isolate to fall through and re-run the migrations automatically.
  const kv = context.env.CONFIG_CACHE as KVNamespace | undefined;
  if (kv) {
    try {
      const stamp = await kv.get(AUTO_MIGRATE_KV_KEY);
      if (stamp === MIGRATION_VERSION) {
        autoMigrationDone = true;
        return next();
      }
      // Stamp present but stale — fall through; runAutoMigrations will
      // rewrite it after the new batch completes.
    } catch {
      // KV fault — fall through to the per-isolate path below.
    }
  }

  if (!autoMigrationPromise) {
    autoMigrationPromise = (async () => {
      const database = context.env.DB as D1Database | undefined;
      if (!database) { autoMigrationDone = true; return; }
      autoMigrationAttempts += 1;
      const attempt = autoMigrationAttempts;
      try {
        console.log(`[auto-migrate] Running idempotent migrations (attempt ${attempt})...`);
        await runAutoMigrations(database, context.env as unknown as Record<string, string>, context.env.CONFIG_CACHE);
        console.log("[auto-migrate] Done.");
        autoMigrationDone = true;
        // Best-effort KV stamp so other isolates skip on their cold start.
        if (kv) {
          kv.put(AUTO_MIGRATE_KV_KEY, MIGRATION_VERSION, { expirationTtl: AUTO_MIGRATE_KV_TTL_SECONDS })
            .catch((err) => console.warn("[auto-migrate] KV stamp failed (non-fatal):", (err as Error)?.message));
        }
      } catch (e) {
        console.error(`[auto-migrate] attempt ${attempt} failed:`, (e as Error)?.message || e);
        if (attempt >= AUTO_MIGRATE_MAX_ATTEMPTS) {
          autoMigrationBroken = true;
          console.error(`[auto-migrate] giving up after ${attempt} attempts — requests will pass through`);
        } else {
          const idx = Math.min(attempt - 1, AUTO_MIGRATE_BACKOFF_MS.length - 1);
          autoMigrationNextRetryAt = Date.now() + AUTO_MIGRATE_BACKOFF_MS[idx];
        }
        autoMigrationPromise = null;
      }
    })();
  }
  await autoMigrationPromise;
  return next();
});

// ── Load Ozow config from D1 so the admin settings page is the single source
// of truth for payment credentials. See ozow-config-loader.ts for the why of
// the env-mutation pattern.
import { loadOzowConfig } from "./ozow-config-loader";
app.use("*", loadOzowConfig);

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
app.route("/", marketplaceRouter);
app.route("/", googleShoppingRouter);

export default {
  fetch: app.fetch,
  scheduled: async (event: ScheduledEvent, env: Env, ctx: ExecutionContext) => {
    ctx.waitUntil(handleScheduled(env));
  },
};
