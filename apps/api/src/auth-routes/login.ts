import { requireDatabase } from "../db";
import {
  hashPassword,
  verifyPassword,
  needsRehash,
  createJWT,
  createRefreshToken,
  hashToken,
  checkRateLimit,
  auditLog,
  verifyTurnstile,
} from "../security";
import { setAuthCookies } from "../cookies";
import { createRouter } from "./types";

export const loginRouter = createRouter();

/* ------------------------------------------------------------------ */
/* Auth: Seller login                                                  */
/* ------------------------------------------------------------------ */
loginRouter.post("/auth/login", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  // Rate limit: 5 login attempts per IP per 15 minutes (relaxed in dev for E2E tests)
  const ip = context.req.header("cf-connecting-ip") || context.req.header("x-forwarded-for")?.split(",")[0]?.trim() || context.req.header("x-real-ip") || "unknown";
  const isDevMode = context.env.ENABLE_DEV_HTTP_ROUTES === "true";
  if (!(await checkRateLimit(`login:${ip}`, isDevMode ? 50 : 5, 15 * 60 * 1000, context.env.CONFIG_CACHE))) {
    return context.json({ error: "Too many login attempts. Please wait 15 minutes." }, 429);
  }

  const body = (await context.req.json()) as { email: string; password: string; turnstileToken?: string };

  // Verify Cloudflare Turnstile token (skipped if secret key not configured)
  const turnstileValid = await verifyTurnstile(
    body.turnstileToken,
    context.env.TURNSTILE_SECRET_KEY,
    context.req.header("cf-connecting-ip") || undefined,
  );
  if (!turnstileValid) {
    return context.json({ error: "Bot verification failed. Please try again." }, 403);
  }

  if (!body.email?.trim()) {
    return context.json({ error: "Email is required." }, 400);
  }

  const seller = await database
    .prepare("SELECT id, email, name, store_slug, password_hash, is_email_verified FROM sellers WHERE email = ?1")
    .bind(body.email.trim().toLowerCase())
    .first<Record<string, unknown>>();

  if (!seller) {
    // Timing-safe: run a dummy hash to equalize response time with valid-user path
    await verifyPassword(body.password || "", "pbkdf2:100000:00000000000000000000000000000000:0000000000000000000000000000000000000000000000000000000000000000");
    return context.json({ error: "Invalid email or password." }, 401);
  }

  // Verify password if hash exists, otherwise allow first-login auto-hash
  const storedHash = seller.password_hash ? String(seller.password_hash) : null;
  if (storedHash) {
    if (!body.password) {
      return context.json({ error: "Password is required." }, 400);
    }
    const valid = await verifyPassword(body.password, storedHash);
    if (!valid) {
      return context.json({ error: "Invalid email or password." }, 401);
    }
    // Silent upgrade: if the stored hash is a legacy PBKDF2 entry, re-hash with
    // the current algorithm (Argon2id) and write back. Best-effort — failures
    // here must NOT block the login.
    if (needsRehash(storedHash)) {
      try {
        const upgraded = await hashPassword(body.password);
        await database
          .prepare("UPDATE sellers SET password_hash = ?1 WHERE id = ?2")
          .bind(upgraded, String(seller.id))
          .run();
      } catch (err) {
        console.warn(`[security] silent rehash failed for seller ${String(seller.id)}:`, (err as Error)?.message);
      }
    }
  } else if (body.password) {
    // No hash stored — only allow auto-hash in dev (seed compat)
    const siteUrl = context.env.SITE_BASE_URL || "";
    if (siteUrl.includes("zomieks.com")) {
      return context.json({ error: "Account requires password reset. Please use the forgot password flow." }, 401);
    }
    const hashed = await hashPassword(body.password);
    await database
      .prepare("UPDATE sellers SET password_hash = ?1 WHERE id = ?2")
      .bind(hashed, String(seller.id))
      .run();
  }

  const userData = {
    id: String(seller.id),
    email: String(seller.email),
    role: "seller" as const,
    name: String(seller.name || seller.email),
    storeSlug: seller.store_slug ? String(seller.store_slug) : undefined,
    isEmailVerified: !!seller.is_email_verified,
  };

  // Issue JWT + refresh token
  const jwtSecret = context.env.JWT_SECRET;
  if (!jwtSecret) return context.json({ error: "Server misconfiguration." }, 500);
  const token = await createJWT(
    { sub: userData.id, role: "seller", email: userData.email, name: userData.name, storeSlug: userData.storeSlug },
    jwtSecret,
  );
  const refreshToken = await createRefreshToken({ sub: userData.id, role: "seller" }, jwtSecret);

  // Store refresh token hash for rotation/revocation
  const tokenHash = await hashToken(refreshToken);
  const tokenId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  await database
    .prepare("INSERT INTO refresh_tokens (id, user_id, user_type, token_hash, expires_at) VALUES (?1, ?2, 'seller', ?3, ?4)")
    .bind(tokenId, userData.id, tokenHash, expiresAt)
    .run();

  setAuthCookies(context, token, refreshToken);
  return context.json({ user: userData, token, refreshToken });
});

/* ------------------------------------------------------------------ */
/* Auth: Admin login (separate, with passphrase)                       */
/* ------------------------------------------------------------------ */
loginRouter.post("/admin/auth/login", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  // Rate limit: 5 admin login attempts per IP per minute (relaxed in dev for E2E tests)
  const ip = context.req.header("cf-connecting-ip") || context.req.header("x-forwarded-for")?.split(",")[0]?.trim() || context.req.header("x-real-ip") || "unknown";
  const isDevMode = context.env.ENABLE_DEV_HTTP_ROUTES === "true";
  if (!(await checkRateLimit(`admin-login:${ip}`, isDevMode ? 50 : 5, 60_000, context.env.CONFIG_CACHE))) {
    return context.json({ error: "Too many login attempts. Please wait." }, 429);
  }

  const body = (await context.req.json()) as { email: string; passphrase: string };
  if (!body.email?.trim() || !body.passphrase?.trim()) {
    return context.json({ error: "Email and passphrase are required." }, 400);
  }

  // Try hashed passphrase first, fall back to plain text for migration
  const admin = await database
    .prepare("SELECT id, email, passphrase, passphrase_hash FROM admin_users WHERE email = ?1")
    .bind(body.email.trim().toLowerCase())
    .first<Record<string, unknown>>();

  if (!admin) {
    // Timing-safe: run a dummy verify to equalize response time with valid-user path
    await verifyPassword(body.passphrase || "", "pbkdf2:100000:00000000000000000000000000000000:0000000000000000000000000000000000000000000000000000000000000000");
    return context.json({ error: "Invalid admin credentials." }, 401);
  }

  let authenticated = false;
  const storedHash = admin.passphrase_hash ? String(admin.passphrase_hash) : null;
  if (storedHash) {
    authenticated = await verifyPassword(body.passphrase, storedHash);
    // Silent upgrade for legacy PBKDF2 admin hashes — best-effort, never blocks.
    if (authenticated && needsRehash(storedHash)) {
      try {
        const upgraded = await hashPassword(body.passphrase);
        await database
          .prepare("UPDATE admin_users SET passphrase_hash = ?1 WHERE id = ?2")
          .bind(upgraded, String(admin.id))
          .run();
      } catch (err) {
        console.warn(`[security] silent rehash failed for admin ${String(admin.id)}:`, (err as Error)?.message);
      }
    }
  } else {
    // Auto-migrate: hash the stored plaintext first, then verify securely
    const plaintext = admin.passphrase ? String(admin.passphrase) : null;
    if (plaintext) {
      // Hash the stored plaintext to compare securely (never compare plaintext directly)
      const hashedPlaintext = await hashPassword(plaintext);
      authenticated = await verifyPassword(body.passphrase, hashedPlaintext);
      if (authenticated) {
        // Persist the hash and clear plaintext so this migration only happens once
        const permanentHash = await hashPassword(body.passphrase);
        await database
          .prepare("UPDATE admin_users SET passphrase_hash = ?1, passphrase = '' WHERE id = ?2")
          .bind(permanentHash, String(admin.id))
          .run();
        console.warn(`[security] Auto-migrated admin ${String(admin.id)} from plaintext to hashed passphrase`);
      }
    }
  }

  if (!authenticated) {
    return context.json({ error: "Invalid admin credentials." }, 401);
  }

  // Issue JWT + refresh token
  const jwtSecret = context.env.JWT_SECRET;
  if (!jwtSecret) return context.json({ error: "Server misconfiguration." }, 500);
  const token = await createJWT(
    { sub: String(admin.id), role: "admin", email: String(admin.email), name: "Admin" },
    jwtSecret,
  );
  const refreshToken = await createRefreshToken({ sub: String(admin.id), role: "admin" }, jwtSecret);

  // Store refresh token hash for rotation/revocation
  const adminTokenHash = await hashToken(refreshToken);
  const adminTokenId = crypto.randomUUID();
  const adminExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  await database
    .prepare("INSERT INTO refresh_tokens (id, user_id, user_type, token_hash, expires_at) VALUES (?1, ?2, 'admin', ?3, ?4)")
    .bind(adminTokenId, String(admin.id), adminTokenHash, adminExpiresAt)
    .run();

  setAuthCookies(context, token, refreshToken);

  // Audit log
  await auditLog(database, String(admin.id), "admin_login", "admin", String(admin.id));

  return context.json({
    user: {
      id: String(admin.id),
      email: String(admin.email),
      role: "admin",
      name: String(admin.name || "Admin"),
    },
    token,
    refreshToken,
  });
});
