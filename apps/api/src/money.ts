/**
 * Money helpers — integer-cents canonical form.
 *
 * Monetary columns are stored as REAL ZAR in D1. Drift from repeated
 * float arithmetic is eliminated at two layers:
 *   1. SQL balance-arithmetic writes wrap expressions in `ROUND((…)*100)/100`
 *      so stored values stay exact to the cent (applied at each write site).
 *   2. Every money column has an INTEGER cents VIRTUAL generated projection
 *      `<col>_cents` = `CAST(ROUND(col * 100) AS INTEGER)`. Callers that
 *      need exact integer math SELECT the `_cents` column and operate on it.
 *
 * These helpers do ZAR ↔ cents conversion at external boundaries — Ozow
 * payment strings like "250.50", email/frontend display like "R250.50".
 *
 * A future coordinated release will type-change every money column from
 * REAL to INTEGER cents; see `rebuildMoneyColumnsAsCents` in auto-migrate.ts
 * for the rebuild primitive. That release also has to update every .bind()
 * site and SELECT consumer, since a rand value like 250.50 bound to an
 * INTEGER column silently truncates to 250. Until then, storage remains
 * REAL ZAR and the helpers here + VIRTUAL cents columns carry the load.
 *
 * Conventions
 * -----------
 *   ZAR   = rand (float with 2 decimal places)
 *   Cents = integer cents (1 ZAR = 100 cents)
 */

/** Convert a rand-denominated number or decimal string to integer cents. */
export function zarToCents(zar: number | string | null | undefined): number {
  if (zar === null || zar === undefined || zar === "") return 0;
  const n = typeof zar === "string" ? parseFloat(zar) : zar;
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

/** Convert integer cents to a rand number (e.g. 25050 → 250.5). */
export function centsToZar(cents: number | null | undefined): number {
  if (cents === null || cents === undefined) return 0;
  const n = Number(cents);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n) / 100;
}

/**
 * Format integer cents as a ZAR decimal string with exactly 2dp.
 * Used at the Ozow boundary (Ozow expects "250.50") and in email templates.
 */
export function centsToZarString(cents: number | null | undefined): string {
  return centsToZar(cents).toFixed(2);
}

/**
 * Build the SQL fragment used by auto-migrate.ts to add a cents companion
 * column to any money table. VIRTUAL generated columns compute
 * `CAST(ROUND(col * 100) AS INTEGER)` on read, so no data migration is
 * needed and the cents projection can never drift from its source.
 */
export function addCentsColumnSql(tableName: string, columnName: string): string {
  const centsName = `${columnName}_cents`;
  return `ALTER TABLE ${tableName} ADD COLUMN ${centsName} INTEGER GENERATED ALWAYS AS (CAST(ROUND(COALESCE(${columnName}, 0) * 100) AS INTEGER)) VIRTUAL`;
}
