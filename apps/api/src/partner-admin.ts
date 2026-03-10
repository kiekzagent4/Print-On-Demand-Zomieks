import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { hashPassword } from "./security";

const partnerAdminRouter = new Hono();

/* ------------------------------------------------------------------ */
/* Helper: require admin role                                          */
/* ------------------------------------------------------------------ */

function adminGuard(c: any) {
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

  const mapped = (partners.results || []).map((p: any) => ({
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
  } catch (err: any) {
    if (err.message?.includes("UNIQUE constraint")) {
      return c.json({ error: "A partner with this email already exists." }, 409);
    }
    throw err;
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
  const values: any[] = [];
  let idx = 1;

  if (body.name !== undefined) {
    sets.push(`name = ?${idx}`);
    values.push(body.name);
    idx++;
  }
  if (body.phone !== undefined) {
    sets.push(`phone = ?${idx}`);
    values.push(body.phone);
    idx++;
  }
  if (body.company_name !== undefined) {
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
    prices: (prices.results || []).map((p: any) => ({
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

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO partner_orders (id, order_id, partner_id, status, partner_price, assigned_at)
       VALUES (?1, ?2, ?3, 'assigned', ?4, ?5)`,
    )
    .bind(id, orderId, body.partner_id, partnerPrice, now)
    .run();

  return c.json({ ok: true, partnerOrderId: id, partnerPrice });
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
       ORDER BY pp.created_at DESC`,
    )
    .all();

  return c.json({
    payments: (payments.results || []).map((p: any) => ({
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

export { partnerAdminRouter };
