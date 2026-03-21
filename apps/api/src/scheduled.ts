/**
 * Scheduled handler for automated database backups and subscription checks.
 * Exports key tables to JSON in R2 for disaster recovery.
 * D1 Time Travel provides 30-day point-in-time recovery natively,
 * so this is an additional safety net.
 */

import { sendEmail, subscriptionExpiringEmail, subscriptionExpiredEmail } from "./email";
import { addLedgerEntry } from "./ledger";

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
      const result = await db.prepare(`SELECT * FROM ${table} LIMIT 50000`).all();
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

  // Auto-release pending funds past hold period
  await autoReleasePendingFunds(db);

  // Check subscription expiry
  await checkSubscriptionExpiry(db, env.RESEND_API_KEY);
}

async function autoReleasePendingFunds(db: D1Database): Promise<void> {
  try {
    // Get hold period from platform_settings (default 7 days)
    const holdSetting = await db
      .prepare("SELECT value FROM platform_settings WHERE key = 'hold_period_days'")
      .first<{ value: string }>();
    const holdPeriodDays = Number(holdSetting?.value || "7");

    // Find eligible orders: paid, not yet released, past hold period
    const eligible = await db
      .prepare(`
        SELECT id, seller_id, seller_amount
        FROM orders
        WHERE status = 'paid'
          AND balance_released = 0
          AND julianday('now') - julianday(updated_at) >= ?1
      `)
      .bind(holdPeriodDays)
      .all();

    const rows = (eligible.results || []) as Array<{
      id: string; seller_id: string; seller_amount: number;
    }>;

    let releasedCount = 0;
    let totalAmount = 0;

    for (const order of rows) {
      try {
        await db.batch([
          db
            .prepare(`
              UPDATE seller_balances
              SET available_amount = available_amount + ?1,
                  pending_amount = MAX(pending_amount - ?1, 0),
                  updated_at = CURRENT_TIMESTAMP
              WHERE seller_id = ?2
            `)
            .bind(order.seller_amount, order.seller_id),
          db
            .prepare("UPDATE orders SET balance_released = 1 WHERE id = ?1")
            .bind(order.id),
        ]);
      } catch (err) {
        console.error("[auto-release] batch failed for order", order.id, ":", (err as Error)?.message || err);
        continue;
      }

      await addLedgerEntry(db, {
        sellerId: order.seller_id,
        type: "balance_release",
        amount: order.seller_amount,
        referenceType: "order",
        referenceId: order.id,
        description: `Auto-released R${order.seller_amount.toFixed(2)} after ${holdPeriodDays}-day hold`,
      });

      releasedCount++;
      totalAmount += order.seller_amount;
    }

    console.log(`[Auto-release] Released ${releasedCount} orders, total R${totalAmount.toFixed(2)} (hold: ${holdPeriodDays} days)`);
  } catch (e) {
    console.error("[Auto-release] Error:", (e as Error).message);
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
        // Expired — downgrade subscription
        await db
          .prepare(
            `UPDATE seller_subscriptions SET status = 'expired', listing_limit = 5, updated_at = CURRENT_TIMESTAMP WHERE seller_id = ?1`,
          )
          .bind(row.seller_id)
          .run();

        // Auto-draft excess products beyond the free plan limit of 5
        // Keep the 5 most recently updated products published
        const publishedCount = await db
          .prepare(`SELECT COUNT(*) as count FROM products WHERE seller_id = ?1 AND status = 'published'`)
          .bind(row.seller_id)
          .first<Record<string, unknown>>();

        let autoDraftedCount = 0;
        const totalPublished = Number(publishedCount?.count || 0);
        if (totalPublished > 5) {
          autoDraftedCount = totalPublished - 5;
          await db
            .prepare(
              `UPDATE products SET status = 'draft', auto_drafted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
               WHERE seller_id = ?1 AND status = 'published'
                 AND id NOT IN (SELECT id FROM products WHERE seller_id = ?1 AND status = 'published' ORDER BY updated_at DESC LIMIT 5)`,
            )
            .bind(row.seller_id)
            .run();
        }

        // Disable custom domain (preserves the value for re-enabling on renewal)
        // Save premium theme and revert to free 'starter' theme
        // Premium themes are only available to active Pro subscribers
        await db
          .prepare(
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
          )
          .bind(row.seller_id)
          .run();

        // Check dedup: don't send multiple expired notifications same day
        const existing = await db
          .prepare(
            `SELECT id FROM notifications WHERE seller_id = ?1 AND type = 'subscription_expired' AND DATE(created_at) = ?2`,
          )
          .bind(row.seller_id, today)
          .first();

        if (!existing) {
          await db
            .prepare(
              `INSERT INTO notifications (seller_id, type, title, body) VALUES (?1, 'subscription_expired', 'Pro Plan Expired', 'Your Pro plan has expired. Renew to restore your features.')`,
            )
            .bind(row.seller_id)
            .run();

          const email = subscriptionExpiredEmail(row.name || "there", autoDraftedCount);
          email.to = row.email;
          await sendEmail(email, resendApiKey).catch((err) => console.error("[scheduled:expired] email failed:", err?.message || err));
        }
        expired++;
      } else if (daysLeft <= 7) {
        // Warning — expiring soon
        const notifType = daysLeft <= 1 ? "subscription_urgent" : "subscription_warning";

        const existing = await db
          .prepare(
            `SELECT id FROM notifications WHERE seller_id = ?1 AND type = ?2 AND DATE(created_at) = ?3`,
          )
          .bind(row.seller_id, notifType, today)
          .first();

        if (!existing) {
          const title = daysLeft <= 1 ? "Pro Plan Expires Tomorrow!" : `Pro Plan Expires in ${daysLeft} Days`;
          const body = daysLeft <= 1
            ? "Your Pro plan expires tomorrow. Renew now to avoid losing features."
            : `Your Pro plan expires in ${daysLeft} days. Renew to keep your features.`;

          await db
            .prepare(
              `INSERT INTO notifications (seller_id, type, title, body) VALUES (?1, ?2, ?3, ?4)`,
            )
            .bind(row.seller_id, notifType, title, body)
            .run();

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
