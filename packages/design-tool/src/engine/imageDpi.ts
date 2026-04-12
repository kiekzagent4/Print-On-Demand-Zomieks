/* ------------------------------------------------------------------ *
 *  imageDpi — Effective print DPI for image objects (#11)              *
 *                                                                      *
 *  Pure math + classification helpers. No canvas, no DOM. Used by the *
 *  DpiBadgeOverlay control to flag low-resolution images before print.*
 *                                                                      *
 *  The math mirrors the (intentionally unexported) calculateAiImageDpi *
 *  in engine/aiQuality.ts so that ZomieksPOD can ship live DPI badges  *
 *  without re-enabling the hidden AI feature surface.                  *
 * ------------------------------------------------------------------ */

export type DpiSeverity = "ok" | "warn" | "error";

export interface DpiSeverityThresholds {
  /** Below this DPI → "error" (looks pixelated). Default 150. */
  warnBelow?: number;
  /** At or above this DPI → "ok" (print-ready). Default 300. */
  goodAt?: number;
}

export interface DpiBadgeInfo {
  /** Effective DPI when the source image is rendered at the printed size. */
  effectiveDpi: number;
  /** Coarse classification driving the badge color. */
  severity: DpiSeverity;
  /** Short human-readable recommendation, suitable for a tooltip. */
  recommendation: string;
}

const DEFAULT_PRINT_DPI = 300;
const DEFAULT_WARN_BELOW = 150;
const DEFAULT_GOOD_AT = 300;

/**
 * Effective DPI when an image with `naturalW × naturalH` source pixels is
 * rendered into a print area `printedW × printedH` pixels at `printDpi`.
 *
 * Returns the smaller of the horizontal/vertical effective DPI so we always
 * report the worst axis (avoids hiding a stretched image).
 *
 * Returns 0 when any input is non-positive — never NaN, never Infinity.
 */
export function effectiveDpi(
  naturalW: number,
  naturalH: number,
  printedW: number,
  printedH: number,
  printDpi: number = DEFAULT_PRINT_DPI,
): number {
  if (naturalW <= 0 || naturalH <= 0 || printedW <= 0 || printedH <= 0 || printDpi <= 0) {
    return 0;
  }
  // The print area expresses dimensions in pixels at `printDpi`, so the
  // physical inches it occupies are printedW/printDpi × printedH/printDpi.
  // Effective DPI = source pixels per physical inch on each axis.
  const dpiX = (naturalW * printDpi) / printedW;
  const dpiY = (naturalH * printDpi) / printedH;
  return Math.round(Math.min(dpiX, dpiY));
}

/**
 * Classify a DPI value against the supplied thresholds.
 * Defaults: < 150 → error, 150–299 → warn, ≥ 300 → ok.
 */
export function dpiSeverity(
  dpi: number,
  thresholds: DpiSeverityThresholds = {},
): DpiSeverity {
  const warnBelow = thresholds.warnBelow ?? DEFAULT_WARN_BELOW;
  const goodAt = thresholds.goodAt ?? DEFAULT_GOOD_AT;
  if (!Number.isFinite(dpi) || dpi <= 0) return "error";
  if (dpi < warnBelow) return "error";
  if (dpi >= goodAt) return "ok";
  return "warn";
}

function recommendationFor(severity: DpiSeverity, dpi: number, goodAt: number): string {
  switch (severity) {
    case "ok":
      return `${dpi} DPI — print-ready.`;
    case "warn":
      return `${dpi} DPI — acceptable but below ${goodAt} DPI. Consider a higher-resolution source.`;
    case "error":
      return dpi <= 0
        ? "No effective DPI — check the image source."
        : `${dpi} DPI — too low for clean printing. Will look pixelated.`;
  }
}

/**
 * Convenience that returns a fully-formed `DpiBadgeInfo` for the badge UI.
 * Combines `effectiveDpi`, `dpiSeverity`, and a recommendation string.
 */
export function summarizeDpi(
  naturalW: number,
  naturalH: number,
  printedW: number,
  printedH: number,
  opts: DpiSeverityThresholds & { printDpi?: number } = {},
): DpiBadgeInfo {
  const dpi = effectiveDpi(naturalW, naturalH, printedW, printedH, opts.printDpi ?? DEFAULT_PRINT_DPI);
  const severity = dpiSeverity(dpi, opts);
  const goodAt = opts.goodAt ?? DEFAULT_GOOD_AT;
  return {
    effectiveDpi: dpi,
    severity,
    recommendation: recommendationFor(severity, dpi, goodAt),
  };
}
