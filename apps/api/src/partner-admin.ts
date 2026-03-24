import { Hono, Context } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { hashPassword } from "./security";
import { sendEmail, partnerOrderAssignedEmail } from "./email";

interface PartnerListRow {
  id: string; name: string; email: string; phone: string | null;
  company_name: string | null; is_active: number; contract_signed_at: string | null;
  contract_version: string | null; nda_signed_at: string | null; created_at: string;
  total_earned: number; total_paid: number;
}

interface PartnerPriceRow {
  id: string; product_type: string; price_zar: number; created_at: string;
}

interface PartnerPaymentJoinRow {
  id: string; partner_id: string; partner_name: string;
  amount: number; status: string; reference: string | null;
  created_at: string; paid_at: string | null;
}

interface DailyTimeSeriesRow {
  day: string; order_count: number; daily_spend: number;
}

interface PartnerBreakdownRow {
  id: string; name: string; company_name: string | null;
  total_orders: number; completed_orders: number; total_earned: number; avg_hours: number;
}

interface RecentOrderRow {
  id: string; order_id: string; order_ref: string; status: string;
  partner_price: number; partner_name: string; assigned_at: string;
  accepted_at: string | null; completed_at: string | null; notes: string | null;
}

interface SummaryRow {
  total_partners: number; active_partners: number; inactive_partners: number;
  total_orders: number; orders_assigned: number; orders_accepted: number;
  orders_printing: number; orders_completed: number;
  total_spend: number; total_paid: number; avg_fulfillment_hours: number;
}

const partnerAdminRouter = new Hono();

/* ------------------------------------------------------------------ */
/* Helper: require admin role                                          */
/* ------------------------------------------------------------------ */

function adminGuard(c: Context) {
  return requireRole(c, ["admin"]);
}

/* ------------------------------------------------------------------ */
/* GET /admin/partners — list all partners with balance info           */
/* ------------------------------------------------------------------ */

partnerAdminRouter.get("/admin/partners", async (c) => {
  const denied = adminGuard(c);
  if (denied) return denied;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partners = await db
    .prepare(
      `SELECT pp.*,
        COALESCE((SELECT SUM(po.partner_price) FROM partner_orders po WHERE po.partner_id = pp.id AND po.status = 'completed'), 0) AS total_earned,
        COALESCE((SELECT SUM(pay.amount) FROM partner_payments pay WHERE pay.partner_id = pp.id AND pay.status = 'paid'), 0) AS total_paid
       FROM printing_partners pp
       ORDER BY pp.created_at DESC`,
    )
    .all();

  const mapped = (partners.results as unknown as PartnerListRow[] || []).map((p) => ({
    id: p.id,
    name: p.name,
    email: p.email,
    phone: p.phone,
    companyName: p.company_name,
    isActive: !!p.is_active,
    contractSignedAt: p.contract_signed_at,
    contractVersion: p.contract_version,
    ndaSignedAt: p.nda_signed_at,
    createdAt: p.created_at,
    totalEarned: p.total_earned,
    totalPaid: p.total_paid,
    balanceOwed: (p.total_earned || 0) - (p.total_paid || 0),
  }));

  return c.json({ partners: mapped });
});

/* ------------------------------------------------------------------ */
/* POST /admin/partners — create new partner                           */
/* ------------------------------------------------------------------ */

partnerAdminRouter.post("/admin/partners", async (c) => {
  const denied = adminGuard(c);
  if (denied) return denied;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const body = await c.req.json<{
    name?: string;
    email?: string;
    password?: string;
    company_name?: string;
    phone?: string;
  }>();

  if (!body.name || !body.email || !body.password) {
    return c.json({ error: "name, email, and password are required." }, 400);
  }

  const id = crypto.randomUUID();
  const passwordHash = await hashPassword(body.password);
  const now = new Date().toISOString();

  try {
    await db
      .prepare(
        `INSERT INTO printing_partners (id, name, email, password_hash, phone, company_name, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`,
      )
      .bind(
        id,
        body.name,
        body.email.toLowerCase().trim(),
        passwordHash,
        body.phone || null,
        body.company_name || null,
        now,
        now,
      )
      .run();
  } catch (err: unknown) {
    if (err instanceof Error && err.message?.includes("UNIQUE constraint")) {
      return c.json({ error: "A partner with this email already exists." }, 409);
    }
    console.error("Failed to create partner:", err);
    const message = err instanceof Error ? err.message : "Unknown database error";
    return c.json({ error: `Failed to create partner: ${message}` }, 500);
  }

  return c.json({ ok: true, partner: { id, name: body.name, email: body.email } }, 201);
});

/* ------------------------------------------------------------------ */
/* PUT /admin/partners/:id — update partner                            */
/* ------------------------------------------------------------------ */

partnerAdminRouter.put("/admin/partners/:id", async (c) => {
  const denied = adminGuard(c);
  if (denied) return denied;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partnerId = c.req.param("id");
  const body = await c.req.json<{
    name?: string;
    phone?: string;
    company_name?: string;
    is_active?: boolean;
  }>();

  const sets: string[] = [];
  const values: (string | number | null)[] = [];
  let idx = 1;

  if (body.name !== undefined) {
    if (body.name.length > 120) return c.json({ error: "Name too long (max 120 chars)." }, 400);
    sets.push(`name = ?${idx}`);
    values.push(body.name);
    idx++;
  }
  if (body.phone !== undefined) {
    if (body.phone.length > 20) return c.json({ error: "Phone too long (max 20 chars)." }, 400);
    sets.push(`phone = ?${idx}`);
    values.push(body.phone);
    idx++;
  }
  if (body.company_name !== undefined) {
    if (body.company_name.length > 200) return c.json({ error: "Company name too long (max 200 chars)." }, 400);
    sets.push(`company_name = ?${idx}`);
    values.push(body.company_name);
    idx++;
  }
  if (body.is_active !== undefined) {
    sets.push(`is_active = ?${idx}`);
    values.push(body.is_active ? 1 : 0);
    idx++;
  }

  if (sets.length === 0) {
    return c.json({ error: "No fields to update." }, 400);
  }

  sets.push(`updated_at = ?${idx}`);
  values.push(new Date().toISOString());
  idx++;

  values.push(partnerId);

  await db
    .prepare(`UPDATE printing_partners SET ${sets.join(", ")} WHERE id = ?${idx}`)
    .bind(...values)
    .run();

  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* POST /admin/partners/:id/prices — set partner product prices        */
/* ------------------------------------------------------------------ */

partnerAdminRouter.post("/admin/partners/:id/prices", async (c) => {
  const denied = adminGuard(c);
  if (denied) return denied;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partnerId = c.req.param("id");
  const body = await c.req.json<{ product_type?: string; price_zar?: number }>();

  if (!body.product_type || body.price_zar === undefined || body.price_zar === null) {
    return c.json({ error: "product_type and price_zar are required." }, 400);
  }
  if (typeof body.price_zar !== "number" || body.price_zar <= 0 || body.price_zar > 10000) {
    return c.json({ error: "Price must be a positive number (max R10,000)." }, 400);
  }

  const id = crypto.randomUUID();

  // Upsert: delete existing price for this product type, then insert
  await db
    .prepare("DELETE FROM partner_product_prices WHERE partner_id = ?1 AND product_type = ?2")
    .bind(partnerId, body.product_type)
    .run();

  await db
    .prepare(
      `INSERT INTO partner_product_prices (id, partner_id, product_type, price_zar)
       VALUES (?1, ?2, ?3, ?4)`,
    )
    .bind(id, partnerId, body.product_type, body.price_zar)
    .run();

  return c.json({ ok: true, priceId: id });
});

/* ------------------------------------------------------------------ */
/* GET /admin/partners/:id/prices — get partner's prices               */
/* ------------------------------------------------------------------ */

partnerAdminRouter.get("/admin/partners/:id/prices", async (c) => {
  const denied = adminGuard(c);
  if (denied) return denied;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partnerId = c.req.param("id");

  const prices = await db
    .prepare("SELECT * FROM partner_product_prices WHERE partner_id = ?1 ORDER BY product_type")
    .bind(partnerId)
    .all();

  return c.json({
    prices: (prices.results as unknown as PartnerPriceRow[] || []).map((p) => ({
      id: p.id,
      productType: p.product_type,
      priceZar: p.price_zar,
      createdAt: p.created_at,
    })),
  });
});

/* ------------------------------------------------------------------ */
/* POST /admin/orders/:orderId/assign-partner — assign order           */
/* ------------------------------------------------------------------ */

partnerAdminRouter.post("/admin/orders/:orderId/assign-partner", async (c) => {
  const denied = adminGuard(c);
  if (denied) return denied;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const orderId = c.req.param("orderId");
  const body = await c.req.json<{ partner_id?: string }>();

  if (!body.partner_id) {
    return c.json({ error: "partner_id is required." }, 400);
  }

  // Look up partner's price for tshirt (default product type)
  const price = await db
    .prepare(
      "SELECT price_zar FROM partner_product_prices WHERE partner_id = ?1 AND product_type = 'tshirt' LIMIT 1",
    )
    .bind(body.partner_id)
    .first<{ price_zar: number }>();

  const partnerPrice = price?.price_zar || 0;

  // Get order's actual shipping cost so partner gets reimbursed
  const orderShipping = await db
    .prepare("SELECT actual_shipping_cost FROM orders WHERE id = ?1")
    .bind(orderId)
    .first<{ actual_shipping_cost: number }>();
  const shippingForPartner = orderShipping?.actual_shipping_cost || 0;

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO partner_orders (id, order_id, partner_id, status, partner_price, shipping_amount, assigned_at)
       VALUES (?1, ?2, ?3, 'assigned', ?4, ?5, ?6)`,
    )
    .bind(id, orderId, body.partner_id, partnerPrice, shippingForPartner, now)
    .run();

  // Send email notification to partner
  try {
    const partnerInfo = await db
      .prepare("SELECT name, email FROM printing_partners WHERE id = ?1")
      .bind(body.partner_id)
      .first<{ name: string; email: string }>();
    const orderInfo = await db
      .prepare(
        `SELECT o.order_ref, o.tshirt_color, o.tshirt_size, o.quantity, p.name AS product_name
         FROM orders o JOIN products p ON p.id = o.product_id WHERE o.id = ?1`,
      )
      .bind(orderId)
      .first<{ order_ref: string; tshirt_color: string; tshirt_size: string; quantity: number; product_name: string }>();

    if (partnerInfo && orderInfo) {
      const emailPayload = partnerOrderAssignedEmail(
        partnerInfo.name,
        orderInfo.order_ref,
        orderInfo.product_name,
        orderInfo.quantity,
        orderInfo.tshirt_color || "N/A",
        orderInfo.tshirt_size || "N/A",
      );
      emailPayload.to = partnerInfo.email;
      const resendKey = (c.env as Record<string, string>).RESEND_API_KEY;
      await sendEmail(emailPayload, resendKey);
    }
  } catch {
    // Email failures should not block the assignment
  }

  return c.json({ ok: true, partnerOrderId: id, partnerPrice });
});

/* ------------------------------------------------------------------ */
/* GET /admin/partner-orders — list all partner order assignments       */
/* ------------------------------------------------------------------ */

partnerAdminRouter.get("/admin/partner-orders", async (c) => {
  const denied = adminGuard(c);
  if (denied) return denied;
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const rows = await db
    .prepare(
      `SELECT po.id, po.order_id, po.partner_id, po.status, po.partner_price, po.shipping_amount,
              po.assigned_at, po.completed_at, pp.name AS partner_name
       FROM partner_orders po
       JOIN printing_partners pp ON pp.id = po.partner_id
       ORDER BY po.assigned_at DESC`
    )
    .all();

  return c.json({ orders: rows.results || [] });
});

/* ------------------------------------------------------------------ */
/* GET /admin/partner-payments — list all partner payments             */
/* ------------------------------------------------------------------ */

partnerAdminRouter.get("/admin/partner-payments", async (c) => {
  const denied = adminGuard(c);
  if (denied) return denied;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const payments = await db
    .prepare(
      `SELECT pp.*, p.name AS partner_name
       FROM partner_payments pp
       JOIN printing_partners p ON p.id = pp.partner_id
       ORDER BY pp.created_at DESC
       LIMIT 200`,
    )
    .all();

  return c.json({
    payments: (payments.results as unknown as PartnerPaymentJoinRow[] || []).map((p) => ({
      id: p.id,
      partnerId: p.partner_id,
      partnerName: p.partner_name,
      amount: p.amount,
      status: p.status,
      reference: p.reference,
      createdAt: p.created_at,
      paidAt: p.paid_at,
    })),
  });
});

/* ------------------------------------------------------------------ */
/* POST /admin/partner-payments — create payment to partner            */
/* ------------------------------------------------------------------ */

partnerAdminRouter.post("/admin/partner-payments", async (c) => {
  const denied = adminGuard(c);
  if (denied) return denied;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const body = await c.req.json<{
    partner_id?: string;
    amount?: number;
    reference?: string;
  }>();

  if (!body.partner_id || !body.amount) {
    return c.json({ error: "partner_id and amount are required." }, 400);
  }
  if (typeof body.amount !== "number" || body.amount <= 0 || body.amount > 500000) {
    return c.json({ error: "Amount must be a positive number (max R500,000)." }, 400);
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO partner_payments (id, partner_id, amount, status, reference, created_at, paid_at)
       VALUES (?1, ?2, ?3, 'paid', ?4, ?5, ?6)`,
    )
    .bind(id, body.partner_id, body.amount, body.reference || null, now, now)
    .run();

  return c.json({ ok: true, paymentId: id }, 201);
});

/* ------------------------------------------------------------------ */
/* GET /admin/partner-analytics — comprehensive analytics dashboard    */
/* ------------------------------------------------------------------ */

partnerAdminRouter.get("/admin/partner-analytics", async (c) => {
  const denied = adminGuard(c);
  if (denied) return denied;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const [summaryRes, dailyRes, partnerRes, recentOrdersRes, recentPaymentsRes] =
    await Promise.all([
      // 1. Summary stats
      db.prepare(`SELECT
        (SELECT COUNT(*) FROM printing_partners) AS total_partners,
        (SELECT COUNT(*) FROM printing_partners WHERE is_active = 1) AS active_partners,
        (SELECT COUNT(*) FROM printing_partners WHERE is_active = 0) AS inactive_partners,
        (SELECT COUNT(*) FROM partner_orders) AS total_orders,
        (SELECT COUNT(*) FROM partner_orders WHERE status = 'assigned') AS orders_assigned,
        (SELECT COUNT(*) FROM partner_orders WHERE status = 'accepted') AS orders_accepted,
        (SELECT COUNT(*) FROM partner_orders WHERE status = 'printing') AS orders_printing,
        (SELECT COUNT(*) FROM partner_orders WHERE status = 'completed') AS orders_completed,
        (SELECT COALESCE(SUM(partner_price), 0) FROM partner_orders WHERE status = 'completed') AS total_spend,
        (SELECT COALESCE(SUM(amount), 0) FROM partner_payments WHERE status = 'paid') AS total_paid,
        (SELECT COALESCE(AVG(
          CAST((julianday(completed_at) - julianday(assigned_at)) * 24 AS REAL)
        ), 0) FROM partner_orders WHERE status = 'completed' AND completed_at IS NOT NULL AND assigned_at IS NOT NULL) AS avg_fulfillment_hours
      `).first(),

      // 2. Daily time series (30 days)
      db.prepare(`SELECT DATE(assigned_at) AS day,
        COUNT(*) AS order_count,
        COALESCE(SUM(partner_price), 0) AS daily_spend
        FROM partner_orders
        WHERE assigned_at >= DATE('now', '-30 days')
        GROUP BY DATE(assigned_at)
        ORDER BY day`).all(),

      // 3. Per-partner breakdown
      db.prepare(`SELECT pp.id, pp.name, pp.company_name,
        COUNT(po.id) AS total_orders,
        SUM(CASE WHEN po.status = 'completed' THEN 1 ELSE 0 END) AS completed_orders,
        COALESCE(SUM(CASE WHEN po.status = 'completed' THEN po.partner_price ELSE 0 END), 0) AS total_earned,
        COALESCE(AVG(CASE WHEN po.status = 'completed' AND po.completed_at IS NOT NULL
          THEN CAST((julianday(po.completed_at) - julianday(po.assigned_at)) * 24 AS REAL)
          ELSE NULL END), 0) AS avg_hours
        FROM printing_partners pp
        LEFT JOIN partner_orders po ON po.partner_id = pp.id
        GROUP BY pp.id
        ORDER BY completed_orders DESC`).all(),

      // 4. Recent 20 partner orders
      db.prepare(`SELECT po.id, po.order_id, po.status, po.partner_price, po.assigned_at,
        po.accepted_at, po.completed_at, po.notes,
        pp.name AS partner_name, o.order_ref
        FROM partner_orders po
        JOIN printing_partners pp ON pp.id = po.partner_id
        LEFT JOIN orders o ON o.id = po.order_id
        ORDER BY po.assigned_at DESC
        LIMIT 20`).all(),

      // 5. Recent 10 payments
      db.prepare(`SELECT pay.*, p.name AS partner_name
        FROM partner_payments pay
        JOIN printing_partners p ON p.id = pay.partner_id
        ORDER BY pay.created_at DESC
        LIMIT 10`).all(),
    ]);

  const s = (summaryRes || {}) as Partial<SummaryRow>;
  const totalOrders = Number(s.total_orders) || 0;
  const ordersCompleted = Number(s.orders_completed) || 0;
  const totalSpend = Number(s.total_spend) || 0;
  const totalPaid = Number(s.total_paid) || 0;

  return c.json({
    summary: {
      totalPartners: Number(s.total_partners) || 0,
      activePartners: Number(s.active_partners) || 0,
      inactivePartners: Number(s.inactive_partners) || 0,
      totalOrders,
      ordersAssigned: Number(s.orders_assigned) || 0,
      ordersAccepted: Number(s.orders_accepted) || 0,
      ordersPrinting: Number(s.orders_printing) || 0,
      ordersCompleted,
      totalSpend,
      totalPaid,
      outstandingBalance: totalSpend - totalPaid,
      avgFulfillmentHours: Number(s.avg_fulfillment_hours) || 0,
      completionRate: totalOrders > 0 ? (ordersCompleted / totalOrders) * 100 : 0,
    },
    dailyTimeSeries: (dailyRes.results as unknown as DailyTimeSeriesRow[] || []).map((r) => ({
      day: r.day,
      orderCount: Number(r.order_count) || 0,
      dailySpend: Number(r.daily_spend) || 0,
    })),
    partnerBreakdown: (partnerRes.results as unknown as PartnerBreakdownRow[] || []).map((r) => {
      const total = Number(r.total_orders) || 0;
      const completed = Number(r.completed_orders) || 0;
      return {
        id: r.id,
        name: r.name,
        companyName: r.company_name,
        totalOrders: total,
        completedOrders: completed,
        totalEarned: Number(r.total_earned) || 0,
        avgFulfillmentHours: Number(r.avg_hours) || 0,
        completionRate: total > 0 ? (completed / total) * 100 : 0,
      };
    }),
    recentOrders: (recentOrdersRes.results as unknown as RecentOrderRow[] || []).map((r) => ({
      id: r.id,
      orderId: r.order_id,
      orderRef: r.order_ref,
      status: r.status,
      partnerPrice: Number(r.partner_price) || 0,
      partnerName: r.partner_name,
      assignedAt: r.assigned_at,
      acceptedAt: r.accepted_at,
      completedAt: r.completed_at,
      notes: r.notes,
    })),
    recentPayments: (recentPaymentsRes.results as unknown as PartnerPaymentJoinRow[] || []).map((r) => ({
      id: r.id,
      partnerId: r.partner_id,
      partnerName: r.partner_name,
      amount: Number(r.amount) || 0,
      status: r.status,
      reference: r.reference,
      createdAt: r.created_at,
      paidAt: r.paid_at,
    })),
  });
});

/* ------------------------------------------------------------------ */
/* GET /admin/partner-withdrawals — list all partner withdrawal reqs    */
/* ------------------------------------------------------------------ */

partnerAdminRouter.get("/admin/partner-withdrawals", async (c) => {
  const denied = adminGuard(c);
  if (denied) return denied;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const status = c.req.query("status");
  const cursor = c.req.query("cursor");
  const limit = Math.min(Number(c.req.query("limit")) || 50, 100);

  let sql = `SELECT pwr.*, pp.name AS partner_name, pp.email AS partner_email
             FROM partner_withdrawal_requests pwr
             JOIN printing_partners pp ON pp.id = pwr.partner_id`;
  const conditions: string[] = [];
  const params: (string | number)[] = [];
  let paramIdx = 1;

  if (status && status !== "all") {
    conditions.push(`pwr.status = ?${paramIdx}`);
    params.push(status);
    paramIdx++;
  }
  if (cursor) {
    conditions.push(`pwr.created_at < ?${paramIdx}`);
    params.push(cursor);
    paramIdx++;
  }

  if (conditions.length > 0) {
    sql += ` WHERE ${conditions.join(" AND ")}`;
  }
  sql += ` ORDER BY pwr.created_at DESC LIMIT ?${paramIdx}`;
  params.push(limit + 1);

  const rows = await db.prepare(sql).bind(...params).all();
  const results = rows.results as unknown as Array<{
    id: string; partner_id: string; partner_name: string; partner_email: string;
    amount: number; bank_name: string | null; account_number_masked: string | null;
    status: string; admin_notes: string | null;
    requested_at: string; reviewed_at: string | null; paid_at: string | null;
    created_at: string;
  }>;

  const hasMore = results.length > limit;
  const items = hasMore ? results.slice(0, limit) : results;
  const nextCursor = hasMore ? items[items.length - 1]?.created_at || null : null;

  return c.json({
    withdrawals: items.map((w) => ({
      id: w.id,
      partnerId: w.partner_id,
      partnerName: w.partner_name,
      partnerEmail: w.partner_email,
      amount: w.amount,
      bankName: w.bank_name,
      accountNumberMasked: w.account_number_masked,
      status: w.status,
      adminNotes: w.admin_notes,
      requestedAt: w.requested_at,
      reviewedAt: w.reviewed_at,
      paidAt: w.paid_at,
      createdAt: w.created_at,
    })),
    nextCursor,
  });
});

/* ------------------------------------------------------------------ */
/* POST /admin/partner-withdrawals/:id/process — approve/reject        */
/* ------------------------------------------------------------------ */

partnerAdminRouter.post("/admin/partner-withdrawals/:id/process", async (c) => {
  const denied = adminGuard(c);
  if (denied) return denied;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const withdrawalId = c.req.param("id");
  const body = await c.req.json<{ action?: string; notes?: string }>();

  if (!body.action || !["approve", "reject"].includes(body.action)) {
    return c.json({ error: "action must be 'approve' or 'reject'." }, 400);
  }

  const withdrawal = await db
    .prepare("SELECT * FROM partner_withdrawal_requests WHERE id = ?1")
    .bind(withdrawalId)
    .first<{ id: string; partner_id: string; amount: number; status: string }>();

  if (!withdrawal) return c.json({ error: "Withdrawal request not found." }, 404);
  if (withdrawal.status !== "requested") {
    return c.json({ error: `Cannot process — current status is '${withdrawal.status}'.` }, 400);
  }

  const now = new Date().toISOString();

  if (body.action === "approve") {
    // Create a partner_payments record
    const paymentId = crypto.randomUUID();
    await db
      .prepare(
        `INSERT INTO partner_payments (id, partner_id, amount, status, reference, created_at, paid_at)
         VALUES (?1, ?2, ?3, 'paid', ?4, ?5, ?6)`,
      )
      .bind(paymentId, withdrawal.partner_id, withdrawal.amount, `WD-${withdrawalId.slice(0, 8)}`, now, now)
      .run();

    // Update withdrawal request status
    await db
      .prepare(
        `UPDATE partner_withdrawal_requests SET status = 'paid', admin_notes = ?1, reviewed_at = ?2, paid_at = ?3, updated_at = ?4 WHERE id = ?5`,
      )
      .bind(body.notes || null, now, now, now, withdrawalId)
      .run();

    return c.json({ ok: true, status: "paid", paymentId });
  } else {
    // Reject
    await db
      .prepare(
        `UPDATE partner_withdrawal_requests SET status = 'rejected', admin_notes = ?1, reviewed_at = ?2, updated_at = ?3 WHERE id = ?4`,
      )
      .bind(body.notes || "Rejected by admin", now, now, withdrawalId)
      .run();

    return c.json({ ok: true, status: "rejected" });
  }
});

export { partnerAdminRouter };
