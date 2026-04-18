/**
 * Security utilities for Zomieks API
 * - Password hashing (PBKDF2 via Web Crypto)
 * - JWT tokens (HS256 via Web Crypto)
 * - Rate limiting
 * - Input sanitization
 * - Audit logging
 */

import type { Context } from "hono";

/* ------------------------------------------------------------------ */
/* Constant-time comparison                                            */
/* ------------------------------------------------------------------ */

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const encoder = new TextEncoder();
  const bufA = encoder.encode(a);
  const bufB = encoder.encode(b);
  let result = 0;
  for (let i = 0; i < bufA.length; i++) {
    result |= bufA[i] ^ bufB[i];
  }
  return result === 0;
}

/* ------------------------------------------------------------------ */
/* Password Hashing (Argon2id current, PBKDF2-SHA256 legacy)           */
/* ------------------------------------------------------------------ */
/*
 * Storage format (single column, colon-delimited):
 *   argon2id:<m>:<t>:<p>:<salt_hex>:<hash_hex>   ← new hashes, preferred
 *   pbkdf2:<iterations>:<salt_hex>:<hash_hex>    ← legacy (pre-rotation)
 *
 * verifyPassword handles BOTH formats. On a successful verify of a legacy
 * PBKDF2 hash, callers can check `needsRehash(stored)` and re-hash with the
 * user's plaintext (then write back to DB) to silently migrate users to
 * Argon2id as they log in.
 *
 * Parameters (argon2id): m=19456 KiB (~19 MB), t=2 iterations, p=1 lane.
 * These match the OWASP 2023 minimum recommendation and fit comfortably in
 * Workers' CPU budget (~60 ms per hash on a typical isolate).
 */

import { argon2id, argon2Verify } from "hash-wasm";

const PBKDF2_ITERATIONS = 100_000; // legacy — still accepted by verify
const ARGON2_MEMORY_KIB = 19_456;
const ARGON2_ITERATIONS = 2;
const ARGON2_PARALLELISM = 1;
const ARGON2_HASH_LENGTH = 32;
const SALT_LENGTH = 16;
const KEY_LENGTH = 32;

function buf2hex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function hex2buf(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substring(i, i + 2), 16);
  }
  return bytes;
}

/**
 * Hash a new password with Argon2id.
 * Returns an encoded-hash string that can be stored verbatim.
 *
 * Rejects empty passwords explicitly — the underlying hash-wasm library
 * throws on empty input (correctly, since blank-password accounts are a
 * security hole), and we want a clearer error than a generic WASM throw.
 */
export async function hashPassword(password: string): Promise<string> {
  if (typeof password !== "string" || password.length === 0) {
    throw new Error("hashPassword: password must be a non-empty string");
  }
  const salt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
  // hash-wasm returns a PHC-style encoded hash like:
  //   $argon2id$v=19$m=19456,t=2,p=1$<salt-b64>$<hash-b64>
  // which already carries its own kdf parameters, so we just prefix it with a
  // scheme tag for forward compatibility with any future rotation.
  const encoded = await argon2id({
    password,
    salt,
    parallelism: ARGON2_PARALLELISM,
    memorySize: ARGON2_MEMORY_KIB,
    iterations: ARGON2_ITERATIONS,
    hashLength: ARGON2_HASH_LENGTH,
    outputType: "encoded",
  });
  return `argon2id:${encoded}`;
}

/**
 * Verify a password against a stored hash. Accepts either the new argon2id
 * format OR the legacy pbkdf2 format so users don't need to reset on rollout.
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (stored.startsWith("argon2id:")) {
    try {
      return await argon2Verify({ password, hash: stored.slice("argon2id:".length) });
    } catch {
      return false;
    }
  }
  // Legacy PBKDF2 — kept for existing users until they next log in.
  const parts = stored.split(":");
  if (parts[0] !== "pbkdf2" || parts.length !== 4) return false;
  const iterations = parseInt(parts[1], 10);
  if (!iterations || iterations < 10_000) return false; // Reject downgraded iteration counts
  const salt = hex2buf(parts[2]);
  const expectedHash = parts[3];

  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derivedBits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: salt.buffer as ArrayBuffer, iterations, hash: "SHA-256" },
    keyMaterial,
    KEY_LENGTH * 8,
  );
  return timingSafeEqual(buf2hex(derivedBits), expectedHash);
}

/**
 * Returns true when the stored hash is in a legacy format and should be
 * re-hashed with the current algorithm on next successful login.
 * Callers: after verifyPassword() returns true, check this and if true,
 * call hashPassword(plaintext) and UPDATE the user row.
 */
export function needsRehash(stored: string): boolean {
  return !stored.startsWith("argon2id:");
}

// Exported so callers that want to document the old iteration count can
// reference it; retained for auditing, not used on the hot path.
export const LEGACY_PBKDF2_ITERATIONS = PBKDF2_ITERATIONS;

/* ------------------------------------------------------------------ */
/* JWT tokens (HS256 with kid-based key ring)                          */
/* ------------------------------------------------------------------ */
/*
 * Key rotation model
 * ------------------
 * createJWT / verifyJWT accept EITHER:
 *   - a single string (legacy; backward compatible — no `kid` header is
 *     emitted, and verify only tries that one secret), OR
 *   - a string[] where element 0 is the CURRENT signing key and elements
 *     1..n are previous keys accepted for verification only. Tokens minted
 *     with an array carry a `kid` header naming their key so rotation is
 *     deterministic.
 *
 * Rotation playbook:
 *   1. Deploy with `JWT_SECRETS = [new, old]` — new tokens signed with `new`,
 *      old tokens still verify via `old`.
 *   2. Wait for access-token TTL (1h) + refresh TTL (7d) to elapse.
 *   3. Deploy with `JWT_SECRETS = [new]` — old key is dropped.
 *
 * The helpers `parseKeyRing` and `signingKeyOf` normalise both shapes so the
 * 11 existing call sites don't need to change unless they want to opt in.
 */

export type JwtKey = string | readonly string[];

const JWT_EXPIRY_SECONDS = 60 * 60; // 1 hour (short-lived; use refresh tokens for longer sessions)
const REFRESH_TOKEN_EXPIRY_SECONDS = 7 * 24 * 60 * 60; // 7 days

function parseKeyRing(key: JwtKey): { signing: string; verify: readonly string[]; hasKid: boolean } {
  if (typeof key === "string") {
    return { signing: key, verify: [key], hasKid: false };
  }
  if (!Array.isArray(key) || key.length === 0) {
    throw new Error("JWT key ring must contain at least one secret");
  }
  return { signing: key[0], verify: key, hasKid: true };
}

/** Stable kid derived from the secret (first 8 hex chars of SHA-256). */
async function kidFor(secret: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return buf2hex(digest).slice(0, 8);
}

function base64url(input: Uint8Array | string): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function base64urlDecode(input: string): Uint8Array {
  const padded = input + "==".slice(0, (4 - (input.length % 4)) % 4);
  const binary = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function hmacSign(message: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return base64url(new Uint8Array(sig));
}

async function hmacVerify(message: string, signature: string, secret: string): Promise<boolean> {
  const expected = await hmacSign(message, secret);
  return timingSafeEqual(expected, signature);
}

export interface JWTPayload {
  sub: string;
  role: string;
  email?: string;
  name?: string;
  storeSlug?: string;
  iat: number;
  exp: number;
}

export async function createJWT(
  payload: Omit<JWTPayload, "iat" | "exp">,
  key: JwtKey,
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: JWTPayload = {
    ...payload,
    iat: now,
    exp: now + JWT_EXPIRY_SECONDS,
  };
  const { signing, hasKid } = parseKeyRing(key);
  const headerJson = hasKid
    ? JSON.stringify({ alg: "HS256", typ: "JWT", kid: await kidFor(signing) })
    : '{"alg":"HS256","typ":"JWT"}';
  const header = base64url(headerJson);
  const body = base64url(JSON.stringify(fullPayload));
  const signature = await hmacSign(`${header}.${body}`, signing);
  return `${header}.${body}.${signature}`;
}

export async function verifyJWT(token: string, key: JwtKey): Promise<JWTPayload | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, body, signature] = parts;

  // Parse header to get kid (if present) so we can pick the right key.
  let headerObj: { alg?: string; typ?: string; kid?: string };
  try {
    headerObj = JSON.parse(new TextDecoder().decode(base64urlDecode(header)));
  } catch {
    return null;
  }
  if (headerObj.alg !== "HS256") return null;

  const { verify } = parseKeyRing(key);
  let matched = false;
  if (headerObj.kid) {
    // Only try the key whose kid matches (prevents confused-deputy where a
    // stray secret happens to HMAC-match a token it didn't sign).
    for (const candidate of verify) {
      if (await kidFor(candidate) === headerObj.kid) {
        matched = await hmacVerify(`${header}.${body}`, signature, candidate);
        if (matched) break;
      }
    }
  } else {
    // Legacy token without kid — try each key in the ring.
    for (const candidate of verify) {
      if (await hmacVerify(`${header}.${body}`, signature, candidate)) {
        matched = true;
        break;
      }
    }
  }
  if (!matched) return null;

  try {
    const payload = JSON.parse(new TextDecoder().decode(base64urlDecode(body))) as JWTPayload;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

/**
 * Create a longer-lived refresh token (7 days).
 * Contains only subject + role, not the full payload.
 */
export async function createRefreshToken(
  payload: Pick<JWTPayload, "sub" | "role">,
  key: JwtKey,
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload = {
    sub: payload.sub,
    role: payload.role,
    type: "refresh",
    iat: now,
    exp: now + REFRESH_TOKEN_EXPIRY_SECONDS,
  };
  const { signing, hasKid } = parseKeyRing(key);
  const headerJson = hasKid
    ? JSON.stringify({ alg: "HS256", typ: "JWT", kid: await kidFor(signing) })
    : '{"alg":"HS256","typ":"JWT"}';
  const header = base64url(headerJson);
  const body = base64url(JSON.stringify(fullPayload));
  const signature = await hmacSign(`${header}.${body}`, signing);
  return `${header}.${body}.${signature}`;
}

/**
 * Verify a refresh token. Returns the payload if valid, null otherwise.
 * Accepts a single secret or a key ring (see top-of-section notes).
 */
export async function verifyRefreshToken(
  token: string,
  key: JwtKey,
): Promise<{ sub: string; role: string } | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, body, signature] = parts;

  let headerObj: { alg?: string; typ?: string; kid?: string };
  try {
    headerObj = JSON.parse(new TextDecoder().decode(base64urlDecode(header)));
  } catch {
    return null;
  }
  if (headerObj.alg !== "HS256") return null;

  const { verify } = parseKeyRing(key);
  let matched = false;
  if (headerObj.kid) {
    for (const candidate of verify) {
      if (await kidFor(candidate) === headerObj.kid) {
        matched = await hmacVerify(`${header}.${body}`, signature, candidate);
        if (matched) break;
      }
    }
  } else {
    for (const candidate of verify) {
      if (await hmacVerify(`${header}.${body}`, signature, candidate)) {
        matched = true;
        break;
      }
    }
  }
  if (!matched) return null;

  try {
    const payload = JSON.parse(new TextDecoder().decode(base64urlDecode(body))) as {
      sub: string;
      role: string;
      type: string;
      exp: number;
    };
    if (payload.type !== "refresh") return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return { sub: payload.sub, role: payload.role };
  } catch {
    return null;
  }
}

/**
 * Parse a `JWT_SECRETS` env value into a key ring.
 *
 * The variable may be:
 *   - unset → falls back to JWT_SECRET (single-key mode)
 *   - a JSON array of strings, e.g. `["new","old"]`
 *   - a comma-separated list, e.g. `new,old`
 *
 * Returns the ring to pass into createJWT/verifyJWT. Element 0 is the current
 * signing key.
 */
export function resolveJwtKeyRing(env: Record<string, unknown>): JwtKey {
  const raw = String(env.JWT_SECRETS || "").trim();
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.every((x) => typeof x === "string" && x.length > 0)) {
        return parsed as string[];
      }
    } catch { /* fall through to CSV */ }
    const csv = raw.split(",").map((s) => s.trim()).filter(Boolean);
    if (csv.length > 0) return csv;
  }
  const single = String(env.JWT_SECRET || "");
  return single;
}

/**
 * SHA-256 hash a token string for server-side storage.
 * Used to store refresh token hashes without keeping the actual token.
 */
export async function hashToken(token: string): Promise<string> {
  const data = new TextEncoder().encode(token);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return buf2hex(hash);
}

/* ------------------------------------------------------------------ */
/* Rate Limiting (KV-backed with in-memory fallback)                   */
/* ------------------------------------------------------------------ */

const rateLimitMap = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 60_000; // 1 minute
const RATE_LIMIT_MAX_KEYS = 10_000; // eviction threshold

/**
 * KV-backed fixed-window rate limiter with in-memory fallback.
 * Uses KV for persistence across cold starts when available.
 * Falls back to in-memory sliding window when KV is not provided.
 */
export async function checkRateLimit(
  key: string,
  maxRequests: number = 10,
  windowMs: number = RATE_LIMIT_WINDOW_MS,
  kv?: KVNamespace,
): Promise<boolean> {
  // Use KV-backed fixed-window counter when available
  if (kv) {
    const bucket = Math.floor(Date.now() / windowMs);
    const kvKey = `rl:${key}:${bucket}`;
    const ttlSeconds = Math.ceil((windowMs * 2) / 1000); // 2x window for overlap

    const current = await kv.get(kvKey).catch(() => null);
    const count = current ? parseInt(current, 10) : 0;

    if (count >= maxRequests) {
      return false; // rate limited
    }

    // Await the increment — fire-and-forget here is unsafe on Workers because
    // the Worker may be torn down as soon as the response is sent, cancelling
    // in-flight KV writes and under-counting the rate-limit bucket.
    try {
      await kv.put(kvKey, String(count + 1), { expirationTtl: ttlSeconds });
    } catch (err) {
      console.error("[rate-limit:kv] put failed:", (err as Error)?.message || err);
    }
    return true;
  }

  // In-memory fallback (per-worker instance)
  const now = Date.now();

  // Evict stale keys when map gets too large
  if (rateLimitMap.size > RATE_LIMIT_MAX_KEYS) {
    for (const [k, timestamps] of rateLimitMap) {
      if (timestamps.every((ts) => now - ts >= windowMs)) {
        rateLimitMap.delete(k);
      }
    }
  }

  const timestamps = rateLimitMap.get(key) || [];
  const valid = timestamps.filter((ts) => now - ts < windowMs);
  if (valid.length >= maxRequests) {
    rateLimitMap.set(key, valid);
    return false; // rate limited
  }
  valid.push(now);
  rateLimitMap.set(key, valid);
  return true; // allowed
}

/**
 * Rate limit tiers for different endpoint categories.
 * Returns the appropriate limit for a given route path and method.
 */
export function getRateLimitTier(path: string, method: string): { key: string; max: number } | null {
  // Auth endpoints already have their own rate limits
  if (path.startsWith("/auth/")) return null;
  // Checkout already rate limited
  if (path === "/checkout") return null;

  // Asset uploads: 10/min
  if (path.startsWith("/seller/assets") && (method === "POST" || method === "PUT")) {
    return { key: "upload", max: 10 };
  }

  // KYC submissions: 5/min
  if (path.startsWith("/kyc/submit") || path.startsWith("/seller/kyc")) {
    if (method === "POST" || method === "PUT") {
      return { key: "kyc", max: 5 };
    }
  }

  // KYC document uploads: 10/min
  if (path.startsWith("/kyc/upload")) {
    return { key: "kyc_upload", max: 10 };
  }

  // Admin endpoints: 300/min
  if (path.startsWith("/admin")) {
    return { key: "admin", max: 300 };
  }

  // Authenticated write operations: 60/min
  if (method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE") {
    return { key: "write", max: 60 };
  }

  // Public read endpoints: 200/min
  if (method === "GET") {
    return { key: "read", max: 200 };
  }

  return null;
}

/* ------------------------------------------------------------------ */
/* Input Sanitization                                                  */
/* ------------------------------------------------------------------ */

/** Strip basic XSS vectors from user input */
export function sanitizeInput(input: string): string {
  return input
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .replace(/\//g, "&#x2F;");
}

/** Sanitize a plain text field (strips HTML tags but preserves line breaks) */
export function sanitizeText(input: string): string {
  return input.replace(/<[^>]*>/g, "").trim();
}

/** Validate email format (requires TLD of at least 2 chars) */
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

/* ------------------------------------------------------------------ */
/* CSP & Security Headers Middleware                                    */
/* ------------------------------------------------------------------ */

/**
 * Generate a per-request nonce for CSP script-src.
 * Uses crypto.randomUUID() which is available in Workers runtime.
 */
function generateNonce(): string {
  return crypto.randomUUID();
}

export function securityHeaders() {
  return async (context: Context, next: () => Promise<void>) => {
    // Generate a per-request nonce and store it for downstream use
    const nonce = generateNonce();
    context.set("cspNonce", nonce);

    await next();

    // Build CSP directives with per-request nonce
    const cspDirectives = [
      "default-src 'self'",
      `script-src 'self' 'nonce-${nonce}' https://challenges.cloudflare.com https://static.cloudflareinsights.com https://accounts.google.com https://apis.google.com`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",
      "img-src 'self' data: blob: https://*.r2.dev https://*.cloudflare.com https://*.googleusercontent.com",
      "connect-src 'self' https://*.cloudflare.com https://cloudflareinsights.com https://accounts.google.com https://oauth2.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      `frame-src https://challenges.cloudflare.com https://accounts.google.com`,
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self' https://pay.ozow.com",
      "upgrade-insecure-requests",
      "report-uri /csp-report",
    ].join("; ");

    // Enforce CSP (violations are blocked and reported)
    context.res.headers.set("Content-Security-Policy", cspDirectives);

    // Additional security headers
    context.res.headers.set("X-Content-Type-Options", "nosniff");
    context.res.headers.set("X-Frame-Options", "DENY");
    context.res.headers.set("X-XSS-Protection", "1; mode=block");
    context.res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    context.res.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
    context.res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    // Instruct AI indexers to stay out — applied to every response, including short-circuits
    // (403 bot blocks, 429 rate-limits, 413 oversize bodies), which is why it lives here
    // rather than a separate middleware that runs after next().
    context.res.headers.set("X-Robots-Tag", "noai, noimageai, noindex, nosnippet");
  };
}

/* ------------------------------------------------------------------ */
/* Cloudflare Turnstile verification                                   */
/* ------------------------------------------------------------------ */

const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/**
 * Verify a Cloudflare Turnstile token server-side.
 * Returns true if the token is valid, false otherwise.
 * If TURNSTILE_SECRET_KEY is not set, verification is skipped (dev mode).
 */
export async function verifyTurnstile(
  token: string | null | undefined,
  secretKey: string | undefined,
  remoteIp?: string,
): Promise<boolean> {
  // Skip verification in dev mode (no secret key configured)
  if (!secretKey) {
    console.warn("[security] TURNSTILE_SECRET_KEY not set — CAPTCHA verification disabled");
    return true;
  }
  if (!token) return false;

  // If the frontend couldn't load the Turnstile widget, fail closed —
  // attackers can forge this token to bypass CAPTCHA entirely
  if (token === "turnstile-timeout") {
    console.warn("[security] Turnstile widget timed out on client — rejecting (fail closed)");
    return false;
  }

  try {
    const formData = new URLSearchParams();
    formData.append("secret", secretKey);
    formData.append("response", token);
    if (remoteIp) formData.append("remoteip", remoteIp);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(TURNSTILE_VERIFY_URL, {
      method: "POST",
      body: formData,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: controller.signal,
    });

    clearTimeout(timeout);
    const result = (await response.json()) as { success: boolean };
    return result.success === true;
  } catch (err) {
    // On timeout or network error, fail closed to prevent bypass
    console.error("[Turnstile] Verification failed (rejecting — fail closed):", err);
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Anti-Crawler: Known Bot User-Agent Blocklist                        */
/* ------------------------------------------------------------------ */

const BLOCKED_BOT_PATTERNS = [
  // AI training / content scrapers
  "gptbot", "chatgpt-user", "oai-searchbot", "google-extended",
  "claudebot", "claude-web", "anthropic-ai", "cohere-ai",
  "ccbot", "commoncrawl",
  "perplexitybot", "youbot", "diffbot",
  "bytespider", "bytedance", "applebot-extended", "amazonbot",
  "meta-externalagent", "facebookexternalhit",
  "ia_archiver", "megabot", "webzio-extended", "imagesiftbot",
  // Scraping SaaS tools
  "firecrawl", "scrapingbee", "scrapfly", "brightdata", "oxylabs",
  "ahrefsbot", "semrushbot", "dotbot", "mj12bot",
  "dataforseobot", "serpstatbot", "blexbot",
  "petalbot", "rogerbot",
  // Additional scrapers & AI tools
  "crawlbase", "zenrows", "webscrapingapi", "scrapingdog",
  "spiderbothnl", "baiduspider", "sogou", "yandeximages",
  "turnitin", "grammarly", "querying",
  "jinaai", "reader.jina", "fir-",
  // Headless browsers / automation
  "headlesschrome", "phantomjs", "playwright", "puppeteer",
  // Selenium / WebDriver markers
  "selenium", "webdriver",
  // Raw HTTP clients (not real browsers)
  "python-requests", "python-httpx", "python-urllib",
  "go-http-client", "node-fetch", "axios/", "got/",
  "scrapy", "httpclient", "wget/", "curl/", "libwww",
];

/**
 * Returns true if the User-Agent matches a known AI crawler or scraping tool.
 * Missing UA is treated as a bot (returns true).
 */
export function isKnownBot(userAgent: string | null | undefined): boolean {
  if (!userAgent) return true;
  const ua = userAgent.toLowerCase();
  return BLOCKED_BOT_PATTERNS.some((p) => ua.includes(p));
}

/**
 * KV-aware variant of isKnownBot. In addition to the static BLOCKED_BOT_PATTERNS
 * list, consults a KV-stored JSON array under `bot_patterns:extra` so admins
 * can add new bot UA substrings without a deploy.
 *
 * The KV read is wrapped in try/catch so a KV outage can never cause a hot
 * request path to 500 — we fall back to the static list.
 */
export async function isKnownBotWithKv(
  userAgent: string | null | undefined,
  kv?: KVNamespace,
): Promise<boolean> {
  if (isKnownBot(userAgent)) return true;
  if (!kv || !userAgent) return false;
  try {
    const extra = await kv.get("bot_patterns:extra", { type: "json" });
    if (!Array.isArray(extra)) return false;
    const ua = userAgent.toLowerCase();
    return extra.some((p) => typeof p === "string" && p.length > 0 && ua.includes(p.toLowerCase()));
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Anti-Crawler: Bot Fingerprint Detection via HTTP Headers            */
/* ------------------------------------------------------------------ */

/**
 * Detects non-browser clients by analysing request headers.
 * Real browsers always send Accept-Language and meaningful Accept headers.
 * Returns true when the request looks like a bot/scraper.
 */
export function detectBotFingerprint(headers: Headers): boolean {
  const ua = headers.get("user-agent") || "";
  const acceptLang = headers.get("accept-language");
  const accept = headers.get("accept") || "";

  if (!ua) return true;          // No User-Agent at all
  if (ua.length < 15) return true; // Suspiciously short UA (e.g. "curl/7.x")
  // Raw HTTP clients typically send Accept: */* with no Accept-Language
  if (accept === "*/*" && !acceptLang) return true;
  // Headless Chromium / WebDriver markers
  if (/HeadlessChrome|webdriver|Selenium|Puppeteer|Playwright/i.test(ua)) return true;
  // SEC-CH-UA header is missing in many bots but present in modern browsers
  // However, not all legitimate HTTP requests have it (e.g., older browsers)
  // so we only combine it with other signals — handled above

  return false;
}

/* ------------------------------------------------------------------ */
/* Anti-Crawler: KV-Backed Persistent IP Blocklist                     */
/* ------------------------------------------------------------------ */

/**
 * Check if an IP is in the persistent KV blocklist.
 * Keys are stored with prefix "bot_block:" and auto-expire via KV TTL.
 */
export async function isIpBlocked(ip: string, kv: KVNamespace): Promise<boolean> {
  const val = await kv.get(`bot_block:${ip}`);
  return val !== null;
}

/**
 * Add an IP to the persistent KV blocklist with a given TTL (default 24 hours).
 * The reason string is stored as the value for audit purposes.
 */
export async function blockIp(
  ip: string,
  kv: KVNamespace,
  reason: string,
  ttlSeconds = 86_400,
): Promise<void> {
  await kv.put(`bot_block:${ip}`, reason, { expirationTtl: ttlSeconds });
}

/* ------------------------------------------------------------------ */
/* Anti-Crawler: Request Velocity (Burst) Detection                    */
/* ------------------------------------------------------------------ */

const velocityMap = new Map<string, number[]>();

/**
 * Sliding-window velocity check: returns false (i.e. too fast) if the IP
 * makes more than maxRequests within windowMs milliseconds.
 * Uses KV when available for persistence across cold starts,
 * falls back to in-memory per-worker-instance.
 */
export async function checkRequestVelocity(
  ip: string,
  windowMs = 5_000,
  maxRequests = 15,
  kv?: KVNamespace,
): Promise<boolean> {
  // KV-backed burst detection
  if (kv) {
    const bucket = Math.floor(Date.now() / windowMs);
    const kvKey = `vel:${ip}:${bucket}`;
    const ttlSeconds = Math.ceil((windowMs * 2) / 1000);

    const current = await kv.get(kvKey).catch(() => null);
    const count = current ? parseInt(current, 10) : 0;

    if (count >= maxRequests) {
      return false; // velocity exceeded
    }

    kv.put(kvKey, String(count + 1), { expirationTtl: ttlSeconds })
      .catch((err) => console.error("[velocity:kv] put failed:", err?.message || err));
    return true;
  }

  // In-memory fallback
  const now = Date.now();
  const prev = (velocityMap.get(ip) || []).filter((ts) => now - ts < windowMs);
  prev.push(now);
  velocityMap.set(ip, prev);
  return prev.length <= maxRequests; // false → velocity exceeded
}

/* ------------------------------------------------------------------ */
/* Anti-Crawler: Tarpitting (Artificial Delay for Bots)               */
/* ------------------------------------------------------------------ */

/**
 * Wastes a crawler's connection slot by sleeping for `ms` milliseconds.
 * In Cloudflare Workers, setTimeout is wall-clock time (not CPU time),
 * so this does not count against the CPU time limit.
 */
export async function tarpit(ms = 2_000): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/* ------------------------------------------------------------------ */
/* Anti-Crawler: Structured Security Event Logging                     */
/* ------------------------------------------------------------------ */

type SecurityEvent =
  | "bot_ua_blocked"
  | "ip_blocked"
  | "honeypot_triggered"
  | "fingerprint_blocked"
  | "velocity_blocked";

/**
 * Emit a structured JSON security event to console.
 * In Cloudflare Workers these appear in Workers Logs / Logpush,
 * enabling dashboards and automated alerting.
 */
export function logSecurityEvent(
  event: SecurityEvent,
  ip: string,
  ua: string,
  path: string,
  details?: string,
): void {
  console.log(
    JSON.stringify({
      type: "SECURITY",
      event,
      ip,
      ua: ua.slice(0, 120),
      path,
      details,
      ts: new Date().toISOString(),
    }),
  );
}

/* ------------------------------------------------------------------ */
/* Audit Logging                                                       */
/* ------------------------------------------------------------------ */

export async function auditLog(
  db: D1Database,
  adminId: string,
  action: string,
  targetType?: string,
  targetId?: string,
  details?: string,
  ip?: string,
  userAgent?: string,
): Promise<void> {
  try {
    const fullDetails = JSON.stringify({
      ...(details ? { note: details } : {}),
      ...(ip ? { ip } : {}),
      ...(userAgent ? { ua: userAgent?.slice(0, 120) } : {}),
    });
    await db
      .prepare(
        `INSERT INTO audit_log (id, admin_id, action, target_type, target_id, details)
         VALUES (lower(hex(randomblob(16))), ?1, ?2, ?3, ?4, ?5)`,
      )
      .bind(adminId, action, targetType || null, targetId || null, fullDetails)
      .run();
  } catch (err) {
    console.error("[AUDIT] Failed to write audit log:", err);
  }
}
