import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { addLedgerEntry } from "./ledger";
import { buildOzowPaymentForm, verifyPaymentWebhookHash } from "./ozow";

type Env = {
  PLATFORM_FEE_PERCENT: string;
  DEFAULT_CURRENCY: string;
  OZOW_SITE_CODE?: string;
  OZOW_PRIVATE_KEY?: string;
  OZOW_IS_TEST?: string;
  API_BASE_URL?: string;
  SITE_BASE_URL?: string;
};

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

export const themesRouter = new Hono<{ Bindings: Env; Variables: Variables }>();

/* ------------------------------------------------------------------ */
/*  Public: list all themes                                            */
/* ------------------------------------------------------------------ */
themesRouter.get("/themes", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const rows = await db
    .prepare("SELECT id, name, description, is_free, price_zar, preview_gradient, features_json, sort_order FROM theme_catalog ORDER BY sort_order")
    .all();

  return c.json({
    themes: (rows.results || []).map((r: Record<string, unknown>) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      isFree: r.is_free === 1,
      priceZar: Number(r.price_zar),
      previewGradient: r.preview_gradient,
      features: JSON.parse(String(r.features_json || "[]")),
      sortOrder: r.sort_order,
    })),
  });
});

/* ------------------------------------------------------------------ */
/*  Seller: list themes with purchase status                           */
/* ------------------------------------------------------------------ */
themesRouter.get("/seller/themes", async (c) => {
  const user = getUserContext(c);
  const roleErr = requireRole(c, ["seller"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const [rows, sub] = await Promise.all([
    db
      .prepare(`
        SELECT tc.id, tc.name, tc.description, tc.is_free, tc.price_zar,
               tc.preview_gradient, tc.features_json, tc.sort_order,
               CASE WHEN stp.id IS NOT NULL AND stp.status = 'paid' THEN 1 ELSE 0 END AS purchased
        FROM theme_catalog tc
        LEFT JOIN seller_theme_purchases stp ON stp.theme_id = tc.id AND stp.seller_id = ?1
        ORDER BY tc.sort_order
      `)
      .bind(user.id)
      .all(),
    db
      .prepare("SELECT plan_code, status FROM seller_subscriptions WHERE seller_id = ?1")
      .bind(user.id)
      .first<Record<string, unknown>>(),
  ]);

  const hasActivePro = sub && String(sub.plan_code) === "pro" && String(sub.status) === "active";

  return c.json({
    hasActivePro,
    themes: (rows.results || []).map((r: Record<string, unknown>) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      isFree: r.is_free === 1,
      priceZar: Number(r.price_zar),
      previewGradient: r.preview_gradient,
      features: JSON.parse(String(r.features_json || "[]")),
      sortOrder: r.sort_order,
      purchased: r.purchased === 1,
      requiresPro: r.is_free !== 1,
    })),
  });
});

/* ------------------------------------------------------------------ */
/*  Seller: purchase a paid theme                                      */
/* ------------------------------------------------------------------ */
themesRouter.post("/seller/themes/:themeId/purchase", async (c) => {
  const user = getUserContext(c);
  const roleErr = requireRole(c, ["seller"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const themeId = c.req.param("themeId");

  // Premium themes require an active Pro subscription
  const sub = await db
    .prepare("SELECT plan_code, status FROM seller_subscriptions WHERE seller_id = ?1")
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (!sub || String(sub.plan_code) !== "pro" || String(sub.status) !== "active") {
    return c.json({ error: "Active Pro subscription required to purchase premium themes.", requiresPro: true }, 403);
  }

  // Check theme exists and is paid
  const theme = await db
    .prepare("SELECT id, name, is_free, price_zar FROM theme_catalog WHERE id = ?1")
    .bind(themeId)
    .first<Record<string, unknown>>();

  if (!theme) return c.json({ error: "Theme not found" }, 404);
  if (theme.is_free === 1) return c.json({ error: "This theme is free, no purchase needed" }, 400);

  // Check if already purchased
  const existing = await db
    .prepare("SELECT id, status FROM seller_theme_purchases WHERE seller_id = ?1 AND theme_id = ?2")
    .bind(user.id, themeId)
    .first<Record<string, unknown>>();

  if (existing && existing.status === "paid") {
    return c.json({ error: "Theme already purchased" }, 400);
  }

  const purchaseId = crypto.randomUUID();
  const amount = Number(theme.price_zar);
  const paymentRef = `THEME-${purchaseId.slice(0, 8).toUpperCase()}`;

  // Upsert purchase record
  await db
    .prepare(`
      INSERT INTO seller_theme_purchases (id, seller_id, theme_id, amount_zar, payment_ref, status)
      VALUES (?1, ?2, ?3, ?4, ?5, 'pending')
      ON CONFLICT(seller_id, theme_id) DO UPDATE SET
        amount_zar = ?4, payment_ref = ?5, status = 'pending', purchased_at = CURRENT_TIMESTAMP
    `)
    .bind(purchaseId, user.id, themeId, amount, paymentRef)
    .run();

  // Build Ozow payment if credentials configured
  const ozowSiteCode = (c.env as Record<string, unknown>).OZOW_SITE_CODE as string | undefined;
  const ozowPrivateKey = (c.env as Record<string, unknown>).OZOW_PRIVATE_KEY as string | undefined;
  const siteBaseUrl = ((c.env as Record<string, unknown>).SITE_BASE_URL as string) || "https://zomieks.co.za";
  const apiBaseUrl = ((c.env as Record<string, unknown>).API_BASE_URL as string) || "https://api.zomieks.co.za";
  const isTest = (c.env as Record<string, unknown>).OZOW_IS_TEST !== "false" ? "true" : "false";

  if (ozowSiteCode && ozowPrivateKey) {
    const ozowFields = {
      SiteCode: ozowSiteCode,
      CountryCode: "ZA",
      CurrencyCode: "ZAR",
      Amount: amount.toFixed(2),
      TransactionReference: paymentRef,
      BankReference: paymentRef.slice(0, 20),
      Optional1: user.id,
      Optional2: themeId,
      Optional3: "theme_purchase",
      Optional4: "",
      Optional5: "",
      Customer: "",
      CancelUrl: `${siteBaseUrl}/dashboard/storefront?tab=themes&payment=cancelled`,
      ErrorUrl: `${siteBaseUrl}/dashboard/storefront?tab=themes&payment=error`,
      SuccessUrl: `${siteBaseUrl}/dashboard/storefront?tab=themes&payment=success`,
      NotifyUrl: `${apiBaseUrl}/payments/ozow/theme-webhook`,
      IsTest: isTest,
    };
    const formFields = await buildOzowPaymentForm(ozowFields, ozowPrivateKey);

    return c.json({
      ok: true,
      purchaseId,
      paymentRef,
      amount,
      status: "pending",
      requiresPayment: true,
      checkout: {
        provider: "ozow",
        method: "form_post",
        action: "https://pay.ozow.com/",
        fields: formFields,
      },
    });
  }

  // Production guard: block simulated payments in production
  const siteUrl = ((c.env as Record<string, unknown>).SITE_BASE_URL as string) || "";
  if (siteUrl.includes("zomieks.co.za") || siteUrl.includes("zomieks.com")) {
    return c.json({ error: "Payment gateway not configured. Please contact support." }, 503);
  }

  // Dev fallback: auto-mark as paid
  console.warn("[themes:purchase] OZOW credentials not configured — auto-marking theme as paid");
  await db
    .prepare("UPDATE seller_theme_purchases SET status = 'paid' WHERE seller_id = ?1 AND theme_id = ?2")
    .bind(user.id, themeId)
    .run();

  await addLedgerEntry(db, {
    sellerId: user.id,
    type: "theme_purchase",
    amount: -amount,
    referenceType: "theme_purchase",
    referenceId: purchaseId,
    description: `Theme purchase: ${String(theme.name)} (R${amount.toFixed(2)})`,
  });

  return c.json({
    ok: true,
    purchaseId,
    paymentRef,
    amount,
    status: "paid",
    message: `Theme "${theme.name}" purchased successfully!`,
  });
});

/* ------------------------------------------------------------------ */
/*  Seller: get paid theme config                                      */
/* ------------------------------------------------------------------ */
themesRouter.get("/seller/theme-config", async (c) => {
  const user = getUserContext(c);
  const roleErr = requireRole(c, ["seller"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const row = await db
    .prepare("SELECT paid_theme_config FROM sellers WHERE id = ?1")
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (!row) return c.json({ error: "Seller not found" }, 404);

  let config = {};
  try {
    config = JSON.parse(String(row.paid_theme_config || "{}"));
  } catch { /* empty */ }

  return c.json({ config });
});

/* ------------------------------------------------------------------ */
/*  Seller: update paid theme config                                   */
/* ------------------------------------------------------------------ */
themesRouter.put("/seller/theme-config", async (c) => {
  const user = getUserContext(c);
  const roleErr = requireRole(c, ["seller"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  // Premium theme config requires active Pro subscription
  const sub = await db
    .prepare("SELECT plan_code, status FROM seller_subscriptions WHERE seller_id = ?1")
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (!sub || String(sub.plan_code) !== "pro" || String(sub.status) !== "active") {
    return c.json({ error: "Active Pro subscription required for premium theme features.", requiresPro: true }, 403);
  }

  const body = await c.req.json() as Record<string, unknown>;

  // Validate known fields
  const allowed = [
    "countdownEnabled", "countdownEndDate", "countdownLabel",
    "animationStyle", "animationSpeed",
    "socialProofEnabled", "socialProofInterval",
    "marqueeText", "marqueeSpeed",
    "particleType", "particleDensity",
    "featuredProductId",
    "conversionBarEnabled", "conversionBarText",
  ];

  const config: Record<string, unknown> = {};
  for (const key of allowed) {
    if (key in body) config[key] = body[key];
  }

  await db
    .prepare("UPDATE sellers SET paid_theme_config = ?1 WHERE id = ?2")
    .bind(JSON.stringify(config), user.id)
    .run();

  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  Ozow webhook: theme purchase confirmation                         */
/* ------------------------------------------------------------------ */
themesRouter.post("/payments/ozow/theme-webhook", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  let rawPayload: Record<string, unknown>;
  const contentType = c.req.header("content-type") || "";
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const params = new URLSearchParams(await c.req.text());
    rawPayload = {};
    params.forEach((v, k) => { (rawPayload as Record<string, string>)[k] = v; });
  } else {
    rawPayload = await c.req.json() as Record<string, unknown>;
  }

  // Verify Ozow SHA-512 hash signature
  const privateKey = (c.env as Record<string, unknown>).OZOW_PRIVATE_KEY as string | undefined;
  if (privateKey) {
    const hashValid = await verifyPaymentWebhookHash(rawPayload, privateKey);
    if (!hashValid) {
      console.error("[themes:webhook] Invalid hash — possible tampering");
      return c.json({ error: "Invalid signature." }, 403);
    }
  }

  const ref = String(rawPayload.TransactionReference || rawPayload.transactionReference || "");
  const status = String(rawPayload.Status || rawPayload.status || "").toLowerCase();
  const isPaid = status === "complete";

  if (!ref) return c.json({ error: "Missing reference" }, 400);

  // Idempotency: prevent duplicate webhook processing
  const idempotencyKey = `theme:${ref}:${status}`;
  const alreadyProcessed = await db
    .prepare("SELECT idempotency_key FROM webhook_processed WHERE idempotency_key = ?1")
    .bind(idempotencyKey)
    .first();
  if (alreadyProcessed) return c.json({ ok: true, status: "already_processed" });

  // Find the pending purchase
  const purchase = await db
    .prepare("SELECT id, seller_id, theme_id, amount_zar FROM seller_theme_purchases WHERE payment_ref = ?1 AND status = 'pending'")
    .bind(ref)
    .first<Record<string, unknown>>();

  if (!purchase) {
    console.warn("[themes:webhook] Purchase not found for ref:", ref);
    return c.json({ ok: true, status: "not_found" });
  }

  try {
    if (isPaid) {
      await db
        .prepare("UPDATE seller_theme_purchases SET status = 'paid' WHERE id = ?1")
        .bind(String(purchase.id))
        .run();

      await addLedgerEntry(db, {
        sellerId: String(purchase.seller_id),
        type: "theme_purchase",
        amount: -Number(purchase.amount_zar),
        referenceType: "theme_purchase",
        referenceId: String(purchase.id),
        description: `Theme purchase confirmed (R${Number(purchase.amount_zar).toFixed(2)})`,
      });
    } else {
      await db
        .prepare("UPDATE seller_theme_purchases SET status = 'failed' WHERE id = ?1")
        .bind(String(purchase.id))
        .run();
    }
  } catch (err) {
    console.error("[themes:webhook] DB operation failed:", (err as Error)?.message || err);
    return c.json({ error: "Processing failed" }, 500);
  }

  // Record idempotency
  try {
    await db
      .prepare("INSERT INTO webhook_processed (idempotency_key, endpoint, status_code, payload_json) VALUES (?1, ?2, ?3, ?4)")
      .bind(idempotencyKey, "/payments/ozow/theme-webhook", 200, JSON.stringify(rawPayload))
      .run();
  } catch (err) { console.error("[themes:webhook-log] insert failed:", (err as Error)?.message || err); }

  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  Admin: list all themes with purchase stats                         */
/* ------------------------------------------------------------------ */
themesRouter.get("/admin/themes", async (c) => {
  const roleErr = requireRole(c, ["admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const rows = await db
    .prepare(`
      SELECT tc.*,
             COALESCE(stats.purchase_count, 0) AS purchase_count,
             COALESCE(stats.total_revenue, 0) AS total_revenue
      FROM theme_catalog tc
      LEFT JOIN (
        SELECT theme_id,
               COUNT(*) AS purchase_count,
               SUM(amount_zar) AS total_revenue
        FROM seller_theme_purchases
        WHERE status = 'paid'
        GROUP BY theme_id
      ) stats ON stats.theme_id = tc.id
      ORDER BY tc.sort_order
    `)
    .all();

  return c.json({
    themes: (rows.results || []).map((r: Record<string, unknown>) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      isFree: r.is_free === 1,
      priceZar: Number(r.price_zar),
      previewGradient: r.preview_gradient,
      features: JSON.parse(String(r.features_json || "[]")),
      sortOrder: r.sort_order,
      purchaseCount: Number(r.purchase_count),
      totalRevenue: Number(r.total_revenue),
    })),
  });
});

/* ------------------------------------------------------------------ */
/*  Admin: update theme pricing/details                                */
/* ------------------------------------------------------------------ */
themesRouter.put("/admin/themes/:themeId", async (c) => {
  const roleErr = requireRole(c, ["admin"]);
  if (roleErr) return roleErr;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database not configured" }, 503);

  const themeId = c.req.param("themeId");
  const body = await c.req.json() as {
    name?: string;
    description?: string;
    isFree?: boolean;
    priceZar?: number;
  };

  // Check theme exists
  const existing = await db
    .prepare("SELECT id FROM theme_catalog WHERE id = ?1")
    .bind(themeId)
    .first();

  if (!existing) return c.json({ error: "Theme not found" }, 404);

  const updates: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  if (body.name !== undefined) {
    updates.push(`name = ?${idx}`);
    values.push(body.name);
    idx++;
  }
  if (body.description !== undefined) {
    updates.push(`description = ?${idx}`);
    values.push(body.description);
    idx++;
  }
  if (body.isFree !== undefined) {
    updates.push(`is_free = ?${idx}`);
    values.push(body.isFree ? 1 : 0);
    idx++;
  }
  if (body.priceZar !== undefined) {
    updates.push(`price_zar = ?${idx}`);
    values.push(body.priceZar);
    idx++;
  }

  if (updates.length === 0) {
    return c.json({ error: "No fields to update" }, 400);
  }

  values.push(themeId);
  await db
    .prepare(`UPDATE theme_catalog SET ${updates.join(", ")} WHERE id = ?${idx}`)
    .bind(...values)
    .run();

  return c.json({ ok: true });
});
