import { requireDatabase } from "../db";
import { createJWT, createRefreshToken, hashToken } from "../security";
import { setAuthCookies } from "../cookies";
import { sendEmail, welcomeEmail } from "../email";
import { createRouter } from "./types";

export const googleAuthRouter = createRouter();

/**
 * POST /auth/google
 * Verify a Google ID token and sign in or create a seller account.
 * The frontend obtains the ID token via Google Sign-In (GSI).
 */
googleAuthRouter.post("/auth/google", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const jwtSecret = context.env.JWT_SECRET;
  if (!jwtSecret) return context.json({ error: "Server misconfiguration." }, 500);

  const body = await context.req.json<{ credential?: string }>().catch(() => ({} as { credential?: string }));
  if (!body.credential) {
    return context.json({ error: "Google credential is required." }, 400);
  }

  // Verify the Google ID token via Google's tokeninfo endpoint
  const googleRes = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(body.credential)}`,
    { signal: AbortSignal.timeout(10_000) },
  );
  if (!googleRes.ok) {
    return context.json({ error: "Invalid Google credential." }, 401);
  }

  const googleUser = await googleRes.json() as {
    sub: string;
    email: string;
    email_verified: string;
    name: string;
    picture?: string;
    aud: string;
  };

  // Verify the token was issued for our app
  const expectedClientId = context.env.GOOGLE_CLIENT_ID;
  if (expectedClientId && googleUser.aud !== expectedClientId) {
    return context.json({ error: "Invalid Google credential (audience mismatch)." }, 401);
  }

  if (!googleUser.email) {
    return context.json({ error: "Google account has no email." }, 400);
  }

  const email = googleUser.email.toLowerCase();
  const name = googleUser.name || email.split("@")[0];

  // Check if a seller with this email already exists
  const existing = await database
    .prepare("SELECT id, email, name, store_slug, is_email_verified FROM sellers WHERE email = ?1")
    .bind(email)
    .first<Record<string, unknown>>();

  let userId: string;
  let storeSlug: string | undefined;
  let isNew = false;

  if (existing) {
    // Existing user — sign them in
    userId = String(existing.id);
    storeSlug = existing.store_slug ? String(existing.store_slug) : undefined;

    // Auto-verify email if Google says it's verified
    if (!existing.is_email_verified && googleUser.email_verified === "true") {
      await database
        .prepare("UPDATE sellers SET is_email_verified = 1, email_verification_token = NULL WHERE id = ?1")
        .bind(userId)
        .run();
    }
  } else {
    // New user — create account
    userId = crypto.randomUUID();
    const slug = email.split("@")[0].replace(/[^a-z0-9-]/g, "").slice(0, 30) || `store-${userId.slice(0, 8)}`;
    storeSlug = slug;
    isNew = true;

    // Check slug uniqueness
    const slugExists = await database.prepare("SELECT id FROM sellers WHERE store_slug = ?1").bind(slug).first();
    const finalSlug = slugExists ? `${slug}-${userId.slice(0, 6)}` : slug;
    storeSlug = finalSlug;

    await database.batch([
      database
        .prepare(
          `INSERT INTO sellers (id, email, role, name, store_slug, is_email_verified)
           VALUES (?1, ?2, 'seller', ?3, ?4, 1)`
        )
        .bind(userId, email, name, finalSlug),
      database
        .prepare(
          `INSERT OR IGNORE INTO seller_subscriptions (seller_id, plan_code, status, billing_cycle, amount_zar, listing_limit)
           VALUES (?1, 'free', 'active', 'monthly', 0, 5)`
        )
        .bind(userId),
      database
        .prepare(
          `INSERT OR IGNORE INTO storefront_settings (seller_id, menu_json, banner_json, products_json, footer_json)
           VALUES (?1, ?2, ?3, ?4, ?5)`
        )
        .bind(
          userId,
          JSON.stringify({ title: name, links: ["Home", "Products", "Track Order"] }),
          JSON.stringify({ heading: "Welcome to " + name + "!", imageUrl: null }),
          JSON.stringify({ layout: "grid", showReviews: false }),
          JSON.stringify({ trackOrderEnabled: true, socialLinks: [], layoutBgColor: "#111827", layoutTextColor: "#ffffff" })
        ),
    ]);

    // Send welcome email (non-blocking)
    const welcome = welcomeEmail(name);
    welcome.to = email;
    context.executionCtx.waitUntil(
      sendEmail(welcome, context.env.RESEND_API_KEY).catch((err) =>
        console.error("[auth:google] welcome email failed:", err?.message || err)
      )
    );
  }

  // Issue JWT + refresh token
  const token = await createJWT(
    { sub: userId, role: "seller", email, name, storeSlug },
    jwtSecret,
  );
  const refreshToken = await createRefreshToken({ sub: userId, role: "seller" }, jwtSecret);

  // Store refresh token hash
  const tokenHash = await hashToken(refreshToken);
  const tokenId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  await database
    .prepare("INSERT INTO refresh_tokens (id, user_id, user_type, token_hash, expires_at) VALUES (?1, ?2, 'seller', ?3, ?4)")
    .bind(tokenId, userId, tokenHash, expiresAt)
    .run();

  setAuthCookies(context, token, refreshToken);

  return context.json({
    user: { id: userId, email, role: "seller", name, storeSlug, isEmailVerified: true },
    token,
    refreshToken,
    isNewAccount: isNew,
  });
});
