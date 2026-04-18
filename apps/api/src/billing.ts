import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { addLedgerEntry } from "./ledger";
import { sendEmail, subscriptionRenewedEmail } from "./email";
import { buildOzowPaymentForm, postPaymentRequest, verifyPaymentWebhookHash } from "./ozow";
import { checkRateLimit } from "./security";
import { centsToZar, centsToZarString, zarToCents } from "./money";

type BillingEnv = {
  RESEND_API_KEY?: string;
  OZOW_SITE_CODE?: string;
  OZOW_PRIVATE_KEY?: string;
  OZOW_API_KEY?: string;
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

export const billingRouter = new Hono<{ Bindings: BillingEnv; Variables: Variables }>();

billingRouter.get("/seller/subscription", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const subscription = await database
    .prepare(
      `
      SELECT plan_code, status, billing_cycle, amount_zar, listing_limit, current_period_end
      FROM seller_subscriptions
      WHERE seller_id = ?1
      `
    )
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (!subscription) {
    return context.json({
      planCode: "free",
      status: "active",
      billingCycle: "monthly",
      amountZar: 0,
      listingLimit: 5,
      currentPeriodEnd: null
    });
  }

  // seller_subscriptions.amount_zar is integer cents post-rebuild.
  const amountCents = Number(subscription.amount_zar);
  return context.json({
    planCode: String(subscription.plan_code),
    status: String(subscription.status),
    billingCycle: String(subscription.billing_cycle),
    amountZar: centsToZar(amountCents),
    amountCents,
    listingLimit: Number(subscription.listing_limit),
    currentPeriodEnd: subscription.current_period_end ? String(subscription.current_period_end) : null
  });
});

billingRouter.post("/seller/subscription/upgrade", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);

  // Prevent duplicate subscription payments (1 per minute per seller)
  if (!(await checkRateLimit(`sub-upgrade:${user.id}`, 1, 60000))) {
    return context.json({ error: "Please wait before trying again." }, 429);
  }

  const payload = (await context.req.json()) as {
    planCode: "pro";
    billingCycle: "monthly" | "yearly";
  };

  if (payload.planCode !== "pro") {
    return context.json({ error: "Unsupported plan." }, 400);
  }

  // Read Pro plan pricing from admin settings (configurable rand string).
  const priceSetting = await database
    .prepare("SELECT value FROM sys_settings WHERE key = 'pro_plan_price_monthly'")
    .first<{ value: string }>().catch(() => null);
  const monthlyPrice = Number(priceSetting?.value) || 499;
  const amount = payload.billingCycle === "yearly" ? monthlyPrice * 10 : monthlyPrice;
  const amountCents = zarToCents(amount);
  const periodEnd = payload.billingCycle === "yearly" ? "+1 year" : "+1 month";

  // Build real Ozow payment form if credentials are configured.
  // Subscription is activated ONLY after Ozow confirms payment via webhook.
  // Without credentials (dev mode), we activate immediately (simulated).
  const ozowSiteCode = context.env.OZOW_SITE_CODE;
  const ozowPrivateKey = context.env.OZOW_PRIVATE_KEY;
  // Use request Origin for redirect URLs so local dev redirects correctly
  const origin = context.req.header("origin");
  const siteBaseUrl = origin || context.env.SITE_BASE_URL || "https://www.zomieks.com";
  const apiBaseUrl = context.env.API_BASE_URL || "https://api.zomieks.com";
  const isTest = context.env.OZOW_IS_TEST !== "false" ? "true" : "false";

  const ozowApiKey = context.env.OZOW_API_KEY;
  // In local dev, Ozow's servers can't reach localhost NotifyUrl — use a public endpoint
  // so Ozow's response-test page can complete and redirect to our SuccessUrl.
  const isLocalDev = siteBaseUrl.includes("localhost") || siteBaseUrl.includes("127.0.0.1");
  const notifyUrl = isLocalDev && isTest === "true"
    ? "https://httpbin.org/post"
    : `${apiBaseUrl}/payments/ozow/subscription-webhook`;

  if (ozowSiteCode && ozowPrivateKey && ozowApiKey) {
    // Get seller email for Customer field
    const seller = await database
      .prepare("SELECT email FROM sellers WHERE id = ?1")
      .bind(user.id)
      .first<Record<string, unknown>>();

    const subRef = `SUB-${user.id.slice(0, 8).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
    const ozowFields = {
      SiteCode: ozowSiteCode,
      CountryCode: "ZA",
      CurrencyCode: "ZAR",
      Amount: amount.toFixed(2),
      TransactionReference: subRef,
      BankReference: subRef.slice(0, 20),
      Optional1: user.id,
      Optional2: payload.billingCycle,
      Optional3: "subscription_upgrade",
      Optional4: "",
      Optional5: "",
      Customer: seller?.email ? String(seller.email) : "",
      CancelUrl: `${siteBaseUrl}/dashboard/settings?tab=billing&payment=cancelled`,
      ErrorUrl: `${siteBaseUrl}/dashboard/settings?tab=billing&payment=error`,
      SuccessUrl: `${siteBaseUrl}/dashboard/plans?payment=success&cycle=${payload.billingCycle}`,
      NotifyUrl: notifyUrl,
      IsTest: isTest,
    };

    // Use REST API (PostPaymentRequest) instead of form POST to avoid CORS/WAF issues
    const result = await postPaymentRequest(ozowFields, ozowApiKey, ozowPrivateKey);
    if ("error" in result) {
      console.error("[billing] Ozow PostPaymentRequest failed:", result.error);
      return context.json({ error: "Payment gateway error: " + result.error }, 502);
    }

    return context.json({
      ok: true,
      requiresPayment: true,
      checkout: {
        provider: "ozow",
        method: "redirect",
        redirectUrl: result.url,
        amount,
        planCode: "pro",
        billingCycle: payload.billingCycle,
        reference: subRef,
      },
    });
  }

  // Production guard: block simulated payments unless explicitly in dev mode
  const siteUrl = context.env.SITE_BASE_URL || "";
  const isDevMode = siteUrl.includes("localhost") || siteUrl.includes("127.0.0.1") || siteUrl.includes(".gitpod.io") || siteUrl.includes(".github.dev");
  if (!isDevMode) {
    return context.json({ error: "Payment gateway not configured. Please contact support." }, 503);
  }

  // DEV MODE: activate immediately (no Ozow credentials)
  console.warn("[billing:subscription] OZOW credentials not configured — returning simulated payment");
  await database
    .prepare(
      `INSERT OR REPLACE INTO seller_subscriptions
        (seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit, current_period_end, created_at, updated_at)
       VALUES (?1,'pro','active',?2,?3,500,datetime('now',?4),
         COALESCE((SELECT created_at FROM seller_subscriptions WHERE seller_id = ?1), CURRENT_TIMESTAMP),
         CURRENT_TIMESTAMP)`
    )
    .bind(user.id, payload.billingCycle, amountCents, periodEnd)
    .run();

  // Restore products that were auto-drafted on previous downgrade
  const autoDrafted = await database
    .prepare(`SELECT COUNT(*) as count FROM products WHERE seller_id = ?1 AND auto_drafted_at IS NOT NULL`)
    .bind(user.id)
    .first<Record<string, unknown>>();
  const restoredCount = Number(autoDrafted?.count || 0);

  if (restoredCount > 0) {
    await database
      .prepare(`UPDATE products SET status = 'published', auto_drafted_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?1 AND auto_drafted_at IS NOT NULL`)
      .bind(user.id)
      .run();
  }

  // Re-enable custom domain & restore saved premium theme
  await database
    .prepare(
      `UPDATE sellers SET
        custom_domain_disabled = 0,
        template_id = COALESCE(saved_template_id, template_id),
        saved_template_id = NULL,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?1`
    )
    .bind(user.id)
    .run();

  // Record in ledger as a direct payment (seller → platform, not from balance)
  await addLedgerEntry(database, {
    sellerId: user.id,
    type: "subscription_payment",
    amount: -amount,
    referenceType: "subscription",
    referenceId: user.id,
    description: `Pro plan subscription (${payload.billingCycle}): R${amount} — paid via Ozow`,
  });

  return context.json({ ok: true, planCode: "pro", listingLimit: 200, restoredProducts: restoredCount });
});

billingRouter.post("/seller/subscription/renew", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const payload = (await context.req.json()) as {
    billingCycle: "monthly" | "yearly";
  };

  if (payload.billingCycle !== "monthly" && payload.billingCycle !== "yearly") {
    return context.json({ error: "Invalid billing cycle." }, 400);
  }

  // Check existing subscription
  const existing = await database
    .prepare("SELECT plan_code, status, billing_cycle FROM seller_subscriptions WHERE seller_id = ?1")
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (!existing || String(existing.plan_code) !== "pro") {
    return context.json({ error: "No Pro subscription to renew. Use upgrade instead." }, 400);
  }

  // Read configurable pricing (same as upgrade endpoint)
  const renewPriceRow = await database
    .prepare("SELECT value FROM sys_settings WHERE key = 'pro_plan_price_monthly'")
    .first<{ value: string }>().catch(() => null);
  const renewMonthly = Number(renewPriceRow?.value) || 499;
  const amount = payload.billingCycle === "yearly" ? renewMonthly * 10 : renewMonthly;
  const amountCentsRenew = zarToCents(amount);

  // Build real Ozow payment form if credentials are configured.
  // Renewal is activated ONLY after Ozow confirms payment via webhook.
  const ozowSiteCode = context.env.OZOW_SITE_CODE;
  const ozowPrivateKey = context.env.OZOW_PRIVATE_KEY;
  // Use request Origin for redirect URLs so local dev redirects correctly
  const origin = context.req.header("origin");
  const siteBaseUrl = origin || context.env.SITE_BASE_URL || "https://www.zomieks.com";
  const apiBaseUrl = context.env.API_BASE_URL || "https://api.zomieks.com";
  const isTest = context.env.OZOW_IS_TEST !== "false" ? "true" : "false";

  const ozowApiKey = context.env.OZOW_API_KEY;
  const isLocalDevRen = siteBaseUrl.includes("localhost") || siteBaseUrl.includes("127.0.0.1");
  const notifyUrlRen = isLocalDevRen && isTest === "true"
    ? "https://httpbin.org/post"
    : `${apiBaseUrl}/payments/ozow/subscription-webhook`;

  if (ozowSiteCode && ozowPrivateKey && ozowApiKey) {
    const seller = await database
      .prepare("SELECT email FROM sellers WHERE id = ?1")
      .bind(user.id)
      .first<Record<string, unknown>>();

    const subRef = `REN-${user.id.slice(0, 8).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
    const ozowFields = {
      SiteCode: ozowSiteCode,
      CountryCode: "ZA",
      CurrencyCode: "ZAR",
      Amount: amount.toFixed(2),
      TransactionReference: subRef,
      BankReference: subRef.slice(0, 20),
      Optional1: user.id,
      Optional2: payload.billingCycle,
      Optional3: "subscription_renewal",
      Optional4: "",
      Optional5: "",
      Customer: seller?.email ? String(seller.email) : "",
      CancelUrl: `${siteBaseUrl}/dashboard/settings?tab=billing&payment=cancelled`,
      ErrorUrl: `${siteBaseUrl}/dashboard/settings?tab=billing&payment=error`,
      SuccessUrl: `${siteBaseUrl}/dashboard/plans?payment=success&cycle=${payload.billingCycle}`,
      NotifyUrl: notifyUrlRen,
      IsTest: isTest,
    };

    const result = await postPaymentRequest(ozowFields, ozowApiKey, ozowPrivateKey);
    if ("error" in result) {
      console.error("[billing] Ozow renew PostPaymentRequest failed:", result.error);
      return context.json({ error: "Payment gateway error: " + result.error }, 502);
    }

    return context.json({
      ok: true,
      requiresPayment: true,
      checkout: {
        provider: "ozow",
        method: "redirect",
        redirectUrl: result.url,
        amount,
        planCode: "pro",
        billingCycle: payload.billingCycle,
        reference: subRef,
      },
    });
  }

  // Production guard: block simulated payments unless explicitly in dev mode
  const siteUrl = context.env.SITE_BASE_URL || "";
  const isDevMode = siteUrl.includes("localhost") || siteUrl.includes("127.0.0.1") || siteUrl.includes(".gitpod.io") || siteUrl.includes(".github.dev");
  if (!isDevMode) {
    return context.json({ error: "Payment gateway not configured. Please contact support." }, 503);
  }

  // DEV MODE: activate immediately (no Ozow credentials)
  console.warn("[billing:renewal] OZOW credentials not configured — returning simulated payment");
  const periodEnd = payload.billingCycle === "yearly" ? "+1 year" : "+1 month";

  await database
    .prepare(
      `UPDATE seller_subscriptions
       SET status = 'active',
           billing_cycle = ?1,
           amount_zar = ?2,
           listing_limit = 500,
           current_period_end = datetime('now', ?3),
           updated_at = CURRENT_TIMESTAMP
       WHERE seller_id = ?4`
    )
    .bind(payload.billingCycle, amountCentsRenew, periodEnd, user.id)
    .run();

  // Restore products that were auto-drafted on downgrade
  const autoDrafted = await database
    .prepare(`SELECT COUNT(*) as count FROM products WHERE seller_id = ?1 AND auto_drafted_at IS NOT NULL`)
    .bind(user.id)
    .first<Record<string, unknown>>();
  const restoredCount = Number(autoDrafted?.count || 0);

  if (restoredCount > 0) {
    await database
      .prepare(`UPDATE products SET status = 'published', auto_drafted_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?1 AND auto_drafted_at IS NOT NULL`)
      .bind(user.id)
      .run();
  }

  // Re-enable custom domain & restore saved premium theme
  await database
    .prepare(
      `UPDATE sellers SET
        custom_domain_disabled = 0,
        template_id = COALESCE(saved_template_id, template_id),
        saved_template_id = NULL,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?1`
    )
    .bind(user.id)
    .run();

  await addLedgerEntry(database, {
    sellerId: user.id,
    type: "subscription_payment",
    amount: -amount,
    referenceType: "subscription",
    referenceId: user.id,
    description: `Pro plan renewal (${payload.billingCycle}): R${amount} — simulated (dev mode)`,
  });

  // Send confirmation email
  const seller = await database
    .prepare("SELECT name, email FROM sellers WHERE id = ?1")
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (seller?.email) {
    const email = subscriptionRenewedEmail(String(seller.name || "there"), payload.billingCycle, amount, restoredCount);
    email.to = String(seller.email);
    await sendEmail(email, context.env.RESEND_API_KEY).catch((err) => console.error("[billing:subscription] email failed:", err?.message || err));
  }

  return context.json({ ok: true, planCode: "pro", listingLimit: 200, billingCycle: payload.billingCycle, restoredProducts: restoredCount });
});

billingRouter.get("/seller/analytics/summary", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);

  const orderMetrics = await database
    .prepare(
      `
      SELECT
        COUNT(*) AS total_orders,
        SUM(CASE WHEN status = 'paid' OR status = 'completed' THEN subtotal ELSE 0 END) AS gross_sales,
        SUM(CASE WHEN status = 'paid' OR status = 'completed' THEN seller_amount ELSE 0 END) AS seller_earnings
      FROM orders
      WHERE seller_id = ?1
      `
    )
    .bind(user.id)
    .first<Record<string, unknown>>();

  const productMetrics = await database
    .prepare(
      `
      SELECT COUNT(*) AS total_products
      FROM products
      WHERE seller_id = ?1
      `
    )
    .bind(user.id)
    .first<Record<string, unknown>>();

  const conversion = Number(orderMetrics?.total_orders || 0) > 0
    ? Number(orderMetrics?.total_orders || 0) / Math.max(Number(productMetrics?.total_products || 1), 1)
    : 0;

  return context.json({
    totalOrders: Number(orderMetrics?.total_orders || 0),
    grossSales: Number(orderMetrics?.gross_sales || 0),
    sellerEarnings: Number(orderMetrics?.seller_earnings || 0),
    totalProducts: Number(productMetrics?.total_products || 0),
    avgOrdersPerProduct: Number(conversion.toFixed(2))
  });
});

/* Enhanced analytics — Pro plan only */
billingRouter.get("/seller/analytics/enhanced", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);

  // Check subscription
  const sub = await database
    .prepare("SELECT plan_code FROM seller_subscriptions WHERE seller_id = ?1")
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (!sub || String(sub.plan_code) !== "pro") {
    return context.json({ error: "Pro plan required for enhanced analytics." }, 403);
  }

  // Top-selling products
  const topProducts = await database
    .prepare(
      `SELECT p.name, COUNT(o.id) AS order_count, SUM(o.quantity) AS total_quantity,
              SUM(o.subtotal) AS total_revenue
       FROM orders o
       JOIN products p ON p.id = o.product_id
       WHERE o.seller_id = ?1 AND (o.status = 'paid' OR o.status = 'completed')
       GROUP BY o.product_id
       ORDER BY total_quantity DESC
       LIMIT 5`
    )
    .bind(user.id)
    .all();

  // Revenue over last 30 days (daily)
  const revenueByDay = await database
    .prepare(
      `SELECT DATE(created_at) AS day, SUM(seller_amount) AS revenue, COUNT(*) AS orders
       FROM orders
       WHERE seller_id = ?1 AND (status = 'paid' OR status = 'completed')
         AND created_at >= datetime('now', '-30 days')
       GROUP BY DATE(created_at)
       ORDER BY day ASC`
    )
    .bind(user.id)
    .all();

  // Order status breakdown
  const statusBreakdown = await database
    .prepare(
      `SELECT status, COUNT(*) AS count
       FROM orders
       WHERE seller_id = ?1
       GROUP BY status`
    )
    .bind(user.id)
    .all();

  return context.json({
    topProducts: (topProducts.results || []).map((r) => {
      const row = r as Record<string, unknown>;
      return {
        name: String(row.name),
        orderCount: Number(row.order_count || 0),
        totalQuantity: Number(row.total_quantity || 0),
        totalRevenue: Number(row.total_revenue || 0),
      };
    }),
    revenueByDay: (revenueByDay.results || []).map((r) => {
      const row = r as Record<string, unknown>;
      return {
        day: String(row.day),
        revenue: Number(row.revenue || 0),
        orders: Number(row.orders || 0),
      };
    }),
    statusBreakdown: (statusBreakdown.results || []).map((r) => {
      const row = r as Record<string, unknown>;
      return {
        status: String(row.status),
        count: Number(row.count || 0),
      };
    }),
  });
});

/* ------------------------------------------------------------------ */
/*  Ozow subscription payment webhook                                   */
/* ------------------------------------------------------------------ */
billingRouter.post("/payments/ozow/subscription-webhook", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  // Parse form-encoded or JSON
  let rawPayload: Record<string, unknown>;
  const contentType = context.req.header("content-type") || "";
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const params = new URLSearchParams(await context.req.text());
    rawPayload = {};
    params.forEach((v, k) => { (rawPayload as Record<string, string>)[k] = v; });
  } else {
    rawPayload = await context.req.json() as Record<string, unknown>;
  }

  // Verify hash — mandatory in production
  const privateKey = context.env.OZOW_PRIVATE_KEY;
  const siteUrl = context.env.SITE_BASE_URL || "";
  const isProduction = siteUrl.includes("zomieks.com");
  if (!privateKey && isProduction) {
    console.error("[Ozow Sub Webhook] OZOW_PRIVATE_KEY not configured in production — rejecting");
    return context.json({ error: "Server misconfiguration" }, 500);
  }
  if (privateKey) {
    const hashValid = await verifyPaymentWebhookHash(rawPayload, privateKey);
    if (!hashValid) {
      console.error("[Ozow Sub Webhook] Invalid hash");
      return context.json({ error: "Invalid signature." }, 403);
    }
  }

  const status = String(rawPayload.Status ?? rawPayload.status ?? "").toLowerCase();
  if (status !== "complete") {
    console.log("[Ozow Sub Webhook] Payment not complete:", status);
    return context.json({ ok: true });
  }

  // Extract seller ID and billing cycle from Optional fields
  const sellerId = String(rawPayload.Optional1 ?? rawPayload.optional1 ?? "");
  const billingCycle = String(rawPayload.Optional2 ?? rawPayload.optional2 ?? "monthly");
  const transactionRef = String(rawPayload.TransactionReference ?? rawPayload.transactionReference ?? "");

  if (!sellerId) {
    console.error("[Ozow Sub Webhook] No sellerId in Optional1");
    return context.json({ ok: true });
  }

  // Idempotency
  const idempotencyKey = `sub:${transactionRef}`;
  const already = await database
    .prepare("SELECT idempotency_key FROM webhook_processed WHERE idempotency_key = ?1")
    .bind(idempotencyKey)
    .first();
  if (already) return context.json({ ok: true, status: "already_processed" });

  // Read configurable pricing
  const priceRow = await database
    .prepare("SELECT value FROM sys_settings WHERE key = 'pro_plan_price_monthly'")
    .first<{ value: string }>().catch(() => null);
  const monthlyPriceWh = Number(priceRow?.value) || 499;
  const amount = billingCycle === "yearly" ? monthlyPriceWh * 10 : monthlyPriceWh;
  const amountCentsWh = zarToCents(amount);
  const periodEnd = billingCycle === "yearly" ? "+1 year" : "+1 month";

  // Activate subscription (amount stored as integer cents).
  await database
    .prepare(
      `INSERT OR REPLACE INTO seller_subscriptions
        (seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit, current_period_end, created_at, updated_at)
       VALUES (?1,'pro','active',?2,?3,500,datetime('now',?4),
         COALESCE((SELECT created_at FROM seller_subscriptions WHERE seller_id = ?1), CURRENT_TIMESTAMP),
         CURRENT_TIMESTAMP)`
    )
    .bind(sellerId, billingCycle, amountCentsWh, periodEnd)
    .run();

  // Restore products + theme + domain
  await database.batch([
    database.prepare("UPDATE products SET status = 'published', auto_drafted_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?1 AND auto_drafted_at IS NOT NULL").bind(sellerId),
    database.prepare("UPDATE sellers SET custom_domain_disabled = 0, template_id = COALESCE(saved_template_id, template_id), saved_template_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?1").bind(sellerId),
  ]);

  await addLedgerEntry(database, {
    sellerId,
    type: "subscription_payment",
    amount: -amount,
    referenceType: "subscription",
    referenceId: transactionRef,
    description: `Pro plan activated (${billingCycle}): R${amount} — paid via Ozow`,
  });

  // Record idempotency
  try {
    await database
      .prepare("INSERT INTO webhook_processed (idempotency_key, endpoint, status_code, payload_json) VALUES (?1,?2,?3,?4)")
      .bind(idempotencyKey, "/payments/ozow/subscription-webhook", 200, JSON.stringify(rawPayload))
      .run();
  } catch (err) { console.error("[billing:webhook-log] insert failed:", (err as Error)?.message || err); }

  // AFFILIATE COMMISSION — pay referrer R150 flat per month (recurring)
  try {
    const seller = await database
      .prepare("SELECT referred_by_code, name FROM sellers WHERE id = ?1")
      .bind(sellerId)
      .first<{ referred_by_code: string | null; name: string }>();

    if (seller?.referred_by_code) {
      const referrerCode = await database
        .prepare("SELECT seller_id FROM referral_codes WHERE code = ?1 AND active = 1 LIMIT 1")
        .bind(seller.referred_by_code)
        .first<{ seller_id: string }>();

      if (referrerCode) {
        // Check if commission already paid THIS billing period (prevent double-pay)
        const thisMonth = new Date().toISOString().slice(0, 7); // "2026-04"
        const existingThisMonth = await database
          .prepare(
            `SELECT id FROM referral_commissions
             WHERE referrer_seller_id = ?1 AND referred_seller_id = ?2
             AND created_at >= ?3 || '-01' AND created_at < ?3 || '-32'`
          )
          .bind(referrerCode.seller_id, sellerId, thisMonth)
          .first();

        if (!existingThisMonth) {
          const commSetting = await database
            .prepare("SELECT value FROM sys_settings WHERE key = 'affiliate_commission_flat'")
            .first<{ value: string }>();
          // Rand setting → integer cents.
          const commAmount = Number(commSetting?.value) || 150;
          const commAmountCents = zarToCents(commAmount);

          // Record commission. referral_commissions.sale_amount & commission_amount are integer cents.
          await database
            .prepare(
              `INSERT INTO referral_commissions (id, referrer_seller_id, referred_seller_id, order_id, sale_amount, commission_amount, referral_code)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
            )
            .bind(crypto.randomUUID(), referrerCode.seller_id, sellerId, transactionRef, amountCentsWh, commAmountCents, seller.referred_by_code)
            .run();

          // Credit referrer balance (cents).
          await database
            .prepare(
              `INSERT INTO seller_balances (seller_id, available_amount, pending_amount) VALUES (?1, ?2, 0)
               ON CONFLICT(seller_id) DO UPDATE SET available_amount = available_amount + ?2, updated_at = CURRENT_TIMESTAMP`
            )
            .bind(referrerCode.seller_id, commAmountCents)
            .run();

          // Ledger entry — amount in cents.
          await addLedgerEntry(database, {
            sellerId: referrerCode.seller_id,
            type: "affiliate_commission",
            amount: commAmountCents,
            referenceType: "referral",
            referenceId: sellerId,
            description: `Affiliate commission — ${seller.name || "seller"} renewed Pro (R${commAmount}/month)`,
          });

          console.log(`[Affiliate] Paid R${commAmount} to ${referrerCode.seller_id} for ${sellerId} Pro subscription`);
        }
      }
    }
  } catch (affErr) {
    console.error("[Affiliate] Commission error (non-blocking):", (affErr as Error).message);
  }

  console.log(`[Ozow Sub Webhook] Activated Pro (${billingCycle}) for seller ${sellerId}`);
  return context.json({ ok: true, status: "activated" });
});

/**
 * POST /payments/ozow/simulate-subscription-success
 * Dev-only: activate Pro subscription without going through Ozow webhook.
 * Used by MyPlansPage in local dev after returning from Ozow's sandbox.
 */
billingRouter.post("/payments/ozow/simulate-subscription-success", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  // Only allow in dev / test mode
  const siteUrl = context.env.SITE_BASE_URL || "";
  const isTest = context.env.OZOW_IS_TEST !== "false";
  if (siteUrl.includes("zomieks.com") && !isTest) {
    return context.json({ error: "Not available in production" }, 403);
  }

  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const user = getUserContext(context);
  if (!user) return context.json({ error: "Unauthorized" }, 401);

  const body = await context.req.json<{ billingCycle?: string }>().catch(() => ({} as { billingCycle?: string }));
  const billingCycle = body.billingCycle === "yearly" ? "yearly" : "monthly";
  const amount = billingCycle === "yearly" ? 2990 : 299;
  const amountCents = zarToCents(amount);
  const periodEnd = billingCycle === "yearly" ? "+1 year" : "+1 month";
  const simRef = `SIM-${user.id.slice(0, 8).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;

  await database
    .prepare(
      `INSERT OR REPLACE INTO seller_subscriptions
        (seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit, current_period_end, created_at, updated_at)
       VALUES (?1,'pro','active',?2,?3,500,datetime('now',?4),
         COALESCE((SELECT created_at FROM seller_subscriptions WHERE seller_id = ?1), CURRENT_TIMESTAMP),
         CURRENT_TIMESTAMP)`
    )
    .bind(user.id, billingCycle, amountCents, periodEnd)
    .run();

  await addLedgerEntry(database, {
    sellerId: user.id,
    type: "subscription_payment",
    amount: -amountCents,
    referenceType: "subscription",
    referenceId: simRef,
    description: `[DEV SIMULATE] Pro plan activated (${billingCycle}): R${amount}`,
  });

  console.log(`[billing:simulate-sub] Activated Pro (${billingCycle}) for seller ${user.id}`);
  return context.json({ ok: true, status: "activated" });
});
