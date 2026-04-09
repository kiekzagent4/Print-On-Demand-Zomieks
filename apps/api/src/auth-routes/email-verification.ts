import { getUserContext } from "../auth";
import { requireDatabase } from "../db";
import { sendEmail, emailVerificationCodeEmail } from "../email";
import { checkRateLimit } from "../security";
import { createRouter } from "./types";

export const emailVerificationRouter = createRouter();

/**
 * POST /auth/resend-verification
 * Generates a new 6-digit verification code, saves it to DB, and sends the email.
 */
emailVerificationRouter.post("/auth/resend-verification", async (context) => {
  const user = getUserContext(context);
  if (!user || user.role !== "seller") {
    return context.json({ error: "Unauthorized" }, 401);
  }

  // Rate limit: 1 resend per 60 seconds per user
  if (!(await checkRateLimit(`resend-verify:${user.id}`, 1))) {
    return context.json({ error: "Please wait 60 seconds before requesting another code." }, 429);
  }

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const seller = await database
    .prepare("SELECT id, email, name, is_email_verified FROM sellers WHERE id = ?1")
    .bind(user.id)
    .first<{ id: string; email: string; name: string; is_email_verified: number }>();

  if (!seller) {
    return context.json({ error: "Account not found." }, 404);
  }

  if (seller.is_email_verified) {
    return context.json({ error: "Email is already verified." }, 400);
  }

  // Generate 6-digit code using CSPRNG
  const codeBuf = new Uint32Array(1);
  crypto.getRandomValues(codeBuf);
  const code = String(100000 + (codeBuf[0] % 900000));

  await database
    .prepare("UPDATE sellers SET email_verification_token = ?1 WHERE id = ?2")
    .bind(code, user.id)
    .run();

  // Log that a verification code was sent (never log the actual code)
  const siteUrl = String(context.env.SITE_BASE_URL || "");
  if (!siteUrl.includes("zomieks.com")) {
    console.log(`[DEV] Verification code sent for ${seller.email} (check email or DB)`);
  }

  const emailPayload = emailVerificationCodeEmail(seller.name || "there", code);
  emailPayload.to = seller.email;
  context.executionCtx.waitUntil(
    sendEmail(emailPayload, context.env.RESEND_API_KEY).catch((err) =>
      console.error("[auth:resend-verification] email failed:", err?.message || err)
    )
  );

  return context.json({ ok: true });
});

/**
 * POST /auth/verify-code
 * Validates a 6-digit code and marks email as verified.
 */
emailVerificationRouter.post("/auth/verify-code", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const body = await context.req.json<{ code?: string }>().catch(() => ({} as { code?: string }));
  const code = body.code?.trim();
  if (!code || code.length !== 6) {
    return context.json({ error: "Please enter a valid 6-digit code.", emailVerified: "error" }, 400);
  }

  const seller = await database
    .prepare("SELECT id, is_email_verified FROM sellers WHERE email_verification_token = ?1")
    .bind(code)
    .first<{ id: string; is_email_verified: number }>();

  if (!seller) {
    return context.json({ error: "Invalid or expired code.", emailVerified: "error" }, 400);
  }

  if (seller.is_email_verified) {
    return context.json({ ok: true, emailVerified: "already" });
  }

  await database
    .prepare("UPDATE sellers SET is_email_verified = 1, email_verification_token = NULL WHERE id = ?1")
    .bind(seller.id)
    .run();

  return context.json({ ok: true, emailVerified: "success" });
});

/**
 * GET /auth/verify-email?token=xxx
 * Legacy link-based verification (still works for old emails).
 */
emailVerificationRouter.get("/auth/verify-email", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const token = context.req.query("token");
  if (!token || token.length < 6) {
    return context.json({ error: "Invalid or expired verification link.", emailVerified: "error" }, 400);
  }

  const seller = await database
    .prepare("SELECT id, is_email_verified FROM sellers WHERE email_verification_token = ?1")
    .bind(token)
    .first<{ id: string; is_email_verified: number }>();

  if (!seller) {
    return context.json({ error: "Invalid or expired verification link.", emailVerified: "error" }, 400);
  }

  if (seller.is_email_verified) {
    return context.json({ ok: true, emailVerified: "already" });
  }

  await database
    .prepare("UPDATE sellers SET is_email_verified = 1, email_verification_token = NULL WHERE id = ?1")
    .bind(seller.id)
    .run();

  return context.json({ ok: true, emailVerified: "success" });
});

/**
 * POST /auth/dev-verify — Dev-only: auto-verify the current user's email.
 * Blocked in production.
 */
emailVerificationRouter.post("/auth/dev-verify", async (context) => {
  const siteUrl = String(context.env.SITE_BASE_URL || "");
  if (siteUrl.includes("zomieks.com")) {
    return context.json({ error: "Not available in production." }, 403);
  }

  const user = getUserContext(context);
  if (!user || user.role !== "seller") {
    return context.json({ error: "Unauthorized" }, 401);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "DB not configured" }, 503);

  await database
    .prepare("UPDATE sellers SET is_email_verified = 1, email_verification_token = NULL WHERE id = ?1")
    .bind(user.id)
    .run();

  console.log("[DEV] Auto-verified email for user");
  return context.json({ ok: true, emailVerified: "success" });
});
