import { requireDatabase } from "../db";
import { createJWT, createRefreshToken, verifyRefreshToken, hashToken } from "../security";
import { setAuthCookies, getRefreshTokenFromCookie } from "../cookies";
import { createRouter } from "./types";

export const refreshRouter = createRouter();

refreshRouter.post("/auth/refresh", async (context) => {
  const jwtSecret = context.env.JWT_SECRET;
  if (!jwtSecret) return context.json({ error: "Server misconfiguration." }, 500);

  // Accept refresh token from JSON body or HttpOnly cookie
  let rawRefreshToken: string | undefined;
  try {
    const body = (await context.req.json()) as { refreshToken?: string };
    rawRefreshToken = body.refreshToken || undefined;
  } catch {
    // No JSON body — try cookie
  }
  if (!rawRefreshToken) {
    rawRefreshToken = getRefreshTokenFromCookie(context);
  }
  if (!rawRefreshToken) {
    return context.json({ error: "Refresh token is required." }, 400);
  }

  const payload = await verifyRefreshToken(rawRefreshToken, jwtSecret);
  if (!payload) {
    return context.json({ error: "Invalid or expired refresh token." }, 401);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  // Verify the refresh token exists in the DB and is not revoked
  const incomingHash = await hashToken(rawRefreshToken);
  const storedToken = await database
    .prepare("SELECT id, revoked_at FROM refresh_tokens WHERE token_hash = ?1 AND user_id = ?2")
    .bind(incomingHash, payload.sub)
    .first<Record<string, unknown>>();

  if (storedToken?.revoked_at) {
    // Token was revoked — possible replay attack; revoke ALL tokens for this user
    await database
      .prepare("UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE user_id = ?1 AND revoked_at IS NULL")
      .bind(payload.sub)
      .run();
    console.warn("[auth:refresh] Revoked token reuse detected — revoking all tokens for user:", payload.sub);
    return context.json({ error: "Session has been revoked. Please log in again." }, 401);
  }

  if (!storedToken) {
    // Grace period: token not in DB (pre-migration) — accept but log warning
    console.warn("[auth:refresh] Token not in DB (pre-migration?) — accepting with grace for user:", payload.sub);
  } else {
    // Revoke the old token (rotation)
    await database
      .prepare("UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE id = ?1")
      .bind(String(storedToken.id))
      .run();
  }

  // Look up the user to get full profile for the new access token
  const userType = payload.role === "admin" ? "admin" : "seller";

  if (payload.role === "admin") {
    const admin = await database
      .prepare("SELECT id, email FROM admin_users WHERE id = ?1")
      .bind(payload.sub)
      .first<Record<string, unknown>>();
    if (!admin) return context.json({ error: "User not found." }, 401);

    const token = await createJWT(
      { sub: String(admin.id), role: "admin", email: String(admin.email), name: "Admin" },
      jwtSecret,
    );

    // Issue new rotated refresh token
    const newRefreshToken = await createRefreshToken({ sub: String(admin.id), role: "admin" }, jwtSecret);
    const newHash = await hashToken(newRefreshToken);
    const tokenId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    await database
      .prepare("INSERT INTO refresh_tokens (id, user_id, user_type, token_hash, expires_at) VALUES (?1, ?2, ?3, ?4, ?5)")
      .bind(tokenId, String(admin.id), "admin", newHash, expiresAt)
      .run();

    setAuthCookies(context, token, newRefreshToken);
    return context.json({ token, refreshToken: newRefreshToken });
  }

  // Seller refresh
  const seller = await database
    .prepare("SELECT id, email, name, store_slug FROM sellers WHERE id = ?1")
    .bind(payload.sub)
    .first<Record<string, unknown>>();
  if (!seller) return context.json({ error: "User not found." }, 401);

  const token = await createJWT(
    {
      sub: String(seller.id),
      role: "seller",
      email: String(seller.email),
      name: String(seller.name || seller.email),
      storeSlug: seller.store_slug ? String(seller.store_slug) : undefined,
    },
    jwtSecret,
  );

  // Issue new rotated refresh token
  const newRefreshToken = await createRefreshToken({ sub: String(seller.id), role: "seller" }, jwtSecret);
  const newHash = await hashToken(newRefreshToken);
  const tokenId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  await database
    .prepare("INSERT INTO refresh_tokens (id, user_id, user_type, token_hash, expires_at) VALUES (?1, ?2, ?3, ?4, ?5)")
    .bind(tokenId, String(seller.id), "seller", newHash, expiresAt)
    .run();

  setAuthCookies(context, token, newRefreshToken);
  return context.json({ token, refreshToken: newRefreshToken });
});
