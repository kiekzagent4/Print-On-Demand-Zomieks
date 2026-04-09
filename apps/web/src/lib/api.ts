/**
 * Centralised API base URL resolution.
 *
 * In development we route EVERY request through the Vite dev-server proxy
 * ("/api" → http://127.0.0.1:8787) so the browser NEVER makes a cross-origin
 * request.  This side-steps CORS issues, port-forwarding visibility problems
 * in Codespaces, and URL-detection edge-cases.
 *
 * Priority:
 *  1. Explicit env var  →  VITE_API_BASE_URL  (set in production builds)
 *  2. Dev proxy          →  "/api"  (same-origin, Vite rewrites to the API)
 */

function detectApiBase(): string {
  // 1. Explicit env var always wins (production / custom setups)
  const envUrl = import.meta.env.VITE_API_BASE_URL;
  if (envUrl) return envUrl.replace(/\/$/, "");

  // 2. In development, use same-origin Vite proxy path.
  //    vite.config.ts has:  "/api" → http://127.0.0.1:8787  (prefix stripped)
  return "/api";
}

/** The resolved API base URL (no trailing slash). */
export const API_BASE: string = detectApiBase();

/**
 * Global fetch interceptor: auto-adds credentials: "include" to all requests
 * targeting the API, so HttpOnly auth cookies are always sent.
 */
const _originalFetch = globalThis.fetch;
globalThis.fetch = function patchedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const isApiRequest = url.startsWith(API_BASE) || url.startsWith("/api");
  if (isApiRequest && !init?.credentials) {
    return _originalFetch(input, { ...init, credentials: "include" });
  }
  return _originalFetch(input, init);
};

/**
 * Resolve a relative asset URL to an absolute one using the API base.
 * Use this everywhere product/media images are rendered.
 */
export function resolveAssetUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("http") || url.startsWith("data:") || url.startsWith("blob:")) return url;
  if (url.startsWith("/api")) return url;
  return `${API_BASE}${url.startsWith("/") ? "" : "/"}${url}`;
}

/**
 * Authenticated fetch wrapper using HttpOnly cookies.
 *
 * Use this for ALL authenticated API calls. It:
 * 1. Sends cookies automatically via credentials: "include"
 * 2. On 403 "Forbidden for current role", refreshes the token and retries once
 * 3. Returns the final response (or redirects to login if fully expired)
 */
let _refreshPromise: Promise<boolean> | null = null;

export async function authFetch(
  url: string,
  init?: RequestInit,
): Promise<Response> {
  const headers = new Headers(init?.headers);
  if (!headers.has("Content-Type") && init?.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");

  // Add request timeout (30 seconds) to prevent hanging requests
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30_000);
  try {
    const res = await fetch(url, { ...init, headers, credentials: "include", signal: init?.signal || controller.signal });
    clearTimeout(timeoutId);

    if (res.status !== 403) return res;

  // 403 — try to refresh the token via cookie (deduplicate concurrent refreshes)
  if (!_refreshPromise) {
    _refreshPromise = (async () => {
      try {
        const r = await fetch(`${API_BASE}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
          credentials: "include",
        });
        return r.ok;
      } catch {
        return false;
      }
    })();
  }

  const refreshed = await _refreshPromise;
  _refreshPromise = null;

  if (!refreshed) return res; // refresh failed, return original 403

  // Retry with fresh cookie (set by the refresh response)
  const retryHeaders = new Headers(init?.headers);
  if (!retryHeaders.has("Content-Type") && init?.body) retryHeaders.set("Content-Type", "application/json");
  return fetch(url, { ...init, headers: retryHeaders, credentials: "include" });
  } finally {
    clearTimeout(timeoutId);
  }
}
