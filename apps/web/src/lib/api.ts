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
 * Authenticated fetch wrapper that auto-refreshes JWT on 403.
 *
 * Use this for ALL authenticated API calls. It:
 * 1. Reads the current token from localStorage
 * 2. Makes the request
 * 3. On 403 "Forbidden for current role", refreshes the token and retries once
 * 4. Returns the final response (or redirects to login if fully expired)
 */
let _refreshPromise: Promise<string | null> | null = null;

export async function authFetch(
  url: string,
  init?: RequestInit,
): Promise<Response> {
  const token = localStorage.getItem("zomieks_token");
  const headers = new Headers(init?.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (!headers.has("Content-Type") && init?.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");

  const res = await fetch(url, { ...init, headers });

  if (res.status !== 403) return res;

  // 403 — try to refresh the token (deduplicate concurrent refreshes)
  if (!_refreshPromise) {
    _refreshPromise = (async () => {
      const refreshToken = localStorage.getItem("zomieks_refresh_token");
      if (!refreshToken) return null;
      try {
        const r = await fetch(`${API_BASE}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });
        if (!r.ok) return null;
        const data = (await r.json()) as { token?: string };
        if (data.token) {
          localStorage.setItem("zomieks_token", data.token);
          return data.token;
        }
        return null;
      } catch {
        return null;
      }
    })();
  }

  const newToken = await _refreshPromise;
  _refreshPromise = null;

  if (!newToken) return res; // refresh failed, return original 403

  // Retry with fresh token
  const retryHeaders = new Headers(init?.headers);
  retryHeaders.set("Authorization", `Bearer ${newToken}`);
  if (!retryHeaders.has("Content-Type") && init?.body) retryHeaders.set("Content-Type", "application/json");
  return fetch(url, { ...init, headers: retryHeaders });
}
