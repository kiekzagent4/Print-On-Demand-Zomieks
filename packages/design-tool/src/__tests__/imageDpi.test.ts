/**
 * Unit tests for engine/imageDpi.ts — DPI math, severity classification,
 * and the DpiBadgeInfo summary used by the DpiBadgeOverlay control (#11).
 */
import { describe, it, expect } from "vitest";
import {
  effectiveDpi,
  dpiSeverity,
  summarizeDpi,
} from "../engine/imageDpi";

describe("effectiveDpi", () => {
  // A4 print area at 300 DPI is 2480×3508 px. A 2480×3508 source = exactly 300.
  it("reports 300 for a source that exactly fills the print area at 300 DPI", () => {
    expect(effectiveDpi(2480, 3508, 2480, 3508)).toBe(300);
  });

  it("doubles the DPI when the source is twice the printed pixels (2x scale)", () => {
    // Source 2x larger than print area → 600 DPI when printed
    expect(effectiveDpi(4960, 7016, 2480, 3508)).toBe(600);
  });

  it("halves the DPI when the source is half the printed pixels (0.5x scale)", () => {
    expect(effectiveDpi(1240, 1754, 2480, 3508)).toBe(150);
  });

  it("reports the worst (smaller) axis when aspect ratios differ", () => {
    // Source: tall and narrow — width is the bottleneck
    // 1000 wide → printed 2480 → 1000/2480 * 300 ≈ 121 DPI
    // 4000 tall → printed 3508 → 4000/3508 * 300 ≈ 342 DPI
    // Worst axis: ~121 DPI
    expect(effectiveDpi(1000, 4000, 2480, 3508)).toBe(121);
  });

  it("respects a custom printDpi (e.g. 600 for fine-art presses)", () => {
    // Same source/print pixels but at 600 DPI → effective doubles
    expect(effectiveDpi(2480, 3508, 2480, 3508, 600)).toBe(600);
  });

  it("returns 0 (never NaN) for non-positive inputs", () => {
    expect(effectiveDpi(0, 100, 100, 100)).toBe(0);
    expect(effectiveDpi(100, 0, 100, 100)).toBe(0);
    expect(effectiveDpi(100, 100, 0, 100)).toBe(0);
    expect(effectiveDpi(100, 100, 100, 0)).toBe(0);
    expect(effectiveDpi(100, 100, 100, 100, 0)).toBe(0);
    expect(effectiveDpi(-1, 100, 100, 100)).toBe(0);
  });
});

describe("dpiSeverity", () => {
  it("classifies the standard thresholds: <150 error, 150-299 warn, ≥300 ok", () => {
    expect(dpiSeverity(72)).toBe("error");
    expect(dpiSeverity(149)).toBe("error");
    expect(dpiSeverity(150)).toBe("warn");
    expect(dpiSeverity(250)).toBe("warn");
    expect(dpiSeverity(299)).toBe("warn");
    expect(dpiSeverity(300)).toBe("ok");
    expect(dpiSeverity(600)).toBe("ok");
  });

  it("treats 0, negatives, and non-finite values as error", () => {
    expect(dpiSeverity(0)).toBe("error");
    expect(dpiSeverity(-50)).toBe("error");
    expect(dpiSeverity(NaN)).toBe("error");
    // Infinity is non-finite — nonsensical DPI, classified as error.
    expect(dpiSeverity(Infinity)).toBe("error");
  });

  it("respects custom thresholds", () => {
    // Stricter: warn below 200, good at 400
    const opts = { warnBelow: 200, goodAt: 400 };
    expect(dpiSeverity(199, opts)).toBe("error");
    expect(dpiSeverity(200, opts)).toBe("warn");
    expect(dpiSeverity(399, opts)).toBe("warn");
    expect(dpiSeverity(400, opts)).toBe("ok");
  });
});

describe("summarizeDpi", () => {
  it("returns ok severity + print-ready recommendation for a 300-DPI image", () => {
    const info = summarizeDpi(2480, 3508, 2480, 3508);
    expect(info.effectiveDpi).toBe(300);
    expect(info.severity).toBe("ok");
    expect(info.recommendation).toMatch(/print-ready/i);
  });

  it("returns warn severity + 'consider higher resolution' for a borderline image", () => {
    const info = summarizeDpi(1488, 2104, 2480, 3508); // ~180 DPI
    expect(info.severity).toBe("warn");
    expect(info.effectiveDpi).toBeGreaterThanOrEqual(150);
    expect(info.effectiveDpi).toBeLessThan(300);
    expect(info.recommendation).toMatch(/below|higher-resolution/i);
  });

  it("returns error severity + 'pixelated' message for a low-DPI image", () => {
    const info = summarizeDpi(600, 800, 2480, 3508); // ~68 DPI
    expect(info.severity).toBe("error");
    expect(info.effectiveDpi).toBeLessThan(150);
    expect(info.recommendation).toMatch(/pixelated/i);
  });

  it("handles bad inputs gracefully (no NaN, severity = error)", () => {
    const info = summarizeDpi(0, 0, 100, 100);
    expect(info.effectiveDpi).toBe(0);
    expect(info.severity).toBe("error");
    expect(info.recommendation).toMatch(/check the image source/i);
  });

  it("threshold overrides cascade through to severity classification", () => {
    // 250 DPI image judged against a strict 300/400 scale → warn
    const info = summarizeDpi(2067, 2924, 2480, 3508, { warnBelow: 200, goodAt: 400 });
    expect(info.effectiveDpi).toBe(250);
    expect(info.severity).toBe("warn");
  });
});
