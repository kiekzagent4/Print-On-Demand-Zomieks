/* ------------------------------------------------------------------ *
 *  Advanced Vector — Phase 3 (items 11-15)                            *
 *  Pathfinder preview, Bezier curve fitting, compound paths,          *
 *  SVG filter export, variable-width stroke editing                   *
 * ------------------------------------------------------------------ */

import type { PathNode } from "./nodeEditor";

/* ================================================================== *
 *  ITEM 11: Pathfinder Live Preview                                    *
 * ================================================================== */

export type PathfinderPreviewOp = "union" | "subtract" | "intersect" | "exclude" | "minusFront" | "minusBack";

export interface PathfinderPreview {
  /** Preview canvas (rendered at reduced resolution for speed) */
  canvas: HTMLCanvasElement;
  /** Operation that was previewed */
  op: PathfinderPreviewOp;
  /** Whether to display as overlay or replace */
  mode: "ghost-overlay" | "replace";
}

/**
 * Render a live preview of a pathfinder operation before committing.
 * Uses reduced resolution (256x256) for instant feedback.
 */
export function renderPathfinderPreview(
  shapeA: HTMLCanvasElement | OffscreenCanvas,
  shapeB: HTMLCanvasElement | OffscreenCanvas,
  op: PathfinderPreviewOp,
  maxDim: number = 256,
): PathfinderPreview {
  // Scale down for instant preview
  const srcW = Math.max(shapeA.width, shapeB.width);
  const srcH = Math.max(shapeA.height, shapeB.height);
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.ceil(srcW * scale);
  const h = Math.ceil(srcH * scale);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(shapeA as HTMLCanvasElement, 0, 0, w, h);

  switch (op) {
    case "union":
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(shapeB as HTMLCanvasElement, 0, 0, w, h);
      break;
    case "subtract":
    case "minusFront":
      ctx.globalCompositeOperation = "destination-out";
      ctx.drawImage(shapeB as HTMLCanvasElement, 0, 0, w, h);
      break;
    case "intersect":
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(shapeB as HTMLCanvasElement, 0, 0, w, h);
      break;
    case "exclude":
      ctx.globalCompositeOperation = "xor";
      ctx.drawImage(shapeB as HTMLCanvasElement, 0, 0, w, h);
      break;
    case "minusBack": {
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(shapeB as HTMLCanvasElement, 0, 0, w, h);
      ctx.globalCompositeOperation = "destination-out";
      ctx.drawImage(shapeA as HTMLCanvasElement, 0, 0, w, h);
      break;
    }
  }
  ctx.globalCompositeOperation = "source-over";

  return { canvas, op, mode: "ghost-overlay" };
}

/**
 * Draw ghost preview on canvas context at object location.
 * Uses dashed outline to indicate preview state.
 */
export function drawPathfinderGhostPreview(
  ctx: CanvasRenderingContext2D,
  preview: PathfinderPreview,
  x: number, y: number, width: number, height: number,
): void {
  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.drawImage(preview.canvas, x, y, width, height);
  ctx.globalAlpha = 1;

  // Dashed outline to indicate preview state
  ctx.strokeStyle = "#7b2cbf";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 4]);
  ctx.strokeRect(x, y, width, height);
  ctx.setLineDash([]);
  ctx.restore();
}

/* ================================================================== *
 *  ITEM 12: Bezier Curve Fitting (Schneider's Algorithm)              *
 * ================================================================== */

interface Point { x: number; y: number; }

/**
 * Fit a cubic bezier curve to a set of points.
 * Simplified Schneider algorithm — converts dense freehand strokes to minimal bezier nodes.
 *
 * @param points - Input polyline points (from freehand drawing)
 * @param errorTolerance - Max allowed error in pixels (typical: 2-8)
 * @returns Array of PathNodes with smooth bezier handles
 */
export function fitBezierCurve(
  points: Point[],
  errorTolerance: number = 4,
): PathNode[] {
  if (points.length < 2) {
    return points.map((p) => ({ x: p.x, y: p.y, nodeType: "cusp" }));
  }

  if (points.length < 4) {
    return points.map((p) => ({ x: p.x, y: p.y, nodeType: "smooth" }));
  }

  const result: PathNode[] = [];
  fitCubicRecursive(points, 0, points.length - 1, errorTolerance, result);

  // Ensure first and last points are included
  if (result.length === 0 || result[0].x !== points[0].x) {
    result.unshift({ x: points[0].x, y: points[0].y, nodeType: "smooth" });
  }
  const last = points[points.length - 1];
  const lastResult = result[result.length - 1];
  if (!lastResult || lastResult.x !== last.x || lastResult.y !== last.y) {
    result.push({ x: last.x, y: last.y, nodeType: "smooth" });
  }

  return result;
}

function fitCubicRecursive(
  points: Point[],
  first: number, last: number,
  errorTolerance: number,
  result: PathNode[],
): void {
  // Compute approximate tangent vectors at endpoints
  const t1 = normalizeVec(
    points[Math.min(first + 1, last)].x - points[first].x,
    points[Math.min(first + 1, last)].y - points[first].y,
  );
  const t2 = normalizeVec(
    points[last].x - points[Math.max(last - 1, first)].x,
    points[last].y - points[Math.max(last - 1, first)].y,
  );

  // Chord length for control point offset (rough heuristic)
  const chord = distance(points[first], points[last]);
  const cpDist = chord / 3;

  // Build cubic bezier: P0, P1, P2, P3
  const p0 = points[first];
  const p3 = points[last];
  const p1 = { x: p0.x + t1.x * cpDist, y: p0.y + t1.y * cpDist };
  const p2 = { x: p3.x - t2.x * cpDist, y: p3.y - t2.y * cpDist };

  // Compute max error: distance from each input point to the fitted curve
  let maxError = 0;
  let splitIdx = Math.floor((first + last) / 2);
  for (let i = first + 1; i < last; i++) {
    const t = (i - first) / (last - first);
    const curvePt = cubicBezierPoint(p0, p1, p2, p3, t);
    const err = distance(points[i], curvePt);
    if (err > maxError) {
      maxError = err;
      splitIdx = i;
    }
  }

  if (maxError < errorTolerance || last - first <= 2) {
    // Fit is good — emit nodes
    if (result.length === 0) {
      result.push({
        x: p0.x, y: p0.y,
        cp2x: p1.x, cp2y: p1.y,
        nodeType: "smooth",
      });
    } else {
      // Update last node's outgoing handle
      const lastNode = result[result.length - 1];
      lastNode.cp2x = p1.x;
      lastNode.cp2y = p1.y;
    }
    result.push({
      x: p3.x, y: p3.y,
      cp1x: p2.x, cp1y: p2.y,
      nodeType: "smooth",
    });
  } else {
    // Split at max error and recurse
    fitCubicRecursive(points, first, splitIdx, errorTolerance, result);
    fitCubicRecursive(points, splitIdx, last, errorTolerance, result);
  }
}

function normalizeVec(x: number, y: number): Point {
  const len = Math.sqrt(x * x + y * y) || 1;
  return { x: x / len, y: y / len };
}

function distance(a: Point, b: Point): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

function cubicBezierPoint(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const ttt = tt * t;
  const uuu = uu * u;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  };
}

/* ================================================================== *
 *  ITEM 13: Compound Paths                                            *
 * ================================================================== */

export interface CompoundPath {
  /** Outer contour(s) */
  subPaths: PathNode[][];
  /** Fill rule: even-odd creates holes, nonzero fills everything */
  fillRule: "nonzero" | "evenodd";
}

/**
 * Render a compound path with sub-paths (e.g., donut = outer circle + inner hole).
 */
export function renderCompoundPath(
  ctx: CanvasRenderingContext2D,
  compound: CompoundPath,
  fillStyle?: string | CanvasGradient | CanvasPattern,
  strokeStyle?: string,
  strokeWidth?: number,
): void {
  ctx.beginPath();

  for (const subPath of compound.subPaths) {
    if (subPath.length === 0) continue;
    ctx.moveTo(subPath[0].x, subPath[0].y);
    for (let i = 1; i < subPath.length; i++) {
      const prev = subPath[i - 1];
      const curr = subPath[i];
      if (prev.cp2x !== undefined && curr.cp1x !== undefined) {
        ctx.bezierCurveTo(prev.cp2x, prev.cp2y!, curr.cp1x, curr.cp1y!, curr.x, curr.y);
      } else if (curr.cp1x !== undefined) {
        ctx.quadraticCurveTo(curr.cp1x, curr.cp1y!, curr.x, curr.y);
      } else {
        ctx.lineTo(curr.x, curr.y);
      }
    }
    ctx.closePath();
  }

  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill(compound.fillRule);
  }
  if (strokeStyle && strokeWidth) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = strokeWidth;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();
  }
}

/**
 * Create a donut (ring) as a compound path with outer + inner contours.
 */
export function createDonutPath(
  cx: number, cy: number,
  outerRadius: number, innerRadius: number,
  segments: number = 32,
): CompoundPath {
  const outer: PathNode[] = [];
  const inner: PathNode[] = [];

  for (let i = 0; i < segments; i++) {
    const angle = (i / segments) * 2 * Math.PI;
    outer.push({
      x: cx + Math.cos(angle) * outerRadius,
      y: cy + Math.sin(angle) * outerRadius,
      nodeType: "smooth",
    });
    // Inner contour goes counter-clockwise for even-odd hole
    const innerAngle = -angle;
    inner.push({
      x: cx + Math.cos(innerAngle) * innerRadius,
      y: cy + Math.sin(innerAngle) * innerRadius,
      nodeType: "smooth",
    });
  }

  return {
    subPaths: [outer, inner],
    fillRule: "evenodd",
  };
}

/* ================================================================== *
 *  ITEM 14: SVG Filter Export                                          *
 * ================================================================== */

export interface SvgFilterChain {
  id: string;
  filters: Array<
    | { type: "blur"; stdDeviation: number }
    | { type: "colorMatrix"; matrix: number[] } // 20 values (4x5 matrix)
    | { type: "dropShadow"; dx: number; dy: number; stdDeviation: number; color: string }
    | { type: "contrast"; slope: number } // linear transfer function
    | { type: "brightness"; slope: number; intercept: number }
    | { type: "hueRotate"; angle: number }
    | { type: "saturate"; amount: number }
  >;
}

/**
 * Generate SVG `<filter>` definition from a filter chain spec.
 * Produces resolution-independent filters for SVG export.
 */
export function generateSvgFilterDef(chain: SvgFilterChain): string {
  const parts: string[] = [`<filter id="${chain.id}" x="-20%" y="-20%" width="140%" height="140%">`];
  let inSource = "SourceGraphic";

  for (let i = 0; i < chain.filters.length; i++) {
    const f = chain.filters[i];
    const outId = `f${i}`;

    switch (f.type) {
      case "blur":
        parts.push(`<feGaussianBlur in="${inSource}" stdDeviation="${f.stdDeviation}" result="${outId}"/>`);
        break;
      case "colorMatrix":
        parts.push(`<feColorMatrix in="${inSource}" type="matrix" values="${f.matrix.join(" ")}" result="${outId}"/>`);
        break;
      case "dropShadow":
        parts.push(
          `<feDropShadow in="${inSource}" dx="${f.dx}" dy="${f.dy}" ` +
          `stdDeviation="${f.stdDeviation}" flood-color="${f.color}" result="${outId}"/>`
        );
        break;
      case "contrast":
        parts.push(
          `<feComponentTransfer in="${inSource}" result="${outId}">` +
          `<feFuncR type="linear" slope="${f.slope}" intercept="${-(0.5 * f.slope) + 0.5}"/>` +
          `<feFuncG type="linear" slope="${f.slope}" intercept="${-(0.5 * f.slope) + 0.5}"/>` +
          `<feFuncB type="linear" slope="${f.slope}" intercept="${-(0.5 * f.slope) + 0.5}"/>` +
          `</feComponentTransfer>`
        );
        break;
      case "brightness":
        parts.push(
          `<feComponentTransfer in="${inSource}" result="${outId}">` +
          `<feFuncR type="linear" slope="${f.slope}" intercept="${f.intercept}"/>` +
          `<feFuncG type="linear" slope="${f.slope}" intercept="${f.intercept}"/>` +
          `<feFuncB type="linear" slope="${f.slope}" intercept="${f.intercept}"/>` +
          `</feComponentTransfer>`
        );
        break;
      case "hueRotate":
        parts.push(`<feColorMatrix in="${inSource}" type="hueRotate" values="${f.angle}" result="${outId}"/>`);
        break;
      case "saturate":
        parts.push(`<feColorMatrix in="${inSource}" type="saturate" values="${f.amount}" result="${outId}"/>`);
        break;
    }
    inSource = outId;
  }

  parts.push(`</filter>`);
  return parts.join("\n");
}

/**
 * Convert design tool effects to SVG filter chain.
 */
export function convertEffectsToSvgFilter(
  effects: Array<{
    type: string;
    blur?: number;
    brightness?: number;
    contrast?: number;
    saturation?: number;
    hueRotate?: number;
    dropShadow?: { offsetX: number; offsetY: number; blur: number; color: string };
  }>,
  id: string,
): SvgFilterChain {
  const filters: SvgFilterChain["filters"] = [];
  for (const e of effects) {
    if (e.blur) filters.push({ type: "blur", stdDeviation: e.blur });
    if (e.brightness !== undefined && e.brightness !== 100) {
      filters.push({ type: "brightness", slope: e.brightness / 100, intercept: 0 });
    }
    if (e.contrast !== undefined && e.contrast !== 100) {
      filters.push({ type: "contrast", slope: e.contrast / 100 });
    }
    if (e.saturation !== undefined && e.saturation !== 100) {
      filters.push({ type: "saturate", amount: e.saturation / 100 });
    }
    if (e.hueRotate) filters.push({ type: "hueRotate", angle: e.hueRotate });
    if (e.dropShadow) {
      filters.push({
        type: "dropShadow",
        dx: e.dropShadow.offsetX,
        dy: e.dropShadow.offsetY,
        stdDeviation: e.dropShadow.blur / 2,
        color: e.dropShadow.color,
      });
    }
  }
  return { id, filters };
}

/* ================================================================== *
 *  ITEM 15: Variable-Width Stroke Editor                              *
 * ================================================================== */

export interface StrokeWidthProfile {
  /** Array of control points along the stroke (0=start, 1=end) */
  points: Array<{ t: number; width: number }>; // t is 0-1, width is 0-1 (multiplier of maxWidth)
}

/**
 * Sample stroke width at any point along the path using linear interpolation.
 * Returns width multiplier (0-1) at position t.
 */
export function sampleStrokeWidth(profile: StrokeWidthProfile, t: number): number {
  if (profile.points.length === 0) return 1;
  if (profile.points.length === 1) return profile.points[0].width;

  const sorted = [...profile.points].sort((a, b) => a.t - b.t);

  if (t <= sorted[0].t) return sorted[0].width;
  if (t >= sorted[sorted.length - 1].t) return sorted[sorted.length - 1].width;

  // Find surrounding points
  for (let i = 0; i < sorted.length - 1; i++) {
    if (t >= sorted[i].t && t <= sorted[i + 1].t) {
      const span = sorted[i + 1].t - sorted[i].t;
      const localT = span > 0 ? (t - sorted[i].t) / span : 0;
      // Smooth interpolation (smoothstep)
      const smooth = localT * localT * (3 - 2 * localT);
      return sorted[i].width + (sorted[i + 1].width - sorted[i].width) * smooth;
    }
  }
  return 1;
}

/**
 * Add a width control point to a profile.
 */
export function addWidthControlPoint(
  profile: StrokeWidthProfile,
  t: number, width: number,
): StrokeWidthProfile {
  const newPoints = [...profile.points, { t: Math.max(0, Math.min(1, t)), width: Math.max(0, Math.min(1, width)) }];
  newPoints.sort((a, b) => a.t - b.t);
  return { points: newPoints };
}

/**
 * Remove a width control point.
 */
export function removeWidthControlPoint(
  profile: StrokeWidthProfile,
  idx: number,
): StrokeWidthProfile {
  return {
    points: profile.points.filter((_, i) => i !== idx),
  };
}

/**
 * Render variable-width stroke editor overlay — shows width handles along path.
 */
export function renderWidthProfileHandles(
  ctx: CanvasRenderingContext2D,
  pathPoints: Array<{ x: number; y: number }>,
  profile: StrokeWidthProfile,
  maxWidth: number,
  selectedIdx: number = -1,
): void {
  if (pathPoints.length < 2) return;

  // Compute cumulative arc length for t parameter
  const lengths: number[] = [0];
  let totalLen = 0;
  for (let i = 1; i < pathPoints.length; i++) {
    const d = Math.hypot(pathPoints[i].x - pathPoints[i - 1].x, pathPoints[i].y - pathPoints[i - 1].y);
    totalLen += d;
    lengths.push(totalLen);
  }

  ctx.save();
  // Draw handles at each control point
  for (let i = 0; i < profile.points.length; i++) {
    const cp = profile.points[i];
    const targetLen = cp.t * totalLen;

    // Find position on path
    let segIdx = 0;
    for (let j = 0; j < lengths.length - 1; j++) {
      if (targetLen >= lengths[j] && targetLen <= lengths[j + 1]) {
        segIdx = j;
        break;
      }
    }

    const segLen = lengths[segIdx + 1] - lengths[segIdx];
    const localT = segLen > 0 ? (targetLen - lengths[segIdx]) / segLen : 0;
    const p1 = pathPoints[segIdx];
    const p2 = pathPoints[segIdx + 1];
    const x = p1.x + (p2.x - p1.x) * localT;
    const y = p1.y + (p2.y - p1.y) * localT;

    // Compute perpendicular offset for width handles
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const widthPx = cp.width * maxWidth / 2;

    const isSelected = i === selectedIdx;

    // Draw perpendicular width indicator
    ctx.strokeStyle = "rgba(123, 44, 191, 0.6)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + nx * widthPx, y + ny * widthPx);
    ctx.lineTo(x - nx * widthPx, y - ny * widthPx);
    ctx.stroke();

    // Draw handle dot
    ctx.fillStyle = isSelected ? "#e11d48" : "#7b2cbf";
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x + nx * widthPx, y + ny * widthPx, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x - nx * widthPx, y - ny * widthPx, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
