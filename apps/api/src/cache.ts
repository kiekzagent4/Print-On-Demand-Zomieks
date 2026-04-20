/**
 * Cloudflare Workers Cache API middleware for Hono.
 * Caches public GET responses at the edge to reduce D1/R2 load.
 */

import type { Context, MiddlewareHandler } from "hono";

// Cloudflare Workers extends CacheStorage with a `default` property
declare const caches: CacheStorage & { default: Cache };

/** Paths that should be cached at the edge (public, unauthenticated GET routes) */
const CACHEABLE_PATTERNS: { pattern: RegExp; ttl: number }[] = [
  { pattern: /^\/stores\/[^/]+$/, ttl: 60 },           // Storefront data
  { pattern: /^\/stores\/[^/]+\/products/, ttl: 60 },   // Store products
  { pattern: /^\/pricing-settings$/, ttl: 300 },        // Pricing config
  { pattern: /^\/policies$/, ttl: 3600 },               // Platform policies
  { pattern: /^\/sitemap\.xml$/, ttl: 3600 },           // Sitemap
  { pattern: /^\/robots\.txt$/, ttl: 3600 },            // Robots
  { pattern: /^\/assets\/[^/]+$/, ttl: 86400 },         // R2 assets (immutable)
];

/**
 * Auth-bearing cookie names. If any of these are present on the request we
 * skip the edge cache entirely — the app uses cookie auth (no bearer tokens),
 * so an `Authorization` header check alone would let an authed response be
 * served back to an anon user (or vice versa). Keep this list in sync with
 * `apps/api/src/cookies.ts`.
 */
const AUTH_COOKIE_NAMES = ["zomieks_access", "zomieks_refresh", "zomieks_partner"];

function hasAuthCookie(cookieHeader: string | undefined): boolean {
  if (!cookieHeader) return false;
  for (const name of AUTH_COOKIE_NAMES) {
    if (cookieHeader.includes(`${name}=`)) return true;
  }
  return false;
}

function getCacheTtl(path: string): number | null {
  for (const { pattern, ttl } of CACHEABLE_PATTERNS) {
    if (pattern.test(path)) return ttl;
  }
  return null;
}

/**
 * Edge cache middleware using Cloudflare Workers Cache API.
 * Only caches GET requests without Authorization headers.
 */
export function edgeCacheMiddleware(): MiddlewareHandler {
  return async (context: Context, next: () => Promise<void>) => {
    // Only cache GET requests
    if (context.req.method !== "GET") {
      await next();
      return;
    }

    // Skip caching for authenticated requests. The app uses cookie auth, so
    // both bearer tokens *and* auth cookies must disqualify a request from
    // reading or populating the shared edge cache.
    if (context.req.header("Authorization") || hasAuthCookie(context.req.header("cookie"))) {
      await next();
      return;
    }

    const path = new URL(context.req.url).pathname;
    const ttl = getCacheTtl(path);

    // Not a cacheable route
    if (ttl === null) {
      await next();
      return;
    }

    // Check the Cloudflare Cache API
    const cache = caches.default;
    const cacheKey = new Request(context.req.url, { method: "GET" });
    const cachedResponse = await cache.match(cacheKey);

    if (cachedResponse) {
      // Clone cached response and feed it through Hono's middleware chain
      // so downstream middleware (security headers, CORS) still applies.
      const response = new Response(cachedResponse.body, cachedResponse);
      response.headers.set("X-Cache-Status", "HIT");
      context.res = response;
      return;
    }

    // Cache miss — proceed to handler
    await next();

    // Only cache successful responses
    const response = context.res;
    if (response.status === 200) {
      const cloned = response.clone();
      // Set cache headers if not already set
      const headers = new Headers(cloned.headers);
      if (!headers.has("Cache-Control")) {
        headers.set("Cache-Control", `public, s-maxage=${ttl}, stale-while-revalidate=${ttl * 5}`);
      }
      headers.set("X-Cache-Status", "MISS");
      headers.set("Vary", "Accept-Encoding, Cookie");

      const cacheResponse = new Response(cloned.body, {
        status: cloned.status,
        statusText: cloned.statusText,
        headers,
      });

      // Store in edge cache (non-blocking)
      context.executionCtx.waitUntil(cache.put(cacheKey, cacheResponse));

      // Add cache status header to the original response
      context.res.headers.set("X-Cache-Status", "MISS");
    }
  };
}
