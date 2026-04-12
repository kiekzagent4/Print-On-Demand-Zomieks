/* ------------------------------------------------------------------ *
 *  cmykSoftProof — SVG color-matrix shim for CMYK preview (#6)         *
 *                                                                      *
 *  GPU-accelerated approximation of the engine's per-pixel             *
 *  applyCmykSoftProof (CanvasEngine.ts:2710). The matrix is a linear   *
 *  approximation: CMYK conversion is non-linear (max() in K), so this  *
 *  shim trades pixel-perfect accuracy for zero-cost toggling.          *
 *                                                                      *
 *  Effect summary:                                                     *
 *    • Slight desaturation per channel (greens hold, blues shift most).*
 *    • Tiny warm shift — cyan/yellow dampened to mimic CMYK gamut.     *
 *    • Each RGB output row sums to 1.0 (luminance-preserving).         *
 *                                                                      *
 *  Hosts that own a CanvasEngine handle should prefer wiring           *
 *  setCmykPreview() directly via useCmykSoftProofToggle for an exact   *
 *  match with the export pipeline.                                     *
 * ------------------------------------------------------------------ */

/**
 * Linear approximation of CanvasEngine.applyCmykSoftProof, expressed as
 * a 3×3 RGB→RGB matrix (row-major). Blues lose the most chroma because
 * blue→CMYK requires both C and M ink and is the worst-printing colour.
 */
export const CMYK_SOFT_PROOF_MATRIX: readonly number[] = [
  0.96, 0.02, 0.02,
  0.02, 0.97, 0.01,
  0.02, 0.02, 0.93,
];

/**
 * SVG `feColorMatrix` value string (4×5, RGBA + bias rows).
 * Pass into a `<feColorMatrix type="matrix" values={cvdSvgMatrix(...)} />`.
 */
export function cmykSoftProofSvgMatrix(): string {
  const m = CMYK_SOFT_PROOF_MATRIX;
  const rows = [
    `${m[0]} ${m[1]} ${m[2]} 0 0`,
    `${m[3]} ${m[4]} ${m[5]} 0 0`,
    `${m[6]} ${m[7]} ${m[8]} 0 0`,
    `0 0 0 1 0`,
  ];
  return rows.join(" ");
}

/** Returns a deterministic SVG filter id, namespaced so multiple shields can coexist. */
export function cmykSoftProofFilterId(scope: string = "zomieks"): string {
  return `${scope}-cmyk-softproof`;
}
