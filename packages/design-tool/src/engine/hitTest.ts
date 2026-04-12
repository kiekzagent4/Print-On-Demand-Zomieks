/* ------------------------------------------------------------------ *
 *  Hit-testing — determine which object / handle the pointer is on    *
 *  Works with rotation-aware bounding boxes.                          *
 *  Uses QuadTree spatial index for O(log n) performance.              *
 * ------------------------------------------------------------------ */

import type { DesignObject, HandleType } from "./types";
import { QuadTree } from "./SpatialIndex";

const HANDLE_RADIUS = 7;   // CSS-px radius for corner handles
const ROTATE_OFFSET = 24;  // px above top-centre for the rotation handle

/* ---- Spatial index cache ------------------------------------------ */

let _cachedTree: QuadTree<DesignObject> | null = null;
let _cachedObjectsHash = "";

/**
 * Build or reuse QuadTree from the current objects list.
 * Rebuilds only when the objects array changes (new hash).
 */
function getOrBuildTree(objects: DesignObject[]): QuadTree<DesignObject> {
  // Simple hash: count + first/last IDs + total
  const hash = `${objects.length}|${objects[0]?.id ?? ""}|${objects[objects.length - 1]?.id ?? ""}|${objects.reduce((s, o) => s + o.zIndex, 0)}`;
  if (_cachedTree && _cachedObjectsHash === hash) return _cachedTree;

  const tree = new QuadTree<DesignObject>({ x: -500, y: -500, w: 1500, h: 1700 });
  for (const obj of objects) {
    if (!obj.visible || obj.locked) continue;
    const aabb = getAABB(obj);
    tree.insert(obj, { x: aabb.x, y: aabb.y, w: aabb.width, h: aabb.height });
  }
  _cachedTree = tree;
  _cachedObjectsHash = hash;
  return tree;
}

/** Invalidate the spatial index cache (call after object changes). */
export function invalidateSpatialCache(): void {
  _cachedTree = null;
  _cachedObjectsHash = "";
}

/* ---- Geometry helpers -------------------------------------------- */

/** Rotate point (px,py) around (cx,cy) by angle (radians). */
function rotatePoint(
  px: number, py: number,
  cx: number, cy: number,
  angle: number,
): [number, number] {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = px - cx;
  const dy = py - cy;
  return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
}

/**
 * Transform a canvas-coordinate point into the object's local
 * (un-rotated, un-scaled) coordinate system.  Origin = centre.
 */
function toLocal(
  canvasX: number,
  canvasY: number,
  obj: DesignObject,
): [number, number] {
  const cos = Math.cos(-obj.rotation);
  const sin = Math.sin(-obj.rotation);
  const dx = canvasX - obj.x;
  const dy = canvasY - obj.y;
  return [dx * cos - dy * sin, dx * sin + dy * cos];
}

/* ---- Public API -------------------------------------------------- */

/**
 * Test whether the canvas point (cx, cy) hits any object.
 * Returns the top-most (highest zIndex) hit, plus the handle type.
 *
 * Objects are tested in reverse zIndex order (top-first).
 */
export function hitTest(
  canvasX: number,
  canvasY: number,
  objects: DesignObject[],
  selectedId: string | null,
  dpr: number = 1,
): { objectId: string | null; handle: HandleType } {
  // If there is a selected object, check its handles first
  if (selectedId) {
    const sel = objects.find((o) => o.id === selectedId);
    if (sel && sel.visible && !sel.locked) {
      const handle = hitTestHandles(canvasX, canvasY, sel, dpr);
      if (handle) return { objectId: selectedId, handle };
    }
  }

  // Use QuadTree for spatial lookup — only test nearby objects
  const tree = getOrBuildTree(objects);
  const candidates = tree.queryPoint(canvasX, canvasY);

  // Sort candidates by zIndex descending (top-first)
  candidates.sort((a, b) => b.zIndex - a.zIndex);

  for (const obj of candidates) {
    if (hitTestBody(canvasX, canvasY, obj)) {
      return { objectId: obj.id, handle: "body" };
    }
  }

  // Fallback: linear scan in case QuadTree missed (e.g. stale bounds)
  // This is O(n) but only runs when QuadTree finds nothing
  const sorted = [...objects]
    .filter((o) => o.visible && !o.locked)
    .sort((a, b) => b.zIndex - a.zIndex);
  for (const obj of sorted) {
    if (hitTestBody(canvasX, canvasY, obj)) {
      // QuadTree missed this — invalidate so it rebuilds next time
      invalidateSpatialCache();
      return { objectId: obj.id, handle: "body" };
    }
  }

  return { objectId: null, handle: null };
}

/** Check if point is inside the (rotated) bounding box of the object. */
export function hitTestBody(
  canvasX: number,
  canvasY: number,
  obj: DesignObject,
): boolean {
  const [lx, ly] = toLocal(canvasX, canvasY, obj);
  const hw = (obj.width * obj.scaleX) / 2;
  const hh = (obj.height * obj.scaleY) / 2;
  return lx >= -hw && lx <= hw && ly >= -hh && ly <= hh;
}

/**
 * Check if point hits one of the resize / rotate handles of a
 * selected object.  Returns the handle type or null.
 */
export function hitTestHandles(
  canvasX: number,
  canvasY: number,
  obj: DesignObject,
  dpr: number = 1,
): HandleType {
  const hw = (obj.width * obj.scaleX) / 2;
  const hh = (obj.height * obj.scaleY) / 2;
  const r = HANDLE_RADIUS / dpr + 2; // slightly generous touch target

  // Corner handles in local space (object-centre origin)
  const corners: { type: HandleType; lx: number; ly: number }[] = [
    { type: "tl", lx: -hw, ly: -hh },
    { type: "tr", lx:  hw, ly: -hh },
    { type: "bl", lx: -hw, ly:  hh },
    { type: "br", lx:  hw, ly:  hh },
  ];

  // Edge (midpoint) handles in local space
  const edges: { type: HandleType; lx: number; ly: number }[] = [
    { type: "mt", lx: 0,   ly: -hh },  // mid-top
    { type: "mb", lx: 0,   ly:  hh },  // mid-bottom
    { type: "ml", lx: -hw, ly: 0 },    // mid-left
    { type: "mr", lx:  hw, ly: 0 },    // mid-right
  ];

  // Rotation handle = above top-centre
  const rotLocal = { lx: 0, ly: -hh - ROTATE_OFFSET };

  const [lx, ly] = toLocal(canvasX, canvasY, obj);

  // Check rotation handle first
  if (Math.hypot(lx - rotLocal.lx, ly - rotLocal.ly) <= r + 4) {
    return "rotate";
  }

  // Check corner handles
  for (const c of corners) {
    if (Math.hypot(lx - c.lx, ly - c.ly) <= r) {
      return c.type;
    }
  }

  // Check edge handles
  for (const e of edges) {
    if (Math.hypot(lx - e.lx, ly - e.ly) <= r) {
      return e.type;
    }
  }

  return null;
}

/**
 * Compute the 4 corner positions of an object in canvas coordinates
 * (used for drawing selection outline & handles).
 */
export function getCorners(obj: DesignObject): {
  tl: [number, number];
  tr: [number, number];
  bl: [number, number];
  br: [number, number];
  rotateHandle: [number, number];
} {
  const hw = (obj.width * obj.scaleX) / 2;
  const hh = (obj.height * obj.scaleY) / 2;

  return {
    tl: rotatePoint(-hw, -hh, 0, 0, obj.rotation).map((v, i) => v + (i === 0 ? obj.x : obj.y)) as [number, number],
    tr: rotatePoint( hw, -hh, 0, 0, obj.rotation).map((v, i) => v + (i === 0 ? obj.x : obj.y)) as [number, number],
    bl: rotatePoint(-hw,  hh, 0, 0, obj.rotation).map((v, i) => v + (i === 0 ? obj.x : obj.y)) as [number, number],
    br: rotatePoint( hw,  hh, 0, 0, obj.rotation).map((v, i) => v + (i === 0 ? obj.x : obj.y)) as [number, number],
    rotateHandle: rotatePoint(0, -hh - ROTATE_OFFSET, 0, 0, obj.rotation).map((v, i) => v + (i === 0 ? obj.x : obj.y)) as [number, number],
  };
}

/**
 * Compute the 4 edge midpoint positions of an object in canvas coordinates
 * (used for drawing edge resize handles).
 */
export function getMidpoints(obj: DesignObject): {
  mt: [number, number];  // mid-top
  mb: [number, number];  // mid-bottom
  ml: [number, number];  // mid-left
  mr: [number, number];  // mid-right
} {
  const hw = (obj.width * obj.scaleX) / 2;
  const hh = (obj.height * obj.scaleY) / 2;

  return {
    mt: rotatePoint(0, -hh, 0, 0, obj.rotation).map((v, i) => v + (i === 0 ? obj.x : obj.y)) as [number, number],
    mb: rotatePoint(0,  hh, 0, 0, obj.rotation).map((v, i) => v + (i === 0 ? obj.x : obj.y)) as [number, number],
    ml: rotatePoint(-hw, 0, 0, 0, obj.rotation).map((v, i) => v + (i === 0 ? obj.x : obj.y)) as [number, number],
    mr: rotatePoint( hw, 0, 0, 0, obj.rotation).map((v, i) => v + (i === 0 ? obj.x : obj.y)) as [number, number],
  };
}

/**
 * Get the axis-aligned bounding rect of an object (accounts for rotation).
 */
export function getAABB(obj: DesignObject): {
  x: number; y: number; width: number; height: number;
} {
  const c = getCorners(obj);
  const xs = [c.tl[0], c.tr[0], c.bl[0], c.br[0]];
  const ys = [c.tl[1], c.tr[1], c.bl[1], c.br[1]];
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
