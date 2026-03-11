/**
 * Centralized financial ledger for recording all financial events.
 *
 * Two categories of entries:
 * 1. Balance-affecting: order earnings, withdrawals, refunds, balance releases
 *    — these change seller_balances and get a balance_after snapshot
 * 2. Direct payments: theme purchases, subscription payments
 *    — these are seller → platform payments (via Ozow), do NOT touch seller_balances
 *    — recorded for audit trail only, balance_after is null
 */

/** Types that represent direct payments (seller → platform), not balance changes */
const DIRECT_PAYMENT_TYPES = new Set(["theme_purchase", "subscription_payment", "credit_purchase"]);

export interface LedgerEntry {
  sellerId: string;
  type: string;
  amount: number; // positive = credit, negative = debit
  referenceType?: string; // 'order' | 'withdrawal' | 'theme_purchase' | 'subscription' | 'referral'
  referenceId?: string;
  description: string;
}

export async function addLedgerEntry(
  db: D1Database,
  entry: LedgerEntry,
): Promise<void> {
  const isBalanceAffecting = !DIRECT_PAYMENT_TYPES.has(entry.type);

  // Use subquery to compute balance_after atomically — avoids stale read
  // under concurrent ledger writes (the SELECT + INSERT happens in one statement)
  await db
    .prepare(
      `INSERT INTO ledger_entries (id, seller_id, type, amount, balance_after, reference_type, reference_id, description)
       VALUES (?1, ?2, ?3, ?4, ${
         isBalanceAffecting
           ? `ROUND((COALESCE((SELECT available_amount FROM seller_balances WHERE seller_id = ?2), 0) + ?4) * 100) / 100`
           : "NULL"
       }, ?5, ?6, ?7)`,
    )
    .bind(
      crypto.randomUUID(),
      entry.sellerId,
      entry.type,
      entry.amount,
      entry.referenceType || null,
      entry.referenceId || null,
      entry.description,
    )
    .run();
}
