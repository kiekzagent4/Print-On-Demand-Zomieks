import { requireDatabase } from "../db";
import { getUserContext } from "../auth";
import { clearAuthCookies } from "../cookies";
import { createRouter } from "./types";

export const logoutRouter = createRouter();

/**
 * POST /auth/logout
 *
 * ALWAYS clears the session + refresh HttpOnly cookies via Set-Cookie headers,
 * even when the caller is unauthenticated or shows up as guest. The previous
 * implementation early-returned on a guest-user check without clearing, which
 * left a subtle live-cookie state: if the 1-hour access token had expired but
 * the 7-day refresh cookie was still valid, getUserContext() would return guest
 * → server replied 200 OK without any clearing header → client navigated to
 * /login → AuthContext's next session check swapped the refresh in for a fresh
 * access token and silently logged the user back in. The correct contract for
 * /auth/logout is: a 200 response MUST mean the caller is now logged out.
 *
 * If we successfully identified the user, we also revoke their active refresh
 * tokens in D1 so the session can never resurrect after the client cookie
 * expires on disk.
 */
logoutRouter.post("/auth/logout", async (context) => {
  const database = requireDatabase(context);
  if (!database) return context.json({ error: "D1 database is not configured." }, 503);

  // Belt: always clear the client-visible cookies first.
  clearAuthCookies(context);

  // Suspenders: if the request carried a valid access token, also revoke the
  // matching refresh-token rows so a stolen refresh can't be replayed.
  const user = getUserContext(context);
  if (user?.id && user.id !== "guest-user") {
    try {
      await database
        .prepare("UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE user_id = ?1 AND revoked_at IS NULL")
        .bind(user.id)
        .run();
    } catch {
      // DB-level revoke failure must not stop us from returning 200 —
      // the cookies are already cleared and the token will expire anyway.
    }
  }

  return context.json({ ok: true });
});
