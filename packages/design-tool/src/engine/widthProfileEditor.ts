/* ------------------------------------------------------------------ *
 *  widthProfileEditor — interactive editing for variable-width       *
 *  strokes (#21).                                                     *
 *                                                                      *
 *  Bridges the existing primitives in advancedVector.ts (sparse t/    *
 *  width control points, add / remove / sample, canvas handles renderer) *
 *  with the existing dense-array renderer in fineDetail.ts            *
 *  (renderVariableWidthStroke takes number[] of widths sampled at even *
 *  intervals). Provides everything the UI needs: handle positions,    *
 *  hit-testing, per-index update, dense sampling, sensible defaults.  *
 *                                                                      *
 *  Pure module — no DOM, no canvas, no React. Hosts compose the      *
 *  outputs with a canvas overlay (existing renderWidthProfileHandles) *
 *  or an SVG layer; the geometry is identical either way.             *
 * ------------------------------------------------------------------ */

import {
  addWidthControlPoint,
  removeWidthControlPoint,
  sampleStrokeWidth,
  type StrokeWidthProfile,
} from "./advancedVector";

/* ---- Public types ------------------------------------------------- */

export type HandleSide = "left" | "right";

export interface WidthHandlePosition {
  /** Index in the profile.points array. */
  index: number;
  /** Profile t in [0, 1]. */
  t: number;
  /** Width multiplier in [0, 1]. */
  width: number;
  /** Position on the path itself. */
  center: { x: number; y: number };
  /** Outward normal at this position (unit vector). */
  normal: { x: number; y: number };
  /** Half-width in pixels (= width * maxWidth / 2). */
  widthPx: number;
  /** Position of the left-side handle (along +normal from centre). */
  left: { x: number; y: number };
  /** Position of the right-side handle (along -normal from centre). */
  right: { x: number; y: number };
}

export interface PathPoint { x: number; y: number; }

export interface PointAlongPath {
  x: number; y: number;
  normal: { x: number; y: number };
  segIdx: number;
  /** Local t within the chosen segment, in [0, 1]. */
  localT: number;
}

export interface HandleHit {
  index: number;
  side: HandleSide;
  /** Distance from the pointer to the handle centre (px). */
  distance: number;
}

/* ---- Defaults ----------------------------------------------------- */

/**
 * Calligraphic ribbon: full width at the middle, tapered ends. Useful as
 * the starting profile when a user enables variable-width on a stroke.
 */
export function defaultStrokeWidthProfile(): StrokeWidthProfile {
  return {
    points: [
      { t: 0, width: 0.2 },
      { t: 0.5, width: 1 },
      { t: 1, width: 0.2 },
    ],
  };
}

/** Uniform full-width profile (visually equivalent to a regular stroke). */
export function uniformStrokeWidthProfile(width: number = 1): StrokeWidthProfile {
  return { points: [{ t: 0, width: clamp01(width) }, { t: 1, width: clamp01(width) }] };
}

/* ---- Path geometry ------------------------------------------------ */

/**
 * Find the (x, y) and outward normal at parameter t along a polyline.
 * Re-implements the same arc-length walk used by renderWidthProfileHandles
 * so callers can ask for a single t without paying the full handles-render
 * cost. Pure — accepts plain points, returns plain numbers.
 *
 * Empty / single-point paths fall back to (0, 0) with an upward normal so
 * callers don't have to special-case before drawing.
 */
export function pointAlongPath(
  points: PathPoint[],
  t: number,
): PointAlongPath {
  if (points.length === 0) return { x: 0, y: 0, normal: { x: 0, y: -1 }, segIdx: 0, localT: 0 };
  if (points.length === 1) return { x: points[0].x, y: points[0].y, normal: { x: 0, y: -1 }, segIdx: 0, localT: 0 };

  const lengths = cumulativeLengths(points);
  const totalLen = lengths[lengths.length - 1];
  if (totalLen === 0) {
    return { x: points[0].x, y: points[0].y, normal: { x: 0, y: -1 }, segIdx: 0, localT: 0 };
  }
  const targetLen = clamp01(t) * totalLen;

  // Linear scan is fine — control-point counts are tiny in practice.
  let segIdx = 0;
  for (let j = 0; j < lengths.length - 1; j++) {
    if (targetLen >= lengths[j] && targetLen <= lengths[j + 1]) { segIdx = j; break; }
  }
  const segLen = lengths[segIdx + 1] - lengths[segIdx];
  const localT = segLen > 0 ? (targetLen - lengths[segIdx]) / segLen : 0;
  const p1 = points[segIdx];
  const p2 = points[segIdx + 1];
  const x = p1.x + (p2.x - p1.x) * localT;
  const y = p1.y + (p2.y - p1.y) * localT;
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x, y, normal: { x: -dy / len, y: dx / len }, segIdx, localT };
}

/** Cumulative arc-length array — useful when sampling multiple t values. */
export function cumulativeLengths(points: PathPoint[]): number[] {
  const out: number[] = [0];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    out.push(total);
  }
  return out;
}

/** Total polyline length. Convenience wrapper. */
export function totalPathLength(points: PathPoint[]): number {
  if (points.length < 2) return 0;
  const ls = cumulativeLengths(points);
  return ls[ls.length - 1];
}

/* ---- Handle geometry --------------------------------------------- */

/**
 * Compute the on-path centre + perpendicular handle positions for every
 * control point. Mirrors what renderWidthProfileHandles draws but returns
 * structured data so React overlays + hit-testing can use it.
 */
export function computeWidthHandlePositions(
  pathPoints: PathPoint[],
  profile: StrokeWidthProfile,
  maxWidth: number,
): WidthHandlePosition[] {
  if (pathPoints.length < 2 || profile.points.length === 0) return [];
  const out: WidthHandlePosition[] = [];
  for (let i = 0; i < profile.points.length; i++) {
    const cp = profile.points[i];
    const p = pointAlongPath(pathPoints, cp.t);
    const widthPx = (cp.width * maxWidth) / 2;
    out.push({
      index: i,
      t: cp.t,
      width: cp.width,
      center: { x: p.x, y: p.y },
      normal: p.normal,
      widthPx,
      left: { x: p.x + p.normal.x * widthPx, y: p.y + p.normal.y * widthPx },
      right: { x: p.x - p.normal.x * widthPx, y: p.y - p.normal.y * widthPx },
    });
  }
  return out;
}

/**
 * Return the closest handle within `hitRadius` of (x, y), or null if none.
 * Both sides of every control point are tested; ties resolved by distance.
 */
export function hitTestWidthHandle(
  positions: WidthHandlePosition[],
  x: number, y: number,
  hitRadius: number = 8,
): HandleHit | null {
  let best: HandleHit | null = null;
  for (const p of positions) {
    const dl = Math.hypot(p.left.x - x, p.left.y - y);
    if (dl <= hitRadius && (best === null || dl < best.distance)) {
      best = { index: p.index, side: "left", distance: dl };
    }
    const dr = Math.hypot(p.right.x - x, p.right.y - y);
    if (dr <= hitRadius && (best === null || dr < best.distance)) {
      best = { index: p.index, side: "right", distance: dr };
    }
  }
  return best;
}

/* ---- Profile mutations ------------------------------------------- */

/**
 * Patch a control point's t and/or width by index. Width is clamped to
 * [0, 1]; t is clamped + the array re-sorted so consumers can rely on
 * ascending t order. Returns the same profile reference when no field
 * actually changed (so React state setters can short-circuit).
 */
export function updateWidthControlPoint(
  profile: StrokeWidthProfile,
  index: number,
  patch: Partial<{ t: number; width: number }>,
): StrokeWidthProfile {
  if (index < 0 || index >= profile.points.length) return profile;
  const current = profile.points[index];
  const nextT = patch.t !== undefined ? clamp01(patch.t) : current.t;
  const nextWidth = patch.width !== undefined ? clamp01(patch.width) : current.width;
  if (nextT === current.t && nextWidth === current.width) return profile;
  const points = profile.points.slice();
  points[index] = { t: nextT, width: nextWidth };
  points.sort((a, b) => a.t - b.t);
  return { points };
}

/**
 * Compute the `t` of an arbitrary (x, y) on or near the polyline. Useful
 * when the user clicks an empty stretch of the path to add a new control
 * point at that exact location. Returns the closest t in [0, 1].
 */
export function tNearestPoint(
  points: PathPoint[],
  x: number, y: number,
): number {
  if (points.length < 2) return 0;
  const lengths = cumulativeLengths(points);
  const totalLen = lengths[lengths.length - 1];
  if (totalLen === 0) return 0;

  let bestDist = Infinity;
  let bestArc = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const segDx = b.x - a.x;
    const segDy = b.y - a.y;
    const segLenSq = segDx * segDx + segDy * segDy;
    if (segLenSq === 0) continue;
    let u = ((x - a.x) * segDx + (y - a.y) * segDy) / segLenSq;
    if (u < 0) u = 0; else if (u > 1) u = 1;
    const px = a.x + u * segDx;
    const py = a.y + u * segDy;
    const d2 = (px - x) ** 2 + (py - y) ** 2;
    if (d2 < bestDist) {
      bestDist = d2;
      bestArc = lengths[i] + u * Math.hypot(segDx, segDy);
    }
  }
  return clamp01(bestArc / totalLen);
}

/**
 * Re-export the existing engine helpers as named bindings so consumers
 * have a single import surface for the editor.
 */
export { addWidthControlPoint, removeWidthControlPoint, sampleStrokeWidth };

/* ---- Profile → dense width array (for renderVariableWidthStroke) - */

/**
 * Sample the sparse profile into the dense `number[]` shape that
 * fineDetail.ts:renderVariableWidthStroke expects. `count` should match
 * the number of polyline points the renderer will iterate over.
 */
export function sampleProfileToArray(
  profile: StrokeWidthProfile,
  count: number,
): number[] {
  const n = Math.max(2, Math.floor(count));
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    out[i] = sampleStrokeWidth(profile, t);
  }
  return out;
}

/* ---- Helpers ----------------------------------------------------- */

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  if (n < 0) return 0;
  if (n > 1) return 1;
  return n;
}
