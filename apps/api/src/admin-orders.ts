import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { sendEmail, orderPrintingEmail, orderShippedEmail, orderDeliveredEmail, orderRefundedEmail } from "./email";
import { addLedgerEntry, prepareLedgerEntry } from "./ledger";
import { sanitizeText } from "./security";
import { centsToZar, centsToZarString, zarToCents } from "./money";
import {
  getOzowAuthToken,
  submitOzowRefund,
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

export const adminOrdersRouter = new Hono<{ Bindings: Env; Variables: Variables }>();

/* ------------------------------------------------------------------ */
/*  ADMIN: All platform orders                                        */
/* ------------------------------------------------------------------ */
adminOrdersRouter.get("/admin/orders", async (context) => {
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
              o.status, o.fulfillment_status, o.tshirt_color, o.tshirt_size,
              o.tracking_number, o.courier, o.created_at,
              o.print_downloaded_at, o.print_downloaded_by,
              s.name AS seller_name, s.store_slug,
              pv_front.safezone_json AS front_safezone_json,
              pv_back.safezone_json AS back_safezone_json,
              rr.id AS refund_request_id,
              rr.status AS refund_request_status,
              rr.reason AS refund_request_reason,
              rr.created_at AS refund_request_date
       FROM orders o
       LEFT JOIN products p ON p.id = o.product_id
       LEFT JOIN sellers s ON s.id = o.seller_id
       LEFT JOIN product_views pv_front ON pv_front.template_id = p.template_id AND pv_front.view_name = 'front'
       LEFT JOIN product_views pv_back ON pv_back.template_id = p.template_id AND pv_back.view_name = 'back'
       LEFT JOIN refund_requests rr ON rr.order_ref = o.order_ref AND rr.status IN ('pending', 'approved')`;

  const binds: unknown[] = [];
  if (cursor) {
    query += ` WHERE o.created_at < ?1`;
    binds.push(cursor);
  }
  query += ` ORDER BY o.created_at DESC LIMIT ?${binds.length + 1}`;
  binds.push(limit + 1); // fetch one extra to determine if there's a next page

  const result = await database.prepare(query).bind(...binds).all();
  const rows = (result.results || []) as Record<string, unknown>[];
  const hasMore = rows.length > limit;
  const itemsRaw = hasMore ? rows.slice(0, limit) : rows;
  // Convert integer cents → rand for every money column in the response.
  const items = itemsRaw.map((r) => ({
    ...r,
    subtotal: centsToZar(Number(r.subtotal || 0)),
    platform_fee: centsToZar(Number(r.platform_fee || 0)),
    seller_amount: centsToZar(Number(r.seller_amount || 0)),
    subtotal_cents: Number(r.subtotal || 0),
    platform_fee_cents: Number(r.platform_fee || 0),
    seller_amount_cents: Number(r.seller_amount || 0),
  }));
  const nextCursor = hasMore ? String((items[items.length - 1] as Record<string, unknown>).created_at) : null;

  return context.json({ orders: items, nextCursor });
});

/* ------------------------------------------------------------------ */
/*  ADMIN: Batch status update                                         */
/* ------------------------------------------------------------------ */
adminOrdersRouter.put("/admin/orders/batch-status", async (context) => {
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
/*  ADMIN: Update order status                                        */
/* ------------------------------------------------------------------ */
adminOrdersRouter.put("/admin/orders/:orderId/status", async (context) => {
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

  // Reverse seller balance credit when order is cancelled
  const newStatus = body.status;
  if (newStatus && (newStatus === "cancelled" || newStatus === "payment_failed") && oldStatus === "paid") {
    // orders.seller_amount is integer cents.
    const sellerAmount = Number(currentOrder.seller_amount || 0);
    if (sellerAmount > 0) {
      await database
        .prepare("UPDATE seller_balances SET pending_amount = MAX(0, pending_amount - ?1), updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2")
        .bind(sellerAmount, String(currentOrder.seller_id))
        .run();
      await addLedgerEntry(database, {
        sellerId: String(currentOrder.seller_id),
        type: "order_cancelled",
        amount: -sellerAmount,
        referenceType: "order",
        referenceId: orderId,
        description: `Order ${String(currentOrder.order_ref)} cancelled — reversed earning`,
      });
    }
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
      context.executionCtx.waitUntil(
        sendEmail(email, context.env.RESEND_API_KEY).catch((err) => console.error("[orders:fulfillment] email failed:", err?.message || err))
      );
    }
  }

  // Auto seller payout on delivery. sellerAmount is integer cents.
  if (newFulfillment === "delivered" && oldFulfillment !== "delivered") {
    const sellerAmount = Number(currentOrder.seller_amount);
    const sellerId = String(currentOrder.seller_id);
    if (sellerAmount > 0 && sellerId) {
      await database
        .prepare(
          `UPDATE seller_balances
           SET available_amount = available_amount + ?1,
               pending_amount = MAX(0, pending_amount - ?1),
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
/*  ADMIN: Order notes                                                 */
/* ------------------------------------------------------------------ */
adminOrdersRouter.get("/admin/orders/:orderId/notes", async (context) => {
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

adminOrdersRouter.post("/admin/orders/:orderId/notes", async (context) => {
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
  if (body.note.length > 5000) {
    return context.json({ error: "Note too long (max 5000 characters)." }, 400);
  }

  const sanitizedNote = sanitizeText(body.note.trim());
  const noteId = crypto.randomUUID();
  await database
    .prepare(`INSERT INTO order_notes (id, order_id, admin_id, note) VALUES (?1, ?2, ?3, ?4)`)
    .bind(noteId, orderId, user.id, sanitizedNote)
    .run();

  // Also log as timeline event
  await database
    .prepare(`INSERT INTO order_events (id, order_id, event_type, new_value, actor_id) VALUES (?1, ?2, 'note_added', ?3, ?4)`)
    .bind(crypto.randomUUID(), orderId, sanitizedNote, user.id)
    .run();

  return context.json({ ok: true, id: noteId });
});

/* ------------------------------------------------------------------ */
/*  ADMIN: Order timeline                                              */
/* ------------------------------------------------------------------ */
adminOrdersRouter.get("/admin/orders/:orderId/timeline", async (context) => {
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
adminOrdersRouter.post("/admin/orders/:orderId/refund", async (context) => {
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
    .prepare("SELECT id, order_ref, status, buyer_email, buyer_name, seller_id, seller_amount, subtotal, ozow_transaction_id, refund_eligible_until, funds_cleared_at, partner_id FROM orders WHERE id = ?1")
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

  // Refund window enforcement
  const refundEligibleUntil = order.refund_eligible_until ? new Date(String(order.refund_eligible_until)) : null;
  const forceOverride = body.reason?.startsWith("[ADMIN OVERRIDE]");
  if (refundEligibleUntil && new Date() > refundEligibleUntil && !forceOverride) {
    return context.json({
      error: `Refund window expired on ${refundEligibleUntil.toISOString().split("T")[0]}. Use "[ADMIN OVERRIDE]" prefix in reason to force.`,
      refundWindowExpired: true,
    }, 400);
  }

  // Anti-scam: check buyer refund frequency
  const buyerEmail = String(order.buyer_email);
  const recentRefunds = await database
    .prepare("SELECT COUNT(*) as cnt FROM buyer_refund_history WHERE buyer_email = ?1 AND created_at >= datetime('now', '-90 days')")
    .bind(buyerEmail)
    .first<{ cnt: number }>();
  const refundCount = recentRefunds?.cnt || 0;

  const sellerId = String(order.seller_id);
  const orderRef = String(order.order_ref);
  // buyerEmail already declared above (line 432)
  const buyerName = String(order.buyer_name || "");
  const ozowTransactionId = order.ozow_transaction_id ? String(order.ozow_transaction_id) : null;

  // Fetch product name
  const product = await database
    .prepare("SELECT p.name FROM products p JOIN orders o ON o.product_id = p.id WHERE o.id = ?1")
    .bind(orderId)
    .first<Record<string, unknown>>();
  const productName = product ? String(product.name) : "your product";

  // Production guard: require Ozow credentials for refunds on production
  const ozowApiKey = context.env.OZOW_API_KEY;
  const ozowPrivateKey = context.env.OZOW_PRIVATE_KEY;
  const siteBaseUrl = context.env.SITE_BASE_URL || "";
  if (siteBaseUrl.includes("zomieks.com") && (!ozowApiKey || !ozowPrivateKey)) {
    return context.json({ error: "Payment gateway not configured for refunds." }, 503);
  }

  // Attempt real Ozow refund if credentials & transaction ID are available.
  // body.amount is rand (admin UI input); order.seller_amount is cents. We
  // normalise both to cents so every downstream site works in a single unit.
  const apiBaseUrl = context.env.API_BASE_URL || "https://api.zomieks.com";
  const refundId = crypto.randomUUID();
  const refundAmount = body.amount !== undefined
    ? zarToCents(body.amount)
    : Number(order.seller_amount || 0);

  let ozowRefundId: string | null = null;
  let ozowError: string | null = null;

  if (ozowApiKey && ozowPrivateKey && ozowTransactionId) {
    try {
      const token = await getOzowAuthToken(ozowApiKey);
      if (token) {
        // Ozow expects a rand decimal string.
        const refundResult = await submitOzowRefund(token, {
          Id: refundId,
          TransactionId: ozowTransactionId,
          Amount: centsToZarString(refundAmount),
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

  // Record refund row + audit trail together. Prevents a refund INSERT from
  // landing without its matching order_notes / order_events audit rows.
  await database.batch([
    database.prepare(
      "INSERT INTO refunds (id, order_id, ozow_refund_id, ozow_transaction_id, amount, reason, status, notify_url, initiated_by) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)"
    ).bind(
      refundId, orderId, ozowRefundId,
      ozowTransactionId || null,
      refundAmount, body.reason.trim(),
      ozowRefundId ? "processing" : (ozowError ? "failed" : "pending"),
      `${apiBaseUrl}/payments/ozow/refund-webhook`,
      user.id,
    ),
    database.prepare("INSERT INTO order_notes (id, order_id, admin_id, note) VALUES (?1,?2,?3,?4)")
      .bind(crypto.randomUUID(), orderId, user.id, `Refund initiated: ${body.reason.trim()}${ozowRefundId ? ` (Ozow: ${ozowRefundId})` : ""}${ozowError ? ` [Error: ${ozowError}]` : ""}`),
    database.prepare("INSERT INTO order_events (id, order_id, event_type, old_value, new_value, actor_id) VALUES (?1,?2,'refund_initiated',?3,'refunding',?4)")
      .bind(crypto.randomUUID(), orderId, String(order.status), user.id),
  ]);

  // If no Ozow (manual mode), immediately finalize the refund
  if (!ozowRefundId || !ozowApiKey) {
    // sellerAmount is cents. orders are cents. balances are cents.
    const sellerAmount = Number(order.seller_amount);
    const orderStatus = String(order.status);
    const balanceUpdateSql = orderStatus === "delivered"
      ? "UPDATE seller_balances SET available_amount = MAX(0, available_amount - ?1), updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2"
      : "UPDATE seller_balances SET pending_amount = MAX(0, pending_amount - ?1), updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2";
    // Atomic finalize: order status, seller balance, refund status, ledger
    // entry, and buyer history all commit together. Prevents the classic
    // "balance moved but ledger missing the matching row" bug.
    await database.batch([
      database.prepare("UPDATE orders SET status = 'refunded', fulfillment_status = 'cancelled', updated_at = datetime('now') WHERE id = ?1").bind(orderId),
      database.prepare(balanceUpdateSql).bind(sellerAmount, sellerId),
      database.prepare("UPDATE refunds SET status = 'completed', updated_at = CURRENT_TIMESTAMP WHERE id = ?1").bind(refundId),
      prepareLedgerEntry(database, {
        sellerId,
        type: "refund",
        amount: -refundAmount,
        referenceType: "order",
        referenceId: orderId,
        description: `Manual refund for order ${orderRef} — R${centsToZarString(refundAmount)}`,
      }),
      database.prepare("INSERT INTO buyer_refund_history (id, buyer_email, order_id, reason, amount) VALUES (?1, ?2, ?3, ?4, ?5)")
        .bind(crypto.randomUUID(), buyerEmail, orderId, body.reason.trim(), refundAmount),
    ]);

    // Email template expects rands.
    const refundEmail = orderRefundedEmail(orderRef, productName, buyerName, centsToZar(refundAmount), body.reason.trim());
    refundEmail.to = buyerEmail;
    context.executionCtx.waitUntil(
      sendEmail(refundEmail, context.env.RESEND_API_KEY).catch((err) => console.error("[orders:manual-refund] email failed:", err?.message || err))
    );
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
    buyerRefundWarning: refundCount >= 2 ? `WARNING: Buyer ${buyerEmail} has had ${refundCount + 1} refunds in the last 90 days. Possible scam pattern.` : null,
  });
});

/* ------------------------------------------------------------------ */
/*  ADMIN: Process a buyer-initiated refund request (approve/reject)   */
/* ------------------------------------------------------------------ */
adminOrdersRouter.post("/admin/refund-requests/:id/process", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const reqId = context.req.param("id");
  const body = await context.req.json<{ action?: string; notes?: string }>();

  if (!body.action || !["approve", "reject"].includes(body.action)) {
    return context.json({ error: "action must be 'approve' or 'reject'." }, 400);
  }

  // Fetch the refund request
  const request = await database
    .prepare("SELECT * FROM refund_requests WHERE id = ?1")
    .bind(reqId)
    .first<Record<string, unknown>>();

  if (!request) return context.json({ error: "Refund request not found." }, 404);
  if (String(request.status) !== "pending" && String(request.status) !== "approved") {
    return context.json({ error: `Cannot process — current status is '${request.status}'.` }, 400);
  }

  const now = new Date().toISOString();

  if (body.action === "reject") {
    await database
      .prepare("UPDATE refund_requests SET status = 'rejected', admin_notes = ?1, updated_at = ?2 WHERE id = ?3")
      .bind(body.notes || "Rejected by admin", now, reqId)
      .run();

    return context.json({ ok: true, status: "rejected" });
  }

  // Approve: look up the order and trigger refund
  const orderRef = String(request.order_ref);
  const order = await database
    .prepare("SELECT id, status FROM orders WHERE order_ref = ?1")
    .bind(orderRef)
    .first<{ id: string; status: string }>();

  if (!order) {
    await database
      .prepare("UPDATE refund_requests SET admin_notes = ?1, updated_at = ?2 WHERE id = ?3")
      .bind("Order not found — cannot process refund.", now, reqId)
      .run();
    return context.json({ error: "Order not found for this refund request." }, 404);
  }

  if (order.status === "refunded") {
    await database
      .prepare("UPDATE refund_requests SET status = 'refunded', admin_notes = ?1, updated_at = ?2 WHERE id = ?3")
      .bind(body.notes || "Order already refunded.", now, reqId)
      .run();
    return context.json({ ok: true, status: "refunded", message: "Order was already refunded." });
  }

  const user = getUserContext(context);
  const reason = String(request.reason || "Buyer refund request approved");

  // Fetch full order for refund
  const fullOrder = await database
    .prepare("SELECT id, order_ref, status, buyer_email, buyer_name, seller_id, seller_amount, subtotal, ozow_transaction_id FROM orders WHERE id = ?1")
    .bind(order.id)
    .first<Record<string, unknown>>();

  if (!fullOrder || (String(fullOrder.status) !== "paid" && String(fullOrder.status) !== "delivered")) {
    // Order can't be auto-refunded — record the approval intent standalone
    // and bail out. No balance/ledger movement happens on this path.
    await database
      .prepare("UPDATE refund_requests SET status = 'approved', admin_notes = ?1, updated_at = ?2 WHERE id = ?3")
      .bind(body.notes || "Approved", now, reqId)
      .run();
    return context.json({ ok: true, status: "approved", message: `Request approved but order status '${fullOrder?.status || "unknown"}' cannot be refunded automatically. Process manually.` });
  }

  // Execute refund (simplified — same logic as the refund endpoint)
  const sellerId = String(fullOrder.seller_id);
  const sellerAmount = Number(fullOrder.seller_amount);
  const refundAmount = sellerAmount;
  const refundId = crypto.randomUUID();
  const productRow = await database
    .prepare("SELECT p.name FROM products p JOIN orders o ON o.product_id = p.id WHERE o.id = ?1")
    .bind(order.id)
    .first<Record<string, unknown>>();
  const productName = productRow ? String(productRow.name) : "your product";

  // Atomic: refund row + order status + balance + audit + refund_requests +
  // ledger all commit together, or none do. Prevents the "order marked
  // refunded but balance/ledger not updated" half-applied state.
  const orderStatus = String(fullOrder.status);
  const balSql = orderStatus === "delivered"
    ? "UPDATE seller_balances SET available_amount = MAX(0, available_amount - ?1), updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2"
    : "UPDATE seller_balances SET pending_amount = MAX(0, pending_amount - ?1), updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2";

  await database.batch([
    database.prepare("INSERT INTO refunds (id, order_id, amount, reason, status, initiated_by) VALUES (?1,?2,?3,?4,'completed',?5)")
      .bind(refundId, order.id, refundAmount, reason, user.id),
    database.prepare("UPDATE orders SET status = 'refunded', fulfillment_status = 'cancelled', updated_at = datetime('now') WHERE id = ?1").bind(order.id),
    database.prepare(balSql).bind(sellerAmount, sellerId),
    database.prepare("INSERT INTO order_notes (id, order_id, admin_id, note) VALUES (?1,?2,?3,?4)")
      .bind(crypto.randomUUID(), order.id, user.id, `Refund approved from buyer request: ${reason}`),
    database.prepare("INSERT INTO order_events (id, order_id, event_type, old_value, new_value, actor_id) VALUES (?1,?2,'refund_initiated',?3,'refunded',?4)")
      .bind(crypto.randomUUID(), order.id, orderStatus, user.id),
    database.prepare("UPDATE refund_requests SET status = 'refunded', admin_notes = ?1, updated_at = ?2 WHERE id = ?3")
      .bind(body.notes || "Approved", now, reqId),
    prepareLedgerEntry(database, {
      sellerId,
      type: "refund",
      amount: -refundAmount,
      referenceType: "order",
      referenceId: order.id,
      description: `Refund for order ${String(fullOrder.order_ref)} — R${centsToZarString(refundAmount)}`,
    }),
  ]);

  // Send buyer email — template expects rands.
  const buyerEmail = String(fullOrder.buyer_email);
  const buyerName = String(fullOrder.buyer_name || "");
  const refundEmail = orderRefundedEmail(String(fullOrder.order_ref), productName, buyerName, centsToZar(refundAmount), reason);
  refundEmail.to = buyerEmail;
  const resendKey = (context.env as Record<string, string>).RESEND_API_KEY;
  if (resendKey) {
    context.executionCtx.waitUntil(
      sendEmail(refundEmail, resendKey).catch((err) => console.error("[orders:refund-approve] email failed:", err?.message || err))
    );
  }

  return context.json({
    ok: true,
    status: "refunded",
    refundId,
    message: "Refund request approved and processed. Buyer has been notified.",
  });
});
