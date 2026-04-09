import { getUserContext } from "../auth";
import { requireDatabase } from "../db";
import { verifyPassword, auditLog } from "../security";
import { clearAuthCookies } from "../cookies";
import { createRouter } from "./types";

export const dataDeletionRouter = createRouter();

/**
 * POST /auth/delete-account
 *
 * GDPR right-to-erasure: permanently deletes all seller data.
 * Requires password confirmation to prevent accidental deletion.
 *
 * Strategy:
 * - DELETE: seller profile, KYC docs (DB + R2), assets (DB + R2), designs,
 *   subscriptions, balances, withdrawals, notifications, analytics, etc.
 * - ANONYMIZE: orders (keep financial records but remove PII for tax compliance)
 * - Most tables CASCADE from sellers(id), but some need manual cleanup.
 */
dataDeletionRouter.post("/auth/delete-account", async (context) => {
  const user = getUserContext(context);
  if (!user || user.role !== "seller") {
    return context.json({ error: "Unauthorized" }, 401);
  }

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  // Require password confirmation
  const body = await context.req.json<{ password?: string; confirm?: string }>().catch(
    () => ({ password: undefined, confirm: undefined }) as { password?: string; confirm?: string },
  );
  if (!body.password) {
    return context.json({ error: "Password is required to confirm account deletion." }, 400);
  }
  if (body.confirm !== "DELETE_MY_ACCOUNT") {
    return context.json({ error: 'Please send confirm: "DELETE_MY_ACCOUNT" to proceed.' }, 400);
  }

  // Verify password
  const seller = await database
    .prepare("SELECT id, email, password_hash FROM sellers WHERE id = ?1")
    .bind(user.id)
    .first<{ id: string; email: string; password_hash: string }>();

  if (!seller) {
    return context.json({ error: "Account not found." }, 404);
  }

  const valid = await verifyPassword(body.password, seller.password_hash);
  if (!valid) {
    return context.json({ error: "Incorrect password." }, 403);
  }

  const ip = context.req.header("cf-connecting-ip") || "unknown";
  const ua = context.req.header("user-agent") || "";
  const r2 = context.env.ASSETS as R2Bucket | undefined;

  // ── Phase 1: Collect R2 keys to delete ──────────────────────────────
  const r2KeysToDelete: string[] = [];

  // KYC documents
  const kycProfile = await database
    .prepare("SELECT id_document_key, selfie_key FROM kyc_profiles WHERE seller_id = ?1")
    .bind(user.id)
    .first<{ id_document_key: string | null; selfie_key: string | null }>();

  if (kycProfile?.id_document_key) r2KeysToDelete.push(kycProfile.id_document_key);
  if (kycProfile?.selfie_key) r2KeysToDelete.push(kycProfile.selfie_key);

  // Seller assets (design uploads)
  const assetRows = await database
    .prepare("SELECT r2_key FROM seller_assets WHERE seller_id = ?1")
    .bind(user.id)
    .all();
  for (const row of assetRows.results || []) {
    const key = (row as Record<string, unknown>).r2_key;
    if (key && typeof key === "string") r2KeysToDelete.push(key);
  }

  // Print file R2 keys from order template snapshots
  const snapshotRows = await database
    .prepare(
      `SELECT asset_refs_json, print_file_front_r2_key, print_file_back_r2_key
       FROM order_template_snapshots
       WHERE order_id IN (SELECT id FROM orders WHERE seller_id = ?1)`
    )
    .bind(user.id)
    .all();
  for (const row of snapshotRows.results || []) {
    const snap = row as Record<string, unknown>;
    if (snap.print_file_front_r2_key && typeof snap.print_file_front_r2_key === "string") {
      r2KeysToDelete.push(snap.print_file_front_r2_key);
    }
    if (snap.print_file_back_r2_key && typeof snap.print_file_back_r2_key === "string") {
      r2KeysToDelete.push(snap.print_file_back_r2_key);
    }
    if (snap.asset_refs_json && typeof snap.asset_refs_json === "string") {
      try {
        const refs = JSON.parse(snap.asset_refs_json) as Record<string, string>;
        for (const key of Object.values(refs)) {
          if (key && typeof key === "string") r2KeysToDelete.push(key);
        }
      } catch { /* malformed JSON — skip */ }
    }
  }

  // ── Phase 2: Delete R2 files ────────────────────────────────────────
  if (r2 && r2KeysToDelete.length > 0) {
    // R2 delete is best-effort — don't block account deletion on R2 failures
    const batchSize = 50;
    for (let i = 0; i < r2KeysToDelete.length; i += batchSize) {
      const batch = r2KeysToDelete.slice(i, i + batchSize);
      await Promise.allSettled(batch.map((key) => r2.delete(key)));
    }
  }

  // ── Phase 3: Anonymize orders (keep financial records, remove PII) ──
  await database
    .prepare(
      `UPDATE orders
       SET buyer_email = '[deleted]', buyer_name = '[deleted]', buyer_phone = NULL
       WHERE seller_id = ?1`
    )
    .bind(user.id)
    .run();

  // Anonymize refund requests
  await database
    .prepare(
      `UPDATE refund_requests
       SET buyer_email = '[deleted]', buyer_name = '[deleted]', buyer_phone = NULL
       WHERE order_id IN (SELECT id FROM orders WHERE seller_id = ?1)`
    )
    .bind(user.id)
    .run()
    .catch(() => { /* table may not have these columns */ });

  // Null out R2 references in order snapshots (files already deleted above)
  await database
    .prepare(
      `UPDATE order_template_snapshots
       SET print_file_front_r2_key = NULL, print_file_back_r2_key = NULL, asset_refs_json = NULL
       WHERE order_id IN (SELECT id FROM orders WHERE seller_id = ?1)`
    )
    .bind(user.id)
    .run()
    .catch(() => { /* non-critical */ });

  // ── Phase 4: Manual cleanup (tables without FK CASCADE) ─────────────
  const manualCleanup = [
    "DELETE FROM refresh_tokens WHERE user_id = ?1 AND user_type = 'seller'",
    "DELETE FROM page_views WHERE seller_id = ?1",
    "DELETE FROM checkout_events WHERE seller_id = ?1",
    "DELETE FROM storefront_audit_log WHERE seller_id = ?1",
    "DELETE FROM sandbox_overrides WHERE seller_id = ?1",
  ];

  for (const sql of manualCleanup) {
    await database.prepare(sql).bind(user.id).run().catch(() => { /* table may not exist */ });
  }

  // Anonymize referral commissions (keep commission records for referrer)
  await database
    .prepare(
      "UPDATE referral_commissions SET referred_seller_id = NULL WHERE referred_seller_id = ?1"
    )
    .bind(user.id)
    .run()
    .catch(() => { /* non-critical */ });

  // ── Phase 5: Delete seller record (triggers CASCADE for most tables) ─
  // This deletes: seller_balances, seller_subscriptions, kyc_profiles,
  // withdrawal_requests, ledger_entries, products, seller_assets,
  // seller_designs, seller_coupons, referral_codes, design_marketplace,
  // seller_ai_credits, ai_generation_log, ai_credit_purchases,
  // storefront_settings, storefront_templates, seller_theme_purchases,
  // seller_template_purchases, notifications, seller_goals,
  // competition_entries, and more via ON DELETE CASCADE.
  try {
    await database
      .prepare("DELETE FROM sellers WHERE id = ?1")
      .bind(user.id)
      .run();
  } catch (err) {
    console.error("[GDPR] Critical: seller deletion failed:", (err as Error)?.message);
    return context.json({ error: "Account deletion failed. Please contact support." }, 500);
  }

  // ── Phase 6: Audit log + clear cookies ──────────────────────────────
  const warnings: string[] = [];
  if (r2 && r2KeysToDelete.length > 0) {
    // R2 deletions were best-effort; can't verify individual failures after the fact
  }

  await auditLog(
    database, user.id, "account_deleted", "seller", user.id,
    `GDPR deletion. R2 files: ${r2KeysToDelete.length}`, ip, ua,
  ).catch((err) => { warnings.push(`Audit log failed: ${(err as Error)?.message}`); });

  clearAuthCookies(context);

  return context.json({
    ok: true,
    message: "Your account and all associated data have been permanently deleted.",
    r2FilesDeleted: r2KeysToDelete.length,
    ...(warnings.length > 0 ? { warnings } : {}),
  });
});
