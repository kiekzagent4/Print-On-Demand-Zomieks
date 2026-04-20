import { Hono } from "hono";
import { requirePartner } from "./partner-auth";
import { requireDatabase } from "./db";
import { centsToZar, zarToCents } from "./money";

interface PartnerProfileRow {
  id: string; name: string; email: string; phone: string | null;
  company_name: string | null; is_active: number; contract_signed_at: string | null;
  contract_version: string | null; nda_signed_at: string | null; created_at: string;
  bank_name: string | null; account_number_masked: string | null;
}

interface PartnerOrderRow {
  id: string; order_id: string; order_ref: string; product_name: string;
  tshirt_color: string | null; tshirt_size: string | null; quantity: number;
  partner_price: number; shipping_amount: number; status: string; assigned_at: string;
  accepted_at: string | null; completed_at: string | null; notes: string | null;
  design_image_url: string | null; design_image_url_back: string | null;
  mockup_image_url_front: string | null; mockup_image_url_back: string | null;
  buyer_name: string | null; buyer_phone: string | null; shipping_address: string | null;
  fulfillment_status: string | null; tracking_number: string | null; courier: string | null;
  design_json: string | null;
}

interface PartnerPaymentRow {
  id: string; amount: number; status: string;
  reference: string | null; created_at: string; paid_at: string | null;
}

interface PartnerWithdrawalRow {
  id: string; partner_id: string; amount: number;
  bank_name: string | null; account_number_masked: string | null;
  status: string; admin_notes: string | null;
  requested_at: string; reviewed_at: string | null; paid_at: string | null;
  created_at: string; updated_at: string;
}

interface MonthlyEarningRow {
  month: string; total_earned: number; order_count: number;
}

type PartnerVars = { Variables: { partner: { id: string; email: string; name: string } } };
const partnerApiRouter = new Hono<PartnerVars>();

// All partner-api routes require partner authentication
partnerApiRouter.use("/partner/*", requirePartner);

/* ------------------------------------------------------------------ */
/* GET /partner/profile — get partner's own profile                    */
/* ------------------------------------------------------------------ */

partnerApiRouter.get("/partner/profile", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner") as { id: string; email: string; name: string };

  const row = await db
    .prepare(
      `SELECT id, name, email, phone, company_name, is_active, contract_signed_at, contract_version, nda_signed_at, created_at, bank_name, account_number_masked
       FROM printing_partners WHERE id = ?1`,
    )
    .bind(partner.id)
    .first<PartnerProfileRow>();

  if (!row) return c.json({ error: "Partner not found." }, 404);

  return c.json({
    partner: {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      companyName: row.company_name,
      isActive: !!row.is_active,
      contractSignedAt: row.contract_signed_at,
      contractVersion: row.contract_version,
      ndaSignedAt: row.nda_signed_at,
      createdAt: row.created_at,
      bankName: row.bank_name,
      accountNumberMasked: row.account_number_masked,
    },
  });
});

/* ------------------------------------------------------------------ */
/* PUT /partner/profile — update partner's own profile                 */
/* ------------------------------------------------------------------ */

partnerApiRouter.put("/partner/profile", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner") as { id: string };

  const body = await c.req.json<{
    phone?: string;
    companyName?: string;
    bankName?: string;
    accountNumber?: string;
  }>();

  const sets: string[] = [];
  const values: (string | number | null)[] = [];
  let idx = 1;

  if (body.phone !== undefined) {
    if (body.phone.length > 20) return c.json({ error: "Phone too long (max 20 chars)." }, 400);
    sets.push(`phone = ?${idx}`);
    values.push(body.phone);
    idx++;
  }
  if (body.companyName !== undefined) {
    if (body.companyName.length > 200) return c.json({ error: "Company name too long (max 200 chars)." }, 400);
    sets.push(`company_name = ?${idx}`);
    values.push(body.companyName);
    idx++;
  }
  if (body.bankName !== undefined) {
    if (body.bankName.length > 100) return c.json({ error: "Bank name too long (max 100 chars)." }, 400);
    sets.push(`bank_name = ?${idx}`);
    values.push(body.bankName);
    idx++;
  }
  if (body.accountNumber !== undefined) {
    if (body.accountNumber.length > 30) return c.json({ error: "Account number too long." }, 400);
    sets.push(`account_number = ?${idx}`);
    values.push(body.accountNumber);
    idx++;
    // Store masked version
    const masked = body.accountNumber.length > 4
      ? "****" + body.accountNumber.slice(-4)
      : body.accountNumber;
    sets.push(`account_number_masked = ?${idx}`);
    values.push(masked);
    idx++;
  }

  if (sets.length === 0) {
    return c.json({ error: "No fields to update." }, 400);
  }

  sets.push(`updated_at = ?${idx}`);
  values.push(new Date().toISOString());
  idx++;

  values.push(partner.id);

  await db
    .prepare(`UPDATE printing_partners SET ${sets.join(", ")} WHERE id = ?${idx}`)
    .bind(...values)
    .run();

  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* GET /partner/orders — list orders assigned to this partner          */
/* Includes shipping info for partner fulfillment                      */
/* ------------------------------------------------------------------ */

partnerApiRouter.get("/partner/orders", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner") as { id: string };

  const rows = await db
    .prepare(
      `SELECT
         po.id,
         po.order_id,
         o.order_ref,
         p.name AS product_name,
         o.tshirt_color,
         o.tshirt_size,
         o.quantity,
         po.partner_price,
         COALESCE(po.shipping_amount, 0) AS shipping_amount,
         po.status,
         po.assigned_at,
         po.accepted_at,
         po.completed_at,
         po.notes,
         p.design_image_url,
         p.design_image_url_back,
         p.mockup_image_url_front,
         p.mockup_image_url_back,
         o.buyer_name,
         o.buyer_phone,
         o.shipping_address,
         o.fulfillment_status,
         o.tracking_number,
         o.courier
       FROM partner_orders po
       JOIN orders o ON o.id = po.order_id
       JOIN products p ON p.id = o.product_id
       WHERE po.partner_id = ?1
       ORDER BY po.assigned_at DESC`,
    )
    .bind(partner.id)
    .all();

  const orders = (rows.results as unknown as PartnerOrderRow[] || []).map((r) => ({
    id: r.id,
    orderId: r.order_id,
    orderRef: r.order_ref,
    productName: r.product_name,
    tshirtColor: r.tshirt_color,
    tshirtSize: r.tshirt_size,
    quantity: r.quantity,
    // partner_orders.partner_price + .shipping_amount are integer cents.
    partnerPrice: centsToZar(Number(r.partner_price) || 0),
    shippingReimbursement: centsToZar(Number(r.shipping_amount) || 0),
    totalEarning: centsToZar((Number(r.partner_price) || 0) + (Number(r.shipping_amount) || 0)),
    partnerPriceCents: Number(r.partner_price) || 0,
    shippingReimbursementCents: Number(r.shipping_amount) || 0,
    totalEarningCents: (Number(r.partner_price) || 0) + (Number(r.shipping_amount) || 0),
    status: r.status,
    assignedAt: r.assigned_at,
    acceptedAt: r.accepted_at,
    completedAt: r.completed_at,
    notes: r.notes,
    buyerName: r.buyer_name,
    buyerPhone: r.buyer_phone,
    shippingAddress: r.shipping_address,
    fulfillmentStatus: r.fulfillment_status,
    trackingNumber: r.tracking_number,
    courier: r.courier,
    printFileUrls: {
      front: r.design_image_url || null,
      back: r.design_image_url_back || null,
    },
    mockupUrls: {
      front: r.mockup_image_url_front || null,
      back: r.mockup_image_url_back || null,
    },
  }));

  return c.json({ orders });
});

/* ------------------------------------------------------------------ */
/* GET /partner/orders/:id — single order detail                       */
/* ------------------------------------------------------------------ */

partnerApiRouter.get("/partner/orders/:id", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner") as { id: string };
  const partnerOrderId = c.req.param("id");

  const row = await db
    .prepare(
      `SELECT
         po.id,
         po.order_id,
         o.order_ref,
         p.name AS product_name,
         o.tshirt_color,
         o.tshirt_size,
         o.quantity,
         po.partner_price,
         COALESCE(po.shipping_amount, 0) AS shipping_amount,
         po.status,
         po.assigned_at,
         po.accepted_at,
         po.completed_at,
         po.notes,
         p.design_image_url,
         p.design_image_url_back,
         p.mockup_image_url_front,
         p.mockup_image_url_back,
         o.buyer_name,
         o.buyer_phone,
         o.shipping_address,
         o.fulfillment_status,
         o.tracking_number,
         o.courier,
         p.design_json
       FROM partner_orders po
       JOIN orders o ON o.id = po.order_id
       JOIN products p ON p.id = o.product_id
       WHERE po.id = ?1 AND po.partner_id = ?2`,
    )
    .bind(partnerOrderId, partner.id)
    .first<PartnerOrderRow>();

  if (!row) return c.json({ error: "Order not found." }, 404);

  // Build response and enrich with template snapshot
  const orderData: Record<string, unknown> = {
    id: row.id,
    orderId: row.order_id,
    orderRef: row.order_ref,
    productName: row.product_name,
    tshirtColor: row.tshirt_color,
    tshirtSize: row.tshirt_size,
    quantity: row.quantity,
    partnerPrice: centsToZar(Number(row.partner_price) || 0),
    shippingReimbursement: centsToZar(Number(row.shipping_amount) || 0),
    totalEarning: centsToZar((Number(row.partner_price) || 0) + (Number(row.shipping_amount) || 0)),
    partnerPriceCents: Number(row.partner_price) || 0,
    shippingReimbursementCents: Number(row.shipping_amount) || 0,
    totalEarningCents: (Number(row.partner_price) || 0) + (Number(row.shipping_amount) || 0),
    status: row.status,
    assignedAt: row.assigned_at,
    acceptedAt: row.accepted_at,
    completedAt: row.completed_at,
    notes: row.notes,
    buyerName: row.buyer_name,
    buyerPhone: row.buyer_phone,
    shippingAddress: row.shipping_address,
    fulfillmentStatus: row.fulfillment_status,
    trackingNumber: row.tracking_number,
    courier: row.courier,
    designJson: row.design_json,
    printFileUrls: {
      front: row.design_image_url || null,
      back: row.design_image_url_back || null,
    },
    mockupUrls: {
      front: row.mockup_image_url_front || null,
      back: row.mockup_image_url_back || null,
    },
  };

  // Enrich with template snapshot data if available
  try {
    const snapshot = await db
      .prepare("SELECT template_version_id, variant_color, variant_size, export_status, print_file_front_r2_key, print_file_back_r2_key FROM order_template_snapshots WHERE order_id = ?1")
      .bind(String(row.id))
      .first<Record<string, unknown>>();
    if (snapshot) {
      orderData.templateSnapshot = {
        templateVersionId: snapshot.template_version_id,
        variantColor: snapshot.variant_color,
        variantSize: snapshot.variant_size,
        exportStatus: snapshot.export_status,
        printFileFrontUrl: snapshot.print_file_front_r2_key || null,
        printFileBackUrl: snapshot.print_file_back_r2_key || null,
      };
    }
  } catch { /* non-critical */ }

  return c.json({ order: orderData });
});

/* ------------------------------------------------------------------ */
/* GET /partner/orders/:id/print-files — Download print-ready files    */
/* ------------------------------------------------------------------ */
partnerApiRouter.get("/partner/orders/:id/print-files", async (c) => {
  const partner = c.get("partner");
  if (!partner) return c.json({ error: "Partner authentication required." }, 401);
  const partnerId = partner.id;

  const orderId = c.req.param("id");
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "DB not configured" }, 503);

  // Verify this order belongs to this partner
  const partnerOrder = await db
    .prepare("SELECT order_id FROM partner_orders WHERE order_id = ?1 AND partner_id = ?2")
    .bind(orderId, partnerId)
    .first();
  if (!partnerOrder) return c.json({ error: "Order not found for this partner." }, 404);

  // Get print file manifest
  const { getPrintJobManifest } = await import("./print-export");
  const apiBase = String((c.env as Record<string, unknown>).API_BASE_URL || "");
  const manifest = await getPrintJobManifest(orderId, db, apiBase);

  if (!manifest) {
    return c.json({ error: "No print files available." }, 404);
  }

  return c.json({
    orderId,
    status: manifest.status,
    files: manifest.files,
  });
});

/* ------------------------------------------------------------------ */
/* PUT /partner/orders/:id/status — update order status                */
/* ------------------------------------------------------------------ */

partnerApiRouter.put("/partner/orders/:id/status", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner") as { id: string };
  const partnerOrderId = c.req.param("id");

  const body = await c.req.json<{ status?: string }>();
  const allowedStatuses = ["accepted", "printing", "completed"];

  if (!body.status || !allowedStatuses.includes(body.status)) {
    return c.json({ error: `Status must be one of: ${allowedStatuses.join(", ")}` }, 400);
  }

  // Verify this order belongs to the partner
  const existing = await db
    .prepare("SELECT id, status FROM partner_orders WHERE id = ?1 AND partner_id = ?2")
    .bind(partnerOrderId, partner.id)
    .first<{ id: string; status: string }>();

  if (!existing) {
    return c.json({ error: "Order not found." }, 404);
  }

  const now = new Date().toISOString();
  const updates: string[] = ["status = ?1"];
  const values: (string | null)[] = [body.status];
  let idx = 2;

  if (body.status === "accepted") {
    updates.push(`accepted_at = ?${idx}`);
    values.push(now);
    idx++;
  }

  if (body.status === "completed") {
    updates.push(`completed_at = ?${idx}`);
    values.push(now);
    idx++;
  }

  values.push(partnerOrderId);
  values.push(partner.id);

  await db
    .prepare(
      `UPDATE partner_orders SET ${updates.join(", ")} WHERE id = ?${idx} AND partner_id = ?${idx + 1}`,
    )
    .bind(...values)
    .run();

  return c.json({ ok: true, status: body.status });
});

/* ------------------------------------------------------------------ */
/* PUT /partner/orders/bulk-accept — accept multiple orders at once     */
/* ------------------------------------------------------------------ */

partnerApiRouter.put("/partner/orders/bulk-accept", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner") as { id: string };
  const body = await c.req.json<{ orderIds?: string[] }>();

  if (!body.orderIds || !Array.isArray(body.orderIds) || body.orderIds.length === 0) {
    return c.json({ error: "orderIds array is required." }, 400);
  }
  if (body.orderIds.length > 50) {
    return c.json({ error: "Maximum 50 orders per batch." }, 400);
  }

  const now = new Date().toISOString();

  const updateOps = body.orderIds.map((orderId) =>
    db.prepare(
      `UPDATE partner_orders SET status = 'accepted', accepted_at = ?1
       WHERE id = ?2 AND partner_id = ?3 AND status = 'assigned'`,
    ).bind(now, orderId, partner.id)
  );
  const results = await db.batch(updateOps);
  const accepted = results.reduce((sum, r) => sum + (r.meta?.changes || 0), 0);

  return c.json({ ok: true, accepted });
});

/* ------------------------------------------------------------------ */
/* PUT /partner/orders/:id/shipping — partner ships order              */
/* ------------------------------------------------------------------ */

partnerApiRouter.put("/partner/orders/:id/shipping", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner") as { id: string };
  const partnerOrderId = c.req.param("id");

  const body = await c.req.json<{ trackingNumber?: string; courier?: string }>();

  if (!body.trackingNumber || !body.courier) {
    return c.json({ error: "trackingNumber and courier are required." }, 400);
  }
  if (body.trackingNumber.length > 100) return c.json({ error: "Tracking number too long." }, 400);
  if (body.courier.length > 50) return c.json({ error: "Courier name too long." }, 400);

  // Verify this order belongs to the partner and get the order_id
  const existing = await db
    .prepare(
      `SELECT po.id, po.order_id, po.status FROM partner_orders po
       WHERE po.id = ?1 AND po.partner_id = ?2`,
    )
    .bind(partnerOrderId, partner.id)
    .first<{ id: string; order_id: string; status: string }>();

  if (!existing) {
    return c.json({ error: "Order not found." }, 404);
  }

  const now = new Date().toISOString();

  // Update the main orders table with shipping info
  await db
    .prepare(
      `UPDATE orders SET tracking_number = ?1, courier = ?2, fulfillment_status = 'shipped', updated_at = ?3
       WHERE id = ?4`,
    )
    .bind(body.trackingNumber, body.courier, now, existing.order_id)
    .run();

  // Update partner_orders status to completed if not already
  if (existing.status !== "completed") {
    await db
      .prepare(
        `UPDATE partner_orders SET status = 'completed', completed_at = ?1
         WHERE id = ?2 AND partner_id = ?3`,
      )
      .bind(now, partnerOrderId, partner.id)
      .run();
  }

  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* GET /partner/balance — calculate partner balance                    */
/* ------------------------------------------------------------------ */

partnerApiRouter.get("/partner/balance", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner") as { id: string };

  const [earned, paid, pendingWithdrawals] = await Promise.all([
    db.prepare(
      "SELECT COALESCE(SUM(partner_price + shipping_amount), 0) AS total FROM partner_orders WHERE partner_id = ?1 AND status = 'completed'",
    ).bind(partner.id).first<{ total: number }>(),
    db.prepare(
      "SELECT COALESCE(SUM(amount), 0) AS total FROM partner_payments WHERE partner_id = ?1 AND status = 'paid'",
    ).bind(partner.id).first<{ total: number }>(),
    db.prepare(
      "SELECT COALESCE(SUM(amount), 0) AS total FROM partner_withdrawal_requests WHERE partner_id = ?1 AND status IN ('requested', 'approved')",
    ).bind(partner.id).first<{ total: number }>(),
  ]);

  // All partner_* money columns are integer cents.
  const totalEarnedCents = Number(earned?.total || 0);
  const totalPaidCents = Number(paid?.total || 0);
  const totalPendingCents = Number(pendingWithdrawals?.total || 0);
  const balanceOwedCents = totalEarnedCents - totalPaidCents;
  const availableCents = totalEarnedCents - totalPaidCents - totalPendingCents;

  return c.json({
    totalEarned: centsToZar(totalEarnedCents),
    totalPaid: centsToZar(totalPaidCents),
    pendingWithdrawals: centsToZar(totalPendingCents),
    balanceOwed: centsToZar(balanceOwedCents),
    availableForWithdrawal: centsToZar(availableCents),
    totalEarnedCents,
    totalPaidCents,
    pendingWithdrawalsCents: totalPendingCents,
    balanceOwedCents,
    availableForWithdrawalCents: availableCents,
  });
});

/* ------------------------------------------------------------------ */
/* GET /partner/payments — list payments received                      */
/* ------------------------------------------------------------------ */

partnerApiRouter.get("/partner/payments", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner") as { id: string };

  const payments = await db
    .prepare(
      "SELECT * FROM partner_payments WHERE partner_id = ?1 ORDER BY created_at DESC LIMIT 100",
    )
    .bind(partner.id)
    .all();

  return c.json({
    payments: (payments.results as unknown as PartnerPaymentRow[] || []).map((p) => ({
      id: p.id,
      amount: centsToZar(Number(p.amount) || 0),
      amountCents: Number(p.amount) || 0,
      status: p.status,
      reference: p.reference,
      createdAt: p.created_at,
      paidAt: p.paid_at,
    })),
  });
});

/* ------------------------------------------------------------------ */
/* POST /partner/withdrawals — request a withdrawal                    */
/* ------------------------------------------------------------------ */

partnerApiRouter.post("/partner/withdrawals", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner") as { id: string };

  const body = await c.req.json<{ amount?: number; bankName?: string; accountNumber?: string }>();

  if (!body.amount || typeof body.amount !== "number" || body.amount <= 0) {
    return c.json({ error: "A positive amount is required." }, 400);
  }
  if (body.amount < 100) {
    return c.json({ error: "Minimum withdrawal amount is R100." }, 400);
  }
  if (body.amount > 500000) {
    return c.json({ error: "Maximum withdrawal amount is R500,000." }, 400);
  }

  // body.amount is rand; all storage is integer cents.
  const requestedCents = zarToCents(body.amount);

  // Calculate available balance (integer cents math)
  const [earned, paid, pendingWd] = await Promise.all([
    db.prepare(
      "SELECT COALESCE(SUM(partner_price), 0) AS total FROM partner_orders WHERE partner_id = ?1 AND status = 'completed'",
    ).bind(partner.id).first<{ total: number }>(),
    db.prepare(
      "SELECT COALESCE(SUM(amount), 0) AS total FROM partner_payments WHERE partner_id = ?1 AND status = 'paid'",
    ).bind(partner.id).first<{ total: number }>(),
    db.prepare(
      "SELECT COALESCE(SUM(amount), 0) AS total FROM partner_withdrawal_requests WHERE partner_id = ?1 AND status IN ('requested', 'approved')",
    ).bind(partner.id).first<{ total: number }>(),
  ]);

  const availableCents = Number(earned?.total || 0) - Number(paid?.total || 0) - Number(pendingWd?.total || 0);

  if (requestedCents > availableCents) {
    return c.json({ error: `Insufficient balance. Available: R${centsToZar(availableCents).toFixed(2)}` }, 400);
  }

  // Dedup: reject if same partner+amount within 60s (compare in cents).
  const recent = await db
    .prepare(
      `SELECT id FROM partner_withdrawal_requests
       WHERE partner_id = ?1 AND amount = ?2 AND status = 'requested'
       AND created_at > datetime('now', '-60 seconds')`,
    )
    .bind(partner.id, requestedCents)
    .first<{ id: string }>();

  if (recent) {
    return c.json({ error: "Duplicate request. Please wait before retrying." }, 429);
  }

  // Get banking details from partner profile or request body
  let bankName = body.bankName || null;
  let accountMasked: string | null = null;

  if (body.accountNumber) {
    accountMasked = body.accountNumber.length > 4
      ? "****" + body.accountNumber.slice(-4)
      : body.accountNumber;
    // Update profile banking details too
    await db
      .prepare(
        `UPDATE printing_partners SET bank_name = ?1, account_number = ?2, account_number_masked = ?3, updated_at = ?4 WHERE id = ?5`,
      )
      .bind(bankName, body.accountNumber, accountMasked, new Date().toISOString(), partner.id)
      .run();
  } else {
    // Use stored banking details
    const profile = await db
      .prepare("SELECT bank_name, account_number_masked FROM printing_partners WHERE id = ?1")
      .bind(partner.id)
      .first<{ bank_name: string | null; account_number_masked: string | null }>();
    bankName = profile?.bank_name || bankName;
    accountMasked = profile?.account_number_masked || null;
  }

  const id = crypto.randomUUID();

  await db
    .prepare(
      `INSERT INTO partner_withdrawal_requests (id, partner_id, amount, bank_name, account_number_masked, status)
       VALUES (?1, ?2, ?3, ?4, ?5, 'requested')`,
    )
    .bind(id, partner.id, requestedCents, bankName, accountMasked)
    .run();

  return c.json({ ok: true, id, status: "requested" }, 201);
});

/* ------------------------------------------------------------------ */
/* GET /partner/withdrawals — list own withdrawal requests             */
/* ------------------------------------------------------------------ */

partnerApiRouter.get("/partner/withdrawals", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner") as { id: string };

  const rows = await db
    .prepare(
      "SELECT * FROM partner_withdrawal_requests WHERE partner_id = ?1 ORDER BY created_at DESC LIMIT 100",
    )
    .bind(partner.id)
    .all();

  return c.json({
    withdrawals: (rows.results as unknown as PartnerWithdrawalRow[] || []).map((w) => ({
      id: w.id,
      amount: centsToZar(Number(w.amount) || 0),
      amountCents: Number(w.amount) || 0,
      bankName: w.bank_name,
      accountNumberMasked: w.account_number_masked,
      status: w.status,
      adminNotes: w.admin_notes,
      requestedAt: w.requested_at,
      reviewedAt: w.reviewed_at,
      paidAt: w.paid_at,
      createdAt: w.created_at,
    })),
  });
});

/* ------------------------------------------------------------------ */
/* GET /partner/analytics — partner performance analytics              */
/* ------------------------------------------------------------------ */

partnerApiRouter.get("/partner/analytics", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner") as { id: string };

  const [monthlyRes, summaryRes] = await Promise.all([
    // Monthly earnings (last 12 months)
    db.prepare(
      `SELECT strftime('%Y-%m', po.completed_at) AS month,
        COALESCE(SUM(po.partner_price + po.shipping_amount), 0) AS total_earned,
        COUNT(*) AS order_count
       FROM partner_orders po
       WHERE po.partner_id = ?1 AND po.status = 'completed' AND po.completed_at IS NOT NULL
       AND po.completed_at >= date('now', '-12 months')
       GROUP BY month
       ORDER BY month`,
    ).bind(partner.id).all(),

    // Summary stats
    db.prepare(
      `SELECT
        (SELECT COUNT(*) FROM partner_orders WHERE partner_id = ?1) AS total_orders,
        (SELECT COUNT(*) FROM partner_orders WHERE partner_id = ?1 AND status = 'completed') AS completed_orders,
        (SELECT COUNT(*) FROM partner_orders WHERE partner_id = ?1 AND status = 'assigned') AS pending_orders,
        (SELECT COUNT(*) FROM partner_orders WHERE partner_id = ?1 AND status IN ('accepted', 'printing')) AS active_orders,
        (SELECT COALESCE(SUM(partner_price + shipping_amount), 0) FROM partner_orders WHERE partner_id = ?1 AND status = 'completed') AS total_earned,
        (SELECT COALESCE(AVG(
          CAST((julianday(completed_at) - julianday(assigned_at)) * 24 AS REAL)
        ), 0) FROM partner_orders WHERE partner_id = ?1 AND status = 'completed' AND completed_at IS NOT NULL AND assigned_at IS NOT NULL) AS avg_fulfillment_hours`,
    ).bind(partner.id).first(),
  ]);

  const s = (summaryRes || {}) as Record<string, number>;
  const totalOrders = Number(s.total_orders) || 0;
  const completedOrders = Number(s.completed_orders) || 0;

  return c.json({
    summary: {
      totalOrders,
      completedOrders,
      pendingOrders: Number(s.pending_orders) || 0,
      activeOrders: Number(s.active_orders) || 0,
      totalEarned: centsToZar(Number(s.total_earned) || 0),
      totalEarnedCents: Number(s.total_earned) || 0,
      avgFulfillmentHours: Number(s.avg_fulfillment_hours) || 0,
      completionRate: totalOrders > 0 ? (completedOrders / totalOrders) * 100 : 0,
    },
    monthlyEarnings: (monthlyRes.results as unknown as MonthlyEarningRow[] || []).map((r) => ({
      month: r.month,
      totalEarned: centsToZar(Number(r.total_earned) || 0),
      totalEarnedCents: Number(r.total_earned) || 0,
      orderCount: Number(r.order_count) || 0,
    })),
  });
});

export { partnerApiRouter };
