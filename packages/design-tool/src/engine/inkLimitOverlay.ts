/* ------------------------------------------------------------------ *
 *  inkLimitOverlay — configurable TAC (Total Area Coverage) heatmap (#8) *
 *                                                                      *
 *  Pure pixel math for a per-printer ink-coverage warning. The existing *
 *  generateInkHeatmap in printQualityUtils.ts uses hardcoded 250%/300% *
 *  thresholds, which won't fit every printer (DTG ≈ 240–280%, offset   *
 *  ≈ 280–320%). This module exposes the same heatmap with caller-      *
 *  provided thresholds so the live overlay control can be configured.  *
 *                                                                      *
 *  CMYK math: matches engine/colorProfile.ts:rgbToCmyk for consistency. *
 * ------------------------------------------------------------------ */

export interface InkLimitThresholds {
  /** % at or above which a pixel is amber. Default 250. */
  warnAt?: number;
  /** % at or above which a pixel is red. Default 300. */
  errorAt?: number;
  /** When true, safe pixels get a faint green tint (debug aid). Default false. */
  showSafe?: boolean;
}

export interface InkUsageSummary {
  /** Maximum TAC % observed across all opaque pixels. */
  maxTac: number;
  /** Pixel count strictly above errorAt. */
  errorPixels: number;
  /** Pixel count at warnAt..errorAt range. */
  warnPixels: number;
  /** Pixel count below warnAt (includes pure white). */
  safePixels: number;
  /** Total opaque pixels considered. */
  opaquePixels: number;
}

const DEFAULT_WARN = 250;
const DEFAULT_ERROR = 300;

/**
 * Total Area Coverage % for a single sRGB pixel, using the same UCR/GCR
 * conversion as colorProfile.ts:rgbToCmyk. Returns 0–400.
 */
export function tacFromRgb(r: number, g: number, b: number): number {
  if (r < 0 || g < 0 || b < 0) return 0;
  const rr = Math.min(255, r) / 255;
  const gg = Math.min(255, g) / 255;
  const bb = Math.min(255, b) / 255;
  const k = 1 - Math.max(rr, gg, bb);
  if (k >= 1) return 100; // pure black → 100% K, no other ink
  const invK = 1 / (1 - k);
  const c = (1 - rr - k) * invK;
  const m = (1 - gg - k) * invK;
  const y = (1 - bb - k) * invK;
  return (c + m + y + k) * 100;
}

/** Resolve the active thresholds with defaults applied. */
function resolveThresholds(opts: InkLimitThresholds): { warnAt: number; errorAt: number; showSafe: boolean } {
  const warnAt = opts.warnAt ?? DEFAULT_WARN;
  const errorAt = opts.errorAt ?? DEFAULT_ERROR;
  // Defensive: errorAt should always be ≥ warnAt; swap if caller passes them backwards.
  return {
    warnAt: Math.min(warnAt, errorAt),
    errorAt: Math.max(warnAt, errorAt),
    showSafe: opts.showSafe ?? false,
  };
}

/**
 * Build a heatmap ImageData the same size as `imageData`. Pixel colors:
 *   - red  + α 120 → above errorAt
 *   - amber + α 80 → above warnAt, below errorAt
 *   - green + α 30 → safe (only when opts.showSafe = true)
 *   - transparent  → safe (default) or fully transparent in source
 */
export function buildInkHeatmap(
  imageData: ImageData,
  opts: InkLimitThresholds = {},
): ImageData {
  const { warnAt, errorAt, showSafe } = resolveThresholds(opts);
  const w = imageData.width;
  const h = imageData.height;
  const src = imageData.data;
  const out = new ImageData(w, h);
  const d = out.data;

  for (let i = 0; i < src.length; i += 4) {
    const a = src[i + 3];
    if (a === 0) continue; // skip fully-transparent source pixels

    const tac = tacFromRgb(src[i], src[i + 1], src[i + 2]);
    if (tac >= errorAt) {
      d[i] = 255; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 120;
    } else if (tac >= warnAt) {
      d[i] = 255; d[i + 1] = 200; d[i + 2] = 0; d[i + 3] = 80;
    } else if (showSafe) {
      d[i] = 0; d[i + 1] = 200; d[i + 2] = 0; d[i + 3] = 30;
    }
    // else leave fully transparent
  }
  return out;
}

/**
 * Single-pass scan returning maxTac plus pixel-count buckets. Useful for the
 * picker's summary readout ("Max ink: 312% — 1.4M pixels over limit").
 */
export function summarizeInkUsage(
  imageData: ImageData,
  opts: InkLimitThresholds = {},
): InkUsageSummary {
  const { warnAt, errorAt } = resolveThresholds(opts);
  const src = imageData.data;
  let maxTac = 0;
  let errorPixels = 0;
  let warnPixels = 0;
  let safePixels = 0;
  let opaquePixels = 0;

  for (let i = 0; i < src.length; i += 4) {
    if (src[i + 3] === 0) continue;
    opaquePixels++;
    const tac = tacFromRgb(src[i], src[i + 1], src[i + 2]);
    if (tac > maxTac) maxTac = tac;
    if (tac >= errorAt) errorPixels++;
    else if (tac >= warnAt) warnPixels++;
    else safePixels++;
  }

  return { maxTac, errorPixels, warnPixels, safePixels, opaquePixels };
}
