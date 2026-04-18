/**
 * Money helpers — integer-cents canonical form.
 *
 * Every money column in D1 is INTEGER cents (see auto-migrate.ts
 * rebuildMoneyColumnsAsCents for the schema). Every money value inside the
 * API is integer cents. Conversions happen only at external boundaries:
 *   - req.body / query params (rand in) → zarToCents(...)
 *   - JSON API response (cents out) → centsToZar(...) for the rand field
 *   - Ozow payment strings "250.50" → centsToZarString(cents) or
 *     zarToCents(parseFloat(str)) for incoming
 *   - Email templates & frontend display → centsToZarString(cents) with
 *     the "R" prefix added by the template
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

