/**
 * Scheduled handler for automated database backups.
 * Exports key tables to JSON in R2 for disaster recovery.
 * D1 Time Travel provides 30-day point-in-time recovery natively,
 * so this is an additional safety net.
 */

interface Env {
  DB?: D1Database;
  ASSETS?: R2Bucket;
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
      const result = await db.prepare(`SELECT * FROM ${table}`).all();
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
}
