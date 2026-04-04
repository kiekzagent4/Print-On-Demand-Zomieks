import { requireDatabase } from "../db";
import { getUserContext } from "../auth";
import { clearAuthCookies } from "../cookies";
import { createRouter } from "./types";

export const logoutRouter = createRouter();

/** Revoke all refresh tokens for the current user */
logoutRouter.post("/auth/logout", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  const user = getUserContext(context);
  if (!user?.id || user.id === "guest-user") {
    return context.json({ ok: true }); // nothing to revoke
  }

  // Revoke all active refresh tokens for this user
  await database
    .prepare("UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE user_id = ?1 AND revoked_at IS NULL")
    .bind(user.id)
    .run();

  clearAuthCookies(context);
  return context.json({ ok: true });
});
