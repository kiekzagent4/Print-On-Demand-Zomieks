import { Hono } from "hono";
import type { Context, Next } from "hono";
import { verifyPassword, createJWT, verifyJWT, type JWTPayload, checkRateLimit } from "./security";
import { requireDatabase } from "./db";
import { setPartnerCookie, clearPartnerCookie, getPartnerTokenFromCookie } from "./cookies";

type PartnerVars = { Variables: { partner: { id: string; email: string; name: string } } };
const partnerAuthRouter = new Hono<PartnerVars>();

/* ------------------------------------------------------------------ */
/* Partner Auth Middleware                                              */
/* ------------------------------------------------------------------ */

export async function requirePartner(c: Context, next: Next) {
  const jwtSecret = (c.env as Record<string, string>).JWT_SECRET;
  if (!jwtSecret) {
    return c.json({ error: "Server misconfiguration: JWT_SECRET is not set." }, 500);
  }

  // Accept token from HttpOnly cookie (preferred) or Authorization header (legacy)
  const authHeader = c.req.header("authorization");
  const token = getPartnerTokenFromCookie(c) || (authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : undefined);
  if (!token) {
    return c.json({ error: "Unauthorized: missing token." }, 401);
  }
  const payload: JWTPayload | null = await verifyJWT(token, jwtSecret);
  if (!payload || payload.role !== "partner") {
    return c.json({ error: "Unauthorized: invalid partner token." }, 401);
  }

  c.set("partner", {
    id: payload.sub,
    email: payload.email,
    name: payload.name,
  });

  await next();
}

/* ------------------------------------------------------------------ */
/* POST /partner/login                                                 */
/* ------------------------------------------------------------------ */

partnerAuthRouter.post("/partner/login", async (c) => {
  // Rate limit partner login: 5 attempts per minute per IP
  const ip = c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for") || "unknown";
  const kv = (c.env as Record<string, unknown>).KV as KVNamespace | undefined;
  const allowed = await checkRateLimit(`partner_login:${ip}`, 5, 60_000, kv);
  if (!allowed) {
    return c.json({ error: "Too many login attempts. Please try again later." }, 429);
  }

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const jwtSecret = (c.env as Record<string, string>).JWT_SECRET;
  if (!jwtSecret) return c.json({ error: "Server misconfiguration." }, 500);

  const body = await c.req.json<{ email?: string; password?: string }>();
  if (!body.email || !body.password) {
    return c.json({ error: "Email and password are required." }, 400);
  }

  const partner = await db
    .prepare("SELECT id, name, email, password_hash, is_active, contract_signed_at FROM printing_partners WHERE email = ?1")
    .bind(body.email.toLowerCase().trim())
    .first<{
      id: string;
      name: string;
      email: string;
      password_hash: string;
      is_active: number;
      contract_signed_at: string | null;
    }>();

  if (!partner) {
    return c.json({ error: "Invalid email or password." }, 401);
  }

  const valid = await verifyPassword(body.password, partner.password_hash);
  if (!valid) {
    return c.json({ error: "Invalid email or password." }, 401);
  }

  if (!partner.is_active) {
    return c.json({ error: "Account is deactivated. Contact support." }, 403);
  }

  const token = await createJWT(
    {
      sub: partner.id,
      role: "partner",
      email: partner.email,
      name: partner.name,
    },
    jwtSecret,
  );

  // Set HttpOnly cookie for secure auth
  setPartnerCookie(c, token);

  return c.json({
    token,
    partner: {
      id: partner.id,
      name: partner.name,
      email: partner.email,
      contractSigned: !!partner.contract_signed_at,
    },
  });
});

/* ------------------------------------------------------------------ */
/* POST /partner/logout                                                */
/* ------------------------------------------------------------------ */

partnerAuthRouter.post("/partner/logout", async (c) => {
  clearPartnerCookie(c);
  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* POST /partner/contract/sign — sign contract + save initial prices    */
/* ------------------------------------------------------------------ */

partnerAuthRouter.post("/partner/contract/sign", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner") as { id: string; email: string; name: string };
  const now = new Date().toISOString();

  const body = await c.req.json<{
    agreedNda?: boolean;
    agreedTerms?: boolean;
    prices?: Array<{ product_type: string; price_zar: number }>;
  }>();

  // Validate prices — at least one must be provided
  const prices = body.prices || [];
  if (prices.length === 0) {
    return c.json({ error: "At least one product price is required to sign the contract." }, 400);
  }

  // Validate each price
  for (const p of prices) {
    if (!p.product_type || typeof p.price_zar !== "number" || p.price_zar <= 0) {
      return c.json({ error: `Invalid price for ${p.product_type || "unknown"}: must be a positive number.` }, 400);
    }
    if (p.price_zar > 10000) {
      return c.json({ error: `Price for ${p.product_type} exceeds maximum (R10,000).` }, 400);
    }
  }

  // Check if already signed — if so, prices can't be reset via this endpoint
  const existing = await db
    .prepare("SELECT contract_signed_at FROM printing_partners WHERE id = ?1")
    .bind(partner.id)
    .first<{ contract_signed_at: string | null }>();

  if (existing?.contract_signed_at) {
    return c.json({ error: "Contract already signed. Use the price update endpoint to adjust prices." }, 400);
  }

  // Sign the contract
  await db
    .prepare(
      `UPDATE printing_partners
       SET contract_signed_at = ?1, nda_signed_at = ?2, contract_version = ?3, updated_at = ?4
       WHERE id = ?5`,
    )
    .bind(now, now, "1.0", now, partner.id)
    .run();

  // Save all prices (upsert)
  for (const p of prices) {
    const priceId = crypto.randomUUID();
    await db
      .prepare("DELETE FROM partner_product_prices WHERE partner_id = ?1 AND product_type = ?2")
      .bind(partner.id, p.product_type)
      .run();
    await db
      .prepare(
        `INSERT INTO partner_product_prices (id, partner_id, product_type, price_zar)
         VALUES (?1, ?2, ?3, ?4)`,
      )
      .bind(priceId, partner.id, p.product_type, Math.round(p.price_zar * 100) / 100)
      .run();
  }

  return c.json({
    ok: true,
    contractSignedAt: now,
    ndaSignedAt: now,
    contractVersion: "1.0",
    pricesSaved: prices.length,
  });
});

/* ------------------------------------------------------------------ */
/* GET /partner/my-prices — get own prices                             */
/* ------------------------------------------------------------------ */

partnerAuthRouter.get("/partner/my-prices", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner") as { id: string };

  const rows = await db
    .prepare("SELECT id, product_type, price_zar, created_at FROM partner_product_prices WHERE partner_id = ?1 ORDER BY product_type")
    .bind(partner.id)
    .all();

  return c.json({
    prices: (rows.results || []).map((r: Record<string, unknown>) => ({
      id: r.id,
      product_type: r.product_type,
      price_zar: Number(r.price_zar),
      created_at: r.created_at,
    })),
  });
});

/* ------------------------------------------------------------------ */
/* POST /partner/prices/update — update prices (decrease only)         */
/* ------------------------------------------------------------------ */

partnerAuthRouter.post("/partner/prices/update", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner") as { id: string };

  // Must have signed contract first
  const partnerRow = await db
    .prepare("SELECT contract_signed_at FROM printing_partners WHERE id = ?1")
    .bind(partner.id)
    .first<{ contract_signed_at: string | null }>();

  if (!partnerRow?.contract_signed_at) {
    return c.json({ error: "Contract must be signed before updating prices." }, 400);
  }

  const body = await c.req.json<{
    prices: Array<{ product_type: string; price_zar: number }>;
  }>();

  if (!body.prices || body.prices.length === 0) {
    return c.json({ error: "At least one price update is required." }, 400);
  }

  const results: Array<{ product_type: string; old_price: number; new_price: number }> = [];

  for (const p of body.prices) {
    if (!p.product_type || typeof p.price_zar !== "number" || p.price_zar <= 0) {
      return c.json({ error: `Invalid price for ${p.product_type || "unknown"}.` }, 400);
    }

    // Get current price
    const current = await db
      .prepare("SELECT price_zar FROM partner_product_prices WHERE partner_id = ?1 AND product_type = ?2")
      .bind(partner.id, p.product_type)
      .first<{ price_zar: number }>();

    if (current) {
      // Price can only decrease, never increase
      if (p.price_zar > current.price_zar) {
        return c.json({
          error: `Cannot increase price for ${p.product_type}: current R${current.price_zar.toFixed(2)}, requested R${p.price_zar.toFixed(2)}. Prices can only decrease after contract signing.`,
        }, 400);
      }

      // Update existing price
      await db
        .prepare("UPDATE partner_product_prices SET price_zar = ?1 WHERE partner_id = ?2 AND product_type = ?3")
        .bind(Math.round(p.price_zar * 100) / 100, partner.id, p.product_type)
        .run();

      results.push({ product_type: p.product_type, old_price: current.price_zar, new_price: p.price_zar });
    } else {
      // New product type — allow insertion
      const priceId = crypto.randomUUID();
      await db
        .prepare(
          `INSERT INTO partner_product_prices (id, partner_id, product_type, price_zar)
           VALUES (?1, ?2, ?3, ?4)`,
        )
        .bind(priceId, partner.id, p.product_type, Math.round(p.price_zar * 100) / 100)
        .run();

      results.push({ product_type: p.product_type, old_price: 0, new_price: p.price_zar });
    }
  }

  return c.json({ ok: true, updated: results });
});

export { partnerAuthRouter };
