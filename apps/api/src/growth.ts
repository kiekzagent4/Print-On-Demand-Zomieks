import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

export const growthRouter = new Hono<{ Variables: Variables }>();

growthRouter.get("/seller/growth", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);

  const coupons = await database
    .prepare(
      `
      SELECT id, code, discount_type, discount_value, active, max_uses, uses_count, created_at, updated_at
      FROM seller_coupons
      WHERE seller_id = ?1
      ORDER BY created_at DESC
      `
    )
    .bind(user.id)
    .all();

  const referrals = await database
    .prepare(
      `
      SELECT id, code, active, conversions_count, created_at, updated_at
      FROM referral_codes
      WHERE seller_id = ?1
      ORDER BY created_at DESC
      `
    )
    .bind(user.id)
    .all();

  return context.json({ coupons: coupons.results || [], referrals: referrals.results || [] });
});

growthRouter.post("/seller/coupons", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const payload = (await context.req.json()) as {
    code: string;
    discountType: "percent" | "flat";
    discountValue: number;
    maxUses?: number;
  };

  const id = crypto.randomUUID();
  await database
    .prepare(
      `
      INSERT INTO seller_coupons (id, seller_id, code, discount_type, discount_value, max_uses)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6)
      `
    )
    .bind(id, user.id, payload.code.toUpperCase(), payload.discountType, payload.discountValue, payload.maxUses || null)
    .run();

  return context.json({ id }, 201);
});

growthRouter.patch("/seller/coupons/:id", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const id = context.req.param("id");
  const payload = (await context.req.json()) as {
    active: boolean;
  };

  await database
    .prepare(
      `
      UPDATE seller_coupons
      SET active = ?1,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?2 AND seller_id = ?3
      `
    )
    .bind(payload.active ? 1 : 0, id, user.id)
    .run();

  return context.json({ ok: true });
});

growthRouter.post("/seller/referrals", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const payload = (await context.req.json()) as {
    code?: string;
  };

  const id = crypto.randomUUID();
  const code = (payload.code || `REF-${user.id.slice(0, 4)}-${Math.random().toString(36).slice(2, 6)}`).toUpperCase();

  await database
    .prepare(
      `
      INSERT INTO referral_codes (id, seller_id, code)
      VALUES (?1, ?2, ?3)
      `
    )
    .bind(id, user.id, code)
    .run();

  return context.json({ id, code }, 201);
});
