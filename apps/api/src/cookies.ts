import type { Context } from "hono";

/**
 * Cookie configuration for auth tokens.
 * Production: Domain=.zomieks.com so cookies work across www + api subdomains.
 * Development: no Domain restriction (localhost).
 */

const ACCESS_COOKIE = "zomieks_access";
const REFRESH_COOKIE = "zomieks_refresh";
const ACCESS_MAX_AGE = 60 * 60; // 1 hour
const REFRESH_MAX_AGE = 7 * 24 * 60 * 60; // 7 days

function isProduction(env: Record<string, unknown>): boolean {
  const siteUrl = String(env.SITE_BASE_URL || "");
  return siteUrl.includes("zomieks.com");
}

function cookieOptions(env: Record<string, unknown>, maxAge: number): string {
  const prod = isProduction(env);
  const parts = [
    `Max-Age=${maxAge}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (prod) {
    parts.push("Secure");
    parts.push("Domain=.zomieks.com");
  }
  return parts.join("; ");
}

export function setAuthCookies(
  context: Context,
  accessToken: string,
  refreshToken: string,
): void {
  const env = context.env as Record<string, unknown>;
  context.header("Set-Cookie", `${ACCESS_COOKIE}=${accessToken}; ${cookieOptions(env, ACCESS_MAX_AGE)}`, { append: true });
  context.header("Set-Cookie", `${REFRESH_COOKIE}=${refreshToken}; ${cookieOptions(env, REFRESH_MAX_AGE)}`, { append: true });
}

export function clearAuthCookies(context: Context): void {
  const env = context.env as Record<string, unknown>;
  const clearOpts = cookieOptions(env, 0);
  context.header("Set-Cookie", `${ACCESS_COOKIE}=; ${clearOpts}`, { append: true });
  context.header("Set-Cookie", `${REFRESH_COOKIE}=; ${clearOpts}`, { append: true });
}

/** Parse a specific cookie from the Cookie header */
function parseCookie(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? match[1] : undefined;
}

export function getAccessTokenFromCookie(context: Context): string | undefined {
  return parseCookie(context.req.header("cookie"), ACCESS_COOKIE);
}

export function getRefreshTokenFromCookie(context: Context): string | undefined {
  return parseCookie(context.req.header("cookie"), REFRESH_COOKIE);
}

/* ------------------------------------------------------------------ */
/* Partner auth cookies                                                */
/* ------------------------------------------------------------------ */

const PARTNER_COOKIE = "zomieks_partner";
const PARTNER_MAX_AGE = 60 * 60; // 1 hour (matches JWT expiry)

export function setPartnerCookie(context: Context, token: string): void {
  const env = context.env as Record<string, unknown>;
  context.header("Set-Cookie", `${PARTNER_COOKIE}=${token}; ${cookieOptions(env, PARTNER_MAX_AGE)}`, { append: true });
}

export function clearPartnerCookie(context: Context): void {
  const env = context.env as Record<string, unknown>;
  context.header("Set-Cookie", `${PARTNER_COOKIE}=; ${cookieOptions(env, 0)}`, { append: true });
}

export function getPartnerTokenFromCookie(context: Context): string | undefined {
  return parseCookie(context.req.header("cookie"), PARTNER_COOKIE);
}
