/**
 * Unit tests for engine/colorBlindFilter.ts — SVG color-matrix helpers
 * powering the ColorBlindProofShield (#7).
 */
import { describe, it, expect } from "vitest";
import {
  cvdSvgMatrix,
  cvdFilterId,
  CVD_LABELS,
  CVD_TYPES,
  type CVDType,
} from "../engine/colorBlindFilter";

describe("CVD enumeration", () => {
  it("exports exactly three CVD types", () => {
    expect(CVD_TYPES).toHaveLength(3);
    expect(new Set(CVD_TYPES).size).toBe(3);
  });

  it("provides a non-empty label for every CVD type", () => {
    for (const t of CVD_TYPES) {
      expect(CVD_LABELS[t]).toBeTruthy();
      expect(CVD_LABELS[t].length).toBeGreaterThan(2);
    }
  });
});

describe("cvdSvgMatrix", () => {
  it("emits 20 numbers in a single space-separated string (4 rows × 5 cols)", () => {
    for (const t of CVD_TYPES) {
      const value = cvdSvgMatrix(t);
      const tokens = value.split(/\s+/).filter(Boolean);
      expect(tokens).toHaveLength(20);
      // Every token must parse to a finite number.
      for (const tok of tokens) {
        expect(Number.isFinite(Number(tok))).toBe(true);
      }
    }
  });

  it("preserves the alpha row as pass-through (0 0 0 1 0)", () => {
    for (const t of CVD_TYPES) {
      const tokens = cvdSvgMatrix(t).split(/\s+/).filter(Boolean);
      // Last 5 tokens are the alpha + bias row.
      expect(tokens.slice(15)).toEqual(["0", "0", "0", "1", "0"]);
    }
  });

  it("matches the published Brettel/Viénot protanopia row 0", () => {
    // First 3 numbers are the R-channel coefficients; bias columns are 0.
    const tokens = cvdSvgMatrix("protanopia").split(/\s+/).filter(Boolean);
    expect(Number(tokens[0])).toBeCloseTo(0.567, 3);
    expect(Number(tokens[1])).toBeCloseTo(0.433, 3);
    expect(Number(tokens[2])).toBeCloseTo(0.0,   3);
    expect(Number(tokens[3])).toBe(0); // alpha column for R row
    expect(Number(tokens[4])).toBe(0); // bias column for R row
  });

  it("each CVD type produces a distinct matrix", () => {
    const a = cvdSvgMatrix("protanopia");
    const b = cvdSvgMatrix("deuteranopia");
    const c = cvdSvgMatrix("tritanopia");
    expect(a).not.toBe(b);
    expect(b).not.toBe(c);
    expect(a).not.toBe(c);
  });

  it("RGB rows sum close to 1 (CVD matrices are luminance-preserving)", () => {
    for (const t of CVD_TYPES) {
      const tokens = cvdSvgMatrix(t).split(/\s+/).filter(Boolean).map(Number);
      // Rows are at offsets 0, 5, 10 — first three columns are RGB coefficients.
      const rRow = tokens[0] + tokens[1] + tokens[2];
      const gRow = tokens[5] + tokens[6] + tokens[7];
      const bRow = tokens[10] + tokens[11] + tokens[12];
      expect(rRow).toBeCloseTo(1, 1);
      expect(gRow).toBeCloseTo(1, 1);
      expect(bRow).toBeCloseTo(1, 1);
    }
  });
});

describe("cvdFilterId", () => {
  it("returns deterministic ids per (type, scope) pair", () => {
    for (const t of CVD_TYPES) {
      expect(cvdFilterId(t)).toBe(cvdFilterId(t));
      expect(cvdFilterId(t)).toMatch(/^zomieks-cvd-/);
    }
  });

  it("namespaces with a custom scope so multiple shields can coexist", () => {
    const a = cvdFilterId("protanopia", "left");
    const b = cvdFilterId("protanopia", "right");
    expect(a).not.toBe(b);
    expect(a).toBe("left-cvd-protanopia");
    expect(b).toBe("right-cvd-protanopia");
  });

  it("ids are valid CSS/SVG identifiers (no whitespace, no special chars)", () => {
    for (const t of CVD_TYPES) {
      const id = cvdFilterId(t);
      expect(id).toMatch(/^[A-Za-z][\w-]*$/);
    }
  });
});

describe("type narrowing", () => {
  it("CVDType allows only the three published values", () => {
    // Compile-time check via array literal — extending this list would fail to compile.
    const allowed: CVDType[] = ["protanopia", "deuteranopia", "tritanopia"];
    expect(allowed).toEqual(Array.from(CVD_TYPES));
  });
});
