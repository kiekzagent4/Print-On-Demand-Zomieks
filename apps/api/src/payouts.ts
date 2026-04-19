import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { addLedgerEntry, prepareLedgerEntry } from "./ledger";
import { auditLog } from "./security";
import { getSandboxData } from "./sandbox-helpers";
import { centsToZar, centsToZarString, zarToCents } from "./money";
import { log } from "./logger";

type Env = {
  WITHDRAWAL_MIN_ZAR?: string;
  ASSETS?: R2Bucket;
};

type Variables = {
  user: {
    id: string;
    role: "buyer" | "seller" | "admin";
  };
};

export const payoutsRouter = new Hono<{ Bindings: Env; Variables: Variables }>();

payoutsRouter.get("/kyc/status", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const profile = await database
    .prepare(
      `
      SELECT seller_id, status, provider_reference, reviewed_at, rejection_reason
      FROM kyc_profiles
      WHERE seller_id = ?1
      `
    )
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (!profile) {
    return context.json({ sellerId: user.id, status: "not_started" });
  }

  return context.json({
    sellerId: String(profile.seller_id),
    status: String(profile.status),
    providerReference: profile.provider_reference ? String(profile.provider_reference) : null,
    reviewedAt: profile.reviewed_at ? String(profile.reviewed_at) : null,
    rejectionReason: profile.rejection_reason ? String(profile.rejection_reason) : null
  });
});

payoutsRouter.post("/kyc/submit", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const payload = (await context.req.json()) as {
    providerReference?: string;
  };

  await database
    .prepare(
      `
      INSERT OR REPLACE INTO kyc_profiles (
        seller_id, status, provider_reference, reviewed_at, created_at, updated_at
      )
      VALUES (
        ?1,
        'pending',
        ?2,
        NULL,
        COALESCE((SELECT created_at FROM kyc_profiles WHERE seller_id = ?1), CURRENT_TIMESTAMP),
        CURRENT_TIMESTAMP
      )
      `
    )
    .bind(user.id, payload.providerReference || null)
    .run();

  // Sync sellers table
  await database
    .prepare("UPDATE sellers SET kyc_status = 'pending' WHERE id = ?1")
    .bind(user.id)
    .run();

  // Log history
  try {
    await database
      .prepare("INSERT INTO kyc_status_history (seller_id, old_status, new_status, changed_by, change_type) VALUES (?1, NULL, 'pending', 'seller', 'submission')")
      .bind(user.id)
      .run();
  } catch { /* history table may not exist yet */ }

  return context.json({ ok: true, status: "pending" });
});

/* ------------------------------------------------------------------ */
/*  POST /kyc/upload — Upload KYC documents (ID + selfie)              */
/* ------------------------------------------------------------------ */
payoutsRouter.post("/kyc/upload", async (context) => {
  const authError = requireRole(context, ["seller"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const bucket = (context.env as Record<string, unknown>).ASSETS as R2Bucket | undefined;
  const user = getUserContext(context);

  const formData = await context.req.formData();
  const idDoc = formData.get("id_document");
  const selfie = formData.get("selfie");
  const fullName = formData.get("full_name");
  const idNumber = formData.get("id_number");

  if (!(idDoc instanceof File)) {
    return context.json({ error: "ID document file is required." }, 400);
  }
  if (!(selfie instanceof File)) {
    return context.json({ error: "Selfie file is required." }, 400);
  }
  if (!fullName || typeof fullName !== "string" || fullName.trim().length < 2) {
    return context.json({ error: "Full name is required." }, 400);
  }
  if (!idNumber || typeof idNumber !== "string" || idNumber.trim().length < 5) {
    return context.json({ error: "ID number is required." }, 400);
  }

  // Validate file types
  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
  if (!allowedTypes.includes(idDoc.type)) {
    return context.json({ error: "ID document must be JPEG, PNG, WebP, or PDF." }, 400);
  }
  if (!selfie.type.startsWith("image/")) {
    return context.json({ error: "Selfie must be an image file." }, 400);
  }

  // Validate file sizes (5MB max each)
  const maxSize = 5 * 1024 * 1024;
  if (idDoc.size > maxSize) {
    return context.json({ error: "ID document exceeds 5MB limit." }, 400);
  }
  if (selfie.size > maxSize) {
    return context.json({ error: "Selfie exceeds 5MB limit." }, 400);
  }

  const idDocKey = `kyc/${user.id}/id-document-${Date.now()}`;
  const selfieKey = `kyc/${user.id}/selfie-${Date.now()}`;

  // Upload to R2 if available
  if (bucket) {
    const idBytes = await idDoc.arrayBuffer();
    const selfieBytes = await selfie.arrayBuffer();
    await bucket.put(idDocKey, idBytes, { httpMetadata: { contentType: idDoc.type } });
    await bucket.put(selfieKey, selfieBytes, { httpMetadata: { contentType: selfie.type } });
  } else {
    // Dev fallback: store base64 in a simple kyc_documents table or just track keys
    // In production R2 is required for KYC docs
  }

  // Upsert kyc_profiles with document keys
  await database
    .prepare(
      `INSERT INTO kyc_profiles (seller_id, status, id_document_key, selfie_key, full_name, id_number, created_at, updated_at)
       VALUES (?1, 'pending', ?2, ?3, ?4, ?5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
       ON CONFLICT(seller_id) DO UPDATE SET
         status = 'pending',
         id_document_key = ?2,
         selfie_key = ?3,
         full_name = ?4,
         id_number = ?5,
         rejection_reason = NULL,
         reviewed_at = NULL,
         updated_at = CURRENT_TIMESTAMP`
    )
    .bind(user.id, idDocKey, selfieKey, fullName.toString().trim(), idNumber.toString().trim())
    .run();

  // Sync sellers.kyc_status to 'pending'
  await database
    .prepare("UPDATE sellers SET kyc_status = 'pending' WHERE id = ?1")
    .bind(user.id)
    .run();

  // Log KYC history
  try {
    await database
      .prepare("INSERT INTO kyc_status_history (seller_id, old_status, new_status, changed_by, change_type) VALUES (?1, NULL, 'pending', 'seller', 'submission')")
      .bind(user.id)
      .run();
  } catch { /* history table may not exist yet */ }

  return context.json({ ok: true, status: "pending" });
});

/* ------------------------------------------------------------------ */
/*  GET /admin/kyc/:sellerId/document/:type — Serve KYC docs to admin  */
/* ------------------------------------------------------------------ */
payoutsRouter.get("/admin/kyc/:sellerId/document/:type", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const bucket = (context.env as Record<string, unknown>).ASSETS as R2Bucket | undefined;
  if (!bucket) return context.json({ error: "R2 storage not configured." }, 503);

  const sellerId = context.req.param("sellerId");
  const docType = context.req.param("type"); // "id_document" or "selfie"

  if (docType !== "id_document" && docType !== "selfie") {
    return context.json({ error: "Type must be 'id_document' or 'selfie'." }, 400);
  }

  // Explicit whitelist for SQL column name — never interpolate user input directly
  const COLUMN_MAP: Record<string, string> = { id_document: "id_document_key", selfie: "selfie_key" };
  const column = COLUMN_MAP[docType];
  const profile = await database
    .prepare(`SELECT ${column} FROM kyc_profiles WHERE seller_id = ?1`)
    .bind(sellerId)
    .first<Record<string, unknown>>();

  if (!profile || !profile[column]) {
    return context.json({ error: "Document not found." }, 404);
  }

  const r2Key = String(profile[column]);
  // Validate R2 key matches expected KYC path — prevent path traversal via tampered DB values
  if (!r2Key.startsWith("kyc/") || r2Key.includes("..")) {
    console.error("[admin:kyc-document] suspicious R2 key:", r2Key);
    return context.json({ error: "Invalid document key." }, 400);
  }
  const object = await bucket.get(r2Key);
  if (!object?.body) {
    return context.json({ error: "Document file not found in storage." }, 404);
  }

  return new Response(object.body, {
    headers: {
      "content-type": object.httpMetadata?.contentType || "application/octet-stream",
      "cache-control": "private, no-store",
    },
  });
});

payoutsRouter.post("/kyc/review", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const payload = (await context.req.json()) as {
    sellerId: string;
    status: "verified" | "rejected";
    rejectionReason?: string;
  };

  await database
    .prepare(
      `
      UPDATE kyc_profiles
      SET status = ?1,
          reviewed_at = CURRENT_TIMESTAMP,
          rejection_reason = ?3,
          updated_at = CURRENT_TIMESTAMP
      WHERE seller_id = ?2
      `
    )
    .bind(payload.status, payload.sellerId, payload.status === "rejected" ? (payload.rejectionReason || null) : null)
    .run();

  // Sync sellers.kyc_status
  await database
    .prepare("UPDATE sellers SET kyc_status = ?1 WHERE id = ?2")
    .bind(payload.status, payload.sellerId)
    .run();

  // Log KYC history
  try {
    const usr = getUserContext(context);
    await database
      .prepare("INSERT INTO kyc_status_history (seller_id, old_status, new_status, changed_by, change_type, rejection_reason) VALUES (?1, NULL, ?2, ?3, 'admin_review', ?4)")
      .bind(payload.sellerId, payload.status, usr.id, payload.status === "rejected" ? (payload.rejectionReason || null) : null)
      .run();
  } catch { /* history table may not exist yet */ }

  return context.json({ ok: true });
});

payoutsRouter.get("/seller/balance", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);

  // Sandbox: return balance from unified blob
  const { getSandboxData: getSB } = await import("./sandbox-helpers");
  const sandbox = await getSB(database, user.id);
  if (sandbox) {
    // Sandbox fixture supplies rand figures; convert so the response shape
    // matches real data (cents primary, rand as convenience).
    const availableCents = zarToCents(sandbox.finances.availableBalance);
    const pendingCents = zarToCents(sandbox.finances.pendingBalance);
    return context.json({
      sellerId: user.id,
      availableCents,
      pendingCents,
      availableAmount: centsToZar(availableCents),
      pendingAmount: centsToZar(pendingCents),
      updatedAt: new Date().toISOString(),
    });
  }

  // seller_balances columns are integer cents. Return cents as the canonical
  // field and a rand convenience field for existing frontend consumers.
  const balance = await database
    .prepare(
      `SELECT available_amount, pending_amount, updated_at
       FROM seller_balances
       WHERE seller_id = ?1`,
    )
    .bind(user.id)
    .first<Record<string, unknown>>();

  const availableCents = Number(balance?.available_amount || 0);
  const pendingCents = Number(balance?.pending_amount || 0);
  return context.json({
    sellerId: user.id,
    availableCents,
    pendingCents,
    availableAmount: centsToZar(availableCents),
    pendingAmount: centsToZar(pendingCents),
    updatedAt: balance?.updated_at ? String(balance.updated_at) : null,
  });
});

payoutsRouter.post("/seller/withdrawals", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const user = getUserContext(context);
  const minRow = await database
    .prepare(`SELECT value FROM platform_settings WHERE key = 'withdrawal_min_zar'`)
    .first<{ value: string }>();
  const minimum = Number(minRow?.value || "100");
  const payload = (await context.req.json()) as {
    amount: number;
    bankAccountMasked: string;
  };

  // Validate amount is a positive finite number
  if (typeof payload.amount !== "number" || !isFinite(payload.amount) || payload.amount <= 0) {
    return context.json({ error: "Withdrawal amount must be a positive number." }, 400);
  }

  if (payload.amount < minimum) {
    return context.json({ error: `Minimum withdrawal is R${minimum}.` }, 400);
  }
  if (payload.amount > 50000) {
    return context.json({ error: "Maximum single withdrawal is R50,000. For larger amounts, please contact support." }, 400);
  }
  // Normalize to integer cents — avoids floating-point comparison bugs
  // (e.g. 0.1 + 0.2 = 0.30000000000000004, so 0.3*100 !== 30)
  const amountCents = Math.round(payload.amount * 100);
  if (Math.abs(amountCents - payload.amount * 100) > 0.01) {
    return context.json({ error: "Amount must have at most 2 decimal places." }, 400);
  }

  // Check email verification
  const seller = await database
    .prepare("SELECT is_email_verified FROM sellers WHERE id = ?1")
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (!seller || !seller.is_email_verified) {
    return context.json({ error: "Email must be verified before withdrawal." }, 400);
  }

  const kyc = await database
    .prepare(
      `
      SELECT status
      FROM kyc_profiles
      WHERE seller_id = ?1
      `
    )
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (!kyc || String(kyc.status) !== "verified") {
    return context.json({ error: "KYC must be verified before withdrawal." }, 400);
  }

  // Duplicate withdrawal prevention: reject ANY withdrawal from this seller within 10s,
  // plus same-amount withdrawals within 60s (catches accidental double-clicks & race conditions)
  const recentAny = await database
    .prepare(
      "SELECT id FROM withdrawal_requests WHERE seller_id = ?1 AND status = 'requested' AND created_at > datetime('now', '-10 seconds')"
    )
    .bind(user.id)
    .first();
  if (recentAny) {
    return context.json({ error: "Please wait before submitting another withdrawal." }, 409);
  }
  // All balance / ledger / withdrawal_requests storage is integer cents.
  const recentDup = await database
    .prepare(
      "SELECT id FROM withdrawal_requests WHERE seller_id = ?1 AND amount = ?2 AND status = 'requested' AND created_at > datetime('now', '-60 seconds')"
    )
    .bind(user.id, amountCents)
    .first();
  if (recentDup) {
    return context.json({ error: "A similar withdrawal was just submitted. Please wait before retrying." }, 409);
  }

  // Atomic balance debit: conditional UPDATE only succeeds if sufficient balance
  const debitResult = await database
    .prepare(
      `
      UPDATE seller_balances
      SET available_amount = available_amount - ?1,
          pending_amount = pending_amount + ?1,
          updated_at = CURRENT_TIMESTAMP
      WHERE seller_id = ?2 AND available_amount >= ?1
      `
    )
    .bind(amountCents, user.id)
    .run();

  if (!debitResult.meta.changes) {
    return context.json({ error: "Insufficient available balance." }, 400);
  }

  // Balance was already debited above (conditional UPDATE) — commit the
  // matching withdrawal row + ledger entry together so we never end up with
  // a debited balance but no audit trail for it. If the batch fails between
  // the debit and the INSERT, run a compensating re-credit so the seller's
  // balance doesn't get stranded in the `pending` bucket with no request.
  const withdrawalId = crypto.randomUUID();
  try {
    await database.batch([
      database.prepare(
        `INSERT INTO withdrawal_requests (id, seller_id, amount, bank_account_masked, status)
         VALUES (?1, ?2, ?3, ?4, 'requested')`
      ).bind(withdrawalId, user.id, amountCents, payload.bankAccountMasked),
      prepareLedgerEntry(database, {
        sellerId: user.id,
        type: "withdrawal",
        amount: -amountCents,
        referenceType: "withdrawal",
        referenceId: withdrawalId,
        description: `Withdrawal request R${centsToZarString(amountCents)}`,
      }),
    ]);
  } catch (err) {
    // Compensate: restore available / subtract pending. If this also
    // fails we log loudly — the seller's balance will need manual fix.
    try {
      await database.prepare(
        `UPDATE seller_balances
         SET available_amount = available_amount + ?1,
             pending_amount = MAX(pending_amount - ?1, 0),
             updated_at = CURRENT_TIMESTAMP
         WHERE seller_id = ?2`
      ).bind(amountCents, user.id).run();
    } catch (compensateErr) {
      log("error", "payouts", "withdrawal compensation failed — balance stranded in pending", {
        sellerId: user.id, amountCents, original: String(err), compensate: String(compensateErr),
      });
    }
    throw err;
  }

  const ip = context.req.header("cf-connecting-ip") || "unknown";
  const ua = context.req.header("user-agent") || "";
  await auditLog(database, user.id, "withdrawal_requested", "withdrawal", withdrawalId, `Amount: R${payload.amount}`, ip, ua).catch((err) => {
    log("warn", "payouts", "audit log failed for withdrawal_requested", { withdrawalId, error: String(err) });
  });

  return context.json({ id: withdrawalId, status: "requested", etaBusinessDays: "3-5" }, 201);
});

/* ------------------------------------------------------------------ */
/*  GET /admin/withdrawals — List withdrawal requests (admin)          */
/* ------------------------------------------------------------------ */
payoutsRouter.get("/admin/withdrawals", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const limit = Math.min(Number(context.req.query("limit") || 50), 100);
  const cursor = context.req.query("cursor");
  const status = context.req.query("status");

  let query = `SELECT w.id, w.seller_id, w.amount, w.bank_account_masked, w.status, w.notes,
                      w.created_at, w.updated_at,
                      s.name AS seller_name, s.email AS seller_email,
                      s.bank_details AS seller_bank_details,
                      s.kyc_status AS kyc_status,
                      w.payment_reference
               FROM withdrawal_requests w
               LEFT JOIN sellers s ON s.id = w.seller_id
               WHERE 1=1`;
  const binds: unknown[] = [];
  let bindIdx = 1;

  if (status) {
    query += ` AND w.status = ?${bindIdx}`;
    binds.push(status);
    bindIdx++;
  }
  if (cursor) {
    query += ` AND w.created_at < ?${bindIdx}`;
    binds.push(cursor);
    bindIdx++;
  }

  query += ` ORDER BY w.created_at DESC LIMIT ?${bindIdx}`;
  binds.push(limit + 1);

  const result = await database.prepare(query).bind(...binds).all();
  const rows = result.results || [];
  const hasMore = rows.length > limit;
  const withdrawals = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? String((withdrawals[withdrawals.length - 1] as Record<string, unknown>).created_at) : null;

  return context.json({ withdrawals, nextCursor });
});

payoutsRouter.post("/admin/withdrawals/:id/process", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const id = context.req.param("id");
  const payload = (await context.req.json()) as {
    status: "processing" | "paid" | "rejected";
    notes?: string;
    paymentReference?: string;
  };

  if (!["processing", "paid", "rejected"].includes(payload.status)) {
    return context.json({ error: "Status must be 'processing', 'paid', or 'rejected'." }, 400);
  }

  const withdrawal = await database
    .prepare("SELECT seller_id, amount, status FROM withdrawal_requests WHERE id = ?1")
    .bind(id)
    .first<Record<string, unknown>>();

  if (!withdrawal) return context.json({ error: "Withdrawal request not found." }, 404);

  const currentStatus = String(withdrawal.status);
  // Valid transitions: requested → processing → paid, or requested → rejected, or processing → paid/rejected
  const validTransitions: Record<string, string[]> = {
    requested: ["processing", "paid", "rejected"],
    processing: ["paid", "rejected"],
  };
  if (!validTransitions[currentStatus]?.includes(payload.status)) {
    return context.json({ error: `Cannot transition from '${currentStatus}' to '${payload.status}'.` }, 409);
  }

  // KYC gate: require verified KYC before approving (processing or paid)
  if (payload.status === "processing" || payload.status === "paid") {
    const kyc = await database
      .prepare("SELECT kyc_status FROM sellers WHERE id = ?1")
      .bind(String(withdrawal.seller_id))
      .first<{ kyc_status: string }>();
    if (!kyc || (kyc.kyc_status !== "verified" && kyc.kyc_status !== "approved")) {
      return context.json({ error: "Cannot approve: seller KYC is not verified." }, 400);
    }
  }

  // withdrawal.amount is integer cents; balances and ledger are cents.
  const withdrawalCents = Number(withdrawal.amount);
  const statusUpdate = database.prepare(
    `UPDATE withdrawal_requests
     SET status = ?1, notes = ?2, payment_reference = COALESCE(?3, payment_reference), updated_at = CURRENT_TIMESTAMP
     WHERE id = ?4`
  ).bind(payload.status, payload.notes || null, payload.paymentReference || null, id);

  if (payload.status === "paid") {
    // Atomic: status → paid, balance pending→0, ledger entry.
    await database.batch([
      statusUpdate,
      database.prepare(
        `UPDATE seller_balances SET pending_amount = MAX(pending_amount - ?1, 0), updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2`
      ).bind(withdrawalCents, String(withdrawal.seller_id)),
      prepareLedgerEntry(database, {
        sellerId: String(withdrawal.seller_id),
        type: "withdrawal_paid",
        amount: -withdrawalCents,
        referenceType: "withdrawal",
        referenceId: id,
        description: `Withdrawal paid R${centsToZarString(withdrawalCents)}${payload.paymentReference ? ` (Ref: ${payload.paymentReference})` : ""}`,
      }),
    ]);
  } else if (payload.status === "rejected") {
    // Atomic: status → rejected, balance reversed, ledger reversal.
    await database.batch([
      statusUpdate,
      database.prepare(
        `UPDATE seller_balances SET pending_amount = MAX(pending_amount - ?1, 0), available_amount = available_amount + ?1, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2`
      ).bind(withdrawalCents, String(withdrawal.seller_id)),
      prepareLedgerEntry(database, {
        sellerId: String(withdrawal.seller_id),
        type: "withdrawal_reversal",
        amount: withdrawalCents,
        referenceType: "withdrawal",
        referenceId: id,
        description: `Withdrawal reversed (rejected) R${centsToZarString(withdrawalCents)}`,
      }),
    ]);
  } else {
    // Non-balance-affecting status transitions (processing, etc.)
    await statusUpdate.run();
  }

  const user = getUserContext(context);
  const ip = context.req.header("cf-connecting-ip") || "unknown";
  const ua = context.req.header("user-agent") || "";
  await auditLog(database, user.id, `withdrawal_${payload.status}`, "withdrawal", id, `Status: ${currentStatus} → ${payload.status}`, ip, ua).catch((err) => {
    log("warn", "payouts", "audit log failed for withdrawal status change", { withdrawalId: id, status: payload.status, error: String(err) });
  });

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  GET /seller/withdrawal-history — seller's own withdrawal history   */
/* ------------------------------------------------------------------ */
payoutsRouter.get("/seller/withdrawal-history", async (context) => {
  const authError = requireRole(context, ["seller"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured." }, 503);
  const user = getUserContext(context);

  // Sandbox: return fake withdrawal history
  const sandbox = await getSandboxData(database, user.id);
  if (sandbox?.withdrawalHistory?.length) {
    return context.json({
      withdrawals: sandbox.withdrawalHistory.map((w) => ({
        id: w.id, amount: w.amount, bankAccountMasked: w.bank_account_masked,
        status: w.status, notes: null,
        paymentReference: w.payment_reference || null,
        createdAt: w.created_at, updatedAt: w.created_at,
      })),
    });
  }

  const rows = await database.prepare(
    `SELECT id, amount, bank_account_masked, status, notes, payment_reference, created_at, updated_at
     FROM withdrawal_requests WHERE seller_id = ?1 ORDER BY created_at DESC LIMIT 50`
  ).bind(user.id).all();

  return context.json({
    withdrawals: (rows.results || []).map((r: Record<string, unknown>) => ({
      id: r.id, amount: Number(r.amount), bankAccountMasked: r.bank_account_masked,
      status: String(r.status), notes: r.notes ? String(r.notes) : null,
      paymentReference: r.payment_reference ? String(r.payment_reference) : null,
      createdAt: String(r.created_at), updatedAt: r.updated_at ? String(r.updated_at) : null,
    })),
  });
});

/* ------------------------------------------------------------------ */
/*  V2: Payout via Bank Transfer (requires KYC on sellers table)      */
/* ------------------------------------------------------------------ */
payoutsRouter.post("/payout_requests", async (context) => {
  const authError = requireRole(context, ["seller"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const user = getUserContext(context);
  const payload = await context.req.json<{ amount: number }>();

  // 1. Check if user KYC is approved and has bank details
  const seller = await database
    .prepare(`SELECT kyc_status, bank_details FROM sellers WHERE id = ?1`)
    .bind(user.id)
    .first<Record<string, unknown>>();

  if (!seller || (seller.kyc_status !== "verified" && seller.kyc_status !== "approved")) {
    return context.json({ error: "KYC must be verified to request payout." }, 403);
  }

  if (!seller.bank_details) {
    return context.json({ error: "Bank details must be provided before payout." }, 400);
  }

  // 2. Validate amount
  const minRow = await database
    .prepare(`SELECT value FROM platform_settings WHERE key = 'withdrawal_min_zar'`)
    .first<{ value: string }>();
  const minWithdrawal = Number(minRow?.value || "100");
  if (!payload.amount || payload.amount < minWithdrawal) {
    return context.json({ error: `Minimum withdrawal is R${minWithdrawal}.` }, 400);
  }

  // 3. Check available balance in cents. Storage, comparison, and
  // bind-time values are all cents.
  const balance = await database
    .prepare(`SELECT available_amount FROM seller_balances WHERE seller_id = ?1`)
    .bind(user.id)
    .first<{ available_amount: number }>();

  const availableCents = Number(balance?.available_amount ?? 0);
  const requestedCents = zarToCents(payload.amount);
  if (requestedCents > availableCents) {
    return context.json({ error: `Insufficient balance. Available: R${centsToZarString(availableCents)}` }, 400);
  }

  // 4. Mask bank details for record
  let bankDetails: Record<string, string> = {};
  try {
    bankDetails = JSON.parse(seller.bank_details as string);
  } catch { /* use empty */ }
  const accountNum = bankDetails.account_number || "";
  const maskedAccount = accountNum.length > 4
    ? "****" + accountNum.slice(-4)
    : "****";

  // 5. Insert withdrawal request + deduct balance atomically (all cents).
  const withdrawalId = crypto.randomUUID();
  const newAvailableCents = availableCents - requestedCents;

  await database.batch([
    database
      .prepare(
        `INSERT INTO withdrawal_requests (id, seller_id, amount, bank_account_masked, status)
         VALUES (?1, ?2, ?3, ?4, 'requested')`,
      )
      .bind(withdrawalId, user.id, requestedCents, maskedAccount),
    database
      .prepare(
        `UPDATE seller_balances SET available_amount = ?1, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?2`,
      )
      .bind(newAvailableCents, user.id),
  ]);

  // 6. Record ledger entry
  await addLedgerEntry(database, {
    sellerId: user.id,
    type: "withdrawal",
    amount: -requestedCents,
    referenceType: "withdrawal",
    referenceId: withdrawalId,
    description: `Withdrawal request of R${centsToZarString(requestedCents)} to ${maskedAccount}`,
  });

  return context.json({ ok: true, message: "Payout requested successfully.", withdrawalId });
});

/* ------------------------------------------------------------------ */
/*  POST /admin/release-pending — Release held balances after hold     */
/* ------------------------------------------------------------------ */
payoutsRouter.post("/admin/release-pending", async (context) => {
  const authError = requireRole(context, ["admin"]);
  if (authError) return authError;

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  // Get hold period from platform_settings (default 7 days)
  const holdSetting = await database
    .prepare("SELECT value FROM platform_settings WHERE key = 'hold_period_days'")
    .first<{ value: string }>();
  const holdPeriodDays = Number(holdSetting?.value || "7");

  // Find eligible orders: paid, not yet released, past hold period
  const eligible = await database
    .prepare(`
      SELECT id, seller_id, seller_amount
      FROM orders
      WHERE status = 'paid'
        AND balance_released = 0
        AND julianday('now') - julianday(updated_at) >= ?1
    `)
    .bind(holdPeriodDays)
    .all();

  const rows = (eligible.results || []) as Array<{
    id: string; seller_id: string; seller_amount: number;
  }>;

  let releasedCount = 0;
  let totalAmount = 0;

  for (const order of rows) {
    // Batch: move pending→available AND mark order released atomically.
    // seller_amount is cents; balances are cents — pure integer math.
    try {
      await database.batch([
        database
          .prepare(`
            UPDATE seller_balances
            SET available_amount = available_amount + ?1,
                pending_amount = MAX(pending_amount - ?1, 0),
                updated_at = CURRENT_TIMESTAMP
            WHERE seller_id = ?2
          `)
          .bind(order.seller_amount, order.seller_id),
        database
          .prepare("UPDATE orders SET balance_released = 1 WHERE id = ?1")
          .bind(order.id),
      ]);
    } catch (err) {
      console.error("[release-pending] batch failed for order", order.id, ":", (err as Error)?.message || err);
      continue; // Skip this order, try next — don't abort the whole release
    }

    await addLedgerEntry(database, {
      sellerId: order.seller_id,
      type: "balance_release",
      amount: order.seller_amount, // cents
      referenceType: "order",
      referenceId: order.id,
      description: `Balance released R${centsToZarString(order.seller_amount)}`,
    });

    releasedCount++;
    totalAmount += order.seller_amount; // cents; exact integer accumulation
  }

  return context.json({
    releasedOrders: releasedCount,
    totalAmount: centsToZar(totalAmount),
    totalCents: totalAmount,
    holdPeriodDays,
  });
});

payoutsRouter.get("/bank_details", async (context) => {
  const authError = requireRole(context, ["seller"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);

  const seller = await database
    .prepare("SELECT bank_details FROM sellers WHERE id = ?1")
    .bind(user.id)
    .first<{ bank_details: string | null }>();

  if (!seller?.bank_details) return context.json({ bank_details: null });
  try {
    return context.json({ bank_details: JSON.parse(seller.bank_details) });
  } catch {
    return context.json({ bank_details: null });
  }
});

payoutsRouter.put("/bank_details", async (context) => {
  const authError = requireRole(context, ["seller"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  const user = getUserContext(context);
  const payload = await context.req.json<{ bank_details: string }>();

  await database
    .prepare(`UPDATE sellers SET bank_details = ?1 WHERE id = ?2`)
    .bind(payload.bank_details, user.id)
    .run();

  const ip = context.req.header("cf-connecting-ip") || "unknown";
  const ua = context.req.header("user-agent") || "";
  await auditLog(database, user.id, "bank_details_updated", "seller", user.id, "Bank details changed", ip, ua).catch((err) => {
    log("warn", "payouts", "audit log failed for bank_details_updated", { sellerId: user.id, error: String(err) });
  });

  return context.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/*  AFFILIATE PROGRAM — stats + referral link                          */
/* ------------------------------------------------------------------ */

payoutsRouter.get("/seller/affiliate/stats", async (context) => {
  const authError = requireRole(context, ["seller", "admin"]);
  if (authError) return authError;
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);
  const user = getUserContext(context);
  const siteUrl = (context.env as Record<string, string>).SITE_BASE_URL || "https://www.zomieks.com";

  // Get or create referral code
  let codeRow = await database
    .prepare("SELECT id, code, conversions_count FROM referral_codes WHERE seller_id = ?1 AND active = 1 LIMIT 1")
    .bind(user.id)
    .first<{ id: string; code: string; conversions_count: number }>();

  if (!codeRow) {
    const code = user.id.slice(0, 8).toUpperCase();
    const id = crypto.randomUUID();
    await database
      .prepare("INSERT OR IGNORE INTO referral_codes (id, seller_id, code, active) VALUES (?1, ?2, ?3, 1)")
      .bind(id, user.id, code)
      .run();
    codeRow = { id, code, conversions_count: 0 };
  }

  // Count referred sellers
  const referred = await database
    .prepare("SELECT COUNT(*) as cnt FROM sellers WHERE referred_by_code = ?1")
    .bind(codeRow.code)
    .first<{ cnt: number }>();

  // Count subscribed referrals + total commission earned
  const commissions = await database
    .prepare(
      `SELECT COUNT(*) as cnt, COALESCE(SUM(commission_amount), 0) as total
       FROM referral_commissions WHERE referrer_seller_id = ?1`
    )
    .bind(user.id)
    .first<{ cnt: number; total: number }>();

  // Recent commissions
  const recent = await database
    .prepare(
      `SELECT rc.id, rc.commission_amount, rc.created_at, s.name as referred_name
       FROM referral_commissions rc
       JOIN sellers s ON s.id = rc.referred_seller_id
       WHERE rc.referrer_seller_id = ?1
       ORDER BY rc.created_at DESC LIMIT 10`
    )
    .bind(user.id)
    .all();

  // Get commission flat rate from settings
  const commSetting = await database
    .prepare("SELECT value FROM sys_settings WHERE key = 'affiliate_commission_flat'")
    .first<{ value: string }>();
  const commissionFlat = Number(commSetting?.value) || 150;

  return context.json({
    referralCode: codeRow.code,
    referralLink: `${siteUrl}/register?ref=${codeRow.code}`,
    totalReferred: referred?.cnt ?? 0,
    totalSubscribed: commissions?.cnt ?? 0,
    totalEarnings: commissions?.total ?? 0,
    commissionFlat,
    recentCommissions: (recent.results || []).map((r: Record<string, unknown>) => ({
      id: r.id,
      referredName: r.referred_name,
      amount: r.commission_amount,
      date: r.created_at,
    })),
  });
});
