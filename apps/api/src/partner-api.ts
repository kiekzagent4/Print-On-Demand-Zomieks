import { Hono } from "hono";
import { requirePartner } from "./partner-auth";
import { requireDatabase } from "./db";

interface PartnerProfileRow {
  id: string; name: string; email: string; phone: string | null;
  company_name: string | null; is_active: number; contract_signed_at: string | null;
  contract_version: string | null; nda_signed_at: string | null; created_at: string;
}

interface PartnerOrderRow {
  id: string; order_id: string; order_ref: string; product_name: string;
  tshirt_color: string | null; tshirt_size: string | null; quantity: number;
  partner_price: number; status: string; assigned_at: string;
  accepted_at: string | null; completed_at: string | null; notes: string | null;
  design_image_url: string | null; design_image_url_back: string | null;
  mockup_image_url_front: string | null; mockup_image_url_back: string | null;
}

interface PartnerPaymentRow {
  id: string; amount: number; status: string;
  reference: string | null; created_at: string; paid_at: string | null;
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
      `SELECT id, name, email, phone, company_name, is_active, contract_signed_at, contract_version, nda_signed_at, created_at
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
    },
  });
});

/* ------------------------------------------------------------------ */
/* GET /partner/orders — list orders assigned to this partner          */
/* Only non-sensitive columns: no customer info, seller info, or markup*/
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
         po.status,
         po.assigned_at,
         po.accepted_at,
         po.completed_at,
         po.notes,
         p.design_image_url,
         p.design_image_url_back,
         p.mockup_image_url_front,
         p.mockup_image_url_back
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
    partnerPrice: r.partner_price,
    status: r.status,
    assignedAt: r.assigned_at,
    acceptedAt: r.accepted_at,
    completedAt: r.completed_at,
    notes: r.notes,
    printFileUrls: {
      front: r.design_image_url || r.mockup_image_url_front || null,
      back: r.design_image_url_back || r.mockup_image_url_back || null,
    },
  }));

  return c.json({ orders });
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
/* GET /partner/balance — calculate partner balance                    */
/* ------------------------------------------------------------------ */

partnerApiRouter.get("/partner/balance", async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner") as { id: string };

  const earned = await db
    .prepare(
      "SELECT COALESCE(SUM(partner_price), 0) AS total FROM partner_orders WHERE partner_id = ?1 AND status = 'completed'",
    )
    .bind(partner.id)
    .first<{ total: number }>();

  const paid = await db
    .prepare(
      "SELECT COALESCE(SUM(amount), 0) AS total FROM partner_payments WHERE partner_id = ?1 AND status = 'paid'",
    )
    .bind(partner.id)
    .first<{ total: number }>();

  const totalEarned = earned?.total || 0;
  const totalPaid = paid?.total || 0;

  return c.json({
    totalEarned,
    totalPaid,
    balanceOwed: totalEarned - totalPaid,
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
      amount: p.amount,
      status: p.status,
      reference: p.reference,
      createdAt: p.created_at,
      paidAt: p.paid_at,
    })),
  });
});

export { partnerApiRouter };
