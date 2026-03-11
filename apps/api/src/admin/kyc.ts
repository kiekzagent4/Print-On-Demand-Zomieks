import { Hono } from "hono";
import { requireRole, getUserContext } from "../auth";
import { requireDatabase } from "../db";
import { checkRateLimit, sanitizeText } from "../security";

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

export const kycRouter = new Hono<{ Variables: Variables }>();

/* ------------------------------------------------------------------ */
/*  KYC Management                                                    */
/* ------------------------------------------------------------------ */
kycRouter.get("/admin/kyc", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const result = await database
    .prepare(
      `SELECT s.id AS seller_id, s.name, s.email, s.store_slug, s.kyc_status, s.created_at,
              k.full_name, k.id_number, k.id_document_key, k.selfie_key, k.rejection_reason,
              k.status AS kyc_profile_status, k.reviewed_at
       FROM sellers s
       LEFT JOIN kyc_profiles k ON k.seller_id = s.id
       ORDER BY s.created_at DESC`
    )
    .all();

  return context.json({ submissions: result.results || [] });
});

kycRouter.put("/admin/kyc/:sellerId", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  // Rate limit: 30 KYC actions per minute per admin
  const usr = getUserContext(context);
  if (!(await checkRateLimit(`admin-kyc:${usr.id}`, 30))) {
    return context.json({ error: "Too many requests. Please wait." }, 429);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const sellerId = sanitizeText(context.req.param("sellerId"));
  const body = await context.req.json<{ status: string; rejectionReason?: string }>();

  if (!["verified", "rejected", "pending"].includes(body.status)) {
    return context.json({ error: "Invalid status" }, 400);
  }
  if (body.rejectionReason && body.rejectionReason.length > 500) {
    return context.json({ error: "Rejection reason too long (max 500 chars)." }, 400);
  }

  // Verify seller exists before updating — prevents blind writes to non-existent IDs
  const seller = await database
    .prepare("SELECT id FROM sellers WHERE id = ?1")
    .bind(sellerId)
    .first();
  if (!seller) {
    return context.json({ error: "Seller not found." }, 404);
  }

  await database
    .prepare(`UPDATE sellers SET kyc_status = ?1 WHERE id = ?2`)
    .bind(body.status, sellerId)
    .run();

  // Also update kyc_profiles if exists
  await database
    .prepare(
      `UPDATE kyc_profiles SET status = ?1, rejection_reason = ?3, reviewed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2`
    )
    .bind(body.status, sellerId, body.status === "rejected" ? (body.rejectionReason || null) : null)
    .run();

  return context.json({ ok: true });
});
