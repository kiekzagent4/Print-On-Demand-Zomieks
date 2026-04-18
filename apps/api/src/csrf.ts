/**
 * CSRF protection.
 *
 * Auth is cookie-based (HttpOnly SameSite=Lax). SameSite=Lax already blocks
 * cross-site POST/PUT/PATCH/DELETE from forms in evil.com, but it is not a
 * complete defence on its own:
 *   - Older browsers & some privacy tools don't enforce SameSite.
 *   - GET requests with side-effects (discouraged but they exist) are still
 *     sent with Lax cookies on top-level navigations.
 *   - A same-site subdomain (e.g. a compromised Cloudflare Pages preview) can
 *     mount a same-site attack.
 *
 * This middleware enforces an **Origin / Referer allow-list** on every cookie-
 * authenticated state-changing request. Cross-site attacks from an attacker's
 * page will carry a foreign Origin header and be rejected with 403.
 *
 * Why not double-submit tokens?
 * -----------------------------
 * Double-submit tokens would require threading a CSRF token through every
 * fetch() call in the React app — a large, error-prone refactor. Origin/
 * Referer checks give comparable protection for a fraction of the churn, are
 * the approach recommended by OWASP when SameSite cookies are in use, and can
 * be upgraded to double-submit later without changing the threat model.
 *
 * Exemptions
 * ----------
 * - Payment webhooks from Ozow / refund callbacks — no browser Origin.
 * - Turnstile CSP report endpoint — no Origin.
 * - GET/HEAD/OPTIONS — not state-changing.
 * - Requests with a Bearer token (mobile/3rd party) — not cookie-authed, so
 *   they can't be CSRF'd in the browser sense.
 */

import type { Context, Next } from "hono";

/** Fully-qualified origins that are allowed to mutate state. */
const ALLOWED_PROD_ORIGINS = new Set([
  "https://zomieks.com",
  "https://www.zomieks.com",
  "https://zomieks-pod.pages.dev",
]);
const ALLOWED_DEV_ORIGINS = new Set([
  "http://localhost:5173",
  "http://localhost:4173",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:4173",
]);

/** Suffix-matched trusted dev container origins (Codespaces / Gitpod / CSB). */
const TRUSTED_HOST_SUFFIXES = [
  ".app.github.dev",
  ".github.dev",
  ".gitpod.io",
  ".csb.app",
  ".codesandbox.io",
];

/** Paths that accept server-to-server POSTs and must skip CSRF. */
const EXEMPT_PREFIXES = [
  "/payments/ozow-webhook",
  "/payments/ozow-refund-webhook",
  "/billing/ozow-webhook",
  "/storefront/domain-webhook",
  "/fulfillment/", // partner callbacks
  "/partner/webhooks/",
  "/csp-report",
];

/**
 * Auth cookie names that mark a request as cookie-authenticated. Kept as an
 * explicit list so adding a new auth cookie requires a deliberate entry here
 * rather than silently falling through the CSRF gate because a regex missed it.
 */
const AUTH_COOKIE_NAMES = [
  "zomieks_access",
  "zomieks_refresh",
  "zomieks_partner",
  "zomieks_partner_refresh",
  "zomieks_admin",
];

function hasAuthCookie(cookieHeader: string): boolean {
  if (!cookieHeader) return false;
  // Defensive cookie split — cookies are `name=value; name=value`. We compare
  // the name token (before the first `=`) explicitly rather than substring-
  // matching to avoid a payload like `xzomieks_access=...` sneaking past.
  for (const raw of cookieHeader.split(";")) {
    const eq = raw.indexOf("=");
    if (eq < 0) continue;
    const name = raw.slice(0, eq).trim();
    if (AUTH_COOKIE_NAMES.includes(name)) return true;
  }
  return false;
}

function isOriginTrusted(origin: string): boolean {
  try {
    const url = new URL(origin);
    const normalised = `${url.protocol}//${url.host}`;
    if (ALLOWED_PROD_ORIGINS.has(normalised)) return true;
    if (ALLOWED_DEV_ORIGINS.has(normalised)) return true;
    return TRUSTED_HOST_SUFFIXES.some((suf) => url.hostname.endsWith(suf));
  } catch {
    return false;
  }
}

export async function csrfGuard(context: Context, next: Next): Promise<Response | void> {
  const method = context.req.method;
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return next();

  const path = context.req.path;
  if (EXEMPT_PREFIXES.some((p) => path.startsWith(p))) return next();

  // Bearer-token requests aren't cookie-authed, so CSRF isn't applicable.
  // (The endpoint still enforces JWT verification on its own.)
  const auth = context.req.header("authorization") || "";
  if (auth.startsWith("Bearer ")) return next();

  // If there's no auth cookie, there's nothing to CSRF — the request is
  // either unauthenticated or already rejected downstream.
  const cookieHeader = context.req.header("cookie") || "";
  if (!hasAuthCookie(cookieHeader)) return next();

  const origin = context.req.header("origin") || "";
  const referer = context.req.header("referer") || "";
  const source = origin || referer;
  if (!source) {
    return context.json(
      { error: "Missing Origin/Referer on cookie-authenticated request." },
      403,
    );
  }
  if (!isOriginTrusted(source)) {
    console.warn(
      `[csrf] rejected ${method} ${path} from origin="${origin}" referer="${referer.slice(0, 80)}"`,
    );
    return context.json({ error: "Cross-site request rejected." }, 403);
  }
  return next();
}
