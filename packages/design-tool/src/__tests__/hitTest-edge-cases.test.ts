/**
 * Unit tests for hit test geometry — comprehensive edge cases
 */
import { describe, it, expect } from "vitest";
import {
  hitTest,
  hitTestBody,
  hitTestHandles,
  getCorners,
  getAABB,
} from "../engine/hitTest";
import type { TextObject, ImageObject } from "../engine/types";

function makeObj(overrides: Partial<TextObject> = {}): TextObject {
  return {
    id: "obj-1",
    type: "text",
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    zIndex: 0,
    visible: true,
    locked: false,
    opacity: 1,
    text: "",
    fontFamily: "Inter",
    fontSize: 16,
    fill: "#000",
    fontWeight: "normal",
    fontStyle: "normal",
    letterSpacing: 0,
    shadow: null,
    outline: null,
    textAlign: "center",
    arcRadius: 0,
    ...overrides,
  };
}

describe("hitTestBody — rotation edge cases", () => {
  it("should correctly detect a 180° rotated object", () => {
    const obj = makeObj({ x: 100, y: 100, width: 80, height: 40, rotation: Math.PI });
    // A 180° rotation means the bounding box stays the same shape
    expect(hitTestBody(100, 100, obj)).toBe(true);
    expect(hitTestBody(139, 119, obj)).toBe(true);
    expect(hitTestBody(141, 100, obj)).toBe(false);
  });

  it("should handle 45° rotation correctly", () => {
    // Square centered at origin, rotated 45°
    const obj = makeObj({ x: 0, y: 0, width: 100, height: 100, rotation: Math.PI / 4 });
    // Center should always be inside
    expect(hitTestBody(0, 0, obj)).toBe(true);
    // At the tip of the rotated diamond (corner at ~70.7, 0)
    expect(hitTestBody(70, 0, obj)).toBe(true);
    // Just outside the diamond tip
    expect(hitTestBody(72, 0, obj)).toBe(false);
  });

  it("should handle negative rotation", () => {
    const obj = makeObj({ x: 0, y: 0, width: 100, height: 100, rotation: -Math.PI / 4 });
    expect(hitTestBody(0, 0, obj)).toBe(true);
    expect(hitTestBody(70, 0, obj)).toBe(true);
    expect(hitTestBody(72, 0, obj)).toBe(false);
  });
});

describe("hitTestBody — scale edge cases", () => {
  it("should handle non-uniform scaling", () => {
    const obj = makeObj({
      x: 0, y: 0, width: 100, height: 100,
      scaleX: 0.5, scaleY: 2,
    });
    // Half-width = 100*0.5/2 = 25, half-height = 100*2/2 = 100
    expect(hitTestBody(24, 0, obj)).toBe(true);
    expect(hitTestBody(26, 0, obj)).toBe(false);
    expect(hitTestBody(0, 99, obj)).toBe(true);
    expect(hitTestBody(0, 101, obj)).toBe(false);
  });

  it("should handle very small scale", () => {
    const obj = makeObj({
      x: 0, y: 0, width: 100, height: 100,
      scaleX: 0.01, scaleY: 0.01,
    });
    // half-width = 0.5, half-height = 0.5
    expect(hitTestBody(0, 0, obj)).toBe(true);
    expect(hitTestBody(0.4, 0, obj)).toBe(true);
    expect(hitTestBody(0.6, 0, obj)).toBe(false);
  });
});

describe("hitTest — complex scenarios", () => {
  it("should handle multiple overlapping objects with different zIndex", () => {
    const objs = [
      makeObj({ id: "a", x: 0, y: 0, width: 200, height: 200, zIndex: 1 }),
      makeObj({ id: "b", x: 0, y: 0, width: 100, height: 100, zIndex: 5 }),
      makeObj({ id: "c", x: 0, y: 0, width: 50, height: 50, zIndex: 3 }),
    ];
    // Should hit the highest zIndex at (0,0)
    const result = hitTest(0, 0, objs, null);
    expect(result.objectId).toBe("b");
    expect(result.handle).toBe("body");
  });

  it("should prioritize handle check for selected object", () => {
    const objs = [
      makeObj({ id: "a", x: 0, y: 0, width: 100, height: 100, zIndex: 1 }),
      makeObj({ id: "b", x: 0, y: 0, width: 200, height: 200, zIndex: 5 }),
    ];
    // When "a" is selected, check its handles first even if "b" has higher zIndex
    // Top-left handle of "a" is at (-50, -50) from center
    const result = hitTest(-50, -50, objs, "a");
    expect(result.objectId).toBe("a");
    expect(result.handle).toBe("tl");
  });

  it("should not check handles on non-selected objects", () => {
    const obj = makeObj({ id: "a", x: 0, y: 0, width: 100, height: 100, zIndex: 1 });
    // Point at top-left handle position but object is NOT selected
    // However (-50, -50) IS the corner of the 100x100 box, so it hits the body
    // To truly miss, we need a point outside the body entirely
    const result = hitTest(-51, -51, [obj], null);
    // Should miss the body since it's just outside
    expect(result.objectId).toBeNull();
    expect(result.handle).toBeNull();
  });

  it("should return body hit even when near handle of non-selected object", () => {
    const objs = [
      makeObj({ id: "a", x: 0, y: 0, width: 100, height: 100, zIndex: 1 }),
      makeObj({ id: "b", x: 0, y: 0, width: 200, height: 200, zIndex: 5 }),
    ];
    // Near "a"'s handle but within "b"'s body
    const result = hitTest(-49, -49, objs, null);
    expect(result.objectId).toBe("b"); // Higher zIndex
    expect(result.handle).toBe("body");
  });
});

describe("getAABB — edge cases", () => {
  it("should return same dimensions for unrotated object", () => {
    const obj = makeObj({ x: 50, y: 50, width: 40, height: 20 });
    const aabb = getAABB(obj);
    expect(aabb.width).toBeCloseTo(40);
    expect(aabb.height).toBeCloseTo(20);
  });

  it("should be symmetric for 90° rotation of a square", () => {
    const obj = makeObj({ x: 0, y: 0, width: 100, height: 100, rotation: Math.PI / 2 });
    const aabb = getAABB(obj);
    // Square rotated 90° should have same AABB
    expect(aabb.width).toBeCloseTo(100);
    expect(aabb.height).toBeCloseTo(100);
  });

  it("should be larger for 45° rotation of a rectangle", () => {
    const obj = makeObj({ x: 0, y: 0, width: 100, height: 50, rotation: Math.PI / 4 });
    const aabb = getAABB(obj);
    // Diagonal of 100x50 rectangle ≈ 111.8
    expect(aabb.width).toBeGreaterThan(100);
    expect(aabb.height).toBeGreaterThan(50);
  });

  it("should handle 360° rotation (same as 0°)", () => {
    const base = makeObj({ x: 50, y: 50, width: 80, height: 40 });
    const rotated = makeObj({ x: 50, y: 50, width: 80, height: 40, rotation: Math.PI * 2 });
    const aabb1 = getAABB(base);
    const aabb2 = getAABB(rotated);
    expect(aabb1.width).toBeCloseTo(aabb2.width);
    expect(aabb1.height).toBeCloseTo(aabb2.height);
  });
});

describe("getCorners — edge cases", () => {
  it("should handle very large objects", () => {
    const obj = makeObj({
      x: 0, y: 0, width: 10000, height: 10000,
      scaleX: 10, scaleY: 10,
    });
    const corners = getCorners(obj);
    expect(corners.tl[0]).toBeCloseTo(-50000);
    expect(corners.br[0]).toBeCloseTo(50000);
  });

  it("should handle origin object (x=0, y=0)", () => {
    const obj = makeObj({ x: 0, y: 0, width: 20, height: 20 });
    const corners = getCorners(obj);
    expect(corners.tl[0]).toBeCloseTo(-10);
    expect(corners.tl[1]).toBeCloseTo(-10);
    expect(corners.br[0]).toBeCloseTo(10);
    expect(corners.br[1]).toBeCloseTo(10);
  });
});
