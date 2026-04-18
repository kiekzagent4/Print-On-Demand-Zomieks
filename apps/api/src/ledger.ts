/**
 * Centralized financial ledger for recording all financial events.
 *
 * All amounts are INTEGER cents. Callers MUST pass cents — pass
 * `zarToCents(randValue)` if your variable is rand-denominated.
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
  /** Amount in integer cents. Positive = credit, negative = debit. */
  amount: number;
  referenceType?: string; // 'order' | 'withdrawal' | 'theme_purchase' | 'subscription' | 'referral'
  referenceId?: string;
  description: string;
}

/**
 * Build a prepared INSERT statement for a ledger entry. Use this when the
 * caller wants to include the ledger write in the same D1 batch as its
 * balance update — that way either both commit or neither does, closing the
 * window where seller_balances moves but ledger_entries has no matching row.
 */
export function prepareLedgerEntry(
  db: D1Database,
  entry: LedgerEntry,
): D1PreparedStatement {
  const isBalanceAffecting = !DIRECT_PAYMENT_TYPES.has(entry.type);
  // balance_after captures `available_amount + amount` at insert time.
  // All columns are INTEGER cents so this is exact integer arithmetic —
  // no ROUND wrapping needed.
  return db
    .prepare(
      `INSERT INTO ledger_entries (id, seller_id, type, amount, balance_after, reference_type, reference_id, description)
       VALUES (?1, ?2, ?3, ?4, ${
         isBalanceAffecting
           ? `COALESCE((SELECT available_amount FROM seller_balances WHERE seller_id = ?2), 0) + ?4`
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
    );
}

export async function addLedgerEntry(
  db: D1Database,
  entry: LedgerEntry,
): Promise<void> {
  await prepareLedgerEntry(db, entry).run();
}
