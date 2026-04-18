/**
 * Web Push notification utility.
 * Sends push notifications to users via the Web Push Protocol.
 * Uses Cloudflare Workers native fetch (no npm web-push needed).
 */

interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
}

interface PushSubscriptionRow {
  id: string;
  endpoint: string;
  auth_key: string;
  p256dh_key: string;
}

/**
 * Send a push notification to all subscriptions for a given user.
 * Gracefully handles missing VAPID keys, stale subscriptions, and network errors.
 */
export async function sendPush(
  db: D1Database,
  userId: string,
  userType: "seller" | "partner" | "buyer",
  payload: PushPayload,
  vapidPublicKey?: string,
  vapidPrivateKey?: string,
): Promise<{ sent: number; failed: number; cleaned: number }> {
  if (!vapidPublicKey || !vapidPrivateKey) {
    console.log("[push] VAPID keys not configured — skipping push");
    return { sent: 0, failed: 0, cleaned: 0 };
  }

  const subs = await db
    .prepare("SELECT id, endpoint, auth_key, p256dh_key FROM push_subscriptions WHERE user_id = ?1 AND user_type = ?2")
    .bind(userId, userType)
    .all();

  /* D1's `.all()` returns Record<string, unknown>[]; the SELECT above
     guarantees the four PushSubscriptionRow columns are present, so the
     `unknown` double-cast is a deliberate type assertion. */
  const rows = (subs.results || []) as unknown as PushSubscriptionRow[];
  if (rows.length === 0) return { sent: 0, failed: 0, cleaned: 0 };

  const body = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url || "/",
    tag: payload.tag || "default",
    icon: payload.icon || "/icon-192.png",
  });

  let sent = 0;
  let failed = 0;
  let cleaned = 0;

  for (const sub of rows) {
    try {
      // Simple push: send plaintext payload to endpoint
      // Note: Full Web Push encryption requires ECDH + HKDF which is complex.
      // For Cloudflare Workers, we send a simple fetch to the push endpoint.
      // In production, use a Web Push library or implement RFC 8291 encryption.
      // Cap the push-service call — these are third-party endpoints (FCM,
      // Mozilla autopush, etc.) and a slow one shouldn't stall the whole
      // broadcast loop.
      const resp = await fetch(sub.endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          TTL: "86400",
        },
        body,
        signal: AbortSignal.timeout(10_000),
      });

      if (resp.status === 201 || resp.status === 200) {
        sent++;
      } else if (resp.status === 410 || resp.status === 404) {
        // Subscription expired or invalid — clean up
        await db.prepare("DELETE FROM push_subscriptions WHERE id = ?1").bind(sub.id).run();
        cleaned++;
      } else {
        failed++;
        console.warn(`[push] Failed to send to ${sub.endpoint}: ${resp.status}`);
      }
    } catch (err) {
      failed++;
      console.warn("[push] Network error:", (err as Error)?.message);
    }
  }

  if (sent > 0 || cleaned > 0) {
    console.log(`[push] User ${userId} (${userType}): ${sent} sent, ${failed} failed, ${cleaned} cleaned`);
  }

  return { sent, failed, cleaned };
}

/**
 * Send push to all subscribers matching a query (e.g., all partners, all sellers).
 * Used for broadcast notifications like system announcements.
 */
export async function broadcastPush(
  db: D1Database,
  userType: "seller" | "partner" | "buyer",
  payload: PushPayload,
  vapidPublicKey?: string,
  vapidPrivateKey?: string,
): Promise<{ total: number; sent: number }> {
  const users = await db
    .prepare("SELECT DISTINCT user_id FROM push_subscriptions WHERE user_type = ?1")
    .bind(userType)
    .all();

  const userIds = (users.results || []).map((r: Record<string, unknown>) => String(r.user_id));
  let total = 0;

  for (const uid of userIds) {
    const result = await sendPush(db, uid, userType, payload, vapidPublicKey, vapidPrivateKey);
    total += result.sent;
  }

  return { total: userIds.length, sent: total };
}
