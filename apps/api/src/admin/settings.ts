import { Hono } from "hono";
import { requireRole, getUserContext } from "../auth";
import { requireDatabase } from "../db";
import { checkRateLimit } from "../security";
import { kvCacheInvalidate } from "../kv-cache";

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

  const rows = await database
    .prepare(`SELECT key, value FROM platform_settings WHERE key IN ('hold_period_days', 'platform_fee_percent', 'withdrawal_min_zar', 'base_price_zar', 'shipping_flat_zar', 'vat_rate_percent')`)
    .all();

  const defaults: Record<string, number> = {
    hold_period_days: 7,
    platform_fee_percent: 15,
    withdrawal_min_zar: 100,
    base_price_zar: 231,
    shipping_flat_zar: 100,
    vat_rate_percent: 15,
  };

  const settings: Record<string, number> = { ...defaults };
  for (const r of (rows.results || []) as { key: string; value: string }[]) {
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
    base_price_zar?: number;
    shipping_flat_zar?: number;
    vat_rate_percent?: number;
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
  if (body.base_price_zar !== undefined) {
    if (!Number.isFinite(body.base_price_zar) || body.base_price_zar <= 0 || body.base_price_zar > MAX_BASE_PRICE_ZAR) {
      return context.json({ error: `base_price_zar must be greater than 0 and at most ${MAX_BASE_PRICE_ZAR}.` }, 400);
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

  const updates: { key: string; value: string }[] = [];
  if (body.hold_period_days !== undefined) updates.push({ key: "hold_period_days", value: String(body.hold_period_days) });
  if (body.platform_fee_percent !== undefined) updates.push({ key: "platform_fee_percent", value: String(body.platform_fee_percent) });
  if (body.withdrawal_min_zar !== undefined) updates.push({ key: "withdrawal_min_zar", value: String(body.withdrawal_min_zar) });
  if (body.base_price_zar !== undefined) updates.push({ key: "base_price_zar", value: String(body.base_price_zar) });
  if (body.shipping_flat_zar !== undefined) updates.push({ key: "shipping_flat_zar", value: String(body.shipping_flat_zar) });
  if (body.vat_rate_percent !== undefined) updates.push({ key: "vat_rate_percent", value: String(body.vat_rate_percent) });

  if (updates.length > 0) {
    // Batch all settings updates in a single D1 round-trip
    await database.batch(
      updates.map((u) =>
        database
          .prepare(`INSERT INTO platform_settings (key, value, updated_at) VALUES (?1, ?2, CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value = ?2, updated_at = CURRENT_TIMESTAMP`)
          .bind(u.key, u.value)
      )
    );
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
/*  Email Settings                                                    */
/* ------------------------------------------------------------------ */
settingsRouter.get("/admin/settings/email", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const row = await database
    .prepare(`SELECT value FROM sys_settings WHERE key = 'smtp_config'`)
    .first();

  let settings = { smtp_host: "", smtp_port: "", smtp_user: "", smtp_pass: "" };
  if (row && row.value) {
    try {
      settings = JSON.parse(row.value as string);
    } catch (e) {
      console.error("[admin:email-settings] JSON parse failed:", (e as Error)?.message || e);
    }
  }

  // Mask credentials — never return plaintext secrets in API responses
  return context.json({
    ...settings,
    smtp_pass: settings.smtp_pass ? "••••••••" : "",
  });
});

settingsRouter.post("/admin/settings/email", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  // Rate limit: 10 email config changes per minute
  const usr = getUserContext(context);
  if (!(await checkRateLimit(`admin-email-settings:${usr.id}`, 10))) {
    return context.json({ error: "Too many requests. Please wait." }, 429);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const body = await context.req.json<{
    smtp_host?: string;
    smtp_port?: string;
    smtp_user?: string;
    smtp_pass?: string;
  }>();

  // If pass is the mask placeholder, preserve the existing value from DB
  let existingPass = "";
  if (body.smtp_pass === "••••••••") {
    const existing = await database.prepare(`SELECT value FROM sys_settings WHERE key = 'smtp_config'`).first();
    if (existing?.value) {
      try { existingPass = JSON.parse(existing.value as string).smtp_pass || ""; } catch { /* ignore */ }
    }
  }

  const value = JSON.stringify({
    smtp_host: body.smtp_host || "",
    smtp_port: body.smtp_port || "",
    smtp_user: body.smtp_user || "",
    smtp_pass: body.smtp_pass === "••••••••" ? existingPass : (body.smtp_pass || ""),
  });

  await database
    .prepare(
      `INSERT INTO sys_settings (key, value) VALUES ('smtp_config', ?1)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`
    )
    .bind(value)
    .run();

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

  let settings = { ozow_site_code: "", ozow_private_key: "", ozow_api_key: "", ozow_is_test: true };
  if (row && row.value) {
    try {
      settings = JSON.parse(row.value as string);
    } catch (e) {
      console.error("[admin:ozow-settings] JSON parse failed:", (e as Error)?.message || e);
    }
  }

  // Mask secrets — never return plaintext keys in API responses
  return context.json({
    ...settings,
    ozow_private_key: settings.ozow_private_key ? "••••••••" : "",
    ozow_api_key: settings.ozow_api_key ? "••••••••" : "",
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
    ozow_site_code?: string;
    ozow_private_key?: string;
    ozow_api_key?: string;
    ozow_is_test?: boolean;
  }>();

  // If keys are the mask placeholder, preserve existing values from DB
  const isMasked = (v?: string) => v === "••••••••";
  let existingPrivateKey = "";
  let existingApiKey = "";
  if (isMasked(body.ozow_private_key) || isMasked(body.ozow_api_key)) {
    const existing = await database.prepare(`SELECT value FROM sys_settings WHERE key = 'ozow_config'`).first();
    if (existing?.value) {
      try {
        const parsed = JSON.parse(existing.value as string);
        existingPrivateKey = parsed.ozow_private_key || "";
        existingApiKey = parsed.ozow_api_key || "";
      } catch { /* ignore */ }
    }
  }

  const value = JSON.stringify({
    ozow_site_code: body.ozow_site_code || "",
    ozow_private_key: isMasked(body.ozow_private_key) ? existingPrivateKey : (body.ozow_private_key || ""),
    ozow_api_key: isMasked(body.ozow_api_key) ? existingApiKey : (body.ozow_api_key || ""),
    ozow_is_test: body.ozow_is_test ?? true,
  });

  await database
    .prepare(
      `INSERT INTO sys_settings (key, value) VALUES ('ozow_config', ?1)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`
    )
    .bind(value)
    .run();

  return context.json({ ok: true });
});
