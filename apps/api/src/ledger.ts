/**
 * Centralized financial ledger for recording all balance-affecting events.
 * Every credit/debit to a seller's balance gets a corresponding ledger entry.
 */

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
  // Get current available balance for snapshot
  const bal = await db
    .prepare("SELECT available_amount FROM seller_balances WHERE seller_id = ?1")
    .bind(entry.sellerId)
    .first<{ available_amount: number }>();

  const currentBalance = Number(bal?.available_amount || 0);
  const balanceAfter = Math.round((currentBalance + entry.amount) * 100) / 100;

  await db
    .prepare(
      `INSERT INTO ledger_entries (id, seller_id, type, amount, balance_after, reference_type, reference_id, description)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`,
    )
    .bind(
      crypto.randomUUID(),
      entry.sellerId,
      entry.type,
      entry.amount,
      balanceAfter,
      entry.referenceType || null,
      entry.referenceId || null,
      entry.description,
    )
    .run();
}
