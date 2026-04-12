/**
 * Unit tests for engine/inkLimitOverlay.ts — the configurable TAC heatmap
 * powering the InkLimitOverlay canvas control (#8).
 *
 * The design-tool vitest project uses the node environment, so ImageData
 * isn't built in. Polyfill it before importing the module under test.
 */
import { describe, it, expect, beforeAll } from "vitest";

beforeAll(() => {
  if (typeof (globalThis as { ImageData?: unknown }).ImageData === "undefined") {
    class ImageDataPolyfill {
      readonly width: number;
      readonly height: number;
      readonly data: Uint8ClampedArray;
      constructor(arg1: number | Uint8ClampedArray, arg2: number, arg3?: number) {
        if (typeof arg1 === "number") {
          this.width = arg1;
          this.height = arg2;
          this.data = new Uint8ClampedArray(arg1 * arg2 * 4);
        } else {
          this.data = arg1;
          this.width = arg2;
          this.height = arg3 ?? arg1.length / 4 / arg2;
        }
      }
    }
    (globalThis as { ImageData?: unknown }).ImageData = ImageDataPolyfill;
  }
});

const {
  tacFromRgb,
  buildInkHeatmap,
  summarizeInkUsage,
} = await import("../engine/inkLimitOverlay");

/** Build a small RGBA ImageData from a list of {r,g,b,a} pixels. */
function makeImageData(pixels: { r: number; g: number; b: number; a?: number }[]): ImageData {
  const data = new Uint8ClampedArray(pixels.length * 4);
  pixels.forEach((p, i) => {
    data[i * 4] = p.r;
    data[i * 4 + 1] = p.g;
    data[i * 4 + 2] = p.b;
    data[i * 4 + 3] = p.a ?? 255;
  });
  return new ImageData(data, pixels.length, 1);
}

describe("tacFromRgb", () => {
  it("white (no ink) yields 0% TAC", () => {
    expect(tacFromRgb(255, 255, 255)).toBe(0);
  });

  it("pure black yields 100% TAC (all K, no CMY)", () => {
    expect(tacFromRgb(0, 0, 0)).toBe(100);
  });

  it("pure cyan yields 100% TAC (only C)", () => {
    expect(tacFromRgb(0, 255, 255)).toBeCloseTo(100, 1);
  });

  it("blue (R=0, G=0, B=255) needs C and M ink → ~200% TAC", () => {
    expect(tacFromRgb(0, 0, 255)).toBeCloseTo(200, 1);
  });

  it("a deep blue (0,0,100) pushes TAC above 250%", () => {
    // rgb(0,0,100) → C=100%, M=100%, Y=0%, K≈61% → ~261% TAC
    expect(tacFromRgb(0, 0, 100)).toBeGreaterThan(250);
  });

  it("clamps negative inputs to 0% safely", () => {
    expect(tacFromRgb(-10, -10, -10)).toBe(0);
  });

  it("clamps >255 inputs to white-equivalent (low TAC)", () => {
    expect(tacFromRgb(300, 300, 300)).toBe(0);
  });
});

describe("buildInkHeatmap", () => {
  it("paints red where TAC ≥ errorAt", () => {
    // Use rgb(0,0,100) → ~261% TAC, with errorAt set just below it.
    const tac = tacFromRgb(0, 0, 100);
    expect(tac).toBeGreaterThan(250);
    const img = makeImageData([{ r: 0, g: 0, b: 100 }]);
    const out = buildInkHeatmap(img, { warnAt: 150, errorAt: Math.floor(tac) });
    expect(out.data[0]).toBe(255); // R
    expect(out.data[1]).toBe(0);   // G
    expect(out.data[2]).toBe(0);   // B
    expect(out.data[3]).toBe(120); // alpha = error
  });

  it("paints amber in the warn band", () => {
    const tac = tacFromRgb(0, 0, 255); // ~200%
    const img = makeImageData([{ r: 0, g: 0, b: 255 }]);
    const out = buildInkHeatmap(img, { warnAt: tac - 1, errorAt: tac + 50 });
    expect(out.data[0]).toBe(255);
    expect(out.data[1]).toBe(200);
    expect(out.data[2]).toBe(0);
    expect(out.data[3]).toBe(80);
  });

  it("safe pixels stay transparent by default", () => {
    const img = makeImageData([{ r: 255, g: 255, b: 255 }]); // 0% TAC
    const out = buildInkHeatmap(img);
    expect(out.data[3]).toBe(0);
  });

  it("safe pixels get a faint green when showSafe is true", () => {
    const img = makeImageData([{ r: 255, g: 255, b: 255 }]);
    const out = buildInkHeatmap(img, { showSafe: true });
    expect(out.data[1]).toBe(200);
    expect(out.data[3]).toBe(30);
  });

  it("skips fully-transparent source pixels", () => {
    const img = makeImageData([{ r: 0, g: 0, b: 0, a: 0 }]); // pure black but transparent
    const out = buildInkHeatmap(img, { showSafe: true });
    expect(out.data[3]).toBe(0); // overlay stays transparent too
  });

  it("swaps thresholds defensively if caller passes them backwards", () => {
    // warnAt > errorAt should not crash and should still classify correctly.
    const img = makeImageData([{ r: 0, g: 0, b: 0 }]); // 100% TAC
    const out = buildInkHeatmap(img, { warnAt: 350, errorAt: 50 });
    // After defensive swap: warnAt=50, errorAt=350 → 100% is in warn band
    expect(out.data[0]).toBe(255);
    expect(out.data[1]).toBe(200);
  });
});

describe("summarizeInkUsage", () => {
  it("counts pixels into error / warn / safe buckets", () => {
    // Custom thresholds chosen so each synthetic pixel lands in a known bucket.
    // (UCR conversion peaks around ~300% TAC, so default 250/300 thresholds
    //  are hard to populate from synthetic colors — pick values explicitly.)
    const img = makeImageData([
      { r: 255, g: 255, b: 255 }, //   0% → safe
      { r: 200, g: 255, b: 255 }, //  ~22% → safe
      { r: 0, g: 100, b: 100 },   // ~161% → warn (150–200 band)
      { r: 0, g: 0, b: 100 },     // ~261% → error (≥200)
    ]);
    const summary = summarizeInkUsage(img, { warnAt: 150, errorAt: 200 });
    expect(summary.opaquePixels).toBe(4);
    expect(summary.errorPixels).toBe(1);
    expect(summary.warnPixels).toBe(1);
    expect(summary.safePixels).toBe(2);
    expect(summary.maxTac).toBeGreaterThan(250);
  });

  it("ignores fully transparent pixels", () => {
    const img = makeImageData([
      { r: 0, g: 0, b: 0, a: 0 },
      { r: 0, g: 0, b: 0, a: 255 },
    ]);
    const summary = summarizeInkUsage(img);
    expect(summary.opaquePixels).toBe(1);
  });

  it("reports maxTac of 0 for an empty image", () => {
    const img = new ImageData(0, 0);
    const summary = summarizeInkUsage(img);
    expect(summary.maxTac).toBe(0);
    expect(summary.opaquePixels).toBe(0);
  });

  it("custom thresholds reroute pixels between buckets", () => {
    const img = makeImageData([{ r: 0, g: 0, b: 255 }]); // ~200%
    const lax = summarizeInkUsage(img, { warnAt: 300, errorAt: 350 });
    const strict = summarizeInkUsage(img, { warnAt: 150, errorAt: 250 });
    expect(lax.warnPixels).toBe(0);
    expect(lax.safePixels).toBe(1);
    expect(strict.warnPixels).toBe(1);
    expect(strict.safePixels).toBe(0);
  });
});
