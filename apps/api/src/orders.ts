import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { checkRateLimit, isValidEmail } from "./security";
import { sendEmail, orderConfirmationEmail, orderPrintingEmail, orderShippedEmail, orderDeliveredEmail, orderRefundedEmail } from "./email";
import { parsePaginationParams, decodeCursor, buildPaginatedResponse } from "./pagination";

type Env = {
  PLATFORM_FEE_PERCENT: string;
  DEFAULT_CURRENCY: string;
  OZOW_CALLBACK_SECRET?: string;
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

  const quantity = payload.quantity && payload.quantity > 0 ? payload.quantity : 1;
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
    .prepare(`SELECT key, value FROM platform_settings WHERE key IN ('shipping_flat_zar', 'vat_rate_percent')`)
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
  const feePercent = Number(context.env.PLATFORM_FEE_PERCENT || "15");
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

  // Conditional: look up referral code and add event insert to batch
  if (payload.referralCode) {
    const referralCode = payload.referralCode.toUpperCase();
    const referral = await database
      .prepare(`SELECT id FROM referral_codes WHERE code = ?1 AND active = 1`)
      .bind(referralCode)
      .first<Record<string, unknown>>();

    if (referral) {
      batchStatements.push(
        database
          .prepare(`INSERT INTO referral_events (id, referral_code_id, order_id, event_type, metadata_json) VALUES (?1, ?2, ?3, 'checkout_started', ?4)`)
          .bind(crypto.randomUUID(), String(referral.id), orderId, JSON.stringify({ referralCode }))
      );
    }
  }

  await database.batch(batchStatements);

  // Send order confirmation email (fire and forget)
  const confirmEmail = orderConfirmationEmail(orderRef, productName, checkoutTotal, payload.buyerName || "");
  confirmEmail.to = payload.buyerEmail.trim();
  sendEmail(confirmEmail, context.env.RESEND_API_KEY).catch(() => {});

  return context.json({
    orderId,
    orderRef,
    providerReference,
    checkout: {
      provider: "ozow",
      redirectUrl: `/checkout/simulated?orderRef=${encodeURIComponent(orderRef)}`,
      subtotal,
      shippingAmount,
      vatAmount,
      amount: checkoutTotal,
      discountAmount: 0,
      currency: context.env.DEFAULT_CURRENCY || "ZAR",
      productName,
      tshirtSize
    }
  });
});

ordersRouter.post("/payments/ozow/webhook", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const payload = (await context.req.json()) as {
    providerReference: string;
    status: "paid" | "failed";
    signature?: string;
  };

  // S8: Validate webhook signature
  const callbackSecret = context.env.OZOW_CALLBACK_SECRET;
  if (callbackSecret && callbackSecret !== "replace-me") {
    const expectedSig = `${payload.providerReference}|${payload.status}|${callbackSecret}`;
    // Simple HMAC check: signature should be SHA256(providerReference|status|secret)
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw", encoder.encode(callbackSecret),
      { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
    );
    const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(`${payload.providerReference}|${payload.status}`));
    const expectedHex = [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
    if (!payload.signature || payload.signature !== expectedHex) {
      return context.json({ error: "Invalid webhook signature." }, 403);
    }
  }

  // Idempotency: prevent duplicate webhook processing
  const idempotencyKey = `ozow:${payload.providerReference}:${payload.status}`;
  const alreadyProcessed = await database
    .prepare("SELECT idempotency_key FROM webhook_processed WHERE idempotency_key = ?1")
    .bind(idempotencyKey)
    .first();

  if (alreadyProcessed) {
    return context.json({ ok: true, status: "already_processed" });
  }

  const payment = await database
    .prepare(
      `
      SELECT id, order_id, status
      FROM payments
      WHERE provider_reference = ?1
      `
    )
    .bind(payload.providerReference)
    .first<Record<string, unknown>>();

  if (!payment) {
    return context.json({ error: "Payment not found." }, 404);
  }

  const paymentId = String(payment.id);
  const orderId = String(payment.order_id);
  const paymentStatus = payload.status === "paid" ? "paid" : "failed";

  await database
    .prepare(
      `
      UPDATE payments
      SET status = ?1,
          payload_json = ?2,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?3
      `
    )
    .bind(paymentStatus, JSON.stringify(payload), paymentId)
    .run();

  if (paymentStatus === "failed") {
    await database
      .prepare(
        `
        UPDATE orders
        SET status = 'payment_failed',
            fulfillment_status = 'awaiting_payment',
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?1
        `
      )
      .bind(orderId)
      .run();

    // Record failed webhook as processed too
    try {
      await database
        .prepare("INSERT INTO webhook_processed (idempotency_key, endpoint, status_code, payload_json) VALUES (?1, ?2, ?3, ?4)")
        .bind(idempotencyKey, "/payments/ozow/webhook", 200, JSON.stringify(payload))
        .run();
    } catch { /* best-effort */ }

    return context.json({ ok: true, status: "payment_failed" });
  }

  const order = await database
    .prepare(
      `
      SELECT seller_id, seller_amount, platform_fee, subtotal
      FROM orders
      WHERE id = ?1
      `
    )
    .bind(orderId)
    .first<Record<string, unknown>>();

  if (!order) {
    return context.json({ error: "Order not found for payment." }, 404);
  }

  await database
    .prepare(
      `
      UPDATE orders
      SET status = 'paid',
          fulfillment_status = 'processing',
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?1
      `
    )
    .bind(orderId)
    .run();

  await database
    .prepare(
      `
      UPDATE seller_balances
      SET pending_amount = pending_amount + ?1,
          updated_at = CURRENT_TIMESTAMP
      WHERE seller_id = ?2
      `
    )
    .bind(Number(order.seller_amount), String(order.seller_id))
    .run();

  const referralEvents = await database
    .prepare(
      `
      SELECT re.referral_code_id, rc.seller_id AS referrer_seller_id, rc.created_at AS referral_created_at
      FROM referral_events re
      INNER JOIN referral_codes rc ON rc.id = re.referral_code_id
      WHERE re.order_id = ?1 AND re.event_type = 'checkout_started'
      `
    )
    .bind(orderId)
    .all();

  const referralCommissionRate = 0.05; // 5% of sale price
  const rewardWindowMonths = 2; // 2 months reward window

  const referralStatements: D1PreparedStatement[] = [];
  for (const event of referralEvents.results || []) {
    const row = event as Record<string, unknown>;
    const referralCodeId = String(row.referral_code_id);
    const referrerSellerId = String(row.referrer_seller_id || "");
    const referralCreatedAt = new Date(String(row.referral_created_at || ""));
    const rewardWindowEndsAt = new Date(referralCreatedAt);
    rewardWindowEndsAt.setMonth(rewardWindowEndsAt.getMonth() + rewardWindowMonths);

    if (!referrerSellerId || referrerSellerId === String(order.seller_id)) {
      continue;
    }

    if (Number.isNaN(rewardWindowEndsAt.getTime()) || Date.now() > rewardWindowEndsAt.getTime()) {
      continue;
    }

    // Commission = 5% of sale price (subtotal), paid from platform's share
    const saleAmount = Number(order.subtotal || order.seller_amount);
    const referralCommission = saleAmount * referralCommissionRate;
    referralStatements.push(
      database
        .prepare(
          `INSERT INTO referral_events (id, referral_code_id, order_id, event_type, metadata_json)
           VALUES (?1, ?2, ?3, 'conversion_paid', ?4)`
        )
        .bind(
          crypto.randomUUID(),
          referralCodeId,
          orderId,
          JSON.stringify({
            providerReference: payload.providerReference,
            referralCommission,
            commissionRate: referralCommissionRate,
            rewardWindowMonths,
          })
        ),
      database
        .prepare(
          `UPDATE referral_codes
           SET conversions_count = conversions_count + 1, updated_at = CURRENT_TIMESTAMP
           WHERE id = ?1`
        )
        .bind(referralCodeId),
      // Insert into referral_commissions ledger
      database
        .prepare(
          `INSERT INTO referral_commissions (id, referrer_seller_id, referred_seller_id, order_id, sale_amount, commission_amount, referral_code)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
        )
        .bind(crypto.randomUUID(), referrerSellerId, String(order.seller_id), orderId, saleAmount, referralCommission, referralCodeId),
      // Credit referrer's balance
      database
        .prepare(`INSERT OR IGNORE INTO seller_balances (seller_id, available_amount, pending_amount) VALUES (?1, 0, 0)`)
        .bind(referrerSellerId),
      database
        .prepare(
          `UPDATE seller_balances
           SET pending_amount = pending_amount + ?1,
               updated_at = CURRENT_TIMESTAMP
           WHERE seller_id = ?2`
        )
        .bind(referralCommission, referrerSellerId),
      // Create notification for referrer
      database
        .prepare(
          `INSERT INTO notifications (id, seller_id, type, title, body, metadata_json)
           VALUES (?1, ?2, 'referral_earning', ?3, ?4, ?5)`
        )
        .bind(
          crypto.randomUUID().replace(/-/g, "").slice(0, 32),
          referrerSellerId,
          "Referral Commission Earned!",
          `You earned R${referralCommission.toFixed(2)} from a referred sale.`,
          JSON.stringify({ orderId, saleAmount, commission: referralCommission })
        ),
    );
  }
  if (referralStatements.length > 0) {
    await database.batch(referralStatements);
  }

  await database
    .prepare(
      `
      INSERT INTO fulfillment_events (id, order_id, provider, provider_reference, event_type, payload_json)
      VALUES (?1, ?2, 'local-fulfillment', ?3, 'submitted', ?4)
      `
    )
    .bind(crypto.randomUUID(), orderId, payload.providerReference, JSON.stringify(payload))
    .run();

  // Record webhook as processed for idempotency
  try {
    await database
      .prepare("INSERT INTO webhook_processed (idempotency_key, endpoint, status_code, payload_json) VALUES (?1, ?2, ?3, ?4)")
      .bind(idempotencyKey, "/payments/ozow/webhook", 200, JSON.stringify(payload))
      .run();
  } catch { /* best-effort logging */ }

  return context.json({ ok: true, status: "paid" });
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
  const body = await context.req.json<{ reason: string }>();

  if (!body.reason || !body.reason.trim()) {
    return context.json({ error: "Refund reason is required." }, 400);
  }

  // Fetch order details
  const order = await database
    .prepare(`SELECT id, order_ref, status, buyer_email, buyer_name, seller_id, seller_amount, subtotal FROM orders WHERE id = ?1`)
    .bind(orderId)
    .first<Record<string, unknown>>();

  if (!order) {
    return context.json({ error: "Order not found." }, 404);
  }
  if (String(order.status) === "refunded") {
    return context.json({ error: "Order is already refunded." }, 400);
  }

  const sellerAmount = Number(order.seller_amount);
  const sellerId = String(order.seller_id);
  const orderRef = String(order.order_ref);
  const buyerEmail = String(order.buyer_email);
  const buyerName = String(order.buyer_name || "");
  const subtotal = Number(order.subtotal);

  // Fetch product name
  const product = await database
    .prepare(`SELECT p.name FROM products p JOIN orders o ON o.product_id = p.id WHERE o.id = ?1`)
    .bind(orderId)
    .first<Record<string, unknown>>();
  const productName = product ? String(product.name) : "your product";

  // Batch: update order, deduct seller balance, add note, add event
  const statements: D1PreparedStatement[] = [
    database.prepare(
      `UPDATE orders SET status = 'refunded', fulfillment_status = 'cancelled', updated_at = datetime('now') WHERE id = ?1`
    ).bind(orderId),
    database.prepare(
      `UPDATE seller_balances SET available_amount = MAX(0, available_amount - ?1), updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2`
    ).bind(sellerAmount, sellerId),
    database.prepare(
      `INSERT INTO order_notes (id, order_id, admin_id, note) VALUES (?1, ?2, ?3, ?4)`
    ).bind(crypto.randomUUID(), orderId, user.id, `Refund: ${body.reason.trim()}`),
    database.prepare(
      `INSERT INTO order_events (id, order_id, event_type, old_value, new_value, actor_id) VALUES (?1, ?2, 'refund', ?3, 'refunded', ?4)`
    ).bind(crypto.randomUUID(), orderId, String(order.status), user.id),
  ];

  await database.batch(statements);

  // Send refund email to buyer
  const email = orderRefundedEmail(orderRef, productName, buyerName, subtotal, body.reason.trim());
  email.to = buyerEmail;
  sendEmail(email, context.env.RESEND_API_KEY).catch(() => {});

  return context.json({ ok: true });
});
