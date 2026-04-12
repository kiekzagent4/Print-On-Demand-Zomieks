/**
 * Unit tests for engine/cmykSoftProof.ts — SVG matrix shim used by the
 * CmykSoftProofShield (#6). Does not test the hook (separate file with
 * jsdom env override).
 */
import { describe, it, expect } from "vitest";
import {
  CMYK_SOFT_PROOF_MATRIX,
  cmykSoftProofSvgMatrix,
  cmykSoftProofFilterId,
} from "../engine/cmykSoftProof";

describe("CMYK_SOFT_PROOF_MATRIX", () => {
  it("is a 9-element 3×3 row-major matrix", () => {
    expect(CMYK_SOFT_PROOF_MATRIX).toHaveLength(9);
    for (const v of CMYK_SOFT_PROOF_MATRIX) {
      expect(typeof v).toBe("number");
      expect(Number.isFinite(v)).toBe(true);
    }
  });

  it("each RGB row sums close to 1.0 (luminance-preserving)", () => {
    const m = CMYK_SOFT_PROOF_MATRIX;
    const rRow = m[0] + m[1] + m[2];
    const gRow = m[3] + m[4] + m[5];
    const bRow = m[6] + m[7] + m[8];
    expect(rRow).toBeCloseTo(1, 1);
    expect(gRow).toBeCloseTo(1, 1);
    expect(bRow).toBeCloseTo(1, 1);
  });

  it("blue channel loses the most chroma (matches engine behaviour)", () => {
    // Diagonal entries: R=m[0], G=m[4], B=m[8]. Blue should be lowest.
    const m = CMYK_SOFT_PROOF_MATRIX;
    expect(m[8]).toBeLessThan(m[0]);
    expect(m[8]).toBeLessThan(m[4]);
  });
});

describe("cmykSoftProofSvgMatrix", () => {
  it("emits exactly 20 numeric tokens (4 rows × 5 cols)", () => {
    const tokens = cmykSoftProofSvgMatrix().split(/\s+/).filter(Boolean);
    expect(tokens).toHaveLength(20);
    for (const tok of tokens) {
      expect(Number.isFinite(Number(tok))).toBe(true);
    }
  });

  it("preserves the alpha row as pass-through (0 0 0 1 0)", () => {
    const tokens = cmykSoftProofSvgMatrix().split(/\s+/).filter(Boolean);
    expect(tokens.slice(15)).toEqual(["0", "0", "0", "1", "0"]);
  });

  it("places the bias columns at index 3 and 4 of every RGB row", () => {
    const tokens = cmykSoftProofSvgMatrix().split(/\s+/).filter(Boolean);
    for (const rowStart of [0, 5, 10]) {
      expect(tokens[rowStart + 3]).toBe("0"); // alpha column for RGB rows
      expect(tokens[rowStart + 4]).toBe("0"); // bias column
    }
  });

  it("first row matches CMYK_SOFT_PROOF_MATRIX coefficients", () => {
    const tokens = cmykSoftProofSvgMatrix().split(/\s+/).filter(Boolean);
    expect(Number(tokens[0])).toBeCloseTo(CMYK_SOFT_PROOF_MATRIX[0], 5);
    expect(Number(tokens[1])).toBeCloseTo(CMYK_SOFT_PROOF_MATRIX[1], 5);
    expect(Number(tokens[2])).toBeCloseTo(CMYK_SOFT_PROOF_MATRIX[2], 5);
  });
});

describe("cmykSoftProofFilterId", () => {
  it("returns a deterministic id for the default scope", () => {
    expect(cmykSoftProofFilterId()).toBe("zomieks-cmyk-softproof");
  });

  it("namespaces with a custom scope so multiple shields can coexist", () => {
    expect(cmykSoftProofFilterId("left")).toBe("left-cmyk-softproof");
    expect(cmykSoftProofFilterId("right")).toBe("right-cmyk-softproof");
  });

  it("ids are valid CSS/SVG identifiers (no whitespace, no special chars)", () => {
    expect(cmykSoftProofFilterId()).toMatch(/^[A-Za-z][\w-]*$/);
    expect(cmykSoftProofFilterId("ns_1")).toMatch(/^[A-Za-z][\w-]*$/);
  });
});
