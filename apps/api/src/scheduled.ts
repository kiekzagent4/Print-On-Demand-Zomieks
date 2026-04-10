/**
 * Scheduled handler for automated database backups and subscription checks.
 * Exports key tables to JSON in R2 for disaster recovery.
 * D1 Time Travel provides 30-day point-in-time recovery natively,
 * so this is an additional safety net.
 */

import { sendEmail, subscriptionExpiringEmail, subscriptionExpiredEmail } from "./email";

interface Env {
  DB?: D1Database;
  ASSETS?: R2Bucket;
  RESEND_API_KEY?: string;
}

const BACKUP_TABLES = [
  "sellers",
  "products",
  "orders",
  "payments",
  "seller_balances",
  "withdrawal_requests",
  "seller_subscriptions",
  "fulfillment_events",
  "notifications",
  "referral_codes",
  "referral_events",
  "seller_coupons",
  "storefront_settings",
  "product_reviews",
  "seller_assets",
];

export async function handleScheduled(env: Env): Promise<void> {
  const db = env.DB;
  const bucket = env.ASSETS;

  if (!db) {
    console.log("[Backup] No D1 database configured, skipping backup");
    return;
  }

  if (!bucket) {
    console.log("[Backup] No R2 bucket configured, skipping backup");
    return;
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupData: Record<string, unknown[]> = {};
  let totalRows = 0;

  for (const table of BACKUP_TABLES) {
    try {
      const result = await db.prepare(`SELECT * FROM ${table} LIMIT 5000`).all();
      backupData[table] = result.results || [];
      totalRows += backupData[table].length;
    } catch (e) {
      console.log(`[Backup] Skipping table ${table}: ${(e as Error).message}`);
      backupData[table] = [];
    }
  }

  const json = JSON.stringify(backupData);
  const key = `backups/${timestamp}/full-backup.json`;

  await bucket.put(key, json, {
    httpMetadata: { contentType: "application/json" },
    customMetadata: {
      tables: BACKUP_TABLES.join(","),
      totalRows: String(totalRows),
      createdAt: new Date().toISOString(),
    },
  });

  // Keep only last 7 daily backups — list and delete old ones
  const listed = await bucket.list({ prefix: "backups/" });
  const backupDirs = new Set<string>();
  for (const obj of listed.objects) {
    const dir = obj.key.split("/").slice(0, 2).join("/");
    backupDirs.add(dir);
  }

  const sortedDirs = [...backupDirs].sort().reverse();
  if (sortedDirs.length > 7) {
    const toDelete = sortedDirs.slice(7);
    for (const dir of toDelete) {
      const old = await bucket.list({ prefix: dir + "/" });
      for (const obj of old.objects) {
        await bucket.delete(obj.key);
      }
    }
  }

  console.log(`[Backup] Completed: ${totalRows} rows across ${BACKUP_TABLES.length} tables → ${key}`);

  // Check subscription expiry
  await checkSubscriptionExpiry(db, env.RESEND_API_KEY);

  // Auto-cancel abandoned orders (pending_payment for over 48 hours)
  await cancelStaleOrders(db);
}

async function cancelStaleOrders(db: D1Database): Promise<void> {
  try {
    const result = await db
      .prepare(
        `UPDATE orders SET status = 'cancelled', fulfillment_status = 'cancelled', updated_at = CURRENT_TIMESTAMP
         WHERE status = 'pending_payment' AND created_at < datetime('now', '-48 hours')`,
      )
      .run();
    const cancelled = result.meta?.changes ?? 0;
    if (cancelled > 0) {
      console.log(`[Orders] Auto-cancelled ${cancelled} stale pending orders (>48h)`);
    }
  } catch (e) {
    console.error("[Orders] Error cancelling stale orders:", (e as Error).message);
  }
}

async function checkSubscriptionExpiry(db: D1Database, resendApiKey?: string): Promise<void> {
  try {
    const subs = await db
      .prepare(
        `SELECT ss.seller_id, ss.plan_code, ss.current_period_end, ss.billing_cycle,
                s.name, s.email
         FROM seller_subscriptions ss
         JOIN sellers s ON s.id = ss.seller_id
         WHERE ss.plan_code = 'pro' AND ss.status = 'active' AND ss.current_period_end IS NOT NULL`,
      )
      .all();

    const rows = (subs.results || []) as Array<{
      seller_id: string;
      plan_code: string;
      current_period_end: string;
      billing_cycle: string;
      name: string;
      email: string;
    }>;

    const today = new Date().toISOString().slice(0, 10);
    let warned = 0;
    let expired = 0;

    for (const row of rows) {
      const endDate = new Date(row.current_period_end);
      const now = new Date();
      const daysLeft = Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

      if (daysLeft <= 0) {
        // Expired — batch the read queries first
        const [publishedCount, existingNotif] = await db.batch([
          db.prepare(`SELECT COUNT(*) as count FROM products WHERE seller_id = ?1 AND status = 'published'`).bind(row.seller_id),
          db.prepare(`SELECT id FROM notifications WHERE seller_id = ?1 AND type = 'subscription_expired' AND DATE(created_at) = ?2`).bind(row.seller_id, today),
        ]);

        let autoDraftedCount = 0;
        const totalPublished = Number((publishedCount.results?.[0] as Record<string, unknown>)?.count || 0);

        // Batch all write operations together
        const writeOps: D1PreparedStatement[] = [
          // Downgrade subscription
          db.prepare(
            `UPDATE seller_subscriptions SET status = 'expired', listing_limit = 5, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?1`,
          ).bind(row.seller_id),
          // Disable custom domain + save/revert premium theme
          db.prepare(
            `UPDATE sellers SET
              custom_domain_disabled = 1,
              saved_template_id = CASE
                WHEN template_id IN (SELECT id FROM theme_catalog WHERE is_free = 0)
                THEN template_id
                ELSE saved_template_id
              END,
              template_id = CASE
                WHEN template_id IN (SELECT id FROM theme_catalog WHERE is_free = 0)
                THEN 'starter'
                ELSE template_id
              END,
              updated_at = CURRENT_TIMESTAMP
            WHERE id = ?1`,
          ).bind(row.seller_id),
        ];

        // Auto-draft excess products beyond the free plan limit of 5
        if (totalPublished > 5) {
          autoDraftedCount = totalPublished - 5;
          writeOps.push(
            db.prepare(
              `UPDATE products SET status = 'draft', auto_drafted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
               WHERE seller_id = ?1 AND status = 'published'
                 AND id NOT IN (SELECT id FROM products WHERE seller_id = ?1 AND status = 'published' ORDER BY updated_at DESC LIMIT 5)`,
            ).bind(row.seller_id)
          );
        }

        // Add notification insert if no duplicate exists today
        if (!existingNotif.results?.length) {
          writeOps.push(
            db.prepare(
              `INSERT INTO notifications (seller_id, type, title, body) VALUES (?1, 'subscription_expired', 'Pro Plan Expired', 'Your Pro plan has expired. Renew to restore your features.')`,
            ).bind(row.seller_id)
          );
        }

        await db.batch(writeOps);

        // Send email outside the batch (external API call)
        if (!existingNotif.results?.length) {
          const email = subscriptionExpiredEmail(row.name || "there", autoDraftedCount);
          email.to = row.email;
          await sendEmail(email, resendApiKey).catch((err) => console.error("[scheduled:expired] email failed:", err?.message || err));
        }
        expired++;
      } else if (daysLeft <= 7) {
        // Warning — expiring soon
        const notifType = daysLeft <= 1 ? "subscription_urgent" : "subscription_warning";
        const title = daysLeft <= 1 ? "Pro Plan Expires Tomorrow!" : `Pro Plan Expires in ${daysLeft} Days`;
        const notifBody = daysLeft <= 1
          ? "Your Pro plan expires tomorrow. Renew now to avoid losing features."
          : `Your Pro plan expires in ${daysLeft} days. Renew to keep your features.`;

        // Batch: check for existing notification, then conditionally insert
        const [existingRes] = await db.batch([
          db.prepare(
            `SELECT id FROM notifications WHERE seller_id = ?1 AND type = ?2 AND DATE(created_at) = ?3`,
          ).bind(row.seller_id, notifType, today),
        ]);

        if (!existingRes.results?.length) {
          await db.batch([
            db.prepare(
              `INSERT INTO notifications (seller_id, type, title, body) VALUES (?1, ?2, ?3, ?4)`,
            ).bind(row.seller_id, notifType, title, notifBody),
          ]);

          const email = subscriptionExpiringEmail(row.name || "there", daysLeft);
          email.to = row.email;
          await sendEmail(email, resendApiKey).catch((err) => console.error("[scheduled:expiring] email failed:", err?.message || err));
        }
        warned++;
      }
    }

    console.log(`[Subscriptions] Checked ${rows.length} Pro subs: ${warned} warned, ${expired} expired`);
  } catch (e) {
    console.error("[Subscriptions] Error checking expiry:", (e as Error).message);
  }
}
