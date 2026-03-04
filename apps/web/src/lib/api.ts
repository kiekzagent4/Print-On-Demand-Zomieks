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
