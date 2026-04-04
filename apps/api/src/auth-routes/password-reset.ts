import { requireDatabase } from "../db";
import { sendEmail, passwordResetEmail } from "../email";
import { hashPassword, checkRateLimit } from "../security";
import { createRouter } from "./types";

export const passwordResetRouter = createRouter();

passwordResetRouter.post("/auth/forgot-password", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  // Rate limit: 3 forgot-password requests per IP per 15 minutes
  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!(await checkRateLimit(`forgot-pw:${ip}`, 3, 15 * 60 * 1000, context.env.CONFIG_CACHE))) {
    return context.json({ error: "Too many reset requests. Please wait 15 minutes." }, 429);
  }

  const body = (await context.req.json()) as { email?: string };
  if (!body.email?.trim()) {
    return context.json({ error: "Email is required." }, 400);
  }

  const email = body.email.trim().toLowerCase();
  const seller = await database
    .prepare("SELECT id, name FROM sellers WHERE email = ?1")
    .bind(email)
    .first<{ id: string; name: string }>();

  if (seller) {
    const token = crypto.randomUUID();
    const expires = new Date(Date.now() + 1000 * 60 * 60).toISOString(); // 1 hour

    await database
      .prepare("UPDATE sellers SET reset_token = ?1, reset_token_expires = ?2 WHERE id = ?3")
      .bind(token, expires, seller.id)
      .run();

    const siteBase = String((context.env as unknown as Record<string, string>).SITE_BASE_URL || "")
      || context.req.header("origin")
      || context.req.header("referer")?.replace(/\/[^/]*$/, "")
      || "https://www.zomieks.com";
    const origin = siteBase.replace(/\/$/, "");
    const resetUrl = `${origin}/reset-password?token=${token}`;
    const resetEmail = passwordResetEmail(seller.name || "there", resetUrl);
    resetEmail.to = email;
    context.executionCtx.waitUntil(
      sendEmail(resetEmail, context.env.RESEND_API_KEY).catch((err) => console.error("[auth:password-reset] email failed:", err?.message || err))
    );
  }

  return context.json({ ok: true, message: "If that email is registered, we've sent a reset link." });
});

passwordResetRouter.post("/auth/reset-password", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  const body = (await context.req.json()) as { token?: string; newPassword?: string };
  if (!body.token || !body.newPassword || body.newPassword.length < 8) {
    return context.json({ error: "Invalid token or password too short (min 8 chars)." }, 400);
  }
  if (!/[A-Z]/.test(body.newPassword)) {
    return context.json({ error: "Password must contain at least one uppercase letter." }, 400);
  }
  if (!/[0-9]/.test(body.newPassword)) {
    return context.json({ error: "Password must contain at least one number." }, 400);
  }

  const seller = await database
    .prepare("SELECT id FROM sellers WHERE reset_token = ?1 AND reset_token_expires > CURRENT_TIMESTAMP")
    .bind(body.token)
    .first<Record<string, unknown>>();

  if (!seller) {
    return context.json({ error: "Invalid or expired token." }, 400);
  }

  const passwordHash = await hashPassword(body.newPassword);

  await database
    .prepare("UPDATE sellers SET password_hash = ?1, reset_token = NULL, reset_token_expires = NULL WHERE id = ?2")
    .bind(passwordHash, seller.id)
    .run();

  // Revoke all refresh tokens on password change
  await database
    .prepare("UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE user_id = ?1 AND revoked_at IS NULL")
    .bind(String(seller.id))
    .run();

  return context.json({ ok: true, message: "Password has been reset successfully." });
});
