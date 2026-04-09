import { requireDatabase } from "../db";
import { sendEmail, welcomeEmail, emailVerificationCodeEmail } from "../email";
import {
  hashPassword,
  createJWT,
  createRefreshToken,
  hashToken,
  checkRateLimit,
  isValidEmail,
  sanitizeText,
  verifyTurnstile,
} from "../security";
import { setAuthCookies } from "../cookies";
import { createRouter } from "./types";

/** Slugs reserved for platform routes — reject during registration */
const RESERVED_SLUGS = [
  "admin", "api", "pay", "checkout", "store", "stores",
  "login", "register", "dashboard", "settings", "partner",
  "health", "assets", "static", "www", "mail", "support",
  "help", "billing", "pricing",
];

export const registerRouter = createRouter();

registerRouter.post("/auth/register", async (context) => {
  const database = requireDatabase(context);
  if (!database) {
    return context.json({ error: "D1 database is not configured." }, 503);
  }

  // Rate limit: 3 registrations per IP per hour
  const ip = context.req.header("cf-connecting-ip") || "unknown";
  if (!(await checkRateLimit(`register:${ip}`, 3, 60 * 60 * 1000, context.env.CONFIG_CACHE))) {
    return context.json({ error: "Too many requests. Please try again later." }, 429);
  }

  const body = (await context.req.json()) as {
    name: string;
    email: string;
    password: string;
    storeSlug: string;
    turnstileToken?: string;
  };

  // Verify Cloudflare Turnstile token (skipped if secret key not configured)
  const turnstileValid = await verifyTurnstile(
    body.turnstileToken,
    context.env.TURNSTILE_SECRET_KEY,
    context.req.header("cf-connecting-ip") || undefined,
  );
  if (!turnstileValid) {
    return context.json({ error: "Bot verification failed. Please try again." }, 403);
  }

  if (!body.name?.trim() || !body.email?.trim() || !body.storeSlug?.trim()) {
    return context.json({ error: "Name, email and store URL are required." }, 400);
  }

  if (!body.password || body.password.length < 8) {
    return context.json({ error: "Password must be at least 8 characters." }, 400);
  }
  if (!/[A-Z]/.test(body.password)) {
    return context.json({ error: "Password must contain at least one uppercase letter." }, 400);
  }
  if (!/[0-9]/.test(body.password)) {
    return context.json({ error: "Password must contain at least one number." }, 400);
  }

  const email = body.email.trim().toLowerCase();
  if (!isValidEmail(email)) {
    return context.json({ error: "Please enter a valid email address." }, 400);
  }

  const name = sanitizeText(body.name.trim());
  const slug = body.storeSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "").replace(/^-+|-+$/g, "");
  if (slug.length < 3 || slug.length > 40) {
    return context.json({ error: "Store URL must be 3-40 characters (letters, numbers, hyphens)." }, 400);
  }
  if (/--|^-|-$/.test(slug)) {
    return context.json({ error: "Store URL cannot start/end with hyphens or have consecutive hyphens." }, 400);
  }
  if (RESERVED_SLUGS.includes(slug)) {
    return context.json({ error: "That store URL is reserved. Please choose a different one." }, 400);
  }

  // Check slug uniqueness
  const existing = await database
    .prepare("SELECT id FROM sellers WHERE store_slug = ?1")
    .bind(slug)
    .first();
  if (existing) {
    return context.json({ error: "That store URL is already taken." }, 409);
  }

  // Check email uniqueness
  const emailExists = await database
    .prepare("SELECT id FROM sellers WHERE email = ?1")
    .bind(email)
    .first();
  if (emailExists) {
    return context.json({ error: "An account with this email already exists." }, 409);
  }

  // Hash password
  const passwordHash = await hashPassword(body.password);

  const id = crypto.randomUUID();
  // 6-digit verification code using CSPRNG
  const codeBuf = new Uint32Array(1);
  crypto.getRandomValues(codeBuf);
  const emailVerificationToken = String(100000 + (codeBuf[0] % 900000));

  // Log that a verification code was sent (never log the actual code)
  const siteUrl = String(context.env.SITE_BASE_URL || "");
  if (!siteUrl.includes("zomieks.com")) {
    console.log(`[DEV] Verification code sent for ${email} (check email or DB)`);
  }

  // Batch all registration inserts atomically — prevents orphaned records if any fails
  await database.batch([
    database
      .prepare(
        `INSERT INTO sellers (id, email, role, name, store_slug, password_hash, email_verification_token)
         VALUES (?1, ?2, 'seller', ?3, ?4, ?5, ?6)`
      )
      .bind(id, email, name, slug, passwordHash, emailVerificationToken),
    database
      .prepare(
        `INSERT OR IGNORE INTO seller_subscriptions (seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit)
         VALUES (?1, 'free', 'active', 'monthly', 0, 5)`
      )
      .bind(id),
    database
      .prepare(
        `INSERT OR IGNORE INTO storefront_settings (seller_id, menu_json, banner_json, products_json, footer_json)
         VALUES (?1, ?2, ?3, ?4, ?5)`
      )
      .bind(
        id,
        JSON.stringify({ title: name, links: ["Home", "Products", "Track Order"] }),
        JSON.stringify({ heading: "Welcome to " + name + "!", imageUrl: null }),
        JSON.stringify({ layout: "grid", showReviews: false }),
        JSON.stringify({ trackOrderEnabled: true, socialLinks: [], layoutBgColor: "#111827", layoutTextColor: "#ffffff" })
      ),
  ]);

  // Issue JWT + refresh token
  const jwtSecret = context.env.JWT_SECRET;
  if (!jwtSecret) return context.json({ error: "Server misconfiguration." }, 500);
  const token = await createJWT({ sub: id, role: "seller", email, name, storeSlug: slug }, jwtSecret);
  const refreshToken = await createRefreshToken({ sub: id, role: "seller" }, jwtSecret);

  // Store refresh token hash for rotation/revocation
  const tokenHash = await hashToken(refreshToken);
  const tokenId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  await database
    .prepare("INSERT INTO refresh_tokens (id, user_id, user_type, token_hash, expires_at) VALUES (?1, ?2, 'seller', ?3, ?4)")
    .bind(tokenId, id, tokenHash, expiresAt)
    .run();

  // Send verification code FIRST (lightweight email, fastest delivery)
  const verifyEmail = emailVerificationCodeEmail(name, emailVerificationToken);
  verifyEmail.to = email;
  context.executionCtx.waitUntil(
    sendEmail(verifyEmail, context.env.RESEND_API_KEY).catch((err) => console.error("[auth:register] verify email failed:", err?.message || err))
  );

  // Send welcome email AFTER a short delay so it doesn't compete with verification
  const welcome = welcomeEmail(name);
  welcome.to = email;
  context.executionCtx.waitUntil(
    new Promise((r) => setTimeout(r, 3000)).then(() =>
      sendEmail(welcome, context.env.RESEND_API_KEY).catch((err) => console.error("[auth:register] welcome email failed:", err?.message || err))
    )
  );

  setAuthCookies(context, token, refreshToken);
  return context.json({
    user: { id, email, role: "seller", name, storeSlug: slug, isEmailVerified: false },
    token,
    refreshToken,
  }, 201);
});
