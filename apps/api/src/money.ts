/**
 * Money helpers — integer-cents canonical form.
 *
 * Rationale
 * ---------
 * Monetary columns are stored as REAL (ZAR) for historical reasons. REAL is
 * IEEE-754 double, which drifts under repeated addition/subtraction. To
 * eliminate drift we:
 *   1. Wrap every SQL balance-arithmetic write with `ROUND((…)*100)/100` so
 *      the stored value stays exact to the cent (done in the write sites).
 *   2. Expose INTEGER cents views on every money column via VIRTUAL generated
 *      columns (see auto-migrate.ts addCentsGeneratedColumns). Callers that
 *      want exact integer math can SELECT the `_cents` column and operate on
 *      it without any float involvement.
 *   3. Convert at external boundaries — Ozow sends/receives decimal strings,
 *      emails display `R{n}.{cc}`. Helpers here do the conversion in one
 *      place so every call site agrees on rounding behaviour.
 *
 * Conventions
 * -----------
 *   ZAR  = rand (float with 2 decimal places)
 *   Cents = integer cents (1 ZAR = 100 cents)
 */

/** Convert a rand value (possibly a float) to integer cents. */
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
 * Format integer cents as a ZAR decimal string with exactly 2 dp.
 * e.g. 25050 → "250.50". Used when talking to Ozow and for emails.
 */
export function centsToZarString(cents: number | null | undefined): string {
  return centsToZar(cents).toFixed(2);
}

/**
 * Build the SQL fragment used by auto-migrate.ts to add a cents companion
 * column to any money table. Expressed here so the shape is testable in one
 * place and consistent across tables.
 *
 *   addCentsColumnSql("seller_balances", "available_amount")
 *   → "ALTER TABLE seller_balances ADD COLUMN available_amount_cents INTEGER
 *      GENERATED ALWAYS AS (CAST(ROUND(COALESCE(available_amount,0)*100) AS INTEGER))
 *      VIRTUAL"
 *
 * VIRTUAL generated columns are computed on read — no data migration, no risk
 * of the cents column drifting away from the source column. SQLite supports
 * these via ALTER TABLE (since 3.31, well within D1's version).
 */
export function addCentsColumnSql(tableName: string, columnName: string): string {
  const centsName = `${columnName}_cents`;
  return `ALTER TABLE ${tableName} ADD COLUMN ${centsName} INTEGER GENERATED ALWAYS AS (CAST(ROUND(COALESCE(${columnName}, 0) * 100) AS INTEGER)) VIRTUAL`;
}
