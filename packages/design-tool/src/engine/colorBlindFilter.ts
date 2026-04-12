/* ------------------------------------------------------------------ *
 *  colorBlindFilter — SVG color-matrix filters for CVD proof (#7)      *
 *                                                                      *
 *  GPU-accelerated color-blindness preview via CSS `filter: url(#id)`. *
 *  Matrices match the Brettel/Viénot transformation already shipped in *
 *  engine/advancedTools.ts:CVD_MATRICES, so this overlay agrees with   *
 *  the CPU-side applyColorBlindSim used by export pipelines.           *
 * ------------------------------------------------------------------ */

import type { CVDType } from "./advancedTools";

export type { CVDType };

/** Display label for each CVD type, suitable for a picker dropdown. */
export const CVD_LABELS: Record<CVDType, string> = {
  protanopia:   "Protanopia (red-blind)",
  deuteranopia: "Deuteranopia (green-blind)",
  tritanopia:   "Tritanopia (blue-blind)",
};

/** Ordered list for stable picker rendering. */
export const CVD_TYPES: readonly CVDType[] = ["protanopia", "deuteranopia", "tritanopia"];

/**
 * Brettel/Viénot CVD simulation matrices, expressed as 3×3 row-major
 * (RGB → RGB). Identical to engine/advancedTools.ts:CVD_MATRICES — kept
 * inline here so this module has no run-time dependency on advancedTools.
 */
const CVD_MATRICES: Record<CVDType, readonly number[]> = {
  protanopia: [
    0.567, 0.433, 0.000,
    0.558, 0.442, 0.000,
    0.000, 0.242, 0.758,
  ],
  deuteranopia: [
    0.625, 0.375, 0.000,
    0.700, 0.300, 0.000,
    0.000, 0.300, 0.700,
  ],
  tritanopia: [
    0.950, 0.050, 0.000,
    0.000, 0.433, 0.567,
    0.000, 0.475, 0.525,
  ],
};

/**
 * Build the 4×5 SVG `feColorMatrix` value string for a CVD type.
 * Layout: each row is `r g b a bias`. Alpha + bias rows are pass-through.
 *
 * Returns a single space-separated string suitable for the `values`
 * attribute of an `<feColorMatrix type="matrix">` element.
 */
export function cvdSvgMatrix(type: CVDType): string {
  const m = CVD_MATRICES[type];
  // SVG feColorMatrix expects 20 values: 5 per row (R, G, B, A rows).
  const rows = [
    `${m[0]} ${m[1]} ${m[2]} 0 0`,
    `${m[3]} ${m[4]} ${m[5]} 0 0`,
    `${m[6]} ${m[7]} ${m[8]} 0 0`,
    `0 0 0 1 0`,
  ];
  return rows.join(" ");
}

/** Returns a deterministic SVG filter id for a given CVD type. */
export function cvdFilterId(type: CVDType, scope: string = "zomieks"): string {
  return `${scope}-cvd-${type}`;
}
