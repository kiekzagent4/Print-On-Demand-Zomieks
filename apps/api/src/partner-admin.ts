import { Hono, Context } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { hashPassword } from "./security";
import { sendEmail, partnerOrderAssignedEmail } from "./email";
import { zarToCents } from "./money";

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

  // Detect actual product type from order → product → product_template
  const orderProduct = await db
    .prepare(
      `SELECT o.product_id, o.actual_shipping_cost,
              p.template_id,
              COALESCE(pt.category, 'tshirt') AS product_type
       FROM orders o
       LEFT JOIN products p ON p.id = o.product_id
       LEFT JOIN product_templates pt ON pt.id = p.template_id
       WHERE o.id = ?1`,
    )
    .bind(orderId)
    .first<{ product_id: string; actual_shipping_cost: number; template_id: string | null; product_type: string }>();

  if (!orderProduct) {
    return c.json({ error: "Order not found." }, 404);
  }

  const productType = orderProduct.product_type || "tshirt";

  // Look up partner's price for the correct product type
  const price = await db
    .prepare(
      "SELECT price_zar FROM partner_product_prices WHERE partner_id = ?1 AND product_type = ?2 LIMIT 1",
    )
    .bind(body.partner_id, productType)
    .first<{ price_zar: number }>();

  const partnerPrice = price?.price_zar || 0;

  // Get order's actual shipping cost so partner gets reimbursed
  const shippingForPartner = Number(orderProduct.actual_shipping_cost) || 0;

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

  // body.amount is rand from admin UI; partner_payments.amount is cents.
  await db
    .prepare(
      `INSERT INTO partner_payments (id, partner_id, amount, status, reference, created_at, paid_at)
       VALUES (?1, ?2, ?3, 'paid', ?4, ?5, ?6)`,
    )
    .bind(id, body.partner_id, zarToCents(body.amount), body.reference || null, now, now)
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

/* ------------------------------------------------------------------ */
/* GET /admin/platform-markup — get platform markup config              */
/* ------------------------------------------------------------------ */

partnerAdminRouter.get("/admin/platform-markup", async (c) => {
  const denied = adminGuard(c);
  if (denied) return denied;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const row = await db
    .prepare("SELECT value FROM sys_settings WHERE key = 'platform_markup'")
    .first<{ value: string }>();

  let markup: Record<string, number> = {};
  if (row?.value) {
    try { markup = JSON.parse(row.value); } catch { /* ignore */ }
  }

  return c.json({ markup });
});

/* ------------------------------------------------------------------ */
/* PUT /admin/platform-markup — save platform markup config             */
/* ------------------------------------------------------------------ */

partnerAdminRouter.put("/admin/platform-markup", async (c) => {
  const denied = adminGuard(c);
  if (denied) return denied;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const body = await c.req.json<{ markup?: Record<string, number> }>();
  if (!body.markup || typeof body.markup !== "object") {
    return c.json({ error: "markup object is required." }, 400);
  }

  // Validate each value
  for (const [key, val] of Object.entries(body.markup)) {
    if (typeof val !== "number" || val < 0 || val > 10000) {
      return c.json({ error: `Invalid markup for ${key}: must be 0-10000.` }, 400);
    }
  }

  const json = JSON.stringify(body.markup);

  // Upsert into sys_settings
  await db
    .prepare(
      `INSERT INTO sys_settings (key, value, updated_at) VALUES ('platform_markup', ?1, ?2)
       ON CONFLICT(key) DO UPDATE SET value = ?1, updated_at = ?2`,
    )
    .bind(json, new Date().toISOString())
    .run();

  // Auto-sync base prices after saving markup
  try {
    await syncBasePricesInternal(db);
  } catch { /* non-blocking */ }

  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Helper: sync base prices from cheapest partner cost + markup        */
/* ------------------------------------------------------------------ */

async function syncBasePricesInternal(db: D1Database): Promise<Array<{ product_type: string; old_price: number; new_price: number }>> {
  // Get cheapest partner cost per product type
  const cheapestPrices = await db
    .prepare(
      `SELECT pp.product_type, MIN(pp.price_zar) AS min_price
       FROM partner_product_prices pp
       JOIN printing_partners p ON p.id = pp.partner_id AND p.is_active = 1 AND p.contract_signed_at IS NOT NULL
       GROUP BY pp.product_type`,
    )
    .all();

  // Get platform markup
  const markupRow = await db
    .prepare("SELECT value FROM sys_settings WHERE key = 'platform_markup'")
    .first<{ value: string }>();
  let markup: Record<string, number> = {};
  if (markupRow?.value) {
    try { markup = JSON.parse(markupRow.value); } catch { /* ignore */ }
  }

  const changes: Array<{ product_type: string; old_price: number; new_price: number }> = [];

  for (const row of (cheapestPrices.results || []) as Array<{ product_type: string; min_price: number }>) {
    const pt = row.product_type;
    const partnerCost = Number(row.min_price) || 0;
    const platformMarkup = markup[pt] || 0;
    const newBasePrice = Math.round((partnerCost + platformMarkup) * 100) / 100;

    if (newBasePrice <= 0) continue;

    // Get current base prices for templates with matching category
    const templates = await db
      .prepare("SELECT id, base_price_zar FROM product_templates WHERE category = ?1")
      .bind(pt)
      .all();

    for (const tmpl of (templates.results || []) as Array<{ id: string; base_price_zar: number }>) {
      const oldPrice = Number(tmpl.base_price_zar) || 0;
      if (oldPrice !== newBasePrice) {
        await db
          .prepare("UPDATE product_templates SET base_price_zar = ?1, updated_at = ?2 WHERE id = ?3")
          .bind(newBasePrice, new Date().toISOString(), tmpl.id)
          .run();
        changes.push({ product_type: pt, old_price: oldPrice, new_price: newBasePrice });
      }
    }
  }

  return changes;
}

/* ------------------------------------------------------------------ */
/* POST /admin/pricing/sync-base-prices — sync template base prices    */
/* ------------------------------------------------------------------ */

partnerAdminRouter.post("/admin/pricing/sync-base-prices", async (c) => {
  const denied = adminGuard(c);
  if (denied) return denied;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const changes = await syncBasePricesInternal(db);

  return c.json({
    ok: true,
    changes,
    message: changes.length > 0
      ? `Updated ${changes.length} template base price(s).`
      : "All template base prices are already in sync.",
  });
});

/* ------------------------------------------------------------------ */
/* GET /admin/pricing/margin-overview — pricing & margin dashboard      */
/* ------------------------------------------------------------------ */

partnerAdminRouter.get("/admin/pricing/margin-overview", async (c) => {
  const denied = adminGuard(c);
  if (denied) return denied;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  // 1. Get cheapest partner cost per product type
  const cheapestPrices = await db
    .prepare(
      `SELECT pp.product_type, pp.price_zar, p.name AS partner_name
       FROM partner_product_prices pp
       JOIN printing_partners p ON p.id = pp.partner_id AND p.is_active = 1
       WHERE pp.price_zar = (
         SELECT MIN(pp2.price_zar)
         FROM partner_product_prices pp2
         JOIN printing_partners p2 ON p2.id = pp2.partner_id AND p2.is_active = 1
         WHERE pp2.product_type = pp.product_type
       )
       GROUP BY pp.product_type
       ORDER BY pp.product_type`,
    )
    .all();

  // 2. Get platform markup config
  const markupRow = await db
    .prepare("SELECT value FROM sys_settings WHERE key = 'platform_markup'")
    .first<{ value: string }>();

  let markupConfig: Record<string, number> = {};
  if (markupRow?.value) {
    try { markupConfig = JSON.parse(markupRow.value); } catch { /* ignore */ }
  }

  // 3. Build margin overview
  const products = (cheapestPrices.results || []).map((row: Record<string, unknown>) => {
    const productType = String(row.product_type);
    const partnerCost = Number(row.price_zar) || 0;
    const platformMarkup = markupConfig[productType] || 0;
    const basePrice = partnerCost + platformMarkup;

    return {
      product_type: productType,
      cheapest_partner_cost: partnerCost,
      partner_name: String(row.partner_name || ""),
      platform_markup: platformMarkup,
      base_price: basePrice,
    };
  });

  return c.json({ products });
});

/* ------------------------------------------------------------------ */
/* GET /admin/partners/active-with-prices — for order assignment        */
/* ------------------------------------------------------------------ */

partnerAdminRouter.get("/admin/partners/active-with-prices", async (c) => {
  const denied = adminGuard(c);
  if (denied) return denied;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const productType = c.req.query("product_type") || "tshirt";

  const rows = await db
    .prepare(
      `SELECT pp.id, pp.name, pp.company_name, pp.contract_signed_at,
              ppr.price_zar
       FROM printing_partners pp
       LEFT JOIN partner_product_prices ppr ON ppr.partner_id = pp.id AND ppr.product_type = ?1
       WHERE pp.is_active = 1 AND pp.contract_signed_at IS NOT NULL
       ORDER BY ppr.price_zar ASC NULLS LAST, pp.name`,
    )
    .bind(productType)
    .all();

  return c.json({
    partners: (rows.results || []).map((r: Record<string, unknown>) => ({
      id: r.id,
      name: r.name,
      companyName: r.company_name,
      contractSigned: !!r.contract_signed_at,
      priceZar: r.price_zar != null ? Number(r.price_zar) : null,
    })),
  });
});

/* ================================================================== */
/* Supplier Marketplace Admin Endpoints                                */
/* ================================================================== */

/* ------------------------------------------------------------------ */
/* GET /admin/marketplace/partner-templates                            */
/* All partner templates (approval queue + active listings)            */
/* ------------------------------------------------------------------ */

partnerAdminRouter.get("/admin/marketplace/partner-templates", async (c) => {
  const roleCheck = requireRole(c, ["admin"]);
  if (roleCheck) return roleCheck;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 503);

  const status = c.req.query("status"); // 'pending' | 'approved' | 'all'

  let whereClause = "";
  if (status === "pending") whereClause = "AND pt.is_approved = 0";
  else if (status === "approved") whereClause = "AND pt.is_approved = 1";

  const rows = await db
    .prepare(
      `SELECT pt.*, pp.name as partner_name, pp.company_name, pp.email as partner_email,
        (SELECT COUNT(*) FROM partner_template_views ptv WHERE ptv.partner_template_id = pt.id) as view_count,
        (SELECT COUNT(*) FROM partner_template_colors ptc WHERE ptc.partner_template_id = pt.id) as color_count,
        (SELECT COUNT(*) FROM partner_template_sizes pts WHERE pts.partner_template_id = pt.id) as size_count,
        ptemp.name as base_template_name
      FROM partner_templates pt
      JOIN printing_partners pp ON pp.id = pt.partner_id
      LEFT JOIN product_templates ptemp ON ptemp.id = pt.base_template_id
      WHERE 1=1 ${whereClause}
      ORDER BY pt.is_approved ASC, pt.created_at DESC`
    )
    .all();

  const templates = (rows.results || []).map((r: Record<string, unknown>) => ({
    id: String(r.id),
    partnerId: String(r.partner_id),
    partnerName: String(r.partner_name),
    partnerEmail: String(r.partner_email),
    companyName: r.company_name ? String(r.company_name) : null,
    baseTemplateId: r.base_template_id ? String(r.base_template_id) : null,
    baseTemplateName: r.base_template_name ? String(r.base_template_name) : null,
    name: String(r.name),
    description: r.description ? String(r.description) : null,
    category: String(r.category),
    partnerPrice: Number(r.partner_price_zar),
    shippingPrice: Number(r.shipping_price_zar),
    estimatedDays: Number(r.estimated_days),
    isActive: Number(r.is_active) === 1,
    isApproved: Number(r.is_approved) === 1,
    qualityNotes: r.quality_notes ? String(r.quality_notes) : null,
    viewCount: Number(r.view_count),
    colorCount: Number(r.color_count),
    sizeCount: Number(r.size_count),
    createdAt: String(r.created_at),
  }));

  return c.json({ templates });
});

/* ------------------------------------------------------------------ */
/* PUT /admin/marketplace/partner-templates/:id/approve                */
/* ------------------------------------------------------------------ */

partnerAdminRouter.put("/admin/marketplace/partner-templates/:id/approve", async (c) => {
  const roleCheck = requireRole(c, ["admin"]);
  if (roleCheck) return roleCheck;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 503);

  const ptId = c.req.param("id");

  await db
    .prepare("UPDATE partner_templates SET is_approved = 1, updated_at = datetime('now') WHERE id = ?1")
    .bind(ptId)
    .run();

  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* PUT /admin/marketplace/partner-templates/:id/reject                 */
/* ------------------------------------------------------------------ */

partnerAdminRouter.put("/admin/marketplace/partner-templates/:id/reject", async (c) => {
  const roleCheck = requireRole(c, ["admin"]);
  if (roleCheck) return roleCheck;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 503);

  const ptId = c.req.param("id");

  await db
    .prepare("UPDATE partner_templates SET is_approved = 0, is_active = 0, updated_at = datetime('now') WHERE id = ?1")
    .bind(ptId)
    .run();

  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* GET /admin/marketplace/pricing-rules                                */
/* Category pricing rules                                             */
/* ------------------------------------------------------------------ */

partnerAdminRouter.get("/admin/marketplace/pricing-rules", async (c) => {
  const roleCheck = requireRole(c, ["admin"]);
  if (roleCheck) return roleCheck;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 503);

  const rows = await db.prepare("SELECT * FROM category_pricing_rules ORDER BY category").all();

  const rules = (rows.results || []).map((r: Record<string, unknown>) => ({
    id: String(r.id),
    category: String(r.category),
    baseFee: Number(r.base_fee_zar),
    commissionPercent: Number(r.commission_percent),
    sellerFeePercent: Number(r.seller_fee_percent),
  }));

  return c.json({ rules });
});

/* ------------------------------------------------------------------ */
/* PUT /admin/marketplace/pricing-rules/:category                      */
/* Update pricing rules for a category                                */
/* ------------------------------------------------------------------ */

partnerAdminRouter.put("/admin/marketplace/pricing-rules/:category", async (c) => {
  const roleCheck = requireRole(c, ["admin"]);
  if (roleCheck) return roleCheck;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 503);

  const category = c.req.param("category");
  const body = await c.req.json<{
    baseFee?: number;
    commissionPercent?: number;
    sellerFeePercent?: number;
  }>();

  const baseFee = body.baseFee != null ? Math.max(0, Math.min(body.baseFee, 1000)) : 15;
  const commissionPct = body.commissionPercent != null ? Math.max(0, Math.min(body.commissionPercent, 50)) : 3;
  const sellerFeePct = body.sellerFeePercent != null ? Math.max(0, Math.min(body.sellerFeePercent, 50)) : 10;

  const id = `cpr-${category}`;
  await db
    .prepare(
      `INSERT INTO category_pricing_rules (id, category, base_fee_zar, commission_percent, seller_fee_percent, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, datetime('now'))
       ON CONFLICT(category) DO UPDATE SET
         base_fee_zar = ?3, commission_percent = ?4, seller_fee_percent = ?5, updated_at = datetime('now')`
    )
    .bind(id, category, baseFee, commissionPct, sellerFeePct)
    .run();

  return c.json({ ok: true, category, baseFee, commissionPercent: commissionPct, sellerFeePercent: sellerFeePct });
});

export { partnerAdminRouter };
