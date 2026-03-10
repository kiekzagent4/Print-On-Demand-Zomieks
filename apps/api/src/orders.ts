import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { checkRateLimit, isValidEmail } from "./security";
import { sendEmail, orderConfirmationEmail, orderPrintingEmail, orderShippedEmail, orderDeliveredEmail, orderRefundedEmail, sellerNewOrderEmail } from "./email";
import { parsePaginationParams, decodeCursor, buildPaginatedResponse } from "./pagination";
import { addLedgerEntry } from "./ledger";
import {
  buildOzowPaymentForm,
  verifyPaymentWebhookHash,
  normaliseWebhookPayload,
  getOzowAuthToken,
  submitOzowRefund,
  verifyRefundWebhookHash,
} from "./ozow";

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
};

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

/** Allowed order statuses */
const VALID_ORDER_STATUSES = ["pending_payment", "paid", "payment_failed", "completed", "shipped", "delivered", "cancelled", "refunded"] as const;
const VALID_FULFILLMENT_STATUSES = ["awaiting_payment", "processing", "submitted", "printing", "shipped", "delivered", "cancelled"] as const;

export const ordersRouter = new Hono<{ Bindings: Env; Variables: Variables }>();

ordersRouter.post("/checkout", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  // Rate limit: 20 checkout attempts per IP per minute
  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!checkRateLimit(`checkout:${ip}`, 20)) {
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
  };

  // Validate buyer email
  if (!payload.buyerEmail || !isValidEmail(payload.buyerEmail.trim())) {
    return context.json({ error: "A valid email address is required." }, 400);
  }

  const rawQty = payload.quantity && payload.quantity > 0 ? Math.floor(payload.quantity) : 1;
  if (rawQty > 50) {
    return context.json({ error: "Maximum 50 items per order." }, 400);
  }
  const quantity = Math.min(rawQty, 50);
  const productResult = await database
    .prepare(
      `
      SELECT id, seller_id, name, base_price, markup
      FROM products
      WHERE id = ?1
      `
    )
    .bind(payload.productId)
    .first<Record<string, unknown>>();

  if (!productResult) {
    return context.json({ error: "Product not found." }, 404);
  }

  // Fetch platform settings for shipping, VAT
  const settingsRows = await database
    .prepare(`SELECT key, value FROM platform_settings WHERE key IN ('shipping_flat_zar', 'vat_rate_percent', 'platform_fee_percent')`)
    .all();
  const settings: Record<string, string> = {};
  for (const r of (settingsRows.results || []) as { key: string; value: string }[]) {
    settings[r.key] = r.value;
  }
  const shippingAmount = Number(settings.shipping_flat_zar || "100");
  const vatRatePercent = Number(settings.vat_rate_percent || "15");

  const productName = String(productResult.name);
  const sellerId = String(productResult.seller_id);
  const basePrice = Number(productResult.base_price);
  const markupPerUnit = Number(productResult.markup);
  const unitPrice = basePrice + markupPerUnit;
  const subtotal = unitPrice * quantity;
  const checkoutTotal = subtotal + shippingAmount;

  // Platform fee: 15% of seller's MARKUP only (not total sale price)
  const feePercent = Number(settings.platform_fee_percent || context.env.PLATFORM_FEE_PERCENT || "15");
  const platformFee = (markupPerUnit * quantity) * (feePercent / 100);
  const sellerAmount = (markupPerUnit * quantity) - platformFee;

  // VAT: extract VAT-inclusive amount (price already includes VAT)
  const vatAmount = checkoutTotal * (vatRatePercent / (100 + vatRatePercent));

  const orderId = crypto.randomUUID();
  const paymentId = crypto.randomUUID();
  const orderRef = `ZOM-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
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
          platform_fee, seller_amount, currency, tshirt_color, tshirt_size, shipping_amount, vat_amount, status, fulfillment_status
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, 'pending_payment', 'awaiting_payment')`
      )
      .bind(
        orderId, orderRef, payload.productId, sellerId, payload.buyerEmail,
        payload.buyerName?.trim() || null,
        payload.buyerPhone?.trim() || null,
        payload.shippingAddress?.trim() || null,
        quantity, unitPrice, subtotal, platformFee, sellerAmount,
        context.env.DEFAULT_CURRENCY || "ZAR", payload.tshirtColor || "#FFFFFF", tshirtSize,
        shippingAmount, vatAmount
      ),
    database
      .prepare(`INSERT INTO payments (id, order_id, provider, provider_reference, amount, status) VALUES (?1, ?2, 'ozow', ?3, ?4, 'initiated')`)
      .bind(paymentId, orderId, providerReference, checkoutTotal),
  ];

  await database.batch(batchStatements);

  // Send order confirmation email (fire and forget)
  const confirmEmail = orderConfirmationEmail(orderRef, productName, checkoutTotal, payload.buyerName || "");
  confirmEmail.to = payload.buyerEmail.trim();
  sendEmail(confirmEmail, context.env.RESEND_API_KEY).catch(() => {});

  // Build real Ozow payment form if credentials are configured
  const ozowSiteCode = context.env.OZOW_SITE_CODE;
  const ozowPrivateKey = context.env.OZOW_PRIVATE_KEY;
  const siteBaseUrl = context.env.SITE_BASE_URL || "https://zomieks.co.za";
  const apiBaseUrl = context.env.API_BASE_URL || "https://api.zomieks.co.za";
  const isTest = context.env.OZOW_IS_TEST !== "false" ? "true" : "false";

  if (ozowSiteCode && ozowPrivateKey) {
    const amountStr = checkoutTotal.toFixed(2);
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
      CancelUrl: `${siteBaseUrl}/checkout/cancelled?ref=${encodeURIComponent(orderRef)}`,
      ErrorUrl: `${siteBaseUrl}/checkout/error?ref=${encodeURIComponent(orderRef)}`,
      SuccessUrl: `${siteBaseUrl}/checkout/success?ref=${encodeURIComponent(orderRef)}`,
      NotifyUrl: `${apiBaseUrl}/payments/ozow/webhook`,
      IsTest: isTest,
    };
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
        subtotal,
        shippingAmount,
        vatAmount,
        amount: checkoutTotal,
        discountAmount: 0,
        currency: "ZAR",
        productName,
        tshirtSize,
      },
    });
  }

  // Fallback: simulated payment (dev mode — no Ozow credentials)
  return context.json({
    orderId,
    orderRef,
    providerReference,
    checkout: {
      provider: "ozow",
      method: "simulated",
      redirectUrl: `/checkout/simulated?orderRef=${encodeURIComponent(orderRef)}`,
      subtotal,
      shippingAmount,
      vatAmount,
      amount: checkoutTotal,
      discountAmount: 0,
      currency: context.env.DEFAULT_CURRENCY || "ZAR",
      productName,
      tshirtSize,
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
  if (!checkRateLimit(`checkout:${ip}`, 10)) {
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
  };

  if (!payload.buyerEmail || !isValidEmail(payload.buyerEmail.trim())) {
    return context.json({ error: "A valid email address is required." }, 400);
  }
  if (!payload.items || !Array.isArray(payload.items) || payload.items.length === 0) {
    return context.json({ error: "At least one item is required." }, 400);
  }
  if (payload.items.length > 20) {
    return context.json({ error: "Maximum 20 items per order." }, 400);
  }

  const settingsRows = await database
    .prepare("SELECT key, value FROM platform_settings WHERE key IN ('shipping_flat_zar', 'vat_rate_percent', 'platform_fee_percent')")
    .all();
  const settings: Record<string, string> = {};
  for (const r of (settingsRows.results || []) as { key: string; value: string }[]) {
    settings[r.key] = r.value;
  }
  const shippingAmount = Number(settings.shipping_flat_zar || "100");
  const vatRatePercent = Number(settings.vat_rate_percent || "15");
  const feePercent = Number(settings.platform_fee_percent || context.env.PLATFORM_FEE_PERCENT || "15");

  // Validate sizes
  const VALID_SIZES = ["S", "M", "L", "XL", "2XL", "3XL"];

  // Create one order per item
  const batchRef = `ZOM-CART-${Date.now().toString(36).toUpperCase()}`;
  const createdOrders: Array<{ orderId: string; orderRef: string }> = [];
  let cartSubtotal = 0;
  const batchStatements: D1PreparedStatement[] = [];

  for (const item of payload.items) {
    const qty = Math.min(Math.max(1, Math.floor(item.quantity || 1)), 50);
    const product = await database
      .prepare("SELECT id, seller_id, name, base_price, markup FROM products WHERE id = ?1 AND status = 'published'")
      .bind(item.productId)
      .first<Record<string, unknown>>();
    if (!product) return context.json({ error: `Product not found: ${item.productId}` }, 404);

    const basePrice = Number(product.base_price);
    const markupPerUnit = Number(product.markup);
    const unitPrice = basePrice + markupPerUnit;
    const subtotal = unitPrice * qty;
    const platformFee = (markupPerUnit * qty) * (feePercent / 100);
    const sellerAmount = (markupPerUnit * qty) - platformFee;
    const orderId = crypto.randomUUID();
    const orderRef = `ZOM-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const tshirtSize = item.tshirtSize && VALID_SIZES.includes(item.tshirtSize) ? item.tshirtSize : "M";

    cartSubtotal += subtotal;
    createdOrders.push({ orderId, orderRef });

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
          shippingAmount / payload.items.length, // distribute shipping
          (subtotal + shippingAmount / payload.items.length) * (vatRatePercent / (100 + vatRatePercent)),
        ),
    );
  }

  const cartTotal = cartSubtotal + shippingAmount;
  const vatAmount = cartTotal * (vatRatePercent / (100 + vatRatePercent));

  // One payment record for the entire cart
  const paymentId = crypto.randomUUID();
  const cartPaymentRef = `OZOW-CART-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

  // Link all orders to this payment
  for (const { orderId } of createdOrders) {
    batchStatements.push(
      database
        .prepare("INSERT INTO payments (id, order_id, provider, provider_reference, amount, status) VALUES (?1, ?2, 'ozow', ?3, ?4, 'initiated')")
        .bind(paymentId, orderId, cartPaymentRef, cartTotal),
    );
  }

  await database.batch(batchStatements);

  // Build Ozow form or return simulated
  const ozowSiteCode = context.env.OZOW_SITE_CODE;
  const ozowPrivateKey = context.env.OZOW_PRIVATE_KEY;
  const siteBaseUrl = context.env.SITE_BASE_URL || "https://zomieks.co.za";
  const apiBaseUrl = context.env.API_BASE_URL || "https://api.zomieks.co.za";
  const isTest = context.env.OZOW_IS_TEST !== "false" ? "true" : "false";

  if (ozowSiteCode && ozowPrivateKey) {
    const ozowFields = {
      SiteCode: ozowSiteCode,
      CountryCode: "ZA",
      CurrencyCode: "ZAR",
      Amount: cartTotal.toFixed(2),
      TransactionReference: cartPaymentRef,
      BankReference: batchRef.slice(0, 20),
      Optional1: createdOrders.map((o) => o.orderId).join(",").slice(0, 255),
      Optional2: "",
      Optional3: "",
      Optional4: "",
      Optional5: "",
      Customer: payload.buyerEmail.trim(),
      CancelUrl: `${siteBaseUrl}/checkout/cancelled?ref=${encodeURIComponent(cartPaymentRef)}`,
      ErrorUrl: `${siteBaseUrl}/checkout/error?ref=${encodeURIComponent(cartPaymentRef)}`,
      SuccessUrl: `${siteBaseUrl}/checkout/success?ref=${encodeURIComponent(cartPaymentRef)}`,
      NotifyUrl: `${apiBaseUrl}/payments/ozow/webhook`,
      IsTest: isTest,
    };
    const formFields = await buildOzowPaymentForm(ozowFields, ozowPrivateKey);
    return context.json({
      cartPaymentRef,
      orderRefs: createdOrders.map((o) => o.orderRef),
      checkout: {
        provider: "ozow",
        method: "form_post",
        action: "https://pay.ozow.com/",
        fields: formFields,
        subtotal: cartSubtotal,
        shippingAmount,
        vatAmount,
        amount: cartTotal,
        currency: "ZAR",
        itemCount: payload.items.length,
      },
    });
  }

  // Simulated fallback
  return context.json({
    cartPaymentRef,
    orderRefs: createdOrders.map((o) => o.orderRef),
    checkout: {
      provider: "ozow",
      method: "simulated",
      redirectUrl: `/checkout/simulated?orderRef=${encodeURIComponent(createdOrders[0]?.orderRef || "")}`,
      subtotal: cartSubtotal,
      shippingAmount,
      vatAmount,
      amount: cartTotal,
      currency: context.env.DEFAULT_CURRENCY || "ZAR",
      itemCount: payload.items.length,
    },
  });
});

ordersRouter.post("/payments/ozow/webhook", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  // Ozow sends notifications as JSON or form-encoded — support both
  let rawPayload: Record<string, unknown>;
  const contentType = context.req.header("content-type") || "";
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const params = new URLSearchParams(await context.req.text());
    rawPayload = {};
    params.forEach((v, k) => { (rawPayload as Record<string, string>)[k] = v; });
  } else {
    rawPayload = await context.req.json() as Record<string, unknown>;
  }

  const payload = rawPayload as Parameters<typeof normaliseWebhookPayload>[0];
  const norm = normaliseWebhookPayload(payload);

  // Verify Ozow SHA512 hash when private key is configured
  const privateKey = context.env.OZOW_PRIVATE_KEY;
  if (privateKey) {
    const hashValid = await verifyPaymentWebhookHash(payload, privateKey);
    if (!hashValid) {
      console.error("[Ozow Webhook] Invalid hash — possible tampering", norm.transactionReference);
      return context.json({ error: "Invalid signature." }, 403);
    }
  }

  // Map Ozow status to internal status
  // Ozow statuses: Complete, Cancelled, Error, PendingInvestigation
  const ozowStatus = norm.status.toLowerCase();
  const isPaid = ozowStatus === "complete";
  const isFailed = ozowStatus === "cancelled" || ozowStatus === "error";
  const transactionReference = norm.transactionReference;
  const ozowTransactionId = norm.transactionId;

  // Idempotency: prevent duplicate webhook processing
  const idempotencyKey = `ozow:${transactionReference}:${norm.status}`;
  const alreadyProcessed = await database
    .prepare("SELECT idempotency_key FROM webhook_processed WHERE idempotency_key = ?1")
    .bind(idempotencyKey)
    .first();

  if (alreadyProcessed) {
    return context.json({ ok: true, status: "already_processed" });
  }

  // Find all payments for this transaction reference (cart may have multiple)
  const payments = await database
    .prepare("SELECT id, order_id, status FROM payments WHERE provider_reference = ?1")
    .bind(transactionReference)
    .all();

  if (!payments.results || payments.results.length === 0) {
    // Ozow sometimes sends duplicate notifications — respond 200 to prevent retries
    console.warn("[Ozow Webhook] Payment not found for ref:", transactionReference);
    return context.json({ ok: true, status: "not_found" });
  }

  const paymentRows = payments.results as Record<string, unknown>[];
  const paymentId = String(paymentRows[0].id);
  const paymentStatus = isPaid ? "paid" : "failed";
  const rawJson = JSON.stringify(rawPayload);

  // Update all linked payment records
  await database
    .prepare("UPDATE payments SET status = ?1, payload_json = ?2, updated_at = CURRENT_TIMESTAMP WHERE provider_reference = ?3")
    .bind(paymentStatus, rawJson, transactionReference)
    .run();

  if (isFailed || !isPaid) {
    // Mark all linked orders as payment_failed
    for (const pRow of paymentRows) {
      await database
        .prepare("UPDATE orders SET status = 'payment_failed', fulfillment_status = 'awaiting_payment', updated_at = CURRENT_TIMESTAMP WHERE id = ?1")
        .bind(String(pRow.order_id))
        .run();
    }
    try {
      await database
        .prepare("INSERT INTO webhook_processed (idempotency_key, endpoint, status_code, payload_json) VALUES (?1, ?2, ?3, ?4)")
        .bind(idempotencyKey, "/payments/ozow/webhook", 200, rawJson)
        .run();
    } catch { /* best-effort */ }
    return context.json({ ok: true, status: "payment_failed" });
  }

  // Process all paid orders in this transaction
  for (const pRow of paymentRows) {
    const orderId = String(pRow.order_id);
    const order = await database
      .prepare("SELECT seller_id, seller_amount, platform_fee, subtotal, order_ref FROM orders WHERE id = ?1")
      .bind(orderId)
      .first<Record<string, unknown>>();
    if (!order) continue;

    // Store Ozow's TransactionId on the order for refund lookups
    await database
      .prepare("UPDATE orders SET status = 'paid', fulfillment_status = 'processing', ozow_transaction_id = ?1, updated_at = CURRENT_TIMESTAMP WHERE id = ?2")
      .bind(ozowTransactionId, orderId)
      .run();

    await database
      .prepare("UPDATE seller_balances SET pending_amount = pending_amount + ?1, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2")
      .bind(Number(order.seller_amount), String(order.seller_id))
      .run();

    await addLedgerEntry(database, {
      sellerId: String(order.seller_id),
      type: "order_earning",
      amount: Number(order.seller_amount),
      referenceType: "order",
      referenceId: orderId,
      description: `Order ${String(order.order_ref)} — earning (held pending delivery)`,
    });

    await database
      .prepare("INSERT INTO fulfillment_events (id, order_id, provider, provider_reference, event_type, payload_json) VALUES (?1, ?2, 'ozow', ?3, 'submitted', ?4)")
      .bind(crypto.randomUUID(), orderId, transactionReference, rawJson)
      .run();
  }

  // Record idempotency key
  try {
    await database
      .prepare("INSERT INTO webhook_processed (idempotency_key, endpoint, status_code, payload_json) VALUES (?1, ?2, ?3, ?4)")
      .bind(idempotencyKey, "/payments/ozow/webhook", 200, rawJson)
      .run();
  } catch { /* best-effort */ }

  // Send email notification to Pro sellers (fire and forget)
  try {
    // Use first order for seller notification (multi-item may have different sellers — notify each)
    const sellerIds = [...new Set(paymentRows.map((p) => String(p.order_id)))];
    for (const oid of sellerIds) {
      const order = await database
        .prepare("SELECT seller_id, seller_amount, order_ref, buyer_name FROM orders WHERE id = ?1")
        .bind(oid)
        .first<Record<string, unknown>>();
      if (!order) continue;
      const sellerId = String(order.seller_id);
      const [sellerInfo, sellerSub, productInfo] = await Promise.all([
        database.prepare("SELECT name, email FROM sellers WHERE id = ?1").bind(sellerId).first<Record<string, unknown>>(),
        database.prepare("SELECT plan_code FROM seller_subscriptions WHERE seller_id = ?1").bind(sellerId).first<Record<string, unknown>>(),
        database.prepare("SELECT p.name FROM products p JOIN orders o ON o.product_id = p.id WHERE o.id = ?1").bind(oid).first<Record<string, unknown>>(),
      ]);
      if (sellerInfo && sellerSub && String(sellerSub.plan_code) === "pro") {
        const notifEmail = sellerNewOrderEmail(
          String(sellerInfo.name || ""),
          String(order.order_ref),
          String(productInfo?.name || "Product"),
          Number(order.seller_amount || 0),
          String(order.buyer_name || ""),
        );
        notifEmail.to = String(sellerInfo.email);
        await sendEmail(notifEmail, context.env.RESEND_API_KEY);
      }
    }
  } catch { /* best-effort, don't block payment flow */ }

  return context.json({ ok: true, status: "paid" });
});

/* ------------------------------------------------------------------ */
/*  Ozow refund webhook — receives refund status from Ozow             */
/* ------------------------------------------------------------------ */
ordersRouter.post("/payments/ozow/refund-webhook", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  let rawPayload: Record<string, unknown>;
  const contentType = context.req.header("content-type") || "";
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const params = new URLSearchParams(await context.req.text());
    rawPayload = {};
    params.forEach((v, k) => { (rawPayload as Record<string, string>)[k] = v; });
  } else {
    rawPayload = await context.req.json() as Record<string, unknown>;
  }

  const privateKey = context.env.OZOW_PRIVATE_KEY;
  if (privateKey) {
    const hashValid = await verifyRefundWebhookHash(rawPayload, privateKey);
    if (!hashValid) {
      console.error("[Ozow Refund Webhook] Invalid hash");
      return context.json({ error: "Invalid signature." }, 403);
    }
  }

  const ozowRefundId = String(rawPayload.RefundId ?? rawPayload.refundId ?? "");
  const status = String(rawPayload.Status ?? rawPayload.status ?? "").toLowerCase();
  const statusMessage = String(rawPayload.StatusMessage ?? rawPayload.statusMessage ?? "");

  if (!ozowRefundId) return context.json({ ok: true });

  // Map Ozow refund status
  let internalStatus = "processing";
  if (status === "completed" || status === "complete") internalStatus = "completed";
  else if (status === "failed" || status === "error") internalStatus = "failed";

  await database
    .prepare("UPDATE refunds SET status = ?1, payload_json = ?2, updated_at = CURRENT_TIMESTAMP WHERE ozow_refund_id = ?3")
    .bind(internalStatus, JSON.stringify(rawPayload), ozowRefundId)
    .run();

  // If completed, mark the order as refunded and update ledger
  if (internalStatus === "completed") {
    const refund = await database
      .prepare("SELECT order_id, amount FROM refunds WHERE ozow_refund_id = ?1")
      .bind(ozowRefundId)
      .first<Record<string, unknown>>();

    if (refund) {
      const orderId = String(refund.order_id);
      const refundAmount = Number(refund.amount);

      await database
        .prepare("UPDATE orders SET status = 'refunded', fulfillment_status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = ?1")
        .bind(orderId)
        .run();

      const order = await database
        .prepare("SELECT seller_id, order_ref, buyer_email, buyer_name FROM orders WHERE id = ?1")
        .bind(orderId)
        .first<Record<string, unknown>>();

      if (order) {
        // Reverse the seller earning
        await database
          .prepare("UPDATE seller_balances SET pending_amount = MAX(0, pending_amount - ?1), updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2")
          .bind(refundAmount, String(order.seller_id))
          .run();

        await addLedgerEntry(database, {
          sellerId: String(order.seller_id),
          type: "refund",
          amount: -refundAmount,
          referenceType: "order",
          referenceId: orderId,
          description: `Refund for order ${String(order.order_ref)} — R${refundAmount.toFixed(2)} via Ozow`,
        });

        // Send refund email to buyer
        const product = await database
          .prepare("SELECT p.name FROM products p JOIN orders o ON o.product_id = p.id WHERE o.id = ?1")
          .bind(orderId)
          .first<Record<string, unknown>>();

        const refundEmail = orderRefundedEmail(
          String(order.order_ref),
          String(product?.name || "your product"),
          String(order.buyer_name || ""),
          refundAmount,
          "Refund processed by Ozow",
        );
        refundEmail.to = String(order.buyer_email);
        sendEmail(refundEmail, context.env.RESEND_API_KEY).catch(() => {});
      }
    }
  }

  console.log(`[Ozow Refund Webhook] ${ozowRefundId}: ${internalStatus} — ${statusMessage}`);
  return context.json({ ok: true });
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
      SELECT order_ref, status, fulfillment_status, tracking_number, courier, updated_at
      FROM orders
      WHERE order_ref = ?1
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
      WHERE order_id = (SELECT id FROM orders WHERE order_ref = ?1)
      ORDER BY created_at ASC
      `
    )
    .bind(reference)
    .all();

  return context.json({
    reference: String(order.order_ref),
    status: String(order.status),
    fulfillmentStatus: String(order.fulfillment_status),
    trackingNumber: order.tracking_number ? String(order.tracking_number) : null,
    courier: order.courier ? String(order.courier) : null,
    etaBusinessDays: "3-5",
    updatedAt: String(order.updated_at),
    timeline: timeline.results || [],
    note: "Customer details are hidden from sellers by platform policy."
  });
});

/* ------------------------------------------------------------------ */
/*  ADMIN: All platform orders                                        */
/* ------------------------------------------------------------------ */
ordersRouter.get("/admin/orders", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  // P11: Cursor-based pagination
  const limit = Math.min(Number(context.req.query("limit") || 50), 100);
  const cursor = context.req.query("cursor");

  let query = `SELECT o.id, o.order_ref, o.buyer_email, o.buyer_name, o.buyer_phone, o.shipping_address,
              o.product_id, p.name AS product_name, p.design_image_url, p.design_image_url_back,
              p.design_json, p.design_json_back,
              p.mockup_image_url_front, p.mockup_image_url_back,
              o.quantity, o.subtotal, o.platform_fee, o.seller_amount,
              o.status, o.fulfillment_status, o.tshirt_color, o.tracking_number, o.courier, o.created_at,
              s.name AS seller_name, s.store_slug
       FROM orders o
       LEFT JOIN products p ON p.id = o.product_id
       LEFT JOIN sellers s ON s.id = o.seller_id`;

  const binds: unknown[] = [];
  if (cursor) {
    query += ` WHERE o.created_at < ?1`;
    binds.push(cursor);
  }
  query += ` ORDER BY o.created_at DESC LIMIT ?${binds.length + 1}`;
  binds.push(limit + 1); // fetch one extra to determine if there's a next page

  const result = await database.prepare(query).bind(...binds).all();
  const rows = result.results || [];
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? String((items[items.length - 1] as Record<string, unknown>).created_at) : null;

  return context.json({ orders: items, nextCursor });
});

/* ------------------------------------------------------------------ */
/*  ADMIN: Update order status                                        */
/* ------------------------------------------------------------------ */
ordersRouter.put("/admin/orders/:orderId/status", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const user = getUserContext(context);
  const { orderId } = context.req.param();
  const body = await context.req.json<{
    status?: string;
    fulfillmentStatus?: string;
    trackingNumber?: string;
    courier?: string;
  }>();

  // Validate status values
  if (body.status && !(VALID_ORDER_STATUSES as readonly string[]).includes(body.status)) {
    return context.json({ error: `Invalid status. Allowed: ${VALID_ORDER_STATUSES.join(", ")}` }, 400);
  }
  if (body.fulfillmentStatus && !(VALID_FULFILLMENT_STATUSES as readonly string[]).includes(body.fulfillmentStatus)) {
    return context.json({ error: `Invalid fulfillment status. Allowed: ${VALID_FULFILLMENT_STATUSES.join(", ")}` }, 400);
  }

  // Fetch current order state for timeline logging and guards
  const currentOrder = await database
    .prepare(`SELECT id, order_ref, status, fulfillment_status, buyer_email, buyer_name, seller_id, seller_amount, tracking_number, courier FROM orders WHERE id = ?1`)
    .bind(orderId)
    .first<Record<string, unknown>>();

  if (!currentOrder) {
    return context.json({ error: "Order not found." }, 404);
  }

  const oldStatus = String(currentOrder.status);
  const oldFulfillment = String(currentOrder.fulfillment_status);

  // Update order with status + tracking info
  await database
    .prepare(
      `UPDATE orders
       SET status = COALESCE(?2, status),
           fulfillment_status = COALESCE(?3, fulfillment_status),
           tracking_number = COALESCE(?4, tracking_number),
           courier = COALESCE(?5, courier),
           updated_at = datetime('now')
       WHERE id = ?1`
    )
    .bind(
      orderId,
      body.status || null,
      body.fulfillmentStatus || null,
      body.trackingNumber || null,
      body.courier || null
    )
    .run();

  // Log timeline events
  const eventStatements: D1PreparedStatement[] = [];
  if (body.status && body.status !== oldStatus) {
    eventStatements.push(
      database.prepare(
        `INSERT INTO order_events (id, order_id, event_type, old_value, new_value, actor_id) VALUES (?1, ?2, 'status_change', ?3, ?4, ?5)`
      ).bind(crypto.randomUUID(), orderId, oldStatus, body.status, user.id)
    );
  }
  if (body.fulfillmentStatus && body.fulfillmentStatus !== oldFulfillment) {
    eventStatements.push(
      database.prepare(
        `INSERT INTO order_events (id, order_id, event_type, old_value, new_value, actor_id) VALUES (?1, ?2, 'fulfillment_change', ?3, ?4, ?5)`
      ).bind(crypto.randomUUID(), orderId, oldFulfillment, body.fulfillmentStatus, user.id)
    );
  }
  if (body.trackingNumber) {
    eventStatements.push(
      database.prepare(
        `INSERT INTO order_events (id, order_id, event_type, old_value, new_value, actor_id) VALUES (?1, ?2, 'tracking_added', ?3, ?4, ?5)`
      ).bind(crypto.randomUUID(), orderId, null, `${body.courier || ""}: ${body.trackingNumber}`, user.id)
    );
  }
  if (eventStatements.length > 0) {
    await database.batch(eventStatements);
  }

  // Fetch product name for emails
  const product = await database
    .prepare(`SELECT p.name FROM products p JOIN orders o ON o.product_id = p.id WHERE o.id = ?1`)
    .bind(orderId)
    .first<Record<string, unknown>>();
  const productName = product ? String(product.name) : "your product";
  const buyerEmail = String(currentOrder.buyer_email);
  const buyerName = String(currentOrder.buyer_name || "");
  const orderRef = String(currentOrder.order_ref);
  const trackingNum = body.trackingNumber || (currentOrder.tracking_number ? String(currentOrder.tracking_number) : undefined);
  const courierName = body.courier || (currentOrder.courier ? String(currentOrder.courier) : undefined);

  // Send buyer email notifications based on fulfillment status change
  const newFulfillment = body.fulfillmentStatus;
  if (newFulfillment && newFulfillment !== oldFulfillment) {
    let email: { to: string; subject: string; html: string } | null = null;
    if (newFulfillment === "printing") {
      email = orderPrintingEmail(orderRef, productName, buyerName);
    } else if (newFulfillment === "shipped") {
      email = orderShippedEmail(orderRef, productName, buyerName, trackingNum, courierName);
    } else if (newFulfillment === "delivered") {
      email = orderDeliveredEmail(orderRef, productName, buyerName);
    }
    if (email) {
      email.to = buyerEmail;
      sendEmail(email, context.env.RESEND_API_KEY).catch(() => {});
    }
  }

  // Auto seller payout on delivery
  if (newFulfillment === "delivered" && oldFulfillment !== "delivered") {
    const sellerAmount = Number(currentOrder.seller_amount);
    const sellerId = String(currentOrder.seller_id);
    if (sellerAmount > 0 && sellerId) {
      await database
        .prepare(
          `UPDATE seller_balances
           SET available_amount = available_amount + ?1,
               pending_amount = pending_amount - ?1,
               updated_at = CURRENT_TIMESTAMP
           WHERE seller_id = ?2`
        )
        .bind(sellerAmount, sellerId)
        .run();
    }
  }

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  ADMIN: Batch status update                                         */
/* ------------------------------------------------------------------ */
ordersRouter.put("/admin/orders/batch-status", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const user = getUserContext(context);
  const body = await context.req.json<{
    orderIds: string[];
    status?: string;
    fulfillmentStatus?: string;
  }>();

  if (!body.orderIds || !Array.isArray(body.orderIds) || body.orderIds.length === 0) {
    return context.json({ error: "orderIds array is required." }, 400);
  }
  if (body.status && !(VALID_ORDER_STATUSES as readonly string[]).includes(body.status)) {
    return context.json({ error: `Invalid status.` }, 400);
  }
  if (body.fulfillmentStatus && !(VALID_FULFILLMENT_STATUSES as readonly string[]).includes(body.fulfillmentStatus)) {
    return context.json({ error: `Invalid fulfillment status.` }, 400);
  }

  const statements: D1PreparedStatement[] = [];
  for (const oid of body.orderIds) {
    statements.push(
      database.prepare(
        `UPDATE orders
         SET status = COALESCE(?2, status),
             fulfillment_status = COALESCE(?3, fulfillment_status),
             updated_at = datetime('now')
         WHERE id = ?1`
      ).bind(oid, body.status || null, body.fulfillmentStatus || null)
    );
    // Log event for each
    if (body.status) {
      statements.push(
        database.prepare(
          `INSERT INTO order_events (id, order_id, event_type, old_value, new_value, actor_id) VALUES (?1, ?2, 'status_change', NULL, ?3, ?4)`
        ).bind(crypto.randomUUID(), oid, body.status, user.id)
      );
    }
    if (body.fulfillmentStatus) {
      statements.push(
        database.prepare(
          `INSERT INTO order_events (id, order_id, event_type, old_value, new_value, actor_id) VALUES (?1, ?2, 'fulfillment_change', NULL, ?3, ?4)`
        ).bind(crypto.randomUUID(), oid, body.fulfillmentStatus, user.id)
      );
    }
  }

  await database.batch(statements);
  return context.json({ ok: true, updated: body.orderIds.length });
});

/* ------------------------------------------------------------------ */
/*  ADMIN: Order notes                                                 */
/* ------------------------------------------------------------------ */
ordersRouter.get("/admin/orders/:orderId/notes", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const { orderId } = context.req.param();
  const result = await database
    .prepare(`SELECT n.id, n.note, n.created_at, s.name AS admin_name FROM order_notes n LEFT JOIN sellers s ON s.id = n.admin_id WHERE n.order_id = ?1 ORDER BY n.created_at DESC`)
    .bind(orderId)
    .all();

  return context.json({ notes: result.results || [] });
});

ordersRouter.post("/admin/orders/:orderId/notes", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const user = getUserContext(context);
  const { orderId } = context.req.param();
  const body = await context.req.json<{ note: string }>();

  if (!body.note || !body.note.trim()) {
    return context.json({ error: "Note text is required." }, 400);
  }

  const noteId = crypto.randomUUID();
  await database
    .prepare(`INSERT INTO order_notes (id, order_id, admin_id, note) VALUES (?1, ?2, ?3, ?4)`)
    .bind(noteId, orderId, user.id, body.note.trim())
    .run();

  // Also log as timeline event
  await database
    .prepare(`INSERT INTO order_events (id, order_id, event_type, new_value, actor_id) VALUES (?1, ?2, 'note_added', ?3, ?4)`)
    .bind(crypto.randomUUID(), orderId, body.note.trim(), user.id)
    .run();

  return context.json({ ok: true, id: noteId });
});

/* ------------------------------------------------------------------ */
/*  ADMIN: Order timeline                                              */
/* ------------------------------------------------------------------ */
ordersRouter.get("/admin/orders/:orderId/timeline", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const { orderId } = context.req.param();
  const result = await database
    .prepare(
      `SELECT e.id, e.event_type, e.old_value, e.new_value, e.created_at, s.name AS actor_name
       FROM order_events e
       LEFT JOIN sellers s ON s.id = e.actor_id
       WHERE e.order_id = ?1
       ORDER BY e.created_at ASC`
    )
    .bind(orderId)
    .all();

  return context.json({ events: result.results || [] });
});

/* ------------------------------------------------------------------ */
/*  ADMIN: Refund order                                                */
/* ------------------------------------------------------------------ */
ordersRouter.post("/admin/orders/:orderId/refund", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const user = getUserContext(context);
  const { orderId } = context.req.param();
  const body = await context.req.json<{ reason: string; amount?: number }>();

  if (!body.reason || !body.reason.trim()) {
    return context.json({ error: "Refund reason is required." }, 400);
  }

  // Fetch order details (including ozow_transaction_id for real Ozow refunds)
  const order = await database
    .prepare("SELECT id, order_ref, status, buyer_email, buyer_name, seller_id, seller_amount, subtotal, ozow_transaction_id FROM orders WHERE id = ?1")
    .bind(orderId)
    .first<Record<string, unknown>>();

  if (!order) {
    return context.json({ error: "Order not found." }, 404);
  }
  if (String(order.status) === "refunded") {
    return context.json({ error: "Order is already refunded." }, 400);
  }
  if (String(order.status) !== "paid" && String(order.status) !== "delivered") {
    return context.json({ error: "Only paid or delivered orders can be refunded." }, 400);
  }

  const sellerId = String(order.seller_id);
  const orderRef = String(order.order_ref);
  const buyerEmail = String(order.buyer_email);
  const buyerName = String(order.buyer_name || "");
  const ozowTransactionId = order.ozow_transaction_id ? String(order.ozow_transaction_id) : null;

  // Fetch product name
  const product = await database
    .prepare("SELECT p.name FROM products p JOIN orders o ON o.product_id = p.id WHERE o.id = ?1")
    .bind(orderId)
    .first<Record<string, unknown>>();
  const productName = product ? String(product.name) : "your product";

  // Attempt real Ozow refund if credentials & transaction ID are available
  const ozowApiKey = context.env.OZOW_API_KEY;
  const ozowPrivateKey = context.env.OZOW_PRIVATE_KEY;
  const apiBaseUrl = context.env.API_BASE_URL || "https://api.zomieks.co.za";
  const refundId = crypto.randomUUID();
  const refundAmount = Number(body.amount || order.seller_amount || 0);

  let ozowRefundId: string | null = null;
  let ozowError: string | null = null;

  if (ozowApiKey && ozowPrivateKey && ozowTransactionId) {
    try {
      const token = await getOzowAuthToken(ozowApiKey);
      if (token) {
        const refundResult = await submitOzowRefund(token, {
          Id: refundId,
          TransactionId: ozowTransactionId,
          Amount: refundAmount.toFixed(2),
          NotifyUrl: `${apiBaseUrl}/payments/ozow/refund-webhook`,
          RefundReason: body.reason.trim(),
        }, ozowPrivateKey);

        ozowRefundId = refundResult.refundId;
        if (!refundResult.isSuccessful) {
          ozowError = refundResult.errors.join("; ");
          console.error("[Ozow Refund] Failed:", ozowError);
        }
      }
    } catch (err) {
      ozowError = String(err);
      console.error("[Ozow Refund] Exception:", err);
    }
  }

  // Record refund in DB (pending until Ozow webhook confirms)
  // If no Ozow credentials or immediate failure, still record it and handle manually
  await database
    .prepare(
      "INSERT INTO refunds (id, order_id, ozow_refund_id, ozow_transaction_id, amount, reason, status, notify_url, initiated_by) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)"
    )
    .bind(
      refundId, orderId, ozowRefundId,
      ozowTransactionId || null,
      refundAmount, body.reason.trim(),
      ozowRefundId ? "processing" : (ozowError ? "failed" : "pending"),
      `${apiBaseUrl}/payments/ozow/refund-webhook`,
      user.id,
    )
    .run();

  // Log audit trail
  await database.batch([
    database.prepare("INSERT INTO order_notes (id, order_id, admin_id, note) VALUES (?1,?2,?3,?4)")
      .bind(crypto.randomUUID(), orderId, user.id, `Refund initiated: ${body.reason.trim()}${ozowRefundId ? ` (Ozow: ${ozowRefundId})` : ""}${ozowError ? ` [Error: ${ozowError}]` : ""}`),
    database.prepare("INSERT INTO order_events (id, order_id, event_type, old_value, new_value, actor_id) VALUES (?1,?2,'refund_initiated',?3,'refunding',?4)")
      .bind(crypto.randomUUID(), orderId, String(order.status), user.id),
  ]);

  // If no Ozow (manual mode), immediately finalize the refund
  if (!ozowRefundId || !ozowApiKey) {
    const sellerAmount = Number(order.seller_amount);
    await database.batch([
      database.prepare("UPDATE orders SET status = 'refunded', fulfillment_status = 'cancelled', updated_at = datetime('now') WHERE id = ?1").bind(orderId),
      database.prepare("UPDATE seller_balances SET available_amount = MAX(0, available_amount - ?1), pending_amount = MAX(0, pending_amount - ?1), updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2").bind(sellerAmount, sellerId),
      database.prepare("UPDATE refunds SET status = 'completed', updated_at = CURRENT_TIMESTAMP WHERE id = ?1").bind(refundId),
    ]);

    await addLedgerEntry(database, {
      sellerId,
      type: "refund",
      amount: -refundAmount,
      referenceType: "order",
      referenceId: orderId,
      description: `Manual refund for order ${orderRef} — R${refundAmount.toFixed(2)}`,
    });

    const refundEmail = orderRefundedEmail(orderRef, productName, buyerName, refundAmount, body.reason.trim());
    refundEmail.to = buyerEmail;
    sendEmail(refundEmail, context.env.RESEND_API_KEY).catch(() => {});
  }

  return context.json({
    ok: true,
    refundId,
    ozowRefundId,
    status: ozowRefundId ? "processing" : "completed",
    message: ozowRefundId
      ? "Refund submitted to Ozow. Buyer will receive funds within 48–72 hours."
      : "Refund recorded. Process payment reversal manually if needed.",
    error: ozowError,
  });
});
