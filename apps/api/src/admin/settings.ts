import { Hono } from "hono";
import { requireRole, getUserContext } from "../auth";
import { requireDatabase } from "../db";
import { checkRateLimit, hashPassword } from "../security";
import { kvCacheInvalidate } from "../kv-cache";
import { resetOzowConfigCache } from "../ozow-config-cache";

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

/* Validation bounds for platform settings */
const MAX_HOLD_PERIOD_DAYS = 365;
const MAX_PLATFORM_FEE_PERCENT = 100;
const MAX_WITHDRAWAL_ZAR = 10_000;
const MAX_BASE_PRICE_ZAR = 2_000;
const MAX_SHIPPING_ZAR = 1_000;
const MAX_VAT_PERCENT = 100;

export const settingsRouter = new Hono<{ Variables: Variables }>();

/* ------------------------------------------------------------------ */
/*  Platform Settings                                                 */
/* ------------------------------------------------------------------ */
settingsRouter.get("/admin/settings", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const [platformRows, sysRows] = await Promise.all([
    database.prepare(`SELECT key, value FROM platform_settings WHERE key IN ('hold_period_days', 'platform_fee_percent', 'withdrawal_min_zar', 'shipping_flat_zar', 'vat_rate_percent', 'ai_mockup_daily_cap_usd', 'openai_image_cost_usd')`).all(),
    database.prepare(`SELECT key, value FROM sys_settings WHERE key IN ('pro_plan_price_monthly', 'affiliate_commission_flat')`).all().catch(() => ({ results: [] })),
  ]);

  const defaults: Record<string, number> = {
    hold_period_days: 14,
    platform_fee_percent: 15,
    withdrawal_min_zar: 100,
    shipping_flat_zar: 100,
    vat_rate_percent: 15,
    // AI Mockup Wizard spend controls (seeded by migration 0066). Defaults
    // mirror the wizard's per-job cap math — $20/day at $0.19/image lets an
    // admin burn through roughly 100 generations before hitting the gate.
    ai_mockup_daily_cap_usd: 20,
    openai_image_cost_usd: 0.19,
    pro_plan_price_monthly: 499,
    affiliate_commission_flat: 20,
  };

  const settings: Record<string, number> = { ...defaults };
  for (const r of (platformRows.results || []) as { key: string; value: string }[]) {
    settings[r.key] = Number(r.value);
  }
  for (const r of (sysRows.results || []) as { key: string; value: string }[]) {
    settings[r.key] = Number(r.value);
  }

  return context.json({ settings });
});

settingsRouter.put("/admin/settings", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  // Rate limit: 20 admin setting changes per minute per user
  const usr = getUserContext(context);
  if (!(await checkRateLimit(`admin-settings:${usr.id}`, 20))) {
    return context.json({ error: "Too many requests. Please wait." }, 429);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const body = await context.req.json<{
    hold_period_days?: number;
    platform_fee_percent?: number;
    withdrawal_min_zar?: number;
    shipping_flat_zar?: number;
    vat_rate_percent?: number;
    ai_mockup_daily_cap_usd?: number;
    openai_image_cost_usd?: number;
    pro_plan_price_monthly?: number;
    affiliate_commission_flat?: number;
  }>();

  // Input validation — enforce safe numeric bounds
  if (body.hold_period_days !== undefined) {
    if (!Number.isFinite(body.hold_period_days) || body.hold_period_days <= 0 || body.hold_period_days > MAX_HOLD_PERIOD_DAYS) {
      return context.json({ error: `hold_period_days must be greater than 0 and at most ${MAX_HOLD_PERIOD_DAYS}.` }, 400);
    }
  }
  if (body.platform_fee_percent !== undefined) {
    if (!Number.isFinite(body.platform_fee_percent) || body.platform_fee_percent < 0 || body.platform_fee_percent > MAX_PLATFORM_FEE_PERCENT) {
      return context.json({ error: `platform_fee_percent must be between 0 and ${MAX_PLATFORM_FEE_PERCENT}.` }, 400);
    }
  }
  if (body.withdrawal_min_zar !== undefined) {
    if (!Number.isFinite(body.withdrawal_min_zar) || body.withdrawal_min_zar < 0 || body.withdrawal_min_zar > MAX_WITHDRAWAL_ZAR) {
      return context.json({ error: `withdrawal_min_zar must be between 0 and ${MAX_WITHDRAWAL_ZAR}.` }, 400);
    }
  }
  if (body.shipping_flat_zar !== undefined) {
    if (!Number.isFinite(body.shipping_flat_zar) || body.shipping_flat_zar < 0 || body.shipping_flat_zar > MAX_SHIPPING_ZAR) {
      return context.json({ error: `shipping_flat_zar must be between 0 and ${MAX_SHIPPING_ZAR}.` }, 400);
    }
  }
  if (body.vat_rate_percent !== undefined) {
    if (!Number.isFinite(body.vat_rate_percent) || body.vat_rate_percent < 0 || body.vat_rate_percent > MAX_VAT_PERCENT) {
      return context.json({ error: `vat_rate_percent must be between 0 and ${MAX_VAT_PERCENT}.` }, 400);
    }
  }
  if (body.ai_mockup_daily_cap_usd !== undefined) {
    // $500/day is the hard upper bound — above that a misclick can cost real
    // money before the admin notices. Zero is allowed (disables AI generation).
    if (!Number.isFinite(body.ai_mockup_daily_cap_usd) || body.ai_mockup_daily_cap_usd < 0 || body.ai_mockup_daily_cap_usd > 500) {
      return context.json({ error: "ai_mockup_daily_cap_usd must be between 0 and 500 USD." }, 400);
    }
  }
  if (body.openai_image_cost_usd !== undefined) {
    // gpt-image-1 "high" is $0.19/image; bound is 10x that to tolerate future
    // pricing without a code change. Negative is nonsensical; zero is allowed
    // (lets admins pin the estimate to 0 if they want to suppress cost UI).
    if (!Number.isFinite(body.openai_image_cost_usd) || body.openai_image_cost_usd < 0 || body.openai_image_cost_usd > 2) {
      return context.json({ error: "openai_image_cost_usd must be between 0 and 2 USD." }, 400);
    }
  }

  const updates: { key: string; value: string }[] = [];
  if (body.hold_period_days !== undefined) updates.push({ key: "hold_period_days", value: String(body.hold_period_days) });
  if (body.platform_fee_percent !== undefined) updates.push({ key: "platform_fee_percent", value: String(body.platform_fee_percent) });
  if (body.withdrawal_min_zar !== undefined) updates.push({ key: "withdrawal_min_zar", value: String(body.withdrawal_min_zar) });
  if (body.shipping_flat_zar !== undefined) updates.push({ key: "shipping_flat_zar", value: String(body.shipping_flat_zar) });
  if (body.vat_rate_percent !== undefined) updates.push({ key: "vat_rate_percent", value: String(body.vat_rate_percent) });
  if (body.ai_mockup_daily_cap_usd !== undefined) updates.push({ key: "ai_mockup_daily_cap_usd", value: String(body.ai_mockup_daily_cap_usd) });
  if (body.openai_image_cost_usd !== undefined) updates.push({ key: "openai_image_cost_usd", value: String(body.openai_image_cost_usd) });

  // Affiliate/subscription settings go to sys_settings table
  const sysUpdates: { key: string; value: string }[] = [];
  if (body.pro_plan_price_monthly !== undefined) {
    if (!Number.isFinite(body.pro_plan_price_monthly) || body.pro_plan_price_monthly < 0 || body.pro_plan_price_monthly > 5000) {
      return context.json({ error: "pro_plan_price_monthly must be between 0 and 5000." }, 400);
    }
    sysUpdates.push({ key: "pro_plan_price_monthly", value: String(body.pro_plan_price_monthly) });
  }
  if (body.affiliate_commission_flat !== undefined) {
    if (!Number.isFinite(body.affiliate_commission_flat) || body.affiliate_commission_flat < 0 || body.affiliate_commission_flat > 50) {
      return context.json({ error: "affiliate_commission_flat must be between 0 and 50." }, 400);
    }
    sysUpdates.push({ key: "affiliate_commission_flat", value: String(body.affiliate_commission_flat) });
  }

  const allBatch: D1PreparedStatement[] = [];

  if (updates.length > 0) {
    // Batch all platform_settings updates
    allBatch.push(
      ...updates.map((u) =>
        database
          .prepare(`INSERT INTO platform_settings (key, value, updated_at) VALUES (?1, ?2, CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value = ?2, updated_at = CURRENT_TIMESTAMP`)
          .bind(u.key, u.value)
      )
    );
  }
  if (sysUpdates.length > 0) {
    // Batch sys_settings updates
    allBatch.push(
      ...sysUpdates.map((u) =>
        database
          .prepare(`INSERT INTO sys_settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = ?2`)
          .bind(u.key, u.value)
      )
    );
  }

  if (allBatch.length > 0) {
    await database.batch(allBatch);
    // Invalidate KV caches that depend on platform settings
    const kv = (context.env as Record<string, unknown>).CONFIG_CACHE as KVNamespace | undefined;
    await kvCacheInvalidate(kv, "pricing-settings");
  }

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  Platform Policies (admin-managed)                                 */
/* ------------------------------------------------------------------ */
settingsRouter.get("/admin/policies", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const row = await database
    .prepare(`SELECT privacy_policy, terms_conditions, refund_policy, updated_at FROM platform_policies WHERE id = 'default'`)
    .first();

  return context.json({
    policies: row || { privacy_policy: "", terms_conditions: "", refund_policy: "" },
  });
});

settingsRouter.put("/admin/policies", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const body = await context.req.json<{
    privacy_policy?: string;
    terms_conditions?: string;
    refund_policy?: string;
  }>();

  await database
    .prepare(
      `UPDATE platform_policies
       SET privacy_policy = COALESCE(?1, privacy_policy),
           terms_conditions = COALESCE(?2, terms_conditions),
           refund_policy = COALESCE(?3, refund_policy),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = 'default'`
    )
    .bind(
      body.privacy_policy ?? null,
      body.terms_conditions ?? null,
      body.refund_policy ?? null,
    )
    .run();

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  Push Cloudflare Worker Secret                                     */
/* ------------------------------------------------------------------ */
async function pushCloudflareSecret(
  env: Record<string, unknown>,
  secretName: string,
  secretValue: string,
): Promise<{ ok: boolean; error?: string }> {
  const apiToken = env.CF_API_TOKEN as string | undefined;
  const accountId = env.CF_ACCOUNT_ID as string | undefined;
  if (!apiToken || !accountId) {
    return { ok: false, error: "CF_API_TOKEN and CF_ACCOUNT_ID must be set as worker secrets." };
  }
  const scriptName = "zomieks-api";
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/workers/scripts/${scriptName}/secrets`;
  try {
    const res = await fetch(url, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name: secretName, text: secretValue, type: "secret_text" }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      const body = await res.text();
      return { ok: false, error: `Cloudflare API error: ${res.status} — ${body}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: `Network error pushing secret: ${(err as Error).message}` };
  }
}

settingsRouter.post("/admin/settings/push-secrets", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const usr = getUserContext(context);
  if (!(await checkRateLimit(`admin-push-secrets:${usr.id}`, 5))) {
    return context.json({ error: "Too many requests. Please wait." }, 429);
  }

  const body = await context.req.json<{ secrets: { name: string; value: string }[] }>();
  if (!Array.isArray(body.secrets) || body.secrets.length === 0) {
    return context.json({ error: "No secrets provided." }, 400);
  }
  if (body.secrets.length > 10) {
    return context.json({ error: "Too many secrets in one request." }, 400);
  }

  const env = context.env as Record<string, unknown>;
  const results: { name: string; ok: boolean; error?: string }[] = [];
  for (const s of body.secrets) {
    if (!s.name || !s.value || s.value === "••••••••") {
      results.push({ name: s.name, ok: false, error: "Skipped (masked or empty)" });
      continue;
    }
    const r = await pushCloudflareSecret(env, s.name, s.value);
    results.push({ name: s.name, ...r });
  }

  const allOk = results.every((r) => r.ok);
  return context.json({ ok: allOk, results }, allOk ? 200 : 207);
});

/* ------------------------------------------------------------------ */
/*  Email Settings (Resend)                                           */
/* ------------------------------------------------------------------ */
settingsRouter.get("/admin/settings/email", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const row = await database
    .prepare(`SELECT value FROM sys_settings WHERE key = 'resend_config'`)
    .first();

  let settings: Record<string, string> = { from_email: "Zomieks <info@zomieks.com>" };
  if (row && row.value) {
    try {
      settings = JSON.parse(row.value as string);
    } catch { /* ignore */ }
  }

  // Only report whether the env secret is set — never return the key itself
  const envKeySet = !!(context.env as Record<string, unknown>).RESEND_API_KEY;

  return context.json({
    from_email: settings.from_email || "Zomieks <info@zomieks.com>",
    api_key_set: envKeySet,
  });
});

settingsRouter.post("/admin/settings/email", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const usr = getUserContext(context);
  if (!(await checkRateLimit(`admin-email-settings:${usr.id}`, 10))) {
    return context.json({ error: "Too many requests. Please wait." }, 429);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const body = await context.req.json<{
    from_email?: string;
    api_key?: string;
  }>();

  // Store ONLY non-secret config in D1 — no API keys
  const value = JSON.stringify({
    from_email: body.from_email || "Zomieks <info@zomieks.com>",
  });

  await database
    .prepare(
      `INSERT INTO sys_settings (key, value) VALUES ('resend_config', ?1)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`
    )
    .bind(value)
    .run();

  // Push API key to Cloudflare Worker secrets (never stored in D1)
  if (body.api_key && body.api_key !== "••••••••") {
    const env = context.env as Record<string, unknown>;
    if (env.CF_API_TOKEN && env.CF_ACCOUNT_ID) {
      const result = await pushCloudflareSecret(env, "RESEND_API_KEY", body.api_key);
      if (!result.ok) {
        return context.json({ ok: false, error: `Failed to save API key: ${result.error}` }, 500);
      }
    } else {
      console.warn("[admin:email] CF_API_TOKEN not set — cannot push RESEND_API_KEY to Cloudflare secrets");
    }
  }

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  Ozow Settings                                                     */
/* ------------------------------------------------------------------ */
settingsRouter.get("/admin/settings/ozow", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const row = await database
    .prepare(`SELECT value FROM sys_settings WHERE key = 'ozow_config'`)
    .first();

  const defaults = {
    ozow_is_test: true,
    ozow_test_site_code: "",
    ozow_live_site_code: "",
  };

  let settings = { ...defaults };
  if (row && row.value) {
    try {
      settings = { ...defaults, ...JSON.parse(row.value as string) };
    } catch (e) {
      console.error("[admin:ozow-settings] JSON parse failed:", (e as Error)?.message || e);
    }
  }

  // Report whether secrets are configured via env — never return actual keys
  const env = context.env as Record<string, unknown>;
  return context.json({
    ozow_is_test: settings.ozow_is_test,
    ozow_test_site_code: settings.ozow_test_site_code,
    ozow_live_site_code: settings.ozow_live_site_code,
    // Boolean indicators for whether secrets are configured in Cloudflare
    ozow_private_key_set: !!env.OZOW_PRIVATE_KEY,
    ozow_api_key_set: !!env.OZOW_API_KEY,
    ozow_site_code_set: !!env.OZOW_SITE_CODE,
  });
});

settingsRouter.post("/admin/settings/ozow", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  // Rate limit: 10 ozow config changes per minute
  const usr = getUserContext(context);
  if (!(await checkRateLimit(`admin-ozow-settings:${usr.id}`, 10))) {
    return context.json({ error: "Too many requests. Please wait." }, 429);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const body = await context.req.json<{
    ozow_is_test?: boolean;
    ozow_test_site_code?: string;
    ozow_live_site_code?: string;
    ozow_site_code?: string;
    ozow_private_key?: string;
    ozow_api_key?: string;
  }>();

  // Store ONLY non-secret config in D1 — no private keys or API keys
  const value = JSON.stringify({
    ozow_is_test: body.ozow_is_test ?? true,
    ozow_test_site_code: body.ozow_test_site_code || "",
    ozow_live_site_code: body.ozow_live_site_code || "",
  });

  await database
    .prepare(
      `INSERT INTO sys_settings (key, value) VALUES ('ozow_config', ?1)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`
    )
    .bind(value)
    .run();

  // Push secrets to Cloudflare Worker secrets (never stored in D1)
  const env = context.env as Record<string, unknown>;
  const errors: string[] = [];
  if (env.CF_API_TOKEN && env.CF_ACCOUNT_ID) {
    const secretsToPush: [string, string | undefined][] = [
      ["OZOW_SITE_CODE", body.ozow_site_code],
      ["OZOW_PRIVATE_KEY", body.ozow_private_key],
      ["OZOW_API_KEY", body.ozow_api_key],
    ];
    for (const [name, val] of secretsToPush) {
      if (val && val !== "••••••••") {
        const result = await pushCloudflareSecret(env, name, val);
        if (!result.ok) errors.push(`${name}: ${result.error}`);
      }
    }
  } else if (body.ozow_private_key || body.ozow_api_key || body.ozow_site_code) {
    console.warn("[admin:ozow] CF_API_TOKEN not set — cannot push Ozow secrets to Cloudflare");
  }

  // Force the Ozow config middleware to reload credentials on the next request
  resetOzowConfigCache();

  if (errors.length) {
    return context.json({ ok: false, error: `Some secrets failed to save: ${errors.join("; ")}` }, 500);
  }
  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  Ozow credential verification (reloads from D1 and echoes mode)     */
/* ------------------------------------------------------------------ */
settingsRouter.get("/admin/settings/ozow/verify", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  // Force a fresh reload from D1
  resetOzowConfigCache();

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const row = await database
    .prepare(`SELECT value FROM sys_settings WHERE key = 'ozow_config'`)
    .first<{ value: string }>();

  if (!row?.value) {
    return context.json({ ok: false, error: "No Ozow config found in database. Save settings first." });
  }

  try {
    const cfg = JSON.parse(row.value) as Record<string, unknown>;
    const isTest = cfg.ozow_is_test !== false && cfg.ozow_is_test !== "false";
    const siteCode = (isTest ? cfg.ozow_test_site_code : cfg.ozow_live_site_code) as string || "";
    const hasPrivateKey = !!(isTest ? cfg.ozow_test_private_key : cfg.ozow_live_private_key);
    const hasApiKey = !!(isTest ? cfg.ozow_test_api_key : cfg.ozow_live_api_key);

    if (!siteCode || !hasPrivateKey) {
      return context.json({
        ok: false,
        mode: isTest ? "test" : "live",
        siteCode,
        error: `Missing ${isTest ? "test" : "live"} credentials. Please enter Site Code, Private Key, and API Key.`,
      });
    }

    return context.json({
      ok: true,
      mode: isTest ? "test" : "live",
      siteCode,
      hasPrivateKey,
      hasApiKey,
    });
  } catch {
    return context.json({ ok: false, error: "Failed to parse Ozow config." });
  }
});

/* ------------------------------------------------------------------ */
/*  Admin User Management                                              */
/* ------------------------------------------------------------------ */

/** List all admin users (passwords are never returned) */
settingsRouter.get("/admin/admin-users", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const result = await database
    .prepare("SELECT id, email, name, created_at FROM admin_users ORDER BY created_at ASC")
    .all();

  return context.json({ users: result.results || [] });
});

/** Create a new admin user */
settingsRouter.post("/admin/admin-users", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const usr = getUserContext(context);
  if (!(await checkRateLimit(`admin-user-mgmt:${usr.id}`, 10))) {
    return context.json({ error: "Too many requests." }, 429);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const body = await context.req.json<{
    email?: string;
    passphrase?: string;
    name?: string;
  }>();

  const email = body.email?.trim().toLowerCase();
  const passphrase = body.passphrase?.trim();
  const name = body.name?.trim() || "Admin";

  if (!email || !passphrase) {
    return context.json({ error: "Email and passphrase are required." }, 400);
  }
  if (passphrase.length < 8) {
    return context.json({ error: "Passphrase must be at least 8 characters." }, 400);
  }

  // Check for duplicate email
  const existing = await database
    .prepare("SELECT id FROM admin_users WHERE email = ?1")
    .bind(email)
    .first();
  if (existing) {
    return context.json({ error: "An admin with this email already exists." }, 409);
  }

  const id = crypto.randomUUID();
  const hashedPass = await hashPassword(passphrase);

  await database
    .prepare("INSERT INTO admin_users (id, email, passphrase, passphrase_hash, name) VALUES (?1, ?2, '', ?3, ?4)")
    .bind(id, email, hashedPass, name)
    .run();

  return context.json({ ok: true, user: { id, email, name } }, 201);
});

/** Update an admin user (email, name, or passphrase) */
settingsRouter.put("/admin/admin-users/:id", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const adminId = context.req.param("id");
  const body = await context.req.json<{
    email?: string;
    passphrase?: string;
    name?: string;
  }>();

  const existing = await database
    .prepare("SELECT id, email FROM admin_users WHERE id = ?1")
    .bind(adminId)
    .first<Record<string, unknown>>();
  if (!existing) {
    return context.json({ error: "Admin user not found." }, 404);
  }

  const updates: string[] = [];
  const binds: unknown[] = [];
  let bindIdx = 1;

  if (body.email?.trim()) {
    const newEmail = body.email.trim().toLowerCase();
    const dup = await database
      .prepare("SELECT id FROM admin_users WHERE email = ?1 AND id != ?2")
      .bind(newEmail, adminId)
      .first();
    if (dup) return context.json({ error: "Email already in use by another admin." }, 409);
    updates.push(`email = ?${bindIdx++}`);
    binds.push(newEmail);
  }

  if (body.name?.trim()) {
    updates.push(`name = ?${bindIdx++}`);
    binds.push(body.name.trim());
  }

  if (body.passphrase?.trim()) {
    if (body.passphrase.trim().length < 8) {
      return context.json({ error: "Passphrase must be at least 8 characters." }, 400);
    }
    const hashed = await hashPassword(body.passphrase.trim());
    updates.push(`passphrase_hash = ?${bindIdx++}`);
    binds.push(hashed);
    updates.push(`passphrase = ''`);
  }

  if (updates.length === 0) {
    return context.json({ error: "No fields to update." }, 400);
  }

  binds.push(adminId);
  await database
    .prepare(`UPDATE admin_users SET ${updates.join(", ")} WHERE id = ?${bindIdx}`)
    .bind(...binds)
    .run();

  return context.json({ ok: true });
});

/** Delete an admin user (cannot delete yourself or the last admin) */
settingsRouter.delete("/admin/admin-users/:id", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const adminId = context.req.param("id");
  const currentUser = getUserContext(context);

  if (currentUser.id === adminId) {
    return context.json({ error: "You cannot delete your own admin account." }, 400);
  }

  const count = await database
    .prepare("SELECT COUNT(*) as cnt FROM admin_users")
    .first<{ cnt: number }>();
  if ((count?.cnt || 0) <= 1) {
    return context.json({ error: "Cannot delete the last admin user." }, 400);
  }

  await database
    .prepare("DELETE FROM admin_users WHERE id = ?1")
    .bind(adminId)
    .run();

  return context.json({ ok: true });
});

/* ================================================================== */
/*  ADMIN: Affiliate Program Overview                                  */
/* ================================================================== */

settingsRouter.get("/admin/affiliate/overview", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const [totalCommissions, topReferrers, recentCommissions, sysSettings] = await Promise.all([
    database.prepare("SELECT COUNT(*) as count, COALESCE(SUM(commission_amount), 0) as total FROM referral_commissions").first<{ count: number; total: number }>().catch(() => ({ count: 0, total: 0 })),
    database.prepare(
      `SELECT rc.referrer_seller_id, s.name, s.email, COUNT(*) as referrals, COALESCE(SUM(rc.commission_amount), 0) as earned
       FROM referral_commissions rc JOIN sellers s ON s.id = rc.referrer_seller_id
       GROUP BY rc.referrer_seller_id ORDER BY earned DESC LIMIT 10`
    ).all().catch(() => ({ results: [] })),
    database.prepare(
      `SELECT rc.id, rc.commission_amount, rc.created_at, s1.name as referrer_name, s2.name as referred_name
       FROM referral_commissions rc JOIN sellers s1 ON s1.id = rc.referrer_seller_id JOIN sellers s2 ON s2.id = rc.referred_seller_id
       ORDER BY rc.created_at DESC LIMIT 20`
    ).all().catch(() => ({ results: [] })),
    database.prepare("SELECT key, value FROM sys_settings WHERE key IN ('affiliate_commission_flat', 'pro_plan_price_monthly')").all().catch(() => ({ results: [] })),
  ]);

  const sm: Record<string, string> = {};
  for (const r of (sysSettings.results || []) as { key: string; value: string }[]) sm[r.key] = r.value;

  return context.json({
    totalPaid: totalCommissions?.total ?? 0,
    totalCount: totalCommissions?.count ?? 0,
    commissionFlat: Number(sm.affiliate_commission_flat) || 150,
    proMonthly: Number(sm.pro_plan_price_monthly) || 499,
    topReferrers: topReferrers.results || [],
    recentCommissions: recentCommissions.results || [],
  });
});
