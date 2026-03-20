/**
 * Unit tests for engine/hitTest.ts — geometry helpers and hit testing
 */
import { describe, it, expect } from "vitest";
import {
  hitTest,
  hitTestBody,
  hitTestHandles,
  getCorners,
  getAABB,
} from "../engine/hitTest";
import type { DesignObject, TextObject, ImageObject } from "../engine/types";

/* ---- Helper to create test objects ------------------------------- */

function makeTextObj(overrides: Partial<TextObject> = {}): TextObject {
  return {
    id: "text-1",
    type: "text",
    x: 250,
    y: 300,
    width: 100,
    height: 50,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    zIndex: 1,
    visible: true,
    locked: false,
    opacity: 1,
    text: "Hello",
    fontFamily: "Inter",
    fontSize: 24,
    fill: "#000000",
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

function makeImageObj(overrides: Partial<ImageObject> = {}): ImageObject {
  return {
    id: "img-1",
    type: "image",
    x: 250,
    y: 300,
    width: 100,
    height: 100,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    zIndex: 0,
    visible: true,
    locked: false,
    opacity: 1,
    src: "data:image/png;base64,abc",
    bitmap: null,
    imageElement: null,
    naturalWidth: 200,
    naturalHeight: 200,
    ...overrides,
  };
}

/* ================================================================== */
/* hitTestBody                                                         */
/* ================================================================== */

describe("hitTestBody", () => {
  it("should detect point inside unrotated object", () => {
    const obj = makeTextObj({ x: 100, y: 100, width: 40, height: 20 });
    // Center of object
    expect(hitTestBody(100, 100, obj)).toBe(true);
    // Near edge
    expect(hitTestBody(119, 109, obj)).toBe(true);
  });

  it("should reject point outside unrotated object", () => {
    const obj = makeTextObj({ x: 100, y: 100, width: 40, height: 20 });
    // Far outside
    expect(hitTestBody(200, 200, obj)).toBe(false);
    // Just outside
    expect(hitTestBody(121, 100, obj)).toBe(false);
  });

  it("should handle scaled objects", () => {
    const obj = makeTextObj({
      x: 100,
      y: 100,
      width: 40,
      height: 20,
      scaleX: 2,
      scaleY: 2,
    });
    // Scaled width = 80, height = 40; half = 40, 20
    expect(hitTestBody(139, 119, obj)).toBe(true);
    expect(hitTestBody(141, 100, obj)).toBe(false);
  });

  it("should handle rotated objects", () => {
    // Object at origin, 100x50, rotated 90°
    const obj = makeTextObj({
      x: 0,
      y: 0,
      width: 100,
      height: 50,
      rotation: Math.PI / 2, // 90 degrees
    });
    // After 90° rotation, width=100 becomes vertical, height=50 becomes horizontal
    // Point at (0, 49) should be inside (was at x=49 before rotation)
    expect(hitTestBody(0, 0, obj)).toBe(true);
    // Point that's within the rotated bounds
    expect(hitTestBody(24, 0, obj)).toBe(true);
    // Point that's outside the rotated bounds
    expect(hitTestBody(60, 0, obj)).toBe(false);
  });

  it("should return true for zero-size objects at their center", () => {
    const obj = makeTextObj({ width: 0, height: 0 });
    // A zero-size object at center (250,300) — point at center is still "inside"
    expect(hitTestBody(250, 300, obj)).toBe(true);
  });
});

/* ================================================================== */
/* hitTestHandles                                                      */
/* ================================================================== */

describe("hitTestHandles", () => {
  it("should detect rotation handle above the object", () => {
    const obj = makeTextObj({ x: 100, y: 100, width: 40, height: 20 });
    // Rotation handle is at (0, -hh - 24) in local space
    // hh = 20/2 = 10, so rotation handle local y = -(10 + 24) = -34
    // In canvas coords: (100, 100 - 34) = (100, 66)
    expect(hitTestHandles(100, 66, obj)).toBe("rotate");
  });

  it("should detect corner handles", () => {
    const obj = makeTextObj({ x: 100, y: 100, width: 40, height: 20 });
    // hw = 20, hh = 10; corners are at ±20, ±10 from center
    // tl = (80, 90), tr = (120, 90), bl = (80, 110), br = (120, 110)
    expect(hitTestHandles(80, 90, obj)).toBe("tl");
    expect(hitTestHandles(120, 90, obj)).toBe("tr");
    expect(hitTestHandles(80, 110, obj)).toBe("bl");
    expect(hitTestHandles(120, 110, obj)).toBe("br");
  });

  it("should return null when point is not near any handle", () => {
    const obj = makeTextObj({ x: 100, y: 100, width: 40, height: 20 });
    // Center of object — not near handles
    expect(hitTestHandles(100, 100, obj)).toBeNull();
    // Far away
    expect(hitTestHandles(500, 500, obj)).toBeNull();
  });
});

/* ================================================================== */
/* hitTest (main function)                                             */
/* ================================================================== */

describe("hitTest", () => {
  it("should return null for empty objects array", () => {
    const result = hitTest(100, 100, [], null);
    expect(result).toEqual({ objectId: null, handle: null });
  });

  it("should detect body hit on a single object", () => {
    const obj = makeTextObj({ id: "t1", x: 100, y: 100, width: 40, height: 20 });
    const result = hitTest(100, 100, [obj], null);
    expect(result.objectId).toBe("t1");
    expect(result.handle).toBe("body");
  });

  it("should return topmost (highest zIndex) object on overlap", () => {
    const objBottom = makeTextObj({ id: "bottom", x: 100, y: 100, width: 80, height: 80, zIndex: 0 });
    const objTop = makeTextObj({ id: "top", x: 100, y: 100, width: 80, height: 80, zIndex: 10 });
    const result = hitTest(100, 100, [objBottom, objTop], null);
    expect(result.objectId).toBe("top");
  });

  it("should check selected object handles first", () => {
    const obj = makeTextObj({ id: "sel", x: 100, y: 100, width: 40, height: 20 });
    // Hit the top-left handle of the selected object
    const result = hitTest(80, 90, [obj], "sel");
    expect(result.objectId).toBe("sel");
    expect(result.handle).toBe("tl");
  });

  it("should skip invisible objects", () => {
    const obj = makeTextObj({ id: "hidden", x: 100, y: 100, width: 40, height: 20, visible: false });
    const result = hitTest(100, 100, [obj], null);
    expect(result.objectId).toBeNull();
  });

  it("should skip locked objects", () => {
    const obj = makeTextObj({ id: "locked", x: 100, y: 100, width: 40, height: 20, locked: true });
    const result = hitTest(100, 100, [obj], null);
    expect(result.objectId).toBeNull();
  });

  it("should return null when point misses all objects", () => {
    const obj = makeTextObj({ x: 100, y: 100, width: 40, height: 20 });
    const result = hitTest(500, 500, [obj], null);
    expect(result).toEqual({ objectId: null, handle: null });
  });
});

/* ================================================================== */
/* getCorners                                                          */
/* ================================================================== */

describe("getCorners", () => {
  it("should return correct corners for unrotated object", () => {
    const obj = makeTextObj({ x: 100, y: 100, width: 40, height: 20 });
    const corners = getCorners(obj);

    // hw = 20, hh = 10
    expect(corners.tl[0]).toBeCloseTo(80);
    expect(corners.tl[1]).toBeCloseTo(90);
    expect(corners.tr[0]).toBeCloseTo(120);
    expect(corners.tr[1]).toBeCloseTo(90);
    expect(corners.bl[0]).toBeCloseTo(80);
    expect(corners.bl[1]).toBeCloseTo(110);
    expect(corners.br[0]).toBeCloseTo(120);
    expect(corners.br[1]).toBeCloseTo(110);
  });

  it("should return rotation handle position", () => {
    const obj = makeTextObj({ x: 100, y: 100, width: 40, height: 20 });
    const corners = getCorners(obj);
    // hh = 10, ROTATE_OFFSET = 24, so handle at (100, 100 - 10 - 24) = (100, 66)
    expect(corners.rotateHandle[0]).toBeCloseTo(100);
    expect(corners.rotateHandle[1]).toBeCloseTo(66);
  });

  it("should account for scale", () => {
    const obj = makeTextObj({ x: 0, y: 0, width: 40, height: 20, scaleX: 2, scaleY: 3 });
    const corners = getCorners(obj);
    // hw = 40*2/2 = 40, hh = 20*3/2 = 30
    expect(corners.tl[0]).toBeCloseTo(-40);
    expect(corners.tl[1]).toBeCloseTo(-30);
    expect(corners.br[0]).toBeCloseTo(40);
    expect(corners.br[1]).toBeCloseTo(30);
  });

  it("should account for rotation", () => {
    const obj = makeTextObj({ x: 0, y: 0, width: 100, height: 0, rotation: Math.PI / 2 });
    const corners = getCorners(obj);
    // 90° rotation: tl(-50,0) → (0,-50)
    expect(corners.tl[0]).toBeCloseTo(0);
    expect(corners.tl[1]).toBeCloseTo(-50);
  });
});

/* ================================================================== */
/* getAABB                                                             */
/* ================================================================== */

describe("getAABB", () => {
  it("should return correct AABB for unrotated object", () => {
    const obj = makeTextObj({ x: 100, y: 100, width: 40, height: 20 });
    const aabb = getAABB(obj);
    expect(aabb.x).toBeCloseTo(80);
    expect(aabb.y).toBeCloseTo(90);
    expect(aabb.width).toBeCloseTo(40);
    expect(aabb.height).toBeCloseTo(20);
  });

  it("should expand AABB for rotated object", () => {
    const obj = makeTextObj({ x: 0, y: 0, width: 100, height: 50, rotation: Math.PI / 4 });
    const aabb = getAABB(obj);
    // Rotated 45° rectangle should have a larger AABB
    expect(aabb.width).toBeGreaterThan(100);
    expect(aabb.height).toBeGreaterThan(50);
  });

  it("should handle zero-size object", () => {
    const obj = makeTextObj({ x: 50, y: 50, width: 0, height: 0 });
    const aabb = getAABB(obj);
    expect(aabb.x).toBeCloseTo(50);
    expect(aabb.y).toBeCloseTo(50);
    expect(aabb.width).toBeCloseTo(0);
    expect(aabb.height).toBeCloseTo(0);
  });
});
