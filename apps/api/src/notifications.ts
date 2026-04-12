import { Hono } from "hono";
import { getUserContext, requireRole } from "./auth";
import { requireDatabase } from "./db";
import { verifyJWT, type JWTPayload } from "./security";

type Variables = {
  user: { id: string; role: "buyer" | "seller" | "admin" };
};

export const notificationsRouter = new Hono<{ Variables: Variables }>();

/* GET /seller/events — SSE endpoint for real-time notifications */
notificationsRouter.get("/seller/events", async (c) => {
  // EventSource doesn't support custom headers, so accept token as query param
  const tokenParam = c.req.query("token");
  const jwtSecret = (c.env as Record<string, string>).JWT_SECRET;

  let sellerId: string | null = null;

  // First try query param token (for EventSource)
  if (tokenParam && jwtSecret) {
    const payload: JWTPayload | null = await verifyJWT(tokenParam, jwtSecret);
    if (payload && (payload.role === "seller" || payload.role === "admin")) {
      sellerId = payload.sub;
    }
  }

  // Fall back to user context from auth middleware (Bearer header)
  if (!sellerId) {
    const user = getUserContext(c);
    if (user.role === "seller" || user.role === "admin") {
      sellerId = user.id;
    }
  }

  if (!sellerId || sellerId === "guest-user") {
    return c.json({ error: "Forbidden for current role." }, 403);
  }

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "D1 database is not configured." }, 503);

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();

      // Send initial connection event
      controller.enqueue(
        encoder.encode(`event: connected\ndata: ${JSON.stringify({ status: "connected" })}\n\n`)
      );

      try {
        // Send current unread count
        const result = await db
          .prepare("SELECT COUNT(*) AS count FROM notifications WHERE seller_id = ?1 AND read = 0")
          .bind(sellerId)
          .first<{ count: number }>();

        controller.enqueue(
          encoder.encode(`event: unread_count\ndata: ${JSON.stringify({ count: result?.count || 0 })}\n\n`)
        );

        // Send recent notifications
        const notifications = await db
          .prepare(
            "SELECT id, type, title, body, read, metadata_json, created_at FROM notifications WHERE seller_id = ?1 ORDER BY created_at DESC LIMIT 50"
          )
          .bind(sellerId)
          .all();

        controller.enqueue(
          encoder.encode(
            `event: notifications\ndata: ${JSON.stringify({ notifications: notifications.results })}\n\n`
          )
        );
      } catch (err) {
        console.error("[notifications:sse] DB query failed:", (err as Error)?.message || err);
      }

      // Close the stream — SSE client will auto-reconnect
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
      "Access-Control-Allow-Origin": "*",
    },
  });
});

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

/* ================================================================== */
/* Web Push Notification Endpoints                                     */
/* ================================================================== */

/* GET /push/vapid-key — return VAPID public key (no auth required) */
notificationsRouter.get("/push/vapid-key", (c) => {
  const publicKey = (c.env as Record<string, string>).VAPID_PUBLIC_KEY;
  if (!publicKey) return c.json({ error: "Push notifications not configured." }, 503);
  return c.json({ publicKey });
});

/* POST /push/subscribe — store push subscription */
notificationsRouter.post("/push/subscribe", async (c) => {
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 503);

  const user = getUserContext(c);
  const body = await c.req.json<{
    subscription?: {
      endpoint?: string;
      keys?: { auth?: string; p256dh?: string };
    };
  }>();

  const sub = body.subscription;
  if (!sub?.endpoint || !sub?.keys?.auth || !sub?.keys?.p256dh) {
    return c.json({ error: "Invalid push subscription data." }, 400);
  }

  const id = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO push_subscriptions (id, user_id, user_type, endpoint, auth_key, p256dh_key)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT(endpoint) DO UPDATE SET user_id = ?2, user_type = ?3, auth_key = ?5, p256dh_key = ?6`
    )
    .bind(id, user.id, user.role === "admin" ? "seller" : user.role, sub.endpoint, sub.keys.auth, sub.keys.p256dh)
    .run();

  return c.json({ ok: true });
});

/* DELETE /push/unsubscribe — remove push subscription */
notificationsRouter.delete("/push/unsubscribe", async (c) => {
  const roleErr = requireRole(c, ["seller", "admin"]);
  if (roleErr) return roleErr;

  const db = requireDatabase(c);
  if (!db) return c.json({ error: "Database unavailable." }, 503);

  const user = getUserContext(c);
  const body = await c.req.json<{ endpoint?: string }>();

  if (!body.endpoint) return c.json({ error: "Endpoint required." }, 400);

  await db
    .prepare("DELETE FROM push_subscriptions WHERE user_id = ?1 AND endpoint = ?2")
    .bind(user.id, body.endpoint)
    .run();

  return c.json({ ok: true });
});
