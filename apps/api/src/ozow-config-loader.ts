/**
 * Ozow configuration loader.
 *
 * The admin settings page is the single source of truth for Ozow credentials
 * (site code, private key, API key, test/live mode). Values are stored in the
 * D1 `sys_settings` table and loaded on the first request per isolate. A TTL
 * (see `ozow-config-cache.ts`) forces periodic refresh so admin edits take
 * effect without needing a redeploy.
 *
 * ─────────────────────────────────────────────────────────────────────
 * Why this module mutates `context.env`
 * ─────────────────────────────────────────────────────────────────────
 * Ozow credentials are read from `env.OZOW_SITE_CODE` / `env.OZOW_PRIVATE_KEY`
 * / `env.OZOW_API_KEY` / `env.OZOW_IS_TEST` by ~20 route handlers across the
 * codebase. Rather than refactor every consumer to call an accessor, this
 * loader writes the DB-sourced values back onto `context.env` so existing
 * handlers continue to Just Work.
 *
 * This is an explicit, documented pattern — NOT something to emulate for other
 * config. If you are adding new Ozow-related code, prefer `getOzowConfig(env)`
 * below; it returns the same values without relying on the mutation side
 * effect.
 */

import type { Context, Next } from "hono";
import {
  isOzowConfigLoaded,
  markOzowConfigLoaded,
} from "./ozow-config-cache";

type OzowConfig = {
  siteCode: string;
  privateKey: string;
  apiKey: string;
  isTest: boolean;
};

/**
 * Module-scoped cache; updated every time we reload from D1. Only trusted
 * when `isOzowConfigLoaded()` agrees — otherwise the TTL has expired and
 * the value may be stale, so we fall through to the env bindings.
 */
let cached: OzowConfig | null = null;

/**
 * Read the current Ozow config.
 *
 * Prefers the module cache when it's still within the TTL window (see
 * ozow-config-cache.ts). Falls back to the Worker `env` bindings — which
 * the middleware overwrites on every reload — so stale credentials can't
 * survive a test↔live toggle beyond the configured TTL.
 */
export function getOzowConfig(env: Record<string, unknown>): OzowConfig {
  if (cached && isOzowConfigLoaded()) return cached;
  return {
    siteCode: String(env.OZOW_SITE_CODE || ""),
    privateKey: String(env.OZOW_PRIVATE_KEY || ""),
    apiKey: String(env.OZOW_API_KEY || ""),
    isTest: env.OZOW_IS_TEST !== "false",
  };
}

/**
 * Middleware: loads Ozow config from D1's `sys_settings` table, refreshing
 * every TTL-window (see ozow-config-cache.ts) so admin toggles propagate to
 * every isolate within bounded time. Writes the values onto `context.env`
 * so existing handlers that read `env.OZOW_*` Just Work.
 */
export async function loadOzowConfig(context: Context, next: Next): Promise<void> {
  if (isOzowConfigLoaded()) return next();
  const env = context.env as Record<string, unknown>;
  const database = (context.env as { DB?: D1Database }).DB;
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
      // Strict check: only boolean false (or legacy string "false") means live mode.
      const isTest = cfg.ozow_is_test !== false && cfg.ozow_is_test !== "false";

      // Pick test or live credentials based on the admin toggle.
      const siteCode = String((isTest ? cfg.ozow_test_site_code : cfg.ozow_live_site_code) || "");
      const privateKey = String((isTest ? cfg.ozow_test_private_key : cfg.ozow_live_private_key) || "");
      const apiKey = String((isTest ? cfg.ozow_test_api_key : cfg.ozow_live_api_key) || "");

      // Admin panel is the single source of truth, so we ALWAYS overwrite env
      // (even with empty strings) to prevent a stale wrangler secret from the
      // wrong mode from leaking through.
      env.OZOW_SITE_CODE = siteCode;
      env.OZOW_PRIVATE_KEY = privateKey;
      env.OZOW_API_KEY = apiKey;
      env.OZOW_IS_TEST = isTest ? "true" : "false";
      cached = { siteCode, privateKey, apiKey, isTest };

      console.log(
        `[ozow-config] Loaded from D1 (mode: ${isTest ? "test" : "live"}, siteCode: ${siteCode.slice(0, 4)}...)`,
      );
    }
  } catch (e) {
    console.warn("[ozow-config] Failed to load from D1:", (e as Error)?.message || e);
  }
  markOzowConfigLoaded();
  await next();
}
