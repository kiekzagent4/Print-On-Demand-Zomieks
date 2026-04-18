import { Hono } from "hono";
import { requireDatabase } from "./db";
import { sendEmail, orderConfirmationEmail, orderRefundedEmail, sellerNewOrderEmail } from "./email";
import { addLedgerEntry, prepareLedgerEntry } from "./ledger";
import { centsToZar, centsToZarString, zarToCents } from "./money";
import {
  verifyPaymentWebhookHash,
  normaliseWebhookPayload,
  verifyRefundWebhookHash,
} from "./ozow";
import { completeDesignMarketplacePurchase } from "./design-marketplace";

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

export const paymentWebhooksRouter = new Hono<{ Bindings: Env; Variables: Variables }>();

paymentWebhooksRouter.post("/payments/ozow/webhook", async (context) => {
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

  // Verify Ozow SHA512 hash — mandatory in production
  const privateKey = context.env.OZOW_PRIVATE_KEY;
  if (!privateKey) {
    const siteUrl = context.env.SITE_BASE_URL || "";
    if (siteUrl.includes("zomieks.com")) {
      console.error("[Ozow Webhook] OZOW_PRIVATE_KEY missing in production — rejecting");
      return context.json({ error: "Server misconfiguration." }, 503);
    }
    console.warn("[Ozow Webhook] OZOW_PRIVATE_KEY not set — skipping verification (dev only)");
  } else {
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

  // Idempotency: prevent duplicate webhook processing.
  // Use INSERT OR IGNORE (atomic) then check rowcount — prevents race conditions
  // where two concurrent webhooks both pass a SELECT check.
  const idempotencyKey = `ozow:${transactionReference}:${norm.status}`;
  const rawJson = JSON.stringify(rawPayload);
  try {
    const insertResult = await database
      .prepare("INSERT OR IGNORE INTO webhook_processed (idempotency_key, endpoint, status_code, payload_json) VALUES (?1, ?2, ?3, ?4)")
      .bind(idempotencyKey, "/payments/ozow/webhook", 200, rawJson)
      .run();
    if (!insertResult.meta.changes) {
      // Row already existed — this webhook was already processed
      return context.json({ ok: true, status: "already_processed" });
    }
  } catch (err) {
    // Unique constraint violation also means duplicate — safe to return
    console.warn("[payment-webhooks:idempotency] insert race:", (err as Error)?.message || err);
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
    return context.json({ ok: true, status: "payment_failed" });
  }

  // Process all paid orders in this transaction (batched for atomicity).
  // Collect ALL batch operations — including ledger inserts — so the whole
  // webhook commits or rolls back as a unit. Previously ledger writes ran
  // AFTER the batch, which meant a crash between batch-commit and ledger-write
  // would leave seller_balances bumped with no audit row.
  const allBatchOps: D1PreparedStatement[] = [];
  const printJobOrderIds: string[] = [];
  const isDesignMarketplace = norm.optional3 === "design_marketplace";

  // Batch-fetch all orders in a single query instead of N+1 SELECTs per cart
  // line. A cart with 5 items previously ran 5 sequential queries against D1
  // inside the webhook hot path.
  const orderIds = paymentRows.map((p) => String(p.order_id));
  const orderPlaceholders = orderIds.map((_, i) => `?${i + 1}`).join(",");
  const ordersResult = orderIds.length > 0
    ? await database
        .prepare(`SELECT id, seller_id, seller_amount, platform_fee, subtotal, order_ref FROM orders WHERE id IN (${orderPlaceholders})`)
        .bind(...orderIds)
        .all<Record<string, unknown>>()
    : { results: [] as Record<string, unknown>[] };
  const ordersById = new Map<string, Record<string, unknown>>();
  for (const row of ordersResult.results || []) {
    ordersById.set(String(row.id), row);
  }

  for (const pRow of paymentRows) {
    const orderId = String(pRow.order_id);
    const order = ordersById.get(orderId);
    if (!order) continue;

    const fulfillmentId = crypto.randomUUID();
    const sellerAmount = Number(order.seller_amount);
    const sellerId = String(order.seller_id);

    // Collect batch ops: update order status + record fulfillment event
    allBatchOps.push(
      database
        .prepare("UPDATE orders SET status = 'paid', fulfillment_status = ?1, ozow_transaction_id = ?2, updated_at = CURRENT_TIMESTAMP WHERE id = ?3")
        .bind(isDesignMarketplace ? "completed" : "processing", ozowTransactionId, orderId),
      database
        .prepare("INSERT INTO fulfillment_events (id, order_id, provider, provider_reference, event_type, payload_json) VALUES (?1, ?2, 'ozow', ?3, 'submitted', ?4)")
        .bind(fulfillmentId, orderId, transactionReference, rawJson),
    );

    // Only credit seller pending balance for physical product orders (not design marketplace)
    if (!isDesignMarketplace) {
      // Ensure seller_balances row exists (safety net if checkout didn't create it),
      // bump pending balance, AND write the ledger row — all in the same atomic batch.
      // sellerAmount is integer cents (read from orders.seller_amount).
      // seller_balances and ledger_entries are integer cents — plain math.
      allBatchOps.push(
        database
          .prepare("INSERT OR IGNORE INTO seller_balances (seller_id, available_amount, pending_amount) VALUES (?1, 0, 0)")
          .bind(sellerId),
        database
          .prepare("UPDATE seller_balances SET pending_amount = pending_amount + ?1, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2")
          .bind(sellerAmount, sellerId),
        prepareLedgerEntry(database, {
          sellerId,
          type: "order_earning",
          amount: sellerAmount,
          referenceType: "order",
          referenceId: orderId,
          description: `Order ${String(order.order_ref)} — earning (held pending delivery)`,
        }),
      );
      printJobOrderIds.push(orderId);
    }
  }

  // Execute ALL operations atomically in a single batch
  if (allBatchOps.length > 0) {
    try {
      await database.batch(allBatchOps);
    } catch (err) {
      console.error("[payment-webhooks] atomic batch failed:", (err as Error)?.message || err);
      return context.json({ error: "Processing failed" }, 500);
    }
  }

  // Feature 9: Auto-create print jobs on payment (non-blocking)
  for (const orderId of printJobOrderIds) {
    context.executionCtx.waitUntil(
      (async () => {
        try {
          const { createPrintJob } = await import("./print-export");
          await createPrintJob(orderId, database);
          console.log(`[payment-webhooks] Print job created for order ${orderId}`);
        } catch (err) {
          console.warn("[payment-webhooks] Print job creation failed (non-critical):", (err as Error)?.message);
        }
      })()
    );
  }


  // Auto-assign orders to partners (supplier marketplace)
  // Orders start in 'funds_clearing' — partner can see but NOT print until Ozow settles (3 days)
  for (const orderId of printJobOrderIds) {
    context.executionCtx.waitUntil(
      (async () => {
        try {
          const order = await database
            .prepare("SELECT id, partner_id, partner_template_id, partner_price_at_order, shipping_amount FROM orders WHERE id = ?1")
            .bind(orderId)
            .first<Record<string, unknown>>();
          if (!order || !order.partner_id) return; // No partner — skip (legacy order)

          const partnerId = String(order.partner_id);
          const partnerPrice = Number(order.partner_price_at_order || 0);
          const shippingAmount = Number(order.shipping_amount || 0);

          // Check partner has active subscription (trial or paid)
          const sub = await database
            .prepare(
              `SELECT status, plan_code, trial_ends_at, current_period_end FROM partner_subscriptions WHERE partner_id = ?1`
            )
            .bind(partnerId)
            .first<Record<string, unknown>>();

          const isSubscribed = sub && String(sub.status) === "active";
          if (!isSubscribed) {
            console.warn(`[payment-webhooks] Partner ${partnerId} not subscribed — order ${orderId} needs manual assignment`);
            return; // Skip auto-assignment; admin will handle
          }

          const poId = crypto.randomUUID();

          // Order-gate: partner_orders starts as 'funds_clearing' (not 'assigned')
          // The scheduled worker will transition to 'assigned' after 3 days when Ozow settles
          await database.batch([
            database.prepare(
              `INSERT OR IGNORE INTO partner_orders (id, order_id, partner_id, status, partner_price, shipping_amount, payout_status, assigned_at)
               VALUES (?1, ?2, ?3, 'funds_clearing', ?4, ?5, 'pending', datetime('now'))`
            ).bind(poId, orderId, partnerId, partnerPrice, shippingAmount),
            // Set order fulfillment to funds_clearing
            database.prepare(
              `UPDATE orders SET fulfillment_status = 'funds_clearing' WHERE id = ?1`
            ).bind(orderId),
          ]);

          console.log(`[payment-webhooks] Order ${orderId} assigned to partner ${partnerId} (funds_clearing)`);

          // Send email notification to partner
          try {
            const partnerRow = await database
              .prepare("SELECT name, email FROM printing_partners WHERE id = ?1")
              .bind(partnerId)
              .first<{ name: string; email: string }>();
            const orderRow = await database
              .prepare("SELECT order_ref, buyer_name FROM orders WHERE id = ?1")
              .bind(orderId)
              .first<{ order_ref: string; buyer_name: string }>();
            if (partnerRow?.email && orderRow) {
              const resendKey = (context.env as Record<string, string>).RESEND_API_KEY;
              if (resendKey) {
                /* sendEmail expects (EmailPayload, resendApiKey) — not
                   (key, payload) as this call site used to do. Also the
                   richer partnerOrderAssignedEmail template requires
                   product name / quantity / colour / size which we
                   don't have in this scope without an extra join.
                   Simple inline payload preserves the original intent
                   (notify partner + show their earn) and keeps the
                   webhook fast. */
                await sendEmail({
                  to: partnerRow.email,
                  subject: `New order assigned: ${orderRow.order_ref}`,
                  html: `<p>Hi ${partnerRow.name},</p><p>A new order <strong>${orderRow.order_ref}</strong> has been assigned to you. <strong>R${centsToZarString(partnerPrice)}</strong> will be credited once you mark it printed.</p><p>Log in to your partner dashboard to accept and fulfill this order.</p>`,
                }, resendKey);
              }
            }
          } catch (emailErr) {
            console.warn("[payment-webhooks] Partner notification email failed (non-critical):", (emailErr as Error)?.message);
          }
        } catch (err) {
          console.warn("[payment-webhooks] Partner auto-assignment failed (non-critical):", (err as Error)?.message);
        }
      })()
    );
  }

  // Design marketplace: if Optional3 = "design_marketplace", complete the purchase
  // This creates the product in the buyer's account after Ozow payment succeeds
  if (norm.optional3 === "design_marketplace" && norm.optional4 && norm.optional5) {
    const templateId = norm.optional4;
    const buyerId = norm.optional5;
    const sellerId = norm.optional2;
    // Ozow sends the amount as a rand decimal string ("250.50").
    // completeDesignMarketplacePurchase expects cents.
    const paidCents = zarToCents(norm.amount);
    const feePct = Number(context.env.PLATFORM_FEE_PERCENT || "15");

    try {
      await completeDesignMarketplacePurchase(database, templateId, buyerId, sellerId, paidCents, feePct);
    } catch (err) {
      console.error("[payment-webhooks] design marketplace purchase failed:", (err as Error)?.message || err);
    }
  }

  // Send email notification to Pro sellers (fire and forget)
  try {
    // Notify each seller for their orders in this cart transaction
    const orderIds = paymentRows.map((p) => String(p.order_id));
    const notifiedSellers = new Set<string>();
    for (const oid of orderIds) {
      const order = await database
        .prepare("SELECT seller_id, seller_amount, order_ref, buyer_name FROM orders WHERE id = ?1")
        .bind(oid)
        .first<Record<string, unknown>>();
      if (!order) continue;
      const sellerId = String(order.seller_id);
      if (notifiedSellers.has(sellerId)) continue;
      notifiedSellers.add(sellerId);
      const [sellerInfo, sellerSub, productInfo] = await Promise.all([
        database.prepare("SELECT name, email FROM sellers WHERE id = ?1").bind(sellerId).first<Record<string, unknown>>(),
        database.prepare("SELECT plan_code FROM seller_subscriptions WHERE seller_id = ?1").bind(sellerId).first<Record<string, unknown>>(),
        database.prepare("SELECT p.name FROM products p JOIN orders o ON o.product_id = p.id WHERE o.id = ?1").bind(oid).first<Record<string, unknown>>(),
      ]);
      if (sellerInfo && sellerSub && String(sellerSub.plan_code) === "pro") {
        // order.seller_amount is cents; email template expects rands.
        const notifEmail = sellerNewOrderEmail(
          String(sellerInfo.name || ""),
          String(order.order_ref),
          String(productInfo?.name || "Product"),
          centsToZar(Number(order.seller_amount || 0)),
          String(order.buyer_name || ""),
        );
        notifEmail.to = String(sellerInfo.email);
        await sendEmail(notifEmail, context.env.RESEND_API_KEY);
      }
    }
  } catch (err) { console.error("[payment-webhooks:seller-notify] email failed:", (err as Error)?.message || err); }

  return context.json({ ok: true, status: "paid" });
});

/* ------------------------------------------------------------------ */
/*  Ozow refund webhook — receives refund status from Ozow             */
/* ------------------------------------------------------------------ */
paymentWebhooksRouter.post("/payments/ozow/refund-webhook", async (context) => {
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
  if (!privateKey) {
    const siteUrl = context.env.SITE_BASE_URL || "";
    if (siteUrl.includes("zomieks.com")) {
      console.error("[Ozow Refund Webhook] OZOW_PRIVATE_KEY missing in production — rejecting");
      return context.json({ error: "Server misconfiguration." }, 503);
    }
    console.warn("[Ozow Refund Webhook] OZOW_PRIVATE_KEY not set — skipping verification (dev only)");
  } else {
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

  // Idempotency: atomic INSERT OR IGNORE prevents duplicate refund processing
  const refundIdempotencyKey = `ozow-refund:${ozowRefundId}:${status}`;
  try {
    const insertResult = await database
      .prepare("INSERT OR IGNORE INTO webhook_processed (idempotency_key, endpoint, status_code, payload_json) VALUES (?1, ?2, ?3, ?4)")
      .bind(refundIdempotencyKey, "/payments/ozow/refund-webhook", 200, JSON.stringify(rawPayload))
      .run();
    if (!insertResult.meta.changes) {
      return context.json({ ok: true, status: "already_processed" });
    }
  } catch (err) {
    console.warn("[refund-webhook:idempotency] insert race:", (err as Error)?.message || err);
    return context.json({ ok: true, status: "already_processed" });
  }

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
      // refunds.amount is integer cents.
      const refundAmount = Number(refund.amount);

      // Read order BEFORE updating status — we need the pre-refund state to determine
      // which balance bucket (available vs pending) to reverse the seller's earnings from.
      const order = await database
        .prepare("SELECT seller_id, order_ref, buyer_email, buyer_name, status, fulfillment_status FROM orders WHERE id = ?1")
        .bind(orderId)
        .first<Record<string, unknown>>();

      await database
        .prepare("UPDATE orders SET status = 'refunded', fulfillment_status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = ?1")
        .bind(orderId)
        .run();

      if (order) {
        // Reverse the seller earning from the correct balance bucket:
        // - If order was delivered/shipped, funds are in available_amount
        // - Otherwise (paid, processing), funds are in pending_amount
        const orderFulfillment = String(order.fulfillment_status || "");
        const orderStatus = String(order.status || "");
        const fundsInAvailable = orderStatus === "delivered" || orderFulfillment === "delivered" || orderFulfillment === "shipped";
        // refundAmount is integer cents; balances are integer cents.
        const balanceReversalSql = fundsInAvailable
          ? "UPDATE seller_balances SET available_amount = MAX(0, available_amount - ?1), updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2"
          : "UPDATE seller_balances SET pending_amount = MAX(0, pending_amount - ?1), updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2";
        await database
          .prepare(balanceReversalSql)
          .bind(refundAmount, String(order.seller_id))
          .run();

        await addLedgerEntry(database, {
          sellerId: String(order.seller_id),
          type: "refund",
          amount: -refundAmount,
          referenceType: "order",
          referenceId: orderId,
          description: `Refund for order ${String(order.order_ref)} — R${centsToZarString(refundAmount)} via Ozow`,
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
          centsToZar(refundAmount),
          "Refund processed by Ozow",
        );
        refundEmail.to = String(order.buyer_email);
        context.executionCtx.waitUntil(
          sendEmail(refundEmail, context.env.RESEND_API_KEY).catch((err) => console.error("[orders:refund-webhook] email failed:", err?.message || err))
        );
      }
    }
  }

  console.log(`[Ozow Refund Webhook] ${ozowRefundId}: ${internalStatus} — ${statusMessage}`);
  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  DEV ONLY: Simulate successful Ozow payment (webhook can't reach   */
/*  localhost, so the frontend calls this after returning from Ozow)   */
/* ------------------------------------------------------------------ */
paymentWebhooksRouter.post("/payments/ozow/simulate-success", async (context) => {
  // Block in production
  const siteUrl = context.env.SITE_BASE_URL || "";
  if (siteUrl.includes("zomieks.com")) {
    return context.json({ error: "Not available in production" }, 403);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const body = await context.req.json<{ orderRef?: string }>();
  const orderRef = body.orderRef;
  if (!orderRef) return context.json({ error: "orderRef required" }, 400);

  // Find payments for this order ref
  const payments = await database
    .prepare("SELECT p.id, p.order_id, p.status FROM payments p JOIN orders o ON o.id = p.order_id WHERE o.order_ref = ?1")
    .bind(orderRef)
    .all();

  if (!payments.results || payments.results.length === 0) {
    return context.json({ error: "No payments found for this order" }, 404);
  }

  const paymentRows = payments.results as Record<string, unknown>[];
  const alreadyPaid = paymentRows.some(p => String(p.status) === "paid");
  if (alreadyPaid) {
    return context.json({ ok: true, status: "already_paid" });
  }

  // Update payments to paid
  await database
    .prepare("UPDATE payments SET status = 'paid', updated_at = CURRENT_TIMESTAMP WHERE provider_reference = ?1")
    .bind(orderRef)
    .run();

  // Process each order
  for (const pRow of paymentRows) {
    const orderId = String(pRow.order_id);
    const order = await database
      .prepare("SELECT seller_id, seller_amount, platform_fee, subtotal, order_ref FROM orders WHERE id = ?1")
      .bind(orderId)
      .first<Record<string, unknown>>();
    if (!order) continue;

    const sellerAmount = Number(order.seller_amount);
    const sellerId = String(order.seller_id);
    const fulfillmentId = crypto.randomUUID();

    try {
      await database.batch([
        database
          .prepare("UPDATE orders SET status = 'paid', fulfillment_status = 'processing', updated_at = CURRENT_TIMESTAMP WHERE id = ?1")
          .bind(orderId),
        database
          .prepare("INSERT INTO fulfillment_events (id, order_id, provider, provider_reference, event_type, payload_json) VALUES (?1, ?2, 'simulated', ?3, 'submitted', '{}')")
          .bind(fulfillmentId, orderId, orderRef),
        database
          .prepare("UPDATE seller_balances SET pending_amount = pending_amount + ?1, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2")
          .bind(sellerAmount, sellerId),
        prepareLedgerEntry(database, {
          sellerId,
          type: "order_earning",
          amount: sellerAmount,
          referenceType: "order",
          referenceId: orderId,
          description: `Order ${String(order.order_ref)} — earning (held pending delivery)`,
        }),
      ]);
    } catch (err) {
      console.error("[simulate-success] batch failed for order", orderId, ":", (err as Error)?.message || err);
    }
  }

  // Send order confirmation email to buyer (fire and forget)
  try {
    const firstOrder = await database
      .prepare("SELECT id, buyer_email, buyer_name, order_ref, subtotal, shipping_amount, product_id, seller_id FROM orders WHERE order_ref = ?1")
      .bind(orderRef)
      .first<Record<string, unknown>>();
    if (firstOrder && firstOrder.buyer_email) {
      const [product, sellerRow] = await Promise.all([
        database.prepare("SELECT name FROM products WHERE id = ?1").bind(String(firstOrder.product_id)).first<Record<string, unknown>>(),
        database.prepare("SELECT name, primary_color, secondary_color FROM sellers WHERE id = ?1").bind(String(firstOrder.seller_id)).first<Record<string, unknown>>(),
      ]);
      // subtotal + shipping_amount are cents — email templates expect rands.
      const totalCents = Number(firstOrder.subtotal || 0) + Number(firstOrder.shipping_amount || 0);
      const total = centsToZar(totalCents);
      const sellerStoreName = sellerRow?.name ? String(sellerRow.name) : "Zomieks";
      const sellerPrimaryColor = sellerRow?.primary_color ? String(sellerRow.primary_color) : undefined;
      const sellerSecondaryColor = sellerRow?.secondary_color ? String(sellerRow.secondary_color) : undefined;
      const confirmEmail = orderConfirmationEmail(
        String(firstOrder.order_ref),
        String(product?.name || "Product"),
        total,
        String(firstOrder.buyer_name || ""),
        sellerStoreName,
        undefined,
        sellerPrimaryColor,
        sellerSecondaryColor,
      );
      confirmEmail.to = String(firstOrder.buyer_email);
      context.executionCtx.waitUntil(
        sendEmail(confirmEmail, context.env.RESEND_API_KEY).catch((err) =>
          console.error("[simulate-success] email failed:", (err as Error)?.message || err)
        )
      );
    }
  } catch (err) {
    console.error("[simulate-success] email lookup failed:", (err as Error)?.message || err);
  }

  console.log(`[Ozow Simulate] Payment simulated as successful for ${orderRef}`);
  return context.json({ ok: true, status: "paid" });
});

/* ------------------------------------------------------------------ */
/* POST /payments/ozow/partner-subscription-webhook                    */
/* Activates partner subscription after Ozow payment                  */
/* ------------------------------------------------------------------ */
paymentWebhooksRouter.post("/payments/ozow/partner-subscription-webhook", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const rawBody = await context.req.text();
  const params = new URLSearchParams(rawBody);
  /* normaliseWebhookPayload expects the OzowWebhookPayload shape (plain
     object with PascalCase + camelCase keys), not URLSearchParams
     directly. Mirror the pattern used by the main /payments/ozow-webhook
     handler above (line 46) — forEach into a plain object and cast. */
  const rawPayload: Record<string, string> = {};
  params.forEach((v, k) => { rawPayload[k] = v; });
  const norm = normaliseWebhookPayload(rawPayload as Parameters<typeof normaliseWebhookPayload>[0]);

  // Verify hash in production
  const privateKey = (context.env as Record<string, string>).OZOW_PRIVATE_KEY;
  if (privateKey) {
    const valid = await verifyPaymentWebhookHash(norm, privateKey);
    if (!valid) return context.json({ error: "Invalid hash" }, 403);
  }

  if (norm.status?.toLowerCase() !== "complete") {
    console.log(`[partner-sub-webhook] Non-complete status: ${norm.status}`);
    return context.json({ ok: true, status: norm.status });
  }

  const partnerId = norm.optional1;
  const billingCycle = norm.optional2 || "monthly";
  if (!partnerId) return context.json({ error: "Missing partner ID" }, 400);

  const periodEnd = billingCycle === "yearly"
    ? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
    : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

  const amount = billingCycle === "yearly" ? 9990 : 999;

  await database.batch([
    database.prepare(
      `INSERT INTO partner_subscriptions (partner_id, plan_code, status, billing_cycle, amount_zar, current_period_end, updated_at)
       VALUES (?1, 'basic', 'active', ?2, ?3, ?4, datetime('now'))
       ON CONFLICT(partner_id) DO UPDATE SET plan_code = 'basic', status = 'active', billing_cycle = ?2, amount_zar = ?3, current_period_end = ?4, updated_at = datetime('now')`
    ).bind(partnerId, billingCycle, amount, periodEnd),
    // Re-activate templates on subscription
    database.prepare("UPDATE partner_templates SET is_active = 1, updated_at = datetime('now') WHERE partner_id = ?1").bind(partnerId),
  ]);

  console.log(`[partner-sub-webhook] Partner ${partnerId} subscription activated (${billingCycle})`);
  return context.json({ ok: true });
});
