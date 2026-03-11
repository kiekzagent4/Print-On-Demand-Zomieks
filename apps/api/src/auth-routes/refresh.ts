import { requireDatabase } from "../db";
import { createJWT, verifyRefreshToken } from "../security";
import { createRouter } from "./types";

export const refreshRouter = createRouter();

refreshRouter.post("/auth/refresh", async (context) => {
  const jwtSecret = context.env.JWT_SECRET;
  if (!jwtSecret) return context.json({ error: "Server misconfiguration." }, 500);

  const body = (await context.req.json()) as { refreshToken: string };
  if (!body.refreshToken) {
    return context.json({ error: "Refresh token is required." }, 400);
  }

  const payload = await verifyRefreshToken(body.refreshToken, jwtSecret);
  if (!payload) {
    return context.json({ error: "Invalid or expired refresh token." }, 401);
  }

  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  // Look up the user to get full profile for the new access token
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
    return context.json({ token });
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
  return context.json({ token });
});
