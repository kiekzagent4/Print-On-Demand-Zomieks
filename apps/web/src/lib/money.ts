/**
 * Money helpers (frontend mirror).
 *
 * The API exposes integer-cents companion columns for every money field.
 * Frontend pages that do their own math (summing charges, computing change,
 * etc.) should operate on cents and only convert to ZAR for display, so the
 * user never sees R249.9999999.
 */

/** Convert a rand-denominated value to integer cents. */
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

/** Format integer cents as a ZAR string with 2dp (e.g. 25050 → "250.50"). */
export function centsToZarString(cents: number | null | undefined): string {
  return centsToZar(cents).toFixed(2);
}

/**
 * Format integer cents as a display string with the ZAR currency mark.
 * Mirrors the visual style used across the app: "R250.50".
 */
export function formatCentsAsZAR(cents: number | null | undefined): string {
  return `R${centsToZarString(cents)}`;
}
