import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";

type Variables = {
  user: { id: string; role: "buyer" | "seller" | "admin" };
};

export const notificationsRouter = new Hono<{ Variables: Variables }>();

/* GET /seller/notifications — list recent notifications */
notificationsRouter.get("/seller/notifications", async (c) => {
  const authError = requireRole(c, ["seller", "admin"]);
  if (authError) return authError;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "D1 database is not configured." }, 503);

  const user = getUserContext(c);

  const rows = await db
    .prepare(`
      SELECT id, type, title, body, read, metadata_json, created_at
      FROM notifications
      WHERE seller_id = ?1
      ORDER BY created_at DESC
      LIMIT 50
    `)
    .bind(user.id)
    .all();

  const unreadCount = await db
    .prepare("SELECT COUNT(*) AS cnt FROM notifications WHERE seller_id = ?1 AND read = 0")
    .bind(user.id)
    .first<{ cnt: number }>();

  return c.json({
    notifications: rows.results || [],
    unreadCount: unreadCount?.cnt || 0,
  });
});

/* PUT /seller/notifications/:id/read — mark single notification as read */
notificationsRouter.put("/seller/notifications/:id/read", async (c) => {
  const authError = requireRole(c, ["seller", "admin"]);
  if (authError) return authError;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "D1 database is not configured." }, 503);

  const user = getUserContext(c);
  const notifId = c.req.param("id");

  await db
    .prepare("UPDATE notifications SET read = 1 WHERE id = ?1 AND seller_id = ?2")
    .bind(notifId, user.id)
    .run();

  return c.json({ ok: true });
});

/* PUT /seller/notifications/read-all — mark all as read */
notificationsRouter.put("/seller/notifications/read-all", async (c) => {
  const authError = requireRole(c, ["seller", "admin"]);
  if (authError) return authError;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "D1 database is not configured." }, 503);

  const user = getUserContext(c);

  await db
    .prepare("UPDATE notifications SET read = 1 WHERE seller_id = ?1 AND read = 0")
    .bind(user.id)
    .run();

  return c.json({ ok: true });
});
