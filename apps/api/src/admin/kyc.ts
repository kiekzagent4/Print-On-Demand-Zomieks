import { Hono } from "hono";
import { requireRole, getUserContext } from "../auth";
import { requireDatabase } from "../db";
import { auditLog, checkRateLimit, sanitizeText } from "../security";
import { log } from "../logger";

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
              k.status AS kyc_profile_status, k.reviewed_at,
              (SELECT COUNT(*) FROM kyc_status_history h WHERE h.seller_id = s.id) as review_count,
              (SELECT COUNT(*) FROM kyc_status_history h WHERE h.seller_id = s.id AND h.new_status = 'rejected') as rejection_count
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

  // Normalize "verified" → "approved" to match DB CHECK constraint
  if (body.status === "verified") body.status = "approved";
  if (!["approved", "rejected", "pending"].includes(body.status)) {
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

  // Log KYC history for audit trail
  try {
    await database
      .prepare(
        `INSERT INTO kyc_status_history (seller_id, old_status, new_status, changed_by, change_type, rejection_reason)
         VALUES (?1, NULL, ?2, ?3, 'admin_review', ?4)`
      )
      .bind(sellerId, body.status, usr.id, body.status === "rejected" ? (body.rejectionReason || null) : null)
      .run();
  } catch { /* history table may not exist yet */ }

  const ip = context.req.header("cf-connecting-ip") || "unknown";
  const ua = context.req.header("user-agent") || "";
  await auditLog(database, usr.id, `kyc_${body.status}`, "kyc", sellerId, `KYC review → ${body.status}`, ip, ua).catch((err) => {
    log("warn", "admin/kyc", "audit log failed for KYC review", { sellerId, status: body.status, error: String(err) });
  });

  return context.json({ ok: true, status: body.status });
});
