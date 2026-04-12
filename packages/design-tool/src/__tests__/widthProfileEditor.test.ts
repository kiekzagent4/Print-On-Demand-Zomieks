/**
 * Unit tests for engine/widthProfileEditor.ts (#21).
 * Pure geometry + profile mutation. Node env, no DOM.
 */
import { describe, it, expect } from "vitest";
import {
  computeWidthHandlePositions,
  cumulativeLengths,
  defaultStrokeWidthProfile,
  hitTestWidthHandle,
  pointAlongPath,
  sampleProfileToArray,
  tNearestPoint,
  totalPathLength,
  uniformStrokeWidthProfile,
  updateWidthControlPoint,
  type PathPoint,
} from "../engine/widthProfileEditor";

/** A horizontal 100-px line from (0,0) to (100,0). Outward normal = (0, -1). */
const HORIZONTAL: PathPoint[] = [
  { x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 },
];

describe("default + uniform profile", () => {
  it("default is a 3-point calligraphic ribbon, full width at the centre", () => {
    const p = defaultStrokeWidthProfile();
    expect(p.points).toHaveLength(3);
    expect(p.points[1]).toEqual({ t: 0.5, width: 1 });
    expect(p.points[0].t).toBe(0);
    expect(p.points[2].t).toBe(1);
  });

  it("uniform produces 2 endpoints with the same width, clamped to [0, 1]", () => {
    expect(uniformStrokeWidthProfile().points).toEqual([{ t: 0, width: 1 }, { t: 1, width: 1 }]);
    expect(uniformStrokeWidthProfile(2).points[0].width).toBe(1);
    expect(uniformStrokeWidthProfile(-1).points[0].width).toBe(0);
  });
});

describe("cumulativeLengths + totalPathLength", () => {
  it("returns a length per vertex, ascending, 0 at the start", () => {
    const ls = cumulativeLengths(HORIZONTAL);
    expect(ls).toEqual([0, 50, 100]);
    expect(totalPathLength(HORIZONTAL)).toBe(100);
  });
  it("handles short paths gracefully", () => {
    expect(totalPathLength([])).toBe(0);
    expect(totalPathLength([{ x: 5, y: 5 }])).toBe(0);
  });
});

describe("pointAlongPath", () => {
  it("returns first/last vertex for t=0 and t=1", () => {
    expect(pointAlongPath(HORIZONTAL, 0)).toMatchObject({ x: 0, y: 0, segIdx: 0 });
    expect(pointAlongPath(HORIZONTAL, 1)).toMatchObject({ x: 100, y: 0 });
  });
  it("interpolates within a segment", () => {
    const p = pointAlongPath(HORIZONTAL, 0.5);
    expect(p.x).toBeCloseTo(50, 5);
    expect(p.y).toBeCloseTo(0, 5);
  });
  it("normal of a horizontal rightward segment is (0, 1) (perpendicular, +y screen-down)", () => {
    // Matches the engine's own convention in advancedVector.renderWidthProfileHandles.
    const p = pointAlongPath(HORIZONTAL, 0.5);
    expect(p.normal.x).toBeCloseTo(0, 5);
    expect(p.normal.y).toBeCloseTo(1, 5);
  });
  it("clamps t to [0, 1] defensively", () => {
    expect(pointAlongPath(HORIZONTAL, -1).x).toBe(0);
    expect(pointAlongPath(HORIZONTAL, 99).x).toBe(100);
  });
  it("falls back gracefully for empty / zero-length paths", () => {
    expect(pointAlongPath([], 0.5)).toMatchObject({ x: 0, y: 0 });
    expect(pointAlongPath([{ x: 5, y: 5 }], 0.5)).toMatchObject({ x: 5, y: 5 });
    expect(pointAlongPath([{ x: 1, y: 1 }, { x: 1, y: 1 }], 0.5)).toMatchObject({ x: 1, y: 1 });
  });
});

describe("computeWidthHandlePositions", () => {
  it("computes per-point centre + left/right handles offset along the normal", () => {
    const profile = uniformStrokeWidthProfile(); // width=1 at t=0 and t=1
    const positions = computeWidthHandlePositions(HORIZONTAL, profile, 20);
    expect(positions).toHaveLength(2);
    // widthPx = (1 * 20) / 2 = 10
    expect(positions[0].widthPx).toBe(10);
    // Normal for horizontal-right is (0, 1). +normal handle = "left" = (0, +10).
    expect(positions[0].left.x).toBeCloseTo(0, 5);
    expect(positions[0].left.y).toBeCloseTo(10, 5);
    expect(positions[0].right.x).toBeCloseTo(0, 5);
    expect(positions[0].right.y).toBeCloseTo(-10, 5);
  });

  it("returns empty for short paths or empty profiles", () => {
    expect(computeWidthHandlePositions([{ x: 0, y: 0 }], uniformStrokeWidthProfile(), 10)).toEqual([]);
    expect(computeWidthHandlePositions(HORIZONTAL, { points: [] }, 10)).toEqual([]);
  });
});

describe("hitTestWidthHandle", () => {
  const positions = computeWidthHandlePositions(HORIZONTAL, uniformStrokeWidthProfile(), 20);

  it("returns null when the pointer is outside hit radius of every handle", () => {
    expect(hitTestWidthHandle(positions, 50, 50)).toBeNull();
  });
  it("returns the closest handle within the radius, with side + index + distance", () => {
    // handle [0].left is at (0, +10) — pointer at (1, 9) is sqrt(2) away
    const hit = hitTestWidthHandle(positions, 1, 9, 8);
    expect(hit).not.toBeNull();
    expect(hit?.index).toBe(0);
    expect(hit?.side).toBe("left");
    expect(hit?.distance).toBeCloseTo(Math.SQRT2, 5);
  });
  it("ties resolved by min distance (further handle ignored when closer one is in range)", () => {
    // Point (0, 0) is equidistant to left and right of handle 0 (both at 10);
    // should still return one of them since both are inside radius 12.
    const hit = hitTestWidthHandle(positions, 0, 0, 12);
    expect(hit).not.toBeNull();
    expect(["left", "right"]).toContain(hit?.side);
  });
});

describe("updateWidthControlPoint", () => {
  it("clamps width into [0, 1] and re-sorts by t", () => {
    const p = uniformStrokeWidthProfile();
    const next = updateWidthControlPoint(p, 0, { width: 2, t: 0.9 });
    expect(next.points[0].t).toBeLessThanOrEqual(next.points[1].t);
    expect(next.points.find((pt) => pt.width === 1)).toBeDefined();
  });
  it("ref-equal short-circuits when no field actually changes", () => {
    const p = uniformStrokeWidthProfile();
    expect(updateWidthControlPoint(p, 0, { width: 1, t: 0 })).toBe(p);
  });
  it("ignores out-of-range index", () => {
    const p = uniformStrokeWidthProfile();
    expect(updateWidthControlPoint(p, 99, { width: 0.5 })).toBe(p);
    expect(updateWidthControlPoint(p, -1, { width: 0.5 })).toBe(p);
  });
});

describe("tNearestPoint", () => {
  it("returns the projection t of any point onto the polyline", () => {
    expect(tNearestPoint(HORIZONTAL, 0, 0)).toBeCloseTo(0, 5);
    expect(tNearestPoint(HORIZONTAL, 50, 0)).toBeCloseTo(0.5, 5);
    expect(tNearestPoint(HORIZONTAL, 100, 0)).toBeCloseTo(1, 5);
  });
  it("clamps to segment endpoints when projecting past the path", () => {
    expect(tNearestPoint(HORIZONTAL, -50, 0)).toBeCloseTo(0, 5);
    expect(tNearestPoint(HORIZONTAL, 200, 0)).toBeCloseTo(1, 5);
  });
  it("works for points off the path (perpendicular distance ignored)", () => {
    expect(tNearestPoint(HORIZONTAL, 25, 30)).toBeCloseTo(0.25, 5);
  });
});

describe("sampleProfileToArray", () => {
  it("samples N evenly-spaced widths along the profile", () => {
    const arr = sampleProfileToArray(uniformStrokeWidthProfile(0.5), 5);
    expect(arr).toHaveLength(5);
    for (const w of arr) expect(w).toBeCloseTo(0.5, 5);
  });
  it("uses smoothstep interpolation for the calligraphic default", () => {
    const arr = sampleProfileToArray(defaultStrokeWidthProfile(), 11);
    expect(arr[0]).toBeCloseTo(0.2, 5);
    expect(arr[5]).toBeCloseTo(1, 5);
    expect(arr[10]).toBeCloseTo(0.2, 5);
    // Smoothstep means widths near the centre are higher than linear average:
    expect(arr[3]).toBeGreaterThan(0.2);
    expect(arr[3]).toBeLessThan(1);
  });
  it("count < 2 still returns at least two samples (renderer requirement)", () => {
    expect(sampleProfileToArray(uniformStrokeWidthProfile(), 0)).toHaveLength(2);
    expect(sampleProfileToArray(uniformStrokeWidthProfile(), 1)).toHaveLength(2);
  });
});
