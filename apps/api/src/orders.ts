import { Hono } from "hono";
import { requireDatabase } from "./db";
import { requireRole, getUserContext } from "./auth";
import { checkRateLimit, isValidEmail, verifyTurnstile } from "./security";
import { sendEmail, orderConfirmationEmail } from "./email";
import {
  buildOzowPaymentForm,
  postPaymentRequest,
} from "./ozow";
import { centsToZar, centsToZarString, zarToCents } from "./money";

type Env = {
  PLATFORM_FEE_PERCENT: string;
  DEFAULT_CURRENCY: string;
  OZOW_CALLBACK_SECRET?: string;
  OZOW_SITE_CODE?: string;
  OZOW_PRIVATE_KEY?: string;
  OZOW_API_KEY?: string;
  OZOW_IS_TEST?: string;
  API_BASE_URL?: string;
  SITE_BASE_URL?: string;
  RESEND_API_KEY?: string;
  CONFIG_CACHE?: KVNamespace;
};

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

export const ordersRouter = new Hono<{ Bindings: Env; Variables: Variables }>();

ordersRouter.post("/checkout", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  // Rate limit: 20 checkout attempts per IP per minute
  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!(await checkRateLimit(`checkout:${ip}`, 20))) {
    return context.json({ error: "Too many requests. Please try again later." }, 429);
  }

  const payload = (await context.req.json()) as {
    productId: string;
    quantity?: number;
    buyerEmail: string;
    buyerName?: string;
    buyerPhone?: string;
    shippingAddress?: string;
    referralCode?: string;
    tshirtColor?: string;
    tshirtSize?: string;
    /** Optional bank for direct bank payment (e.g. "capitec", "absa") */
    bank?: string;
    /** Store slug for return redirects */
    storeSlug?: string;
    /**
     * Client-generated idempotency key — a UUID (or similar) the browser
     * generates once per cart checkout attempt and replays on retry. A
     * second /checkout with the same (buyerEmail, idempotencyKey) returns
     * the existing order's payment URL instead of creating a duplicate.
     */
    idempotencyKey?: string;
  };

  // Validate buyer email
  if (!payload.buyerEmail || !isValidEmail(payload.buyerEmail.trim())) {
    return context.json({ error: "A valid email address is required." }, 400);
  }
  // Validate field lengths to prevent oversized payloads
  if (payload.shippingAddress && payload.shippingAddress.length > 500) {
    return context.json({ error: "Shipping address is too long (max 500 characters)." }, 400);
  }
  if (payload.buyerName && payload.buyerName.length > 100) {
    return context.json({ error: "Buyer name is too long (max 100 characters)." }, 400);
  }
  if (payload.buyerPhone && payload.buyerPhone.length > 20) {
    return context.json({ error: "Phone number is too long (max 20 characters)." }, 400);
  }
  // Cap idempotency key length — avoids unbounded input and keeps the
  // unique index small. Anything client-generated fits well under 128.
  const idempotencyKey = typeof payload.idempotencyKey === "string"
    ? payload.idempotencyKey.trim().slice(0, 128) || null
    : null;
  const buyerEmail = payload.buyerEmail.trim().toLowerCase();

  // Replay check — if the same (buyer, key) already exists, return its
  // order_ref without touching the DB or calling Ozow a second time.
  if (idempotencyKey) {
    const existing = await database
      .prepare("SELECT id, order_ref FROM orders WHERE buyer_email = ?1 AND idempotency_key = ?2")
      .bind(buyerEmail, idempotencyKey)
      .first<{ id: string; order_ref: string }>();
    if (existing) {
      return context.json({
        orderId: existing.id,
        orderRef: existing.order_ref,
        replayed: true,
      });
    }
  }

  const rawQty = payload.quantity && payload.quantity > 0 ? Math.floor(payload.quantity) : 1;
  if (rawQty > 50) {
    return context.json({ error: "Maximum 50 items per order." }, 400);
  }
  const quantity = Math.min(rawQty, 50);
  const productResult = await database
    .prepare(
      `
      SELECT id, seller_id, name, base_price, markup, partner_id, partner_template_id
      FROM products
      WHERE id = ?1 AND status = 'published'
      `
    )
    .bind(payload.productId)
    .first<Record<string, unknown>>();

  if (!productResult) {
    return context.json({ error: "Product not found." }, 404);
  }

  // Fetch platform settings for shipping, VAT — with KV edge cache
  const kvCache = context.env.CONFIG_CACHE as KVNamespace | undefined;
  const cacheKey = "platform-settings:checkout";
  let settings: Record<string, string> = {};
  if (kvCache) {
    const cached = await kvCache.get(cacheKey, "json") as Record<string, string> | null;
    if (cached) {
      settings = cached;
    }
  }
  if (!settings.shipping_flat_zar) {
    const settingsRows = await database
      .prepare(`SELECT key, value FROM platform_settings WHERE key IN ('shipping_flat_zar', 'actual_shipping_cost_zar', 'shipping_markup_zar', 'vat_rate_percent', 'platform_fee_percent')`)
      .all();
    for (const r of (settingsRows.results || []) as { key: string; value: string }[]) {
      settings[r.key] = r.value;
    }
    if (kvCache) {
      await kvCache.put(cacheKey, JSON.stringify(settings), { expirationTtl: 3600 });
    }
  }
  const vatRatePercent = Number(settings.vat_rate_percent || "15");

  const productName = String(productResult.name);
  const sellerId = String(productResult.seller_id);
  // products.markup + products.base_price are integer cents after rebuild.
  // platform_settings are text-stored rand strings — convert on read.
  const markupPerUnit = Number(productResult.markup);

  // Partner-aware pricing: if product has a partner, use partner template pricing
  const productPartnerId = productResult.partner_id ? String(productResult.partner_id) : null;
  const productPartnerTemplateId = productResult.partner_template_id ? String(productResult.partner_template_id) : null;
  let partnerPriceAtOrder: number | null = null;
  let shippingAmount: number; // cents
  let basePrice: number;       // cents
  let feePercent: number;

  if (productPartnerId && productPartnerTemplateId) {
    // Supplier marketplace path: use partner template pricing + category rules
    const partnerTemplate = await database
      .prepare("SELECT partner_price_zar, shipping_price_zar, category FROM partner_templates WHERE id = ?1 AND is_active = 1")
      .bind(productPartnerTemplateId)
      .first<Record<string, unknown>>();

    if (partnerTemplate) {
      // partner_templates.*_zar are cents after rebuild. Default `80` fallback
      // is rand → convert to cents.
      const partnerPrice = Number(partnerTemplate.partner_price_zar);
      partnerPriceAtOrder = partnerPrice;
      shippingAmount = partnerTemplate.shipping_price_zar !== null && partnerTemplate.shipping_price_zar !== undefined
        ? Number(partnerTemplate.shipping_price_zar)
        : zarToCents(80);

      // Fetch category pricing rules for hybrid model
      const category = String(partnerTemplate.category || "tshirt");
      const pricingRule = await database
        .prepare("SELECT base_fee_zar, commission_percent, seller_fee_percent FROM category_pricing_rules WHERE category = ?1")
        .bind(category)
        .first<Record<string, unknown>>();

      // base_fee_zar is cents after rebuild; commission/fee percents are rates.
      const baseFeeCents = pricingRule?.base_fee_zar !== undefined && pricingRule?.base_fee_zar !== null
        ? Number(pricingRule.base_fee_zar)
        : zarToCents(15);
      const commissionPct = Number(pricingRule?.commission_percent ?? 3);
      feePercent = Number(pricingRule?.seller_fee_percent ?? 10);

      // Hybrid pricing: base_price = partner_price + fixed_fee + (partner_price * commission%)
      // All values in cents; integer math is exact.
      const platformMarkupCents = baseFeeCents + Math.round(partnerPrice * commissionPct / 100);
      basePrice = partnerPrice + platformMarkupCents;
    } else {
      // Partner template not found or inactive — fall back to product base price.
      basePrice = Number(productResult.base_price);
      shippingAmount = zarToCents(settings.actual_shipping_cost_zar || settings.shipping_flat_zar || "65")
        + zarToCents(settings.shipping_markup_zar || "35");
      feePercent = Number(settings.platform_fee_percent || context.env.PLATFORM_FEE_PERCENT || "15");
    }
  } else {
    // Legacy path: no partner — use original pricing model
    basePrice = Number(productResult.base_price);
    shippingAmount = zarToCents(settings.actual_shipping_cost_zar || settings.shipping_flat_zar || "65")
      + zarToCents(settings.shipping_markup_zar || "35");
    feePercent = Number(settings.platform_fee_percent || context.env.PLATFORM_FEE_PERCENT || "15");
  }

  const unitPrice = basePrice + markupPerUnit;            // cents
  const subtotal = unitPrice * quantity;                  // cents
  const checkoutTotal = subtotal + shippingAmount;        // cents

  // Platform fee on seller's MARKUP only (cents × percentage → cents).
  const markupTotal = markupPerUnit * quantity; // cents
  const platformFee = Math.round(markupTotal * (feePercent / 100));
  const sellerAmount = markupTotal - platformFee;

  // VAT: extract VAT-inclusive amount (SA uses VAT-inclusive pricing).
  // checkoutTotal is cents; result stays in cents.
  const vatAmount = Math.round(checkoutTotal * (vatRatePercent / (100 + vatRatePercent)));

  const orderId = crypto.randomUUID();
  const paymentId = crypto.randomUUID();
  const orderRef = `ZOM-${Date.now().toString(36).toUpperCase()}-${Array.from(crypto.getRandomValues(new Uint8Array(3)), b => b.toString(36)).join("").slice(0, 4).toUpperCase()}`;
  const providerReference = `OZOW-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

  const VALID_SIZES = ["S", "M", "L", "XL", "2XL", "3XL"];
  const tshirtSize = payload.tshirtSize && VALID_SIZES.includes(payload.tshirtSize) ? payload.tshirtSize : "M";

  // P7: Batch all checkout DB writes into a single round-trip
  const batchStatements = [
    database
      .prepare(`INSERT OR IGNORE INTO sellers (id, email, role) VALUES (?1, ?2, 'seller')`)
      .bind(sellerId, `${sellerId}@zomieks.local`),
    database
      .prepare(`INSERT OR IGNORE INTO seller_balances (seller_id, available_amount, pending_amount) VALUES (?1, 0, 0)`)
      .bind(sellerId),
    database
      .prepare(
        `INSERT INTO orders (
          id, order_ref, product_id, seller_id, buyer_email, buyer_name, buyer_phone, shipping_address, quantity, unit_price, subtotal,
          platform_fee, seller_amount, currency, tshirt_color, tshirt_size, shipping_amount, vat_amount,
          partner_id, partner_template_id, partner_price_at_order, idempotency_key,
          status, fulfillment_status
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, 'pending_payment', 'awaiting_payment')`
      )
      .bind(
        orderId, orderRef, payload.productId, sellerId, buyerEmail,
        payload.buyerName?.trim() || null,
        payload.buyerPhone?.trim() || null,
        payload.shippingAddress?.trim() || null,
        quantity, unitPrice, subtotal, platformFee, sellerAmount,
        context.env.DEFAULT_CURRENCY || "ZAR", payload.tshirtColor || "#FFFFFF", tshirtSize,
        shippingAmount, vatAmount,
        productPartnerId, productPartnerTemplateId, partnerPriceAtOrder,
        idempotencyKey,
      ),
    database
      .prepare(`INSERT INTO payments (id, order_id, provider, provider_reference, amount, status) VALUES (?1, ?2, 'ozow', ?3, ?4, 'initiated')`)
      .bind(paymentId, orderId, providerReference, checkoutTotal),
  ];

  try {
    await database.batch(batchStatements);
  } catch (err) {
    // Race: two concurrent /checkout calls with the same idempotency key
    // raced past the SELECT above. The unique index makes the INSERT fail
    // on the loser — re-read the winner and return its order_ref so the
    // client still gets a usable response.
    if (idempotencyKey) {
      const winner = await database
        .prepare("SELECT id, order_ref FROM orders WHERE buyer_email = ?1 AND idempotency_key = ?2")
        .bind(buyerEmail, idempotencyKey)
        .first<{ id: string; order_ref: string }>();
      if (winner) {
        return context.json({ orderId: winner.id, orderRef: winner.order_ref, replayed: true });
      }
    }
    throw err;
  }

  // Create order template snapshot (non-blocking — best effort)
  try {
    const productRow = await database
      .prepare("SELECT template_id, design_json, design_json_back FROM products WHERE id = ?1")
      .bind(payload.productId)
      .first<Record<string, unknown>>();

    if (productRow?.template_id) {
      const templateRow = await database
        .prepare("SELECT id, current_version FROM product_templates WHERE id = ?1 AND current_version > 0")
        .bind(String(productRow.template_id))
        .first<Record<string, unknown>>();

      if (templateRow) {
        const versionRow = await database
          .prepare("SELECT id, snapshot_json FROM template_versions WHERE template_id = ?1 AND version = ?2")
          .bind(String(templateRow.id), Number(templateRow.current_version))
          .first<Record<string, unknown>>();

        const snapshotId = crypto.randomUUID();
        // Store the full versioned snapshot — orders must ONLY reference versioned data
        const geometrySnapshot = versionRow?.snapshot_json ? String(versionRow.snapshot_json) : null;
        // Extract versioned asset refs from the published snapshot.
        // The publish step writes bundle r2_keys as versioned paths (templates/{id}/v{N}/...).
        // We resolve refs through the snapshot's bundle_version field, not by string matching.
        let assetRefs: string | null = null;
        if (geometrySnapshot) {
          try {
            const snap = JSON.parse(geometrySnapshot);
            const publishedVersion = Number(snap.template?.current_version || snap.bundles?.[0]?.bundle_version || 0);
            const refs: Record<string, string> = {};
            for (const bundle of (snap.bundles || [])) {
              // Only include assets that belong to the published version
              if (bundle.r2_key && bundle.bundle_version === publishedVersion) {
                refs[`${bundle.view_name}/${bundle.asset_type}`] = bundle.r2_key;
              }
            }
            assetRefs = Object.keys(refs).length > 0 ? JSON.stringify(refs) : null;
          } catch { /* ignore */ }
        }

        await database
          .prepare(
            `INSERT OR IGNORE INTO order_template_snapshots
             (id, order_id, template_id, template_version_id, variant_color, variant_size, surface_snapshot_json, geometry_snapshot_json, asset_refs_json, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, datetime('now'))`
          )
          .bind(
            snapshotId, orderId, String(templateRow.id),
            versionRow ? String(versionRow.id) : null,
            payload.tshirtColor || null,
            tshirtSize || null,
            JSON.stringify({
              design_json_front: productRow.design_json || null,
              design_json_back: productRow.design_json_back || null,
            }),
            geometrySnapshot,
            assetRefs,
          )
          .run();
      }
    }
  } catch (err) {
    console.warn("[orders] Template snapshot creation failed, creating fallback snapshot:", (err as Error)?.message);
    // Create a minimal fallback snapshot with current product data so print file generation has something to work with
    try {
      const fallbackSnapshotId = crypto.randomUUID();
      await database
        .prepare(
          `INSERT OR IGNORE INTO order_template_snapshots
           (id, order_id, template_id, template_version_id, variant_color, variant_size, surface_snapshot_json, geometry_snapshot_json, asset_refs_json, created_at)
           VALUES (?1, ?2, NULL, NULL, ?3, ?4, ?5, NULL, NULL, datetime('now'))`
        )
        .bind(
          fallbackSnapshotId, orderId,
          payload.tshirtColor || null,
          tshirtSize || null,
          JSON.stringify({
            fallback: true,
            product_name: productName,
            base_price: basePrice,
            sell_price: unitPrice,
          }),
        )
        .run();
    } catch (fallbackErr) {
      console.error("[orders] Fallback snapshot creation also failed:", (fallbackErr as Error)?.message);
    }
  }

  // Look up seller's store name and theme colors for branded email
  let sellerStoreName = "Zomieks";
  let sellerPrimaryColor: string | undefined;
  let sellerSecondaryColor: string | undefined;
  try {
    const sellerRow = await database
      .prepare("SELECT name, primary_color, secondary_color FROM sellers WHERE id = ?1")
      .bind(sellerId)
      .first<Record<string, unknown>>();
    if (sellerRow?.name) sellerStoreName = String(sellerRow.name);
    if (sellerRow?.primary_color) sellerPrimaryColor = String(sellerRow.primary_color);
    if (sellerRow?.secondary_color) sellerSecondaryColor = String(sellerRow.secondary_color);
  } catch { /* fallback to default */ }

  // Send order confirmation email (fire and forget). Email template expects rands.
  const confirmEmail = orderConfirmationEmail(orderRef, productName, centsToZar(checkoutTotal), payload.buyerName || "", sellerStoreName, undefined, sellerPrimaryColor, sellerSecondaryColor);
  confirmEmail.to = payload.buyerEmail.trim();
  context.executionCtx.waitUntil(
    sendEmail(confirmEmail, context.env.RESEND_API_KEY).catch((err) => console.error("[orders:checkout] email failed:", err?.message || err))
  );

  // Build real Ozow payment form if credentials are configured
  const ozowSiteCode = context.env.OZOW_SITE_CODE;
  const ozowPrivateKey = context.env.OZOW_PRIVATE_KEY;
  const siteBaseUrl = context.env.SITE_BASE_URL || context.req.header("origin") || "https://www.zomieks.com";
  const apiBaseUrl = context.env.API_BASE_URL || "https://api.zomieks.com";
  const isTest = context.env.OZOW_IS_TEST !== "false" ? "true" : "false";
  // Build return URL with store context so cancelled/errored payments go back to the store
  const storeParam = payload.storeSlug ? `&store=${encodeURIComponent(payload.storeSlug)}` : "";
  // In local dev (SITE_BASE_URL is localhost), Ozow's servers can't reach the NotifyUrl.
  // Use a publicly accessible endpoint so Ozow's response-test page doesn't hang waiting for
  // the webhook. Actual payment processing uses /payments/ozow/simulate-success on the client.
  const isLocalDev = siteBaseUrl.includes("localhost") || siteBaseUrl.includes("127.0.0.1");
  const notifyUrl = isLocalDev && isTest === "true"
    ? "https://httpbin.org/post"
    : `${apiBaseUrl}/payments/ozow/webhook`;

  if (ozowSiteCode && ozowPrivateKey) {
    // Ozow speaks rand decimal strings; convert from cents.
    const amountStr = centsToZarString(checkoutTotal);
    const ozowFields = {
      SiteCode: ozowSiteCode,
      CountryCode: "ZA",
      CurrencyCode: "ZAR",
      Amount: amountStr,
      TransactionReference: orderRef,
      BankReference: orderRef.slice(0, 20), // max 20 chars for bank statement
      Optional1: orderId,
      Optional2: sellerId,
      Optional3: "",
      Optional4: "",
      Optional5: "",
      Customer: payload.buyerEmail.trim(),
      CancelUrl: `${siteBaseUrl}/checkout/cancelled?ref=${encodeURIComponent(orderRef)}${storeParam}`,
      ErrorUrl: `${siteBaseUrl}/checkout/error?ref=${encodeURIComponent(orderRef)}${storeParam}`,
      SuccessUrl: `${siteBaseUrl}/checkout/success?ref=${encodeURIComponent(orderRef)}${storeParam}`,
      NotifyUrl: notifyUrl,
      IsTest: isTest,
    };

    // Use REST API (PostPaymentRequest) for all payments — avoids WAF/CORS issues with form POST
    const ozowApiKey = context.env.OZOW_API_KEY;
    if (ozowApiKey) {
      const bankId = payload.bank ? payload.bank.toLowerCase() : undefined;
      const result = await postPaymentRequest(ozowFields, ozowApiKey, ozowPrivateKey, bankId);
      if ("url" in result) {
        // Response: return rands for frontend display compatibility. The
        // corresponding *_cents fields are also included for any client
        // that wants exact integer math.
        return context.json({
          orderId,
          orderRef,
          providerReference,
          checkout: {
            provider: "ozow",
            method: "redirect",
            redirectUrl: result.url,
            subtotal: centsToZar(subtotal),
            shippingAmount: centsToZar(shippingAmount),
            vatAmount: centsToZar(vatAmount),
            amount: centsToZar(checkoutTotal),
            subtotalCents: subtotal,
            shippingCents: shippingAmount,
            vatCents: vatAmount,
            amountCents: checkoutTotal,
            discountAmount: 0,
            currency: "ZAR",
            productName,
            tshirtSize,
          },
        });
      }
      // REST API failed — fall back to form POST
      console.warn("[orders:checkout] PostPaymentRequest failed, falling back to form POST:", result.error);
    }

    const formFields = await buildOzowPaymentForm(ozowFields, ozowPrivateKey);

    return context.json({
      orderId,
      orderRef,
      providerReference,
      checkout: {
        provider: "ozow",
        method: "form_post",
        action: "https://pay.ozow.com/",
        fields: formFields,
        subtotal: centsToZar(subtotal),
        shippingAmount: centsToZar(shippingAmount),
        vatAmount: centsToZar(vatAmount),
        amount: centsToZar(checkoutTotal),
        subtotalCents: subtotal,
        shippingCents: shippingAmount,
        vatCents: vatAmount,
        amountCents: checkoutTotal,
        discountAmount: 0,
        currency: "ZAR",
        productName,
        tshirtSize,
      },
    });
  }

  // Production guard: block simulated payments in production
  const siteUrl = context.env.SITE_BASE_URL || "";
  if (siteUrl.includes("zomieks.com")) {
    return context.json({ error: "Payment gateway not configured. Please contact support." }, 503);
  }
  // Dev fallback: simulated payment
  console.warn("[orders:checkout] OZOW credentials not configured — returning simulated payment");
  return context.json({
    orderId,
    orderRef,
    providerReference,
    checkout: {
      provider: "ozow",
      method: "simulated",
      redirectUrl: `/checkout/simulated?orderRef=${encodeURIComponent(orderRef)}`,
      subtotal: centsToZar(subtotal),
      shippingAmount: centsToZar(shippingAmount),
      vatAmount: centsToZar(vatAmount),
      amount: centsToZar(checkoutTotal),
      subtotalCents: subtotal,
      shippingCents: shippingAmount,
      vatCents: vatAmount,
      amountCents: checkoutTotal,
      discountAmount: 0,
      currency: context.env.DEFAULT_CURRENCY || "ZAR",
      productName,
      tshirtSize,
    },
  });
});

/* ------------------------------------------------------------------ */
/*  Sample order — seller buys own product at base cost                */
/* ------------------------------------------------------------------ */
ordersRouter.post("/seller/sample-order", async (context) => {
  const authError = requireRole(context, ["seller"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!(await checkRateLimit(`sample:${ip}`, 10))) {
    return context.json({ error: "Too many requests. Please try again later." }, 429);
  }

  const user = getUserContext(context);
  const payload = (await context.req.json()) as {
    productId: string;
    tshirtSize?: string;
    tshirtColor?: string;
    buyerEmail: string;
    buyerName?: string;
    buyerPhone?: string;
    shippingAddress?: string;
    bank?: string;
    rush?: boolean;
    idempotencyKey?: string;
  };

  if (!payload.buyerEmail || !isValidEmail(payload.buyerEmail.trim())) {
    return context.json({ error: "A valid email address is required." }, 400);
  }
  if (payload.shippingAddress && payload.shippingAddress.length > 500) {
    return context.json({ error: "Shipping address is too long (max 500 characters)." }, 400);
  }
  if (payload.buyerPhone && payload.buyerPhone.length > 20) {
    return context.json({ error: "Phone number is too long (max 20 characters)." }, 400);
  }

  // Idempotency: prevent duplicate sample orders within 60 seconds for same seller+product
  const recentDupe = await database
    .prepare(
      `SELECT order_ref FROM orders
       WHERE seller_id = ?1 AND product_id = ?2 AND order_type = 'sample'
         AND created_at > datetime('now', '-60 seconds')
       LIMIT 1`
    )
    .bind(user.id, payload.productId)
    .first<{ order_ref: string }>();

  if (recentDupe) {
    return context.json({ error: "A sample order for this product was just placed. Please wait before ordering again.", orderRef: recentDupe.order_ref }, 409);
  }

  // Fetch product — must belong to this seller
  const productResult = await database
    .prepare("SELECT id, seller_id, name, base_price, markup FROM products WHERE id = ?1 AND status = 'published'")
    .bind(payload.productId)
    .first<Record<string, unknown>>();

  if (!productResult) {
    return context.json({ error: "Product not found." }, 404);
  }
  if (String(productResult.seller_id) !== user.id) {
    return context.json({ error: "You can only order samples of your own products." }, 403);
  }

  // Fetch platform settings for shipping & VAT
  const kvCache = context.env.CONFIG_CACHE as KVNamespace | undefined;
  const cacheKey = "platform-settings:checkout";
  let settings: Record<string, string> = {};
  if (kvCache) {
    const cached = await kvCache.get(cacheKey, "json") as Record<string, string> | null;
    if (cached) settings = cached;
  }
  if (!settings.shipping_flat_zar) {
    const settingsRows = await database
      .prepare(`SELECT key, value FROM platform_settings WHERE key IN ('shipping_flat_zar', 'actual_shipping_cost_zar', 'shipping_markup_zar', 'vat_rate_percent')`)
      .all();
    for (const r of (settingsRows.results || []) as { key: string; value: string }[]) {
      settings[r.key] = r.value;
    }
    if (kvCache) {
      await kvCache.put(cacheKey, JSON.stringify(settings), { expirationTtl: 3600 });
    }
  }

  // All platform_settings are rand strings — convert to cents on read.
  const actualShippingCost = zarToCents(settings.actual_shipping_cost_zar || settings.shipping_flat_zar || "65");
  const shippingMarkup = zarToCents(settings.shipping_markup_zar || "35");
  const shippingAmount = actualShippingCost + shippingMarkup; // cents
  const vatRatePercent = Number(settings.vat_rate_percent || "15");

  const productName = String(productResult.name);
  const sellerId = String(productResult.seller_id);
  const basePrice = Number(productResult.base_price); // cents (from products)

  // Rush delivery: +R50 for 1-2 business day delivery
  const rushFee = payload.rush ? zarToCents(50) : 0;

  // Sample pricing: base cost only — no markup, no platform fee, no seller payout
  const quantity = 1;
  const unitPrice = basePrice;                    // cents
  const subtotal = unitPrice * quantity;          // cents
  const checkoutTotal = subtotal + shippingAmount + rushFee; // cents
  const platformFee = 0;
  const sellerAmount = 0;
  const vatAmount = Math.round(checkoutTotal * (vatRatePercent / (100 + vatRatePercent))); // cents

  const orderId = crypto.randomUUID();
  const paymentId = crypto.randomUUID();
  const orderRef = `ZOM-${Date.now().toString(36).toUpperCase()}-${Array.from(crypto.getRandomValues(new Uint8Array(3)), b => b.toString(36)).join("").slice(0, 4).toUpperCase()}`;
  const providerReference = `OZOW-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

  const VALID_SIZES = ["S", "M", "L", "XL", "2XL", "3XL"];
  const tshirtSize = payload.tshirtSize && VALID_SIZES.includes(payload.tshirtSize) ? payload.tshirtSize : "M";

  const batchStatements = [
    database.prepare("INSERT OR IGNORE INTO sellers (id, email, role) VALUES (?1, ?2, 'seller')").bind(sellerId, `${sellerId}@zomieks.local`),
    database.prepare("INSERT OR IGNORE INTO seller_balances (seller_id, available_amount, pending_amount) VALUES (?1, 0, 0)").bind(sellerId),
    database
      .prepare(
        `INSERT INTO orders (
          id, order_ref, product_id, seller_id, buyer_email, buyer_name, buyer_phone, shipping_address, quantity, unit_price, subtotal,
          platform_fee, seller_amount, currency, tshirt_color, tshirt_size, shipping_amount, vat_amount, actual_shipping_cost, shipping_markup,
          status, fulfillment_status, order_type
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, 'pending_payment', 'awaiting_payment', 'sample')`
      )
      .bind(
        orderId, orderRef, payload.productId, sellerId, payload.buyerEmail.trim(),
        payload.buyerName?.trim() || null,
        payload.buyerPhone?.trim() || null,
        payload.shippingAddress?.trim() || null,
        quantity, unitPrice, subtotal, platformFee, sellerAmount,
        context.env.DEFAULT_CURRENCY || "ZAR", payload.tshirtColor || "#FFFFFF", tshirtSize,
        shippingAmount, vatAmount, actualShippingCost, shippingMarkup
      ),
    database
      .prepare("INSERT INTO payments (id, order_id, provider, provider_reference, amount, status) VALUES (?1, ?2, 'ozow', ?3, ?4, 'initiated')")
      .bind(paymentId, orderId, providerReference, checkoutTotal),
  ];

  await database.batch(batchStatements);

  // Send order confirmation email — template expects rands.
  const confirmEmail = orderConfirmationEmail(orderRef, productName, centsToZar(checkoutTotal), payload.buyerName || "", "Zomieks (Sample Order)");
  confirmEmail.to = payload.buyerEmail.trim();
  context.executionCtx.waitUntil(
    sendEmail(confirmEmail, context.env.RESEND_API_KEY).catch((err) => console.error("[orders:sample] email failed:", err?.message || err))
  );

  // Build Ozow payment
  const ozowSiteCode = context.env.OZOW_SITE_CODE;
  const ozowPrivateKey = context.env.OZOW_PRIVATE_KEY;
  const siteBaseUrl = context.env.SITE_BASE_URL || context.req.header("origin") || "https://www.zomieks.com";
  const apiBaseUrl = context.env.API_BASE_URL || "https://api.zomieks.com";
  const isTest = context.env.OZOW_IS_TEST !== "false" ? "true" : "false";
  const isLocalDev = siteBaseUrl.includes("localhost") || siteBaseUrl.includes("127.0.0.1");
  const notifyUrl = isLocalDev && isTest === "true" ? "https://httpbin.org/post" : `${apiBaseUrl}/payments/ozow/webhook`;

  if (ozowSiteCode && ozowPrivateKey) {
    const ozowFields = {
      SiteCode: ozowSiteCode,
      CountryCode: "ZA",
      CurrencyCode: "ZAR",
      Amount: centsToZarString(checkoutTotal),
      TransactionReference: orderRef,
      BankReference: orderRef.slice(0, 20),
      Optional1: orderId,
      Optional2: sellerId,
      Optional3: "sample",
      Optional4: "",
      Optional5: "",
      Customer: payload.buyerEmail.trim(),
      CancelUrl: `${siteBaseUrl}/checkout/cancelled?ref=${encodeURIComponent(orderRef)}&sample=1`,
      ErrorUrl: `${siteBaseUrl}/checkout/error?ref=${encodeURIComponent(orderRef)}&sample=1`,
      SuccessUrl: `${siteBaseUrl}/checkout/success?ref=${encodeURIComponent(orderRef)}&sample=1`,
      NotifyUrl: notifyUrl,
      IsTest: isTest,
    };

    const ozowApiKey = context.env.OZOW_API_KEY;
    if (ozowApiKey) {
      const bankId = payload.bank ? payload.bank.toLowerCase() : undefined;
      const result = await postPaymentRequest(ozowFields, ozowApiKey, ozowPrivateKey, bankId);
      if ("url" in result) {
        return context.json({
          orderId,
          orderRef,
          providerReference,
          checkout: {
            provider: "ozow",
            method: "redirect",
            redirectUrl: result.url,
            subtotal: centsToZar(subtotal),
            shippingAmount: centsToZar(shippingAmount),
            vatAmount: centsToZar(vatAmount),
            amount: centsToZar(checkoutTotal),
            subtotalCents: subtotal,
            shippingCents: shippingAmount,
            vatCents: vatAmount,
            amountCents: checkoutTotal,
            discountAmount: 0,
            currency: "ZAR",
            productName,
            tshirtSize,
            orderType: "sample",
          },
        });
      }
      console.warn("[orders:sample] PostPaymentRequest failed, falling back to form POST:", result.error);
    }

    const formFields = await buildOzowPaymentForm(ozowFields, ozowPrivateKey);
    return context.json({
      orderId,
      orderRef,
      providerReference,
      checkout: {
        provider: "ozow",
        method: "form_post",
        action: "https://pay.ozow.com/",
        fields: formFields,
        subtotal: centsToZar(subtotal),
        shippingAmount: centsToZar(shippingAmount),
        vatAmount: centsToZar(vatAmount),
        amount: centsToZar(checkoutTotal),
        subtotalCents: subtotal,
        shippingCents: shippingAmount,
        vatCents: vatAmount,
        amountCents: checkoutTotal,
        discountAmount: 0,
        currency: "ZAR",
        productName,
        tshirtSize,
        orderType: "sample",
      },
    });
  }

  // Production guard
  const siteUrl = context.env.SITE_BASE_URL || "";
  if (siteUrl.includes("zomieks.com")) {
    return context.json({ error: "Payment gateway not configured. Please contact support." }, 503);
  }
  // Dev fallback: simulated payment
  return context.json({
    orderId,
    orderRef,
    providerReference,
    checkout: {
      provider: "ozow",
      method: "simulated",
      redirectUrl: `/checkout/simulated?orderRef=${encodeURIComponent(orderRef)}`,
      subtotal: centsToZar(subtotal),
      shippingAmount: centsToZar(shippingAmount),
      vatAmount: centsToZar(vatAmount),
      amount: centsToZar(checkoutTotal),
      subtotalCents: subtotal,
      shippingCents: shippingAmount,
      vatCents: vatAmount,
      amountCents: checkoutTotal,
      discountAmount: 0,
      currency: context.env.DEFAULT_CURRENCY || "ZAR",
      productName,
      tshirtSize,
      orderType: "sample",
    },
  });
});

/* ------------------------------------------------------------------ */
/*  Cart checkout — multiple items, single Ozow payment                */
/* ------------------------------------------------------------------ */
ordersRouter.post("/cart/checkout", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!(await checkRateLimit(`checkout:${ip}`, 10))) {
    return context.json({ error: "Too many requests. Please try again later." }, 429);
  }

  const payload = (await context.req.json()) as {
    items: Array<{
      productId: string;
      quantity?: number;
      tshirtColor?: string;
      tshirtSize?: string;
    }>;
    buyerEmail: string;
    buyerName?: string;
    buyerPhone?: string;
    shippingAddress?: string;
    /** Optional bank for direct bank payment (e.g. "capitec", "absa") */
    bank?: string;
    /** Store slug for return redirects */
    storeSlug?: string;
  };

  if (!payload.buyerEmail || !isValidEmail(payload.buyerEmail.trim())) {
    return context.json({ error: "A valid email address is required." }, 400);
  }
  if (payload.shippingAddress && payload.shippingAddress.length > 500) {
    return context.json({ error: "Shipping address is too long (max 500 characters)." }, 400);
  }
  if (payload.buyerName && payload.buyerName.length > 100) {
    return context.json({ error: "Buyer name is too long (max 100 characters)." }, 400);
  }
  if (payload.buyerPhone && payload.buyerPhone.length > 20) {
    return context.json({ error: "Phone number is too long (max 20 characters)." }, 400);
  }
  if (!payload.items || !Array.isArray(payload.items) || payload.items.length === 0) {
    return context.json({ error: "At least one item is required." }, 400);
  }
  if (payload.items.length > 20) {
    return context.json({ error: "Maximum 20 items per order." }, 400);
  }
  const totalQty = payload.items.reduce((sum, i) => sum + (i.quantity || 1), 0);
  if (totalQty > 200) {
    return context.json({ error: "Maximum 200 total items per order." }, 400);
  }

  const settingsRows = await database
    .prepare("SELECT key, value FROM platform_settings WHERE key IN ('shipping_flat_zar', 'vat_rate_percent', 'platform_fee_percent')")
    .all();
  const settings: Record<string, string> = {};
  for (const r of (settingsRows.results || []) as { key: string; value: string }[]) {
    settings[r.key] = r.value;
  }
  // Convert rand settings to cents; shippingAmount stays in cents thereafter.
  const shippingAmount = zarToCents(settings.shipping_flat_zar || "100");
  const vatRatePercent = Number(settings.vat_rate_percent || "15");
  const feePercent = Number(settings.platform_fee_percent || context.env.PLATFORM_FEE_PERCENT || "15");

  // Validate sizes
  const VALID_SIZES = ["S", "M", "L", "XL", "2XL", "3XL"];

  // Create one order per item
  const batchRef = `ZOM-CART-${Date.now().toString(36).toUpperCase()}`;
  const createdOrders: Array<{ orderId: string; orderRef: string }> = [];
  let cartSubtotal = 0;
  const batchStatements: D1PreparedStatement[] = [];

  // Shipping is split in integer cents; remainder goes to the last item.
  const perItemShipping = Math.floor(shippingAmount / payload.items.length);
  const shippingRemainder = shippingAmount - perItemShipping * payload.items.length;

  for (let i = 0; i < payload.items.length; i++) {
    const item = payload.items[i];
    const qty = Math.min(Math.max(1, Math.floor(item.quantity || 1)), 50);
    const product = await database
      .prepare("SELECT id, seller_id, name, base_price, markup FROM products WHERE id = ?1 AND status = 'published'")
      .bind(item.productId)
      .first<Record<string, unknown>>();
    if (!product) return context.json({ error: `Product not found: ${item.productId}` }, 404);

    // products money columns are cents.
    const basePrice = Number(product.base_price);
    const markupPerUnit = Number(product.markup);
    const unitPrice = basePrice + markupPerUnit;              // cents
    const subtotal = unitPrice * qty;                          // cents
    const markupTotal = markupPerUnit * qty;                   // cents
    const platformFee = Math.round(markupTotal * (feePercent / 100));
    const sellerAmount = markupTotal - platformFee;
    const orderId = crypto.randomUUID();
    const orderRef = `ZOM-${Date.now().toString(36).toUpperCase()}-${Array.from(crypto.getRandomValues(new Uint8Array(3)), b => b.toString(36)).join("").slice(0, 4).toUpperCase()}`;
    const tshirtSize = item.tshirtSize && VALID_SIZES.includes(item.tshirtSize) ? item.tshirtSize : "M";

    cartSubtotal += subtotal;
    createdOrders.push({ orderId, orderRef });

    // Last item absorbs the shipping remainder to keep split exact.
    const itemShipping = i === payload.items.length - 1
      ? perItemShipping + shippingRemainder
      : perItemShipping;
    const itemVat = Math.round((subtotal + itemShipping) * (vatRatePercent / (100 + vatRatePercent)));

    batchStatements.push(
      database.prepare("INSERT OR IGNORE INTO sellers (id, email, role) VALUES (?1, ?2, 'seller')").bind(String(product.seller_id), `${String(product.seller_id)}@zomieks.local`),
      database.prepare("INSERT OR IGNORE INTO seller_balances (seller_id, available_amount, pending_amount) VALUES (?1, 0, 0)").bind(String(product.seller_id)),
      database
        .prepare(
          `INSERT INTO orders (id, order_ref, product_id, seller_id, buyer_email, buyer_name, buyer_phone, shipping_address,
           quantity, unit_price, subtotal, platform_fee, seller_amount, currency, tshirt_color, tshirt_size,
           shipping_amount, vat_amount, status, fulfillment_status)
           VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,'pending_payment','awaiting_payment')`,
        )
        .bind(
          orderId, orderRef, item.productId, String(product.seller_id),
          payload.buyerEmail.trim(), payload.buyerName?.trim() || null,
          payload.buyerPhone?.trim() || null, payload.shippingAddress?.trim() || null,
          qty, unitPrice, subtotal, platformFee, sellerAmount,
          context.env.DEFAULT_CURRENCY || "ZAR",
          item.tshirtColor || "#FFFFFF", tshirtSize,
          itemShipping, itemVat,
        ),
    );
  }

  const cartTotal = cartSubtotal + shippingAmount;                                   // cents
  const vatAmount = Math.round(cartTotal * (vatRatePercent / (100 + vatRatePercent))); // cents

  // One shared payment reference for the entire cart, unique payment ID per order
  const cartPaymentRef = `OZOW-CART-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

  // Link all orders to this payment reference
  for (const { orderId } of createdOrders) {
    batchStatements.push(
      database
        .prepare("INSERT INTO payments (id, order_id, provider, provider_reference, amount, status) VALUES (?1, ?2, 'ozow', ?3, ?4, 'initiated')")
        .bind(crypto.randomUUID(), orderId, cartPaymentRef, cartTotal),
    );
  }

  await database.batch(batchStatements);

  // Build Ozow form or return simulated
  const ozowSiteCode = context.env.OZOW_SITE_CODE;
  const ozowPrivateKey = context.env.OZOW_PRIVATE_KEY;
  const siteBaseUrl = context.env.SITE_BASE_URL || context.req.header("origin") || "https://www.zomieks.com";
  const apiBaseUrl = context.env.API_BASE_URL || "https://api.zomieks.com";
  const isTest = context.env.OZOW_IS_TEST !== "false" ? "true" : "false";
  const cartStoreParam = payload.storeSlug ? `&store=${encodeURIComponent(payload.storeSlug)}` : "";

  if (ozowSiteCode && ozowPrivateKey) {
    const ozowFields = {
      SiteCode: ozowSiteCode,
      CountryCode: "ZA",
      CurrencyCode: "ZAR",
      Amount: centsToZarString(cartTotal),
      TransactionReference: cartPaymentRef,
      BankReference: batchRef.slice(0, 20),
      Optional1: cartPaymentRef.slice(0, 50),
      Optional2: "",
      Optional3: "",
      Optional4: "",
      Optional5: "",
      Customer: payload.buyerEmail.trim(),
      CancelUrl: `${siteBaseUrl}/checkout/cancelled?ref=${encodeURIComponent(cartPaymentRef)}${cartStoreParam}`,
      ErrorUrl: `${siteBaseUrl}/checkout/error?ref=${encodeURIComponent(cartPaymentRef)}${cartStoreParam}`,
      SuccessUrl: `${siteBaseUrl}/checkout/success?ref=${encodeURIComponent(cartPaymentRef)}${cartStoreParam}`,
      NotifyUrl: `${apiBaseUrl}/payments/ozow/webhook`,
      IsTest: isTest,
    };

    // Use REST API for all payments — avoids WAF/CORS issues with form POST
    const ozowApiKey = context.env.OZOW_API_KEY;
    if (ozowApiKey) {
      const bankId = payload.bank ? payload.bank.toLowerCase() : undefined;
      const result = await postPaymentRequest(ozowFields, ozowApiKey, ozowPrivateKey, bankId);
      if ("url" in result) {
        return context.json({
          cartPaymentRef,
          orderRefs: createdOrders.map((o) => o.orderRef),
          checkout: {
            provider: "ozow",
            method: "redirect",
            redirectUrl: result.url,
            subtotal: centsToZar(cartSubtotal),
            shippingAmount: centsToZar(shippingAmount),
            vatAmount: centsToZar(vatAmount),
            amount: centsToZar(cartTotal),
            subtotalCents: cartSubtotal,
            shippingCents: shippingAmount,
            vatCents: vatAmount,
            amountCents: cartTotal,
            currency: "ZAR",
            itemCount: payload.items.length,
          },
        });
      }
      console.warn("[orders:cart-checkout] PostPaymentRequest failed, falling back to form POST:", result.error);
    }

    const formFields = await buildOzowPaymentForm(ozowFields, ozowPrivateKey);
    return context.json({
      cartPaymentRef,
      orderRefs: createdOrders.map((o) => o.orderRef),
      checkout: {
        provider: "ozow",
        method: "form_post",
        action: "https://pay.ozow.com/",
        fields: formFields,
        subtotal: centsToZar(cartSubtotal),
        shippingAmount: centsToZar(shippingAmount),
        vatAmount: centsToZar(vatAmount),
        amount: centsToZar(cartTotal),
        subtotalCents: cartSubtotal,
        shippingCents: shippingAmount,
        vatCents: vatAmount,
        amountCents: cartTotal,
        currency: "ZAR",
        itemCount: payload.items.length,
      },
    });
  }

  // Production guard: block simulated payments in production
  const siteUrl = context.env.SITE_BASE_URL || "";
  if (siteUrl.includes("zomieks.com")) {
    return context.json({ error: "Payment gateway not configured. Please contact support." }, 503);
  }
  // Dev fallback: simulated payment
  console.warn("[orders:checkout] OZOW credentials not configured — returning simulated payment");
  return context.json({
    cartPaymentRef,
    orderRefs: createdOrders.map((o) => o.orderRef),
    checkout: {
      provider: "ozow",
      method: "simulated",
      redirectUrl: `/checkout/simulated?orderRef=${encodeURIComponent(createdOrders[0]?.orderRef || "")}`,
      subtotal: centsToZar(cartSubtotal),
      shippingAmount: centsToZar(shippingAmount),
      vatAmount: centsToZar(vatAmount),
      amount: centsToZar(cartTotal),
      subtotalCents: cartSubtotal,
      shippingCents: shippingAmount,
      vatCents: vatAmount,
      amountCents: cartTotal,
      currency: context.env.DEFAULT_CURRENCY || "ZAR",
      itemCount: payload.items.length,
    },
  });
});

ordersRouter.get("/orders/track/:reference", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json(
      {
        reference: context.req.param("reference"),
        status: "Processing",
        etaBusinessDays: "3-5",
        note: "Tracking is managed by platform support only."
      },
      200
    );
  }

  const reference = context.req.param("reference");
  const order = await database
    .prepare(
      `
      SELECT o.id, o.order_ref, o.status, o.fulfillment_status, o.tracking_number, o.courier,
             o.updated_at, o.seller_id, o.product_id, o.tshirt_color, o.tshirt_size, o.quantity,
             s.name AS seller_name, s.store_slug, s.logo_url, s.primary_color AS seller_primary_color, s.secondary_color AS seller_secondary_color,
             p.name AS product_name, p.mockup_image_url_front
      FROM orders o
      LEFT JOIN sellers s ON s.id = o.seller_id
      LEFT JOIN products p ON p.id = o.product_id
      WHERE o.order_ref = ?1
      `
    )
    .bind(reference)
    .first<Record<string, unknown>>();

  if (!order) {
    return context.json({ error: "Order not found." }, 404);
  }

  const timeline = await database
    .prepare(
      `
      SELECT event_type, created_at
      FROM fulfillment_events
      WHERE order_id = ?1
      ORDER BY created_at ASC
      `
    )
    .bind(String(order.id))
    .all();

  // Calculate estimated delivery from paid date
  let estimatedDelivery: string | null = null;
  const paidEvent = (timeline.results || []).find((e: Record<string, unknown>) => e.event_type === "payment_received");
  if (paidEvent) {
    const paidDate = new Date(String((paidEvent as Record<string, unknown>).created_at));
    let bizDays = 0;
    const d = new Date(paidDate);
    while (bizDays < 5) {
      d.setDate(d.getDate() + 1);
      if (d.getDay() !== 0 && d.getDay() !== 6) bizDays++;
    }
    estimatedDelivery = d.toISOString().slice(0, 10);
  }

  return context.json({
    reference: String(order.order_ref),
    status: String(order.status),
    fulfillmentStatus: String(order.fulfillment_status),
    trackingNumber: order.tracking_number ? String(order.tracking_number) : null,
    courier: order.courier ? String(order.courier) : null,
    etaBusinessDays: "3-5",
    estimatedDelivery,
    updatedAt: String(order.updated_at),
    timeline: timeline.results || [],
    seller: {
      name: order.seller_name ? String(order.seller_name) : null,
      slug: order.store_slug ? String(order.store_slug) : null,
      logoUrl: order.logo_url ? String(order.logo_url) : null,
      primaryColor: order.seller_primary_color ? String(order.seller_primary_color) : null,
      secondaryColor: order.seller_secondary_color ? String(order.seller_secondary_color) : null,
    },
    items: [{
      name: order.product_name ? String(order.product_name) : "Product",
      mockupUrl: order.mockup_image_url_front ? String(order.mockup_image_url_front) : null,
      color: order.tshirt_color ? String(order.tshirt_color) : null,
      size: order.tshirt_size ? String(order.tshirt_size) : null,
      quantity: order.quantity ? Number(order.quantity) : 1,
    }],
    note: "Customer details are hidden from sellers by platform policy.",
    refundRequest: await (async () => {
      try {
        const rr = await database
          .prepare("SELECT id, status, reason, admin_notes, created_at, updated_at FROM refund_requests WHERE order_ref = ?1 ORDER BY created_at DESC LIMIT 1")
          .bind(String(order.order_ref))
          .first<Record<string, unknown>>();
        if (!rr) return null;
        return {
          id: rr.id,
          status: String(rr.status),
          reason: String(rr.reason || ""),
          adminNotes: rr.admin_notes ? String(rr.admin_notes) : null,
          submittedAt: String(rr.created_at),
          updatedAt: String(rr.updated_at || rr.created_at),
        };
      } catch { return null; }
    })(),
  });
});

/* ------------------------------------------------------------------ */
/*  Refund Requests (public, buyer-initiated)                          */
/* ------------------------------------------------------------------ */

/** Submit a refund request — no auth required (buyers aren't logged in) */
ordersRouter.post("/refund-requests", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!(await checkRateLimit(`refund-req:${ip}`, 5))) {
    return context.json({ error: "Too many requests. Please try again later." }, 429);
  }

  const body = await context.req.json<{
    orderRef?: string;
    buyerEmail?: string;
    buyerName?: string;
    buyerPhone?: string;
    reason?: string;
    bankName?: string;
    accountHolder?: string;
    accountNumber?: string;
    branchCode?: string;
    imageUrls?: string[];
    turnstileToken?: string;
  }>();

  // Verify Turnstile captcha to prevent automated abuse
  const turnstileValid = await verifyTurnstile(
    body.turnstileToken,
    (context.env as unknown as Record<string, string>).TURNSTILE_SECRET_KEY,
    context.req.header("cf-connecting-ip") || undefined,
  );
  if (!turnstileValid) {
    return context.json({ error: "Bot verification failed. Please try again." }, 403);
  }

  const orderRef = body.orderRef?.trim();
  const buyerEmail = body.buyerEmail?.trim().toLowerCase();

  if (!orderRef || !buyerEmail) {
    return context.json({ error: "Order reference and email are required." }, 400);
  }
  if (!isValidEmail(buyerEmail)) {
    return context.json({ error: "A valid email address is required." }, 400);
  }
  if (!body.reason?.trim()) {
    return context.json({ error: "Please provide a reason for your refund request." }, 400);
  }
  if (!body.buyerPhone?.trim()) {
    return context.json({ error: "A phone number is required so we can contact you." }, 400);
  }
  if (body.buyerPhone.length > 20) {
    return context.json({ error: "Phone number is too long (max 20 characters)." }, 400);
  }
  if (!body.bankName?.trim() || !body.accountHolder?.trim() || !body.accountNumber?.trim()) {
    return context.json({ error: "Banking details (bank name, account holder, and account number) are required." }, 400);
  }

  // Verify order exists and email matches BEFORE per-order rate limit
  // so invalid requests don't consume rate limit quota
  const order = await database
    .prepare("SELECT id, order_ref, buyer_email, status, created_at, product_id FROM orders WHERE order_ref = ?1")
    .bind(orderRef)
    .first<Record<string, unknown>>();

  if (!order) {
    return context.json({ error: "Order not found. Please check your order reference." }, 404);
  }
  if (String(order.buyer_email).toLowerCase() !== buyerEmail) {
    return context.json({ error: "Email does not match the order." }, 400);
  }

  // Per-order rate limit: max 3 refund attempts per order reference per hour
  if (!(await checkRateLimit(`refund-order:${orderRef}`, 3))) {
    return context.json({ error: "Too many refund requests for this order. Please try again later." }, 429);
  }

  // Block refunds for Design Hub purchases — digital goods are non-refundable
  if (String(order.order_ref).startsWith("ZDH-")) {
    return context.json({ error: "Design Hub purchases are digital goods and are not eligible for refunds." }, 400);
  }
  const isDesignHubOrder = await database
    .prepare("SELECT id FROM design_marketplace WHERE id = ?1")
    .bind(String(order.product_id))
    .first();
  if (isDesignHubOrder) {
    return context.json({ error: "Design Hub purchases are digital goods and are not eligible for refunds." }, 400);
  }

  // Check 14-day window
  const orderDate = new Date(String(order.created_at));
  const daysSinceOrder = (Date.now() - orderDate.getTime()) / (1000 * 60 * 60 * 24);
  if (daysSinceOrder > 14) {
    return context.json({ error: "Refund requests must be submitted within 14 days of purchase." }, 400);
  }

  // Check for duplicate pending request
  const existing = await database
    .prepare("SELECT id FROM refund_requests WHERE order_ref = ?1 AND status = 'pending'")
    .bind(orderRef)
    .first();
  if (existing) {
    return context.json({ error: "A refund request for this order is already being reviewed." }, 409);
  }

  const id = crypto.randomUUID();
  const imageUrls = JSON.stringify(Array.isArray(body.imageUrls) ? body.imageUrls.slice(0, 5) : []);

  await database
    .prepare(
      `INSERT INTO refund_requests (id, order_ref, buyer_email, buyer_name, buyer_phone, reason, bank_name, account_holder, account_number, branch_code, image_urls)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`
    )
    .bind(
      id,
      orderRef,
      buyerEmail,
      body.buyerName?.trim() || "",
      body.buyerPhone?.trim() || "",
      body.reason.trim(),
      body.bankName?.trim() || "",
      body.accountHolder?.trim() || "",
      body.accountNumber?.trim() || "",
      body.branchCode?.trim() || "",
      imageUrls,
    )
    .run();

  return context.json({ ok: true, id, message: "Your refund request has been submitted. We'll review it within 3 business days." }, 201);
});

/** Admin: List all refund requests */
ordersRouter.get("/admin/refund-requests", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const status = context.req.query("status") || "";
  let sql = "SELECT * FROM refund_requests";
  const binds: string[] = [];
  if (status) {
    sql += " WHERE status = ?1";
    binds.push(status);
  }
  sql += " ORDER BY created_at DESC LIMIT 100";

  const result = binds.length
    ? await database.prepare(sql).bind(...binds).all()
    : await database.prepare(sql).all();

  return context.json({ requests: result.results || [] });
});

/** Admin: Update refund request status */
ordersRouter.put("/admin/refund-requests/:id", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const reqId = context.req.param("id");
  const body = await context.req.json<{ status?: string; admin_notes?: string }>();

  const validStatuses = ["pending", "approved", "rejected", "refunded"];
  if (body.status && !validStatuses.includes(body.status)) {
    return context.json({ error: "Invalid status." }, 400);
  }

  const updates: string[] = [];
  const binds: unknown[] = [];
  let idx = 1;
  if (body.status) { updates.push(`status = ?${idx++}`); binds.push(body.status); }
  if (body.admin_notes !== undefined) { updates.push(`admin_notes = ?${idx++}`); binds.push(body.admin_notes); }
  updates.push(`updated_at = CURRENT_TIMESTAMP`);

  if (updates.length <= 1) return context.json({ error: "No fields to update." }, 400);

  binds.push(reqId);
  await database
    .prepare(`UPDATE refund_requests SET ${updates.join(", ")} WHERE id = ?${idx}`)
    .bind(...binds)
    .run();

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  POST /seller/sample-order/batch — Multi-item sample order           */
/* ------------------------------------------------------------------ */
ordersRouter.post("/seller/sample-order/batch", async (context) => {
  const authError = requireRole(context, ["seller"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const payload = await context.req.json<{
    items: Array<{ productId: string; size?: string; color?: string }>;
    rush?: boolean;
    buyerEmail?: string;
    buyerName?: string;
    shippingAddress?: string;
  }>();

  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    return context.json({ error: "At least one item required" }, 400);
  }
  if (payload.items.length > 20) {
    return context.json({ error: "Maximum 20 items per batch" }, 400);
  }

  // Get shipping settings. sys_settings.value is a rand string — convert.
  const shippingBase = zarToCents(100);
  const perExtraRow = await database.prepare("SELECT value FROM sys_settings WHERE key = 'shipping_per_extra_item'").first<{ value: string }>().catch(() => null);
  const perExtra = perExtraRow?.value ? zarToCents(perExtraRow.value) : zarToCents(25);
  const rushFee = payload.rush ? zarToCents(50) : 0;
  const shippingTotal = shippingBase + Math.max(0, payload.items.length - 1) * perExtra + rushFee; // cents

  // Get seller email
  const seller = await database.prepare("SELECT email, name FROM sellers WHERE id = ?1").bind(user.id).first<{ email: string; name: string }>();
  const buyerEmail = payload.buyerEmail || seller?.email || "";

  const batchRef = `BATCH-${Date.now().toString(36).toUpperCase()}`;
  const orderIds: string[] = [];
  let totalBaseCost = 0;

  for (const item of payload.items) {
    const product = await database
      .prepare("SELECT id, name, base_price, tshirt_color, mockup_image_url_front, design_image_url FROM products WHERE id = ?1 AND seller_id = ?2")
      .bind(item.productId, user.id)
      .first<Record<string, unknown>>();

    if (!product) continue;

    const basePrice = Number(product.base_price) || 0;
    totalBaseCost += basePrice;
    const orderId = crypto.randomUUID();
    const orderRef = `ZOM-${orderId.slice(0, 8).toUpperCase()}`;

    await database.prepare(
      `INSERT INTO orders (id, order_ref, seller_id, product_id, product_name, buyer_email, buyer_name, shipping_address,
       subtotal, shipping_amount, platform_fee, seller_amount, status, fulfillment_status, order_type,
       tshirt_color, tshirt_size, quantity, design_image_url, batch_ref)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 0, 0, 'pending_payment', 'awaiting_payment', 'sample', ?11, ?12, 1, ?13, ?14)`
    ).bind(
      orderId, orderRef, user.id, item.productId, String(product.name),
      buyerEmail, payload.buyerName || seller?.name || "",
      payload.shippingAddress || "",
      basePrice, orderIds.length === 0 ? shippingTotal : 0, // shipping on first order only
      item.color || String(product.tshirt_color) || "#FFFFFF",
      item.size || "M",
      String(product.design_image_url || product.mockup_image_url_front || ""),
      batchRef,
    ).run();

    orderIds.push(orderId);
  }

  const checkoutTotal = totalBaseCost + shippingTotal; // cents

  return context.json({
    ok: true,
    batchRef,
    orderIds,
    itemCount: orderIds.length,
    subtotal: centsToZar(totalBaseCost),
    shipping: centsToZar(shippingTotal),
    rushFee: centsToZar(rushFee),
    total: centsToZar(checkoutTotal),
    subtotalCents: totalBaseCost,
    shippingCents: shippingTotal,
    rushFeeCents: rushFee,
    totalCents: checkoutTotal,
  });
});

/* ------------------------------------------------------------------ */
/*  GET /seller/sample-orders — List seller's sample orders             */
/* ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ */
/* GET /seller/sales                                                    */
/* Read-only feed of real customer orders for this seller.              */
/*                                                                      */
/* This is the seller-facing "what was sold and what did I make" view. */
/* It deliberately EXCLUDES sample orders (where the seller bought      */
/* their own product to wear / photograph) — those live on the          */
/* dedicated /seller/sample-orders endpoint above.                      */
/*                                                                      */
/* The seller has NO fulfillment-side actions on these orders; printing */
/* and shipping are owned by admin / printing partners. This endpoint   */
/* surfaces transparency only: status, tracking link, payout amount.    */
/* ------------------------------------------------------------------ */
ordersRouter.get("/seller/sales", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  /* Optional status filter — `?status=paid` etc. Whitelisted to avoid
     SQL-injection via free-text. */
  const statusFilter = context.req.query("status");
  const allowedStatuses = ["paid", "completed", "shipped", "delivered", "refunded", "pending_payment"];
  const safeStatus = statusFilter && allowedStatuses.includes(statusFilter) ? statusFilter : null;

  /* Pagination — keyset by created_at. Caller passes the previous
     page's last `created_at` as `?cursor=...`. */
  const cursor = context.req.query("cursor");
  const limit = Math.min(Math.max(parseInt(context.req.query("limit") || "20", 10) || 20, 1), 50);

  const conditions: string[] = ["o.seller_id = ?1", "(o.order_type IS NULL OR o.order_type != 'sample')"];
  const binds: unknown[] = [user.id];
  let idx = 2;
  if (safeStatus) {
    conditions.push(`o.status = ?${idx++}`);
    binds.push(safeStatus);
  }
  if (cursor) {
    conditions.push(`o.created_at < ?${idx++}`);
    binds.push(cursor);
  }
  binds.push(limit + 1);

  const result = await database
    .prepare(
      `SELECT o.id, o.order_ref, o.product_id, p.name AS product_name,
              o.tshirt_size, o.tshirt_color, o.quantity,
              o.subtotal, o.platform_fee, o.seller_amount,
              o.status, o.fulfillment_status,
              o.tracking_number, o.courier, o.buyer_email, o.created_at,
              p.mockup_image_url_front, p.design_image_url
       FROM orders o
       LEFT JOIN products p ON p.id = o.product_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY o.created_at DESC
       LIMIT ?${idx}`,
    )
    .bind(...binds)
    .all();

  const rows = (result.results || []) as Record<string, unknown>[];
  const hasMore = rows.length > limit;
  const pageRaw = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? String(pageRaw[pageRaw.length - 1].created_at) : null;

  // orders money columns are integer cents — convert for display.
  const sales = pageRaw.map((r) => ({
    ...r,
    subtotal: centsToZar(Number(r.subtotal || 0)),
    platform_fee: centsToZar(Number(r.platform_fee || 0)),
    seller_amount: centsToZar(Number(r.seller_amount || 0)),
    subtotal_cents: Number(r.subtotal || 0),
    platform_fee_cents: Number(r.platform_fee || 0),
    seller_amount_cents: Number(r.seller_amount || 0),
  }));

  /* Lifetime stats — one extra round-trip, but the seller's mental
     model expects the totals at the top of the page. */
  const totalsRow = await database
    .prepare(
      `SELECT
         COUNT(*) AS total_orders,
         COALESCE(SUM(seller_amount), 0) AS total_earnings,
         COALESCE(SUM(subtotal), 0) AS gross_sales
       FROM orders
       WHERE seller_id = ?1
         AND (order_type IS NULL OR order_type != 'sample')
         AND status IN ('paid', 'completed', 'shipped', 'delivered')`,
    )
    .bind(user.id)
    .first<Record<string, number>>();

  return context.json({
    sales,
    nextCursor,
    totals: {
      totalOrders: Number(totalsRow?.total_orders || 0),
      totalEarnings: centsToZar(Number(totalsRow?.total_earnings || 0)),
      grossSales: centsToZar(Number(totalsRow?.gross_sales || 0)),
      totalEarningsCents: Number(totalsRow?.total_earnings || 0),
      grossSalesCents: Number(totalsRow?.gross_sales || 0),
    },
  });
});

ordersRouter.get("/seller/sample-orders", async (context) => {
  const authError = requireRole(context, ["seller"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const result = await database
    .prepare(
      `SELECT o.id, o.order_ref, o.product_id, p.name AS product_name,
              o.tshirt_size, o.tshirt_color, o.quantity, o.subtotal,
              o.shipping_amount, o.status, o.fulfillment_status,
              o.tracking_number, o.courier, o.created_at,
              p.mockup_image_url_front, p.design_image_url
       FROM orders o
       LEFT JOIN products p ON p.id = o.product_id
       WHERE o.seller_id = ?1 AND o.order_type = 'sample'
       ORDER BY o.created_at DESC
       LIMIT 50`
    )
    .bind(user.id)
    .all();

  // Convert money cents → rand for display.
  const orders = (result.results || []).map((r: Record<string, unknown>) => ({
    ...r,
    subtotal: centsToZar(Number(r.subtotal || 0)),
    shipping_amount: centsToZar(Number(r.shipping_amount || 0)),
    subtotal_cents: Number(r.subtotal || 0),
    shipping_amount_cents: Number(r.shipping_amount || 0),
  }));
  return context.json({ orders });
});

/* ------------------------------------------------------------------ */
/* GET /public/order-status/:orderRef                                  */
/* Public order tracking — no auth required                           */
/* ------------------------------------------------------------------ */

ordersRouter.get("/public/order-status/:orderRef", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "Database unavailable." }, 503);

  const orderRef = context.req.param("orderRef");
  if (!orderRef || orderRef.length > 30) {
    return context.json({ error: "Invalid order reference." }, 400);
  }

  const order = await database
    .prepare(
      `SELECT o.order_ref, o.status, o.fulfillment_status, o.quantity, o.created_at,
              o.delivery_confirmed_at,
              p.name as product_name,
              fe.tracking_number, fe.courier_name, fe.created_at as shipped_at
       FROM orders o
       LEFT JOIN products p ON p.id = o.product_id
       LEFT JOIN (
         SELECT order_id,
                JSON_EXTRACT(payload_json, '$.trackingNumber') as tracking_number,
                JSON_EXTRACT(payload_json, '$.courierName') as courier_name,
                created_at
         FROM fulfillment_events
         WHERE event_type = 'shipped'
         ORDER BY created_at DESC LIMIT 1
       ) fe ON fe.order_id = o.id
       WHERE o.order_ref = ?1`
    )
    .bind(orderRef.toUpperCase())
    .first<Record<string, unknown>>();

  if (!order) {
    return context.json({ error: "Order not found." }, 404);
  }

  return context.json({
    order: {
      orderRef: String(order.order_ref),
      status: String(order.status),
      fulfillmentStatus: String(order.fulfillment_status),
      productName: order.product_name ? String(order.product_name) : "Product",
      quantity: Number(order.quantity || 1),
      createdAt: String(order.created_at),
      paidAt: order.status !== "pending_payment" ? String(order.created_at) : null,
      shippedAt: order.shipped_at ? String(order.shipped_at) : null,
      deliveredAt: order.delivery_confirmed_at ? String(order.delivery_confirmed_at) : null,
      trackingNumber: order.tracking_number ? String(order.tracking_number) : null,
      courierName: order.courier_name ? String(order.courier_name) : null,
    },
  });
});
