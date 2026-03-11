import { Hono } from "hono";
import type { Context, Next } from "hono";
import { verifyPassword, createJWT, verifyJWT, type JWTPayload, checkRateLimit } from "./security";
import { requireDatabase } from "./db";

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

  const authHeader = c.req.header("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return c.json({ error: "Unauthorized: missing token." }, 401);
  }

  const token = authHeader.slice(7);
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
/* POST /partner/contract/sign                                         */
/* ------------------------------------------------------------------ */

partnerAuthRouter.post("/partner/contract/sign", requirePartner, async (c) => {
  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 500);

  const partner = c.get("partner") as { id: string; email: string; name: string };
  const now = new Date().toISOString();

  await db
    .prepare(
      `UPDATE printing_partners
       SET contract_signed_at = ?1, nda_signed_at = ?2, contract_version = ?3, updated_at = ?4
       WHERE id = ?5`,
    )
    .bind(now, now, "1.0", now, partner.id)
    .run();

  return c.json({
    ok: true,
    contractSignedAt: now,
    ndaSignedAt: now,
    contractVersion: "1.0",
  });
});

export { partnerAuthRouter };
