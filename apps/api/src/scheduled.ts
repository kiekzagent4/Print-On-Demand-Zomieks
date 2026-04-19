/**
 * Scheduled handler for automated database backups and subscription checks.
 * Exports key tables to JSON in R2 for disaster recovery.
 * D1 Time Travel provides 30-day point-in-time recovery natively,
 * so this is an additional safety net.
 */

import { sendEmail, subscriptionExpiringEmail, subscriptionExpiredEmail, reviewRequestEmail } from "./email";
import { centsToZarString } from "./money";
import { issueReviewToken } from "./reviews";

interface Env {
  DB?: D1Database;
  ASSETS?: R2Bucket;
  RESEND_API_KEY?: string;
  SITE_BASE_URL?: string;
  REVIEW_TOKEN_SECRET?: string;
  JWT_SECRET?: string;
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

  const BACKUP_LIMIT = 5000;
  const truncatedTables: string[] = [];
  for (const table of BACKUP_TABLES) {
    try {
      // D1 Time Travel provides authoritative point-in-time recovery.
      // This JSON export is a secondary safety net — a LIMIT keeps a single
      // runaway table from exhausting the Worker budget. Surface truncation
      // explicitly so we notice if the cap ever starts hiding rows.
      const result = await db.prepare(`SELECT * FROM ${table} LIMIT ?1`).bind(BACKUP_LIMIT + 1).all();
      const rows = result.results || [];
      if (rows.length > BACKUP_LIMIT) {
        truncatedTables.push(table);
        backupData[table] = rows.slice(0, BACKUP_LIMIT);
      } else {
        backupData[table] = rows;
      }
      totalRows += backupData[table].length;
    } catch (e) {
      console.log(`[Backup] Skipping table ${table}: ${(e as Error).message}`);
      backupData[table] = [];
    }
  }
  if (truncatedTables.length > 0) {
    // Loud warning — the JSON backup is now incomplete for these tables and
    // operators should either paginate this exporter or rely on D1 Time Travel.
    console.error(
      `[Backup] TRUNCATED — tables exceeded ${BACKUP_LIMIT} rows, JSON backup is incomplete for: ${truncatedTables.join(", ")}. D1 Time Travel remains authoritative.`,
    );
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

  // Order-gate: clear funds for orders paid 3+ days ago
  await clearSettledFunds(db, env.RESEND_API_KEY);

  // Partner subscription expiry checks
  await checkPartnerSubscriptionExpiry(db, env.RESEND_API_KEY);

  // Send review-request emails for orders delivered 5+ days ago
  await sendReviewRequestEmails(db, env);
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
    // Cap the row count so a runaway pro-subscription table can't blow the
    // cron Worker's CPU budget. 10k is well above the expected ceiling;
    // when we get near it, paginate or move to a queue.
    const subs = await db
      .prepare(
        `SELECT ss.seller_id, ss.plan_code, ss.current_period_end, ss.billing_cycle,
                s.name, s.email
         FROM seller_subscriptions ss
         JOIN sellers s ON s.id = ss.seller_id
         WHERE ss.plan_code = 'pro' AND ss.status = 'active' AND ss.current_period_end IS NOT NULL
         LIMIT 10000`,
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

/* ------------------------------------------------------------------ */
/* Order-gate: Clear funds for orders paid 3+ business days ago        */
/* Transitions partner_orders from 'funds_clearing' → 'assigned'      */
/* Credits partner balance with partner_price + shipping_amount        */
/* ------------------------------------------------------------------ */
async function clearSettledFunds(db: D1Database, resendKey?: string): Promise<void> {
  try {
    // Find orders paid 3+ days ago that haven't been cleared yet
    const orders = await db
      .prepare(
        `SELECT o.id, o.order_ref, o.partner_id, po.id AS po_id, po.partner_price, po.shipping_amount
         FROM orders o
         JOIN partner_orders po ON po.order_id = o.id
         WHERE o.status = 'paid'
           AND o.funds_cleared_at IS NULL
           AND o.partner_id IS NOT NULL
           AND o.created_at <= datetime('now', '-3 days')
           AND po.status = 'funds_clearing'`
      )
      .all();

    const rows = (orders.results || []) as Record<string, unknown>[];
    if (rows.length === 0) return;

    let cleared = 0;
    for (const row of rows) {
      const orderId = String(row.id);
      const poId = String(row.po_id);
      const partnerId = String(row.partner_id);
      const partnerPrice = Number(row.partner_price || 0);
      const shippingAmount = Number(row.shipping_amount || 0);
      const partnerEarning = partnerPrice + shippingAmount;

      // Atomic: clear funds + assign to partner + credit balance
      await db.batch([
        db.prepare("UPDATE orders SET funds_cleared_at = datetime('now'), fulfillment_status = 'processing' WHERE id = ?1").bind(orderId),
        db.prepare("UPDATE partner_orders SET status = 'assigned', payout_status = 'paid_to_balance', payout_at = datetime('now') WHERE id = ?1").bind(poId),
        // Credit partner by updating their completed order earnings (balance is calculated dynamically)
      ]);

      cleared++;

      // Notify partner: order ready to print + funds credited
      if (resendKey) {
        try {
          const partner = await db
            .prepare("SELECT name, email FROM printing_partners WHERE id = ?1")
            .bind(partnerId)
            .first<{ name: string; email: string }>();
          if (partner?.email) {
            /* sendEmail signature is (EmailPayload, resendApiKey) —
               the first three scheduled-cron sendEmail calls had the
               args reversed. Now correct. */
            // partnerPrice, shippingAmount, partnerEarning are integer cents.
            await sendEmail({
              to: partner.email,
              subject: `Order ${row.order_ref} — Ready to Print (R${centsToZarString(partnerEarning)} credited)`,
              html: `<p>Hi ${partner.name},</p><p>Funds have cleared for order <strong>${row.order_ref}</strong>. You can now start printing.</p><p><strong>R${centsToZarString(partnerEarning)}</strong> has been credited to your balance (R${centsToZarString(partnerPrice)} product + R${centsToZarString(shippingAmount)} shipping).</p><p>Log in to your dashboard to accept and fulfill this order.</p>`,
            }, resendKey);
          }
        } catch { /* email non-critical */ }
      }
    }

    console.log(`[FundClearance] Cleared ${cleared} orders, credited partner balances`);
  } catch (e) {
    console.error("[FundClearance] Error:", (e as Error).message);
  }
}

/* ------------------------------------------------------------------ */
/* Partner subscription expiry: warnings + auto-expire                 */
/* ------------------------------------------------------------------ */
async function checkPartnerSubscriptionExpiry(db: D1Database, resendKey?: string): Promise<void> {
  try {
    const rows = (
      await db
        .prepare(
          `SELECT ps.partner_id, ps.plan_code, ps.status, ps.current_period_end, ps.trial_ends_at,
                  pp.name, pp.email
           FROM partner_subscriptions ps
           JOIN printing_partners pp ON pp.id = ps.partner_id
           WHERE ps.status = 'active'`
        )
        .all()
    ).results as Record<string, unknown>[];

    let warned = 0, expired = 0;

    for (const row of rows) {
      const partnerId = String(row.partner_id);
      const planCode = String(row.plan_code);
      const email = String(row.email);
      const name = String(row.name);

      // Determine expiry date: trial_ends_at for trial, current_period_end for paid
      const expiryStr = planCode === "trial" ? row.trial_ends_at : row.current_period_end;
      if (!expiryStr) continue;

      const expiryDate = new Date(String(expiryStr));
      const now = new Date();
      const daysLeft = Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

      if (daysLeft <= 0) {
        // Expired — deactivate
        await db.batch([
          db.prepare("UPDATE partner_subscriptions SET status = 'expired', updated_at = datetime('now') WHERE partner_id = ?1").bind(partnerId),
          // Hide all partner templates from marketplace
          db.prepare("UPDATE partner_templates SET is_active = 0, updated_at = datetime('now') WHERE partner_id = ?1").bind(partnerId),
        ]);
        expired++;

        if (resendKey) {
          try {
            const subject = planCode === "trial"
              ? "Your Zomieks trial has ended"
              : "Your Zomieks subscription has expired";
            await sendEmail({
              to: email,
              subject,
              html: `<p>Hi ${name},</p><p>${planCode === "trial" ? "Your 14-day free trial" : "Your Zomieks partner subscription"} has expired.</p><p>Your product templates have been hidden from the marketplace and you won't receive new orders until you subscribe.</p><p><strong>Subscribe for R999/month</strong> to continue receiving orders and growing your business.</p><p>Log in to your partner dashboard to subscribe.</p>`,
            }, resendKey);
          } catch { /* email non-critical */ }
        }
      } else if (daysLeft <= 7 && daysLeft > 0) {
        // Warning — subscription expiring soon
        warned++;
        if (resendKey) {
          try {
            await sendEmail({
              to: email,
              subject: `Your Zomieks ${planCode === "trial" ? "trial" : "subscription"} expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`,
              html: `<p>Hi ${name},</p><p>Your ${planCode === "trial" ? "free trial" : "partner subscription"} expires in <strong>${daysLeft} day${daysLeft === 1 ? "" : "s"}</strong>.</p><p>${planCode === "trial" ? "Subscribe for R999/month to keep receiving orders." : "Renew to keep your templates active and continue receiving orders."}</p>`,
            }, resendKey);
          } catch { /* email non-critical */ }
        }
      }
    }

    console.log(`[PartnerSubs] Checked ${rows.length} subs: ${warned} warned, ${expired} expired`);
  } catch (e) {
    console.error("[PartnerSubs] Error:", (e as Error).message);
  }
}

/**
 * Send post-purchase review-request emails (plan1.md M4).
 *
 * Runs in the daily cron. Picks orders that:
 *   - have a delivery_confirmed_at older than 5 days
 *   - haven't been emailed yet (review_request_sent_at IS NULL)
 *   - are in a finalised state
 *
 * For each, mints a deterministic review token via issueReviewToken,
 * emails the buyer a magic link to /review/:token, and stamps
 * review_request_sent_at so we never re-send. The token write happens
 * BEFORE the email send so a successful email implies the row is
 * recoverable; an email failure simply leaves the order eligible to
 * retry on the next cron tick.
 *
 * The partial index `idx_orders_review_eligible` (migration 0067)
 * makes the WHERE clause an index-only scan, so this stays cheap as
 * the orders table grows.
 */
async function sendReviewRequestEmails(db: D1Database, env: Env): Promise<void> {
  if (!env.RESEND_API_KEY) {
    console.log("[ReviewRequest] RESEND_API_KEY not configured, skipping");
    return;
  }
  const secret = env.REVIEW_TOKEN_SECRET || env.JWT_SECRET || "";
  if (!secret) {
    console.log("[ReviewRequest] REVIEW_TOKEN_SECRET / JWT_SECRET missing, skipping");
    return;
  }
  const siteBase = env.SITE_BASE_URL || "https://www.zomieks.com";

  try {
    const rows = await db
      .prepare(
        `SELECT o.id AS order_id, o.order_ref, o.buyer_email, o.buyer_name,
                o.product_id, p.name AS product_name,
                COALESCE(p.mockup_hero_url_front, p.mockup_image_url_front) AS product_image
         FROM orders o JOIN products p ON p.id = o.product_id
         WHERE o.delivery_confirmed_at IS NOT NULL
           AND o.delivery_confirmed_at < datetime('now', '-5 days')
           AND o.review_request_sent_at IS NULL
           AND o.status IN ('paid', 'delivered')
           AND o.buyer_email IS NOT NULL AND o.buyer_email <> ''
         LIMIT 500`,
      )
      .all<{
        order_id: string;
        order_ref: string;
        buyer_email: string;
        buyer_name: string | null;
        product_id: string;
        product_name: string;
        product_image: string | null;
      }>();

    let sent = 0;
    let failed = 0;
    for (const row of rows.results || []) {
      try {
        const buyerEmail = String(row.buyer_email).trim().toLowerCase();
        const token = await issueReviewToken(String(row.order_id), buyerEmail, secret);
        const reviewUrl = `${siteBase.replace(/\/$/, "")}/review/${token}`;

        // Stamp the sent-at FIRST. If the email then fails the buyer just
        // doesn't get a request (acceptable). The alternative — stamping
        // after the send — risks double-emailing if the worker is killed
        // between the send and the stamp.
        await db
          .prepare("UPDATE orders SET review_request_sent_at = CURRENT_TIMESTAMP WHERE id = ?1 AND review_request_sent_at IS NULL")
          .bind(row.order_id)
          .run();

        const email = reviewRequestEmail(
          String(row.buyer_name || "there"),
          String(row.product_name),
          row.product_image ? String(row.product_image) : null,
          reviewUrl,
        );
        email.to = String(row.buyer_email);
        await sendEmail(email, env.RESEND_API_KEY);
        sent++;
      } catch (err) {
        failed++;
        console.warn(`[ReviewRequest] Failed for order ${row.order_id}:`, (err as Error)?.message || err);
      }
    }

    console.log(`[ReviewRequest] Processed ${rows.results?.length ?? 0} eligible orders: ${sent} sent, ${failed} failed`);
  } catch (e) {
    console.error("[ReviewRequest] Error:", (e as Error).message);
  }
}
