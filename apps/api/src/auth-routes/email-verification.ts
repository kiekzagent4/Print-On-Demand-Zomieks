import { getUserContext } from "../auth";
import { requireDatabase } from "../db";
import { sendEmail, emailVerificationEmail } from "../email";
import { createRouter } from "./types";

export const emailVerificationRouter = createRouter();

/**
 * POST /auth/resend-verification
 * Generates a new verification token, saves it to DB, and sends the email.
 */
emailVerificationRouter.post("/auth/resend-verification", async (context) => {
  const user = getUserContext(context);
  if (!user || user.role !== "seller") {
    return context.json({ error: "Unauthorized" }, 401);
  }

  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  // Fetch seller info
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

  // Generate a secure token
  const token = crypto.randomUUID() + "-" + crypto.randomUUID();

  // Store the token in the database
  await database
    .prepare("UPDATE sellers SET email_verification_token = ?1 WHERE id = ?2")
    .bind(token, user.id)
    .run();

  // Build verification URL
  const siteBase = context.env.SITE_BASE_URL || "https://www.zomieks.com";
  const verifyUrl = `${siteBase}/verify-email?token=${encodeURIComponent(token)}`;

  // Send verification email
  const emailPayload = emailVerificationEmail(seller.name || "there", verifyUrl);
  emailPayload.to = seller.email;
  context.executionCtx.waitUntil(
    sendEmail(emailPayload, context.env.RESEND_API_KEY).catch((err) =>
      console.error("[auth:resend-verification] email failed:", err?.message || err)
    )
  );

  return context.json({ ok: true });
});

/**
 * GET /auth/verify-email?token=xxx
 * Validates the token and marks the email as verified.
 * Redirects to the dashboard with a success/error query param.
 */
emailVerificationRouter.get("/auth/verify-email", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const token = context.req.query("token");
  if (!token || token.length < 10) {
    const siteBase = context.env.SITE_BASE_URL || "https://www.zomieks.com";
    return context.redirect(
      `${siteBase}/dashboard?emailVerified=error&msg=${encodeURIComponent("Invalid or expired verification link.")}`
    );
  }

  // Look up the seller by token
  const seller = await database
    .prepare("SELECT id, is_email_verified FROM sellers WHERE email_verification_token = ?1")
    .bind(token)
    .first<{ id: string; is_email_verified: number }>();

  const siteBase = context.env.SITE_BASE_URL || "https://www.zomieks.com";

  if (!seller) {
    return context.redirect(
      `${siteBase}/dashboard?emailVerified=error&msg=${encodeURIComponent("Invalid or expired verification link.")}`
    );
  }

  if (seller.is_email_verified) {
    return context.redirect(`${siteBase}/dashboard?emailVerified=already`);
  }

  // Mark as verified and clear the token
  await database
    .prepare("UPDATE sellers SET is_email_verified = 1, email_verification_token = NULL WHERE id = ?1")
    .bind(seller.id)
    .run();

  return context.redirect(`${siteBase}/dashboard?emailVerified=success`);
});
