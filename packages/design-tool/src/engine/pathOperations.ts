/* ------------------------------------------------------------------ *
 *  Advanced Path Operations — Pathfinder, offset, simplify, split     *
 *  Items 6-12: Pathfinder extended, offset, outline stroke, simplify,*
 *  join, split, scissors/knife                                        *
 * ------------------------------------------------------------------ */

import type { PathNode } from "./nodeEditor";

/* ================================================================== *
 *  ITEM 6: Pathfinder Operations (Extended)                            *
 * ================================================================== */

export type PathfinderOp =
  | "union" | "subtract" | "intersect"     // existing
  | "minusFront" | "minusBack" | "divide" | "trim" | "merge";

/**
 * Pathfinder operation using canvas compositing — works on rasterized shapes.
 * Returns a new rasterized result (data URL).
 */
export async function pathfinderRaster(
  shapeA: HTMLCanvasElement | OffscreenCanvas,
  shapeB: HTMLCanvasElement | OffscreenCanvas,
  op: PathfinderOp,
  width: number,
  height: number,
): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  // Draw shape A first
  ctx.drawImage(shapeA as HTMLCanvasElement, 0, 0);

  switch (op) {
    case "union":
      // A + B
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(shapeB as HTMLCanvasElement, 0, 0);
      break;
    case "subtract":
      // A - B (remove B from A)
      ctx.globalCompositeOperation = "destination-out";
      ctx.drawImage(shapeB as HTMLCanvasElement, 0, 0);
      break;
    case "intersect":
      // A ∩ B (only where both overlap)
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(shapeB as HTMLCanvasElement, 0, 0);
      break;
    case "minusFront":
      // A - B (same as subtract with A on bottom)
      ctx.globalCompositeOperation = "destination-out";
      ctx.drawImage(shapeB as HTMLCanvasElement, 0, 0);
      break;
    case "minusBack": {
      // B - A (subtract A from B)
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(shapeB as HTMLCanvasElement, 0, 0);
      ctx.globalCompositeOperation = "destination-out";
      ctx.drawImage(shapeA as HTMLCanvasElement, 0, 0);
      break;
    }
    case "divide": {
      // Split into 3 regions: A-only, B-only, A∩B
      // Return A-only for simplicity (full divide requires separate shape extraction)
      const intersection = document.createElement("canvas");
      intersection.width = width;
      intersection.height = height;
      const iCtx = intersection.getContext("2d")!;
      iCtx.drawImage(shapeA as HTMLCanvasElement, 0, 0);
      iCtx.globalCompositeOperation = "destination-in";
      iCtx.drawImage(shapeB as HTMLCanvasElement, 0, 0);

      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(shapeA as HTMLCanvasElement, 0, 0);
      ctx.globalCompositeOperation = "destination-out";
      ctx.drawImage(intersection, 0, 0);
      break;
    }
    case "trim":
      // Remove overlapping parts, keep A and B as separate areas
      ctx.globalCompositeOperation = "xor";
      ctx.drawImage(shapeB as HTMLCanvasElement, 0, 0);
      break;
    case "merge":
      // Merge = union but flatten colors to dominant (use A's color)
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(shapeB as HTMLCanvasElement, 0, 0);
      break;
  }

  ctx.globalCompositeOperation = "source-over";
  return canvas.toDataURL("image/png");
}

/* ================================================================== *
 *  ITEM 7: Offset Path (parallel copy)                                 *
 * ================================================================== */

/**
 * Create a parallel copy of a path at a given distance.
 * Positive = outside, negative = inside.
 */
export function offsetPath(nodes: PathNode[], distance: number): PathNode[] {
  if (nodes.length < 2) return nodes;

  const result: PathNode[] = [];

  for (let i = 0; i < nodes.length; i++) {
    const curr = nodes[i];
    const prev = nodes[(i - 1 + nodes.length) % nodes.length];
    const next = nodes[(i + 1) % nodes.length];

    // Compute inward normal at this node
    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;

    const len1 = Math.sqrt(dx1 * dx1 + dy1 * dy1) || 1;
    const len2 = Math.sqrt(dx2 * dx2 + dy2 * dy2) || 1;

    // Normal to each segment (perpendicular, rotated 90°)
    const nx1 = -dy1 / len1;
    const ny1 = dx1 / len1;
    const nx2 = -dy2 / len2;
    const ny2 = dx2 / len2;

    // Average normal (miter join)
    const bx = nx1 + nx2;
    const by = ny1 + ny2;
    const blen = Math.sqrt(bx * bx + by * by) || 1;
    const miterDist = distance / Math.max(0.1, (nx1 * bx + ny1 * by) / blen);

    // Clamp miter to avoid extreme spikes
    const clampedMiter = Math.sign(miterDist) * Math.min(Math.abs(miterDist), Math.abs(distance) * 4);

    result.push({
      x: curr.x + (bx / blen) * clampedMiter,
      y: curr.y + (by / blen) * clampedMiter,
      nodeType: curr.nodeType,
    });
  }

  return result;
}

/* ================================================================== *
 *  ITEM 8: Outline Stroke (convert stroke to filled path)             *
 * ================================================================== */

/**
 * Convert a stroked path into two offset paths that form a filled outline.
 * Returns combined path that represents the stroke as a fillable region.
 */
export function outlineStroke(
  nodes: PathNode[],
  strokeWidth: number,
): { outer: PathNode[]; inner: PathNode[] } {
  const half = strokeWidth / 2;
  return {
    outer: offsetPath(nodes, half),
    inner: offsetPath(nodes, -half),
  };
}

/* ================================================================== *
 *  ITEM 9: Simplify Path (Douglas-Peucker)                            *
 * ================================================================== */

/**
 * Reduce path node count using Douglas-Peucker algorithm.
 * @param tolerance - Max distance a node can be from the simplified line (pixels).
 *                    Higher = more aggressive simplification.
 */
export function simplifyPath(nodes: PathNode[], tolerance: number): PathNode[] {
  if (nodes.length < 3) return nodes;

  const points = nodes.map((n) => ({ x: n.x, y: n.y, node: n }));
  const simplified = douglasPeucker(points, tolerance);
  return simplified.map((p) => p.node);
}

function douglasPeucker<T extends { x: number; y: number }>(
  points: T[],
  epsilon: number,
): T[] {
  if (points.length < 3) return points;

  const first = points[0];
  const last = points[points.length - 1];
  let maxDist = 0;
  let maxIdx = 0;

  for (let i = 1; i < points.length - 1; i++) {
    const dist = perpendicularDistance(points[i], first, last);
    if (dist > maxDist) {
      maxDist = dist;
      maxIdx = i;
    }
  }

  if (maxDist > epsilon) {
    const left = douglasPeucker(points.slice(0, maxIdx + 1), epsilon);
    const right = douglasPeucker(points.slice(maxIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }

  return [first, last];
}

function perpendicularDistance(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len === 0) return Math.sqrt((p.x - a.x) ** 2 + (p.y - a.y) ** 2);
  return Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / len;
}

/* ================================================================== *
 *  ITEM 10: Join Paths                                                 *
 * ================================================================== */

/**
 * Join two paths at their closest endpoints.
 * Creates a bridge between the last node of pathA and first node of pathB
 * (or reverses pathB if its last endpoint is closer).
 */
export function joinPaths(
  pathA: PathNode[],
  pathB: PathNode[],
  connectionType: "line" | "smooth-curve" = "line",
): PathNode[] {
  if (pathA.length === 0) return pathB;
  if (pathB.length === 0) return pathA;

  const endA = pathA[pathA.length - 1];
  const startB = pathB[0];
  const endB = pathB[pathB.length - 1];

  // Calculate distance to each potential connection
  const distToStartB = distance(endA, startB);
  const distToEndB = distance(endA, endB);

  // Pick shorter connection (reverse pathB if needed)
  const pathBOriented = distToStartB <= distToEndB ? pathB : [...pathB].reverse();

  if (connectionType === "smooth-curve") {
    // Add smooth curve handle at endA (outgoing) and startB (incoming)
    const newEndA = {
      ...endA,
      cp2x: endA.x + (pathBOriented[0].x - endA.x) * 0.3,
      cp2y: endA.y + (pathBOriented[0].y - endA.y) * 0.3,
      nodeType: "smooth" as const,
    };
    const newStartB = {
      ...pathBOriented[0],
      cp1x: pathBOriented[0].x - (pathBOriented[0].x - endA.x) * 0.3,
      cp1y: pathBOriented[0].y - (pathBOriented[0].y - endA.y) * 0.3,
      nodeType: "smooth" as const,
    };
    return [...pathA.slice(0, -1), newEndA, newStartB, ...pathBOriented.slice(1)];
  }

  // Straight line join
  return [...pathA, ...pathBOriented];
}

function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

/* ================================================================== *
 *  ITEM 11: Split Path at Node                                        *
 * ================================================================== */

/**
 * Split a closed path at the given node index, making it open.
 * Or split an open path into two separate paths.
 */
export function splitPathAtNode(
  nodes: PathNode[],
  nodeIdx: number,
  wasClosed: boolean,
): { pathA: PathNode[]; pathB: PathNode[] | null } {
  if (nodeIdx < 0 || nodeIdx >= nodes.length) return { pathA: nodes, pathB: null };

  if (wasClosed) {
    // Closed → Open: reorder so the split node is the last node
    const reordered = [...nodes.slice(nodeIdx), ...nodes.slice(0, nodeIdx)];
    return { pathA: reordered, pathB: null };
  }

  // Open → Two separate paths
  const pathA = nodes.slice(0, nodeIdx + 1);
  const pathB = nodes.slice(nodeIdx);
  return { pathA, pathB };
}

/* ================================================================== *
 *  ITEM 12: Scissors Tool (cut path at point)                         *
 * ================================================================== */

/**
 * Cut a path at the given parametric point on a segment.
 * Uses de Casteljau to split bezier segments cleanly.
 * @returns Two node arrays that together represent the original path, split at the point.
 */
export function scissorsSplitSegment(
  nodes: PathNode[],
  segmentIdx: number,
  t: number,
): { before: PathNode[]; after: PathNode[] } {
  if (segmentIdx < 0 || segmentIdx >= nodes.length - 1) {
    return { before: nodes, after: [] };
  }

  const p0 = nodes[segmentIdx];
  const p1 = nodes[segmentIdx + 1];

  // If segment has bezier handles, use de Casteljau
  if (p0.cp2x !== undefined && p1.cp1x !== undefined) {
    const cp2x = p0.cp2x, cp2y = p0.cp2y!;
    const cp1x = p1.cp1x, cp1y = p1.cp1y!;

    // de Casteljau split
    const q0x = p0.x + (cp2x - p0.x) * t, q0y = p0.y + (cp2y - p0.y) * t;
    const q1x = cp2x + (cp1x - cp2x) * t, q1y = cp2y + (cp1y - cp2y) * t;
    const q2x = cp1x + (p1.x - cp1x) * t, q2y = cp1y + (p1.y - cp1y) * t;
    const r0x = q0x + (q1x - q0x) * t, r0y = q0y + (q1y - q0y) * t;
    const r1x = q1x + (q2x - q1x) * t, r1y = q1y + (q2y - q1y) * t;
    const newX = r0x + (r1x - r0x) * t, newY = r0y + (r1y - r0y) * t;

    const splitPoint: PathNode = {
      x: newX, y: newY,
      cp1x: r0x, cp1y: r0y,
      cp2x: r1x, cp2y: r1y,
      nodeType: "smooth",
    };

    const before = [
      ...nodes.slice(0, segmentIdx),
      { ...p0, cp2x: q0x, cp2y: q0y },
      splitPoint,
    ];
    const after = [
      splitPoint,
      { ...p1, cp1x: q2x, cp1y: q2y },
      ...nodes.slice(segmentIdx + 2),
    ];
    return { before, after };
  }

  // Straight line: simple lerp
  const newX = p0.x + (p1.x - p0.x) * t;
  const newY = p0.y + (p1.y - p0.y) * t;
  const splitPoint: PathNode = { x: newX, y: newY, nodeType: "cusp" };

  const before = [...nodes.slice(0, segmentIdx + 1), splitPoint];
  const after = [splitPoint, ...nodes.slice(segmentIdx + 1)];
  return { before, after };
}

/**
 * Knife tool: cut all paths intersected by a cutting line.
 * Returns modified paths array and count of cuts made.
 */
export function knifeCut(
  paths: PathNode[][],
  cutLineStart: { x: number; y: number },
  cutLineEnd: { x: number; y: number },
): { resultPaths: PathNode[][]; cuts: number } {
  const result: PathNode[][] = [];
  let cuts = 0;

  for (const path of paths) {
    let didCut = false;
    for (let i = 0; i < path.length - 1; i++) {
      const seg = { a: path[i], b: path[i + 1] };
      const intersection = lineIntersection(
        { x: seg.a.x, y: seg.a.y }, { x: seg.b.x, y: seg.b.y },
        cutLineStart, cutLineEnd,
      );
      if (intersection) {
        // Split at this segment
        const dx = seg.b.x - seg.a.x;
        const dy = seg.b.y - seg.a.y;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        const t = Math.sqrt((intersection.x - seg.a.x) ** 2 + (intersection.y - seg.a.y) ** 2) / len;
        const split = scissorsSplitSegment(path, i, t);
        result.push(split.before);
        result.push(split.after);
        cuts++;
        didCut = true;
        break;
      }
    }
    if (!didCut) result.push(path);
  }

  return { resultPaths: result, cuts };
}

function lineIntersection(
  p1: { x: number; y: number }, p2: { x: number; y: number },
  p3: { x: number; y: number }, p4: { x: number; y: number },
): { x: number; y: number } | null {
  const x1 = p1.x, y1 = p1.y, x2 = p2.x, y2 = p2.y;
  const x3 = p3.x, y3 = p3.y, x4 = p4.x, y4 = p4.y;

  const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  if (Math.abs(denom) < 1e-10) return null; // parallel

  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
  const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom;

  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return { x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1) };
  }
  return null;
}
