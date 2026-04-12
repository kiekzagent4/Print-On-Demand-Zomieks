/* ------------------------------------------------------------------ *
 *  ShapeRenderer — extracted shape rendering functions from CanvasEngine *
 * ------------------------------------------------------------------ */

import type { ShapeObject, Fill, PatternFill } from "./types";
import { isGradientFill, isPatternFill } from "./types";

/**
 * Create an offscreen canvas pattern tile for PatternFill.
 */
function createPatternCanvas(pf: PatternFill): HTMLCanvasElement {
  const baseSize = 20;
  const size = Math.round(baseSize * pf.scale);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  // Fill background
  ctx.fillStyle = pf.background;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = pf.foreground;
  ctx.strokeStyle = pf.foreground;

  const lw = Math.max(1, Math.round(pf.scale));

  switch (pf.pattern) {
    case "stripes":
      // Horizontal stripes
      ctx.lineWidth = lw;
      for (let y = lw; y < size; y += Math.max(4, size / 4)) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y);
        ctx.stroke();
      }
      break;

    case "dots": {
      // Grid of circles
      const dotR = Math.max(1.5, size * 0.12);
      const spacing = size / 3;
      for (let dy = spacing / 2; dy < size; dy += spacing) {
        for (let dx = spacing / 2; dx < size; dx += spacing) {
          ctx.beginPath();
          ctx.arc(dx, dy, dotR, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    case "chevron": {
      // V-shapes
      ctx.lineWidth = lw;
      const mid = size / 2;
      const step = size;
      for (let y = 0; y < size + step; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(mid, y - mid * 0.6);
        ctx.lineTo(size, y);
        ctx.stroke();
      }
      break;
    }

    case "crosshatch":
      // Crossed diagonal lines
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(size, size);
      ctx.moveTo(size, 0);
      ctx.lineTo(0, size);
      ctx.stroke();
      break;

    case "diagonal":
      // Parallel diagonal lines
      ctx.lineWidth = lw;
      ctx.beginPath();
      // Draw diagonal with wrap
      ctx.moveTo(0, 0);
      ctx.lineTo(size, size);
      ctx.moveTo(-size, 0);
      ctx.lineTo(size, size * 2);
      ctx.moveTo(0, -size);
      ctx.lineTo(size * 2, size);
      ctx.stroke();
      break;
  }

  return canvas;
}

/**
 * Create a CanvasGradient, CanvasPattern, or return a solid color string from a Fill value.
 */
/**
 * Item 6: Apply ordered dithering to break 8-bit color banding on gradients.
 * Uses a 4x4 Bayer matrix to add sub-LSB noise that the eye perceives as smooth.
 */
export function applyGradientDither(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  if (w <= 0 || h <= 0 || w > 4096 || h > 4096) return;
  try {
    const imgData = ctx.getImageData(x, y, w, h);
    const d = imgData.data;
    // 4x4 Bayer dither matrix (normalized to ±0.5 LSB)
    const bayer = [
       0, 8, 2, 10,
      12, 4, 14, 6,
       3, 11, 1, 9,
      15, 7, 13, 5,
    ];
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const i = (py * w + px) * 4;
        const threshold = (bayer[(py % 4) * 4 + (px % 4)] / 16 - 0.5) * 1.5;
        d[i]     = Math.max(0, Math.min(255, d[i] + threshold));
        d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + threshold));
        d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + threshold));
      }
    }
    ctx.putImageData(imgData, x, y);
  } catch { /* security or cross-origin — skip dithering */ }
}

export function createFillStyle(
  ctx: CanvasRenderingContext2D,
  fill: Fill,
  w: number,
  h: number,
): string | CanvasGradient | CanvasPattern {
  if (isPatternFill(fill)) {
    const patternCanvas = createPatternCanvas(fill);
    // Apply rotation via transform on the pattern
    const pattern = ctx.createPattern(patternCanvas, "repeat");
    if (pattern) {
      const rad = (fill.rotation * Math.PI) / 180;
      pattern.setTransform(new DOMMatrix().rotate(fill.rotation));
      return pattern;
    }
    return fill.foreground; // fallback
  }
  if (!isGradientFill(fill)) return fill;
  if (fill.type === "radial") {
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(w, h) / 2);
    for (const stop of fill.stops) grad.addColorStop(stop.offset, stop.color);
    return grad;
  }
  // C9: Conic (angular) gradient
  if (fill.type === "conic") {
    const startAngle = (fill.angle * Math.PI) / 180;
    const grad = ctx.createConicGradient(startAngle, 0, 0);
    for (const stop of fill.stops) grad.addColorStop(stop.offset, stop.color);
    return grad;
  }
  // Linear gradient
  const angle = (fill.angle * Math.PI) / 180;
  const len = Math.max(w, h) / 2;
  const dx = Math.cos(angle) * len;
  const dy = Math.sin(angle) * len;
  const grad = ctx.createLinearGradient(-dx, -dy, dx, dy);
  for (const stop of fill.stops) grad.addColorStop(stop.offset, stop.color);
  return grad;
}

/**
 * Draw a rounded rectangle path on the context (does not fill or stroke).
 */
export function traceRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  r = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Render a shape object onto a canvas context.
 * The context should already be translated/rotated/scaled to the object's transform.
 */
export function renderShape(ctx: CanvasRenderingContext2D, obj: ShapeObject): void {
  const hw = obj.width / 2;
  const hh = obj.height / 2;

  // Items 1-4: If shape has been converted to bezier path, render from pathNodes
  if (obj.pathNodes && obj.pathNodes.length > 0) {
    ctx.beginPath();
    const nodes = obj.pathNodes;
    ctx.moveTo(nodes[0].x, nodes[0].y);
    for (let i = 1; i < nodes.length; i++) {
      const prev = nodes[i - 1];
      const curr = nodes[i];
      if (prev.cp2x !== undefined && curr.cp1x !== undefined) {
        ctx.bezierCurveTo(prev.cp2x, prev.cp2y!, curr.cp1x, curr.cp1y!, curr.x, curr.y);
      } else if (curr.cp1x !== undefined) {
        ctx.quadraticCurveTo(curr.cp1x, curr.cp1y!, curr.x, curr.y);
      } else {
        ctx.lineTo(curr.x, curr.y);
      }
    }
    if (obj.pathClosed !== false && nodes.length > 2) {
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (last.cp2x !== undefined && first.cp1x !== undefined) {
        ctx.bezierCurveTo(last.cp2x, last.cp2y!, first.cp1x, first.cp1y!, first.x, first.y);
      } else {
        ctx.closePath();
      }
    }
    // Apply fill and stroke
    if (obj.fill && obj.fill !== "transparent") {
      const fillStyle = createFillStyle(ctx, obj.fill, obj.width, obj.height);
      ctx.fillStyle = fillStyle as string;
      ctx.fill();
    }
    if (obj.stroke && obj.strokeWidth > 0) {
      ctx.strokeStyle = obj.stroke;
      ctx.lineWidth = obj.strokeWidth;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.stroke();
    }
    return;
  }

  // SVG path clipart: scale path from viewBox 0 0 100 100 into object bounds
  if (obj.svgPath) {
    ctx.save();
    ctx.translate(-hw, -hh);
    ctx.scale(obj.width / 100, obj.height / 100);
    const path = new Path2D(obj.svgPath);
    const fillStyle = createFillStyle(ctx, obj.fill, 100, 100);
    ctx.fillStyle = fillStyle as string;
    ctx.fill(path);
    if (obj.stroke && obj.strokeWidth > 0) {
      ctx.strokeStyle = obj.stroke;
      ctx.lineWidth = obj.strokeWidth * (100 / Math.max(obj.width, obj.height));
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.stroke(path);
    }
    ctx.restore();
    return;
  }

  ctx.beginPath();
  // Apply shadow if set
  if (obj.shadow) {
    ctx.shadowOffsetX = obj.shadow.offsetX;
    ctx.shadowOffsetY = obj.shadow.offsetY;
    ctx.shadowBlur = obj.shadow.blur;
    ctx.shadowColor = obj.shadow.color;
  }
  switch (obj.shapeType) {
    case "rectangle":
      if (obj.cornerRadius > 0) {
        traceRoundRect(ctx, -hw, -hh, obj.width, obj.height, obj.cornerRadius);
      } else {
        ctx.rect(-hw, -hh, obj.width, obj.height);
      }
      break;

    case "circle":
      ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
      break;

    case "triangle":
      ctx.moveTo(0, -hh);
      ctx.lineTo(hw, hh);
      ctx.lineTo(-hw, hh);
      ctx.closePath();
      break;

    case "diamond":
      ctx.moveTo(0, -hh);
      ctx.lineTo(hw, 0);
      ctx.lineTo(0, hh);
      ctx.lineTo(-hw, 0);
      ctx.closePath();
      break;

    case "hexagon": {
      const sides = 6;
      for (let i = 0; i < sides; i++) {
        const angle = (Math.PI * 2 * i) / sides - Math.PI / 2;
        const px = Math.cos(angle) * hw;
        const py = Math.sin(angle) * hh;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }

    case "star": {
      const pts = obj.points || 5;
      const outerR = Math.min(hw, hh);
      const innerR = outerR * 0.4;
      for (let i = 0; i < pts * 2; i++) {
        const angle = (Math.PI * i) / pts - Math.PI / 2;
        const r = i % 2 === 0 ? outerR : innerR;
        const px = Math.cos(angle) * r;
        const py = Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }

    case "heart": {
      // Heart shape using bezier curves
      ctx.moveTo(0, hh * 0.4);
      ctx.bezierCurveTo(-hw, -hh * 0.2, -hw, -hh * 0.9, 0, -hh * 0.4);
      ctx.bezierCurveTo(hw, -hh * 0.9, hw, -hh * 0.2, 0, hh * 0.4);
      ctx.closePath();
      break;
    }

    case "badge": {
      // Rounded rectangle with notch at top
      const r = Math.min(hw, hh) * 0.15;
      traceRoundRect(ctx, -hw, -hh, obj.width, obj.height, r);
      break;
    }

    case "pentagon": {
      const sides5 = 5;
      for (let i = 0; i < sides5; i++) {
        const angle = (Math.PI * 2 * i) / sides5 - Math.PI / 2;
        const px = Math.cos(angle) * hw;
        const py = Math.sin(angle) * hh;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }

    case "octagon": {
      const sides8 = 8;
      for (let i = 0; i < sides8; i++) {
        const angle = (Math.PI * 2 * i) / sides8 - Math.PI / 2;
        const px = Math.cos(angle) * hw;
        const py = Math.sin(angle) * hh;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }

    case "cross": {
      const arm = 0.3;
      ctx.moveTo(-hw * arm, -hh);
      ctx.lineTo(hw * arm, -hh);
      ctx.lineTo(hw * arm, -hh * arm);
      ctx.lineTo(hw, -hh * arm);
      ctx.lineTo(hw, hh * arm);
      ctx.lineTo(hw * arm, hh * arm);
      ctx.lineTo(hw * arm, hh);
      ctx.lineTo(-hw * arm, hh);
      ctx.lineTo(-hw * arm, hh * arm);
      ctx.lineTo(-hw, hh * arm);
      ctx.lineTo(-hw, -hh * arm);
      ctx.lineTo(-hw * arm, -hh * arm);
      ctx.closePath();
      break;
    }

    case "crescent": {
      ctx.arc(0, 0, Math.min(hw, hh), 0, Math.PI * 2);
      ctx.moveTo(hw * 0.5, 0);
      ctx.arc(hw * 0.3, -hh * 0.15, Math.min(hw, hh) * 0.78, 0, Math.PI * 2, true);
      break;
    }

    case "lightning": {
      ctx.moveTo(-hw * 0.1, -hh);
      ctx.lineTo(hw * 0.5, -hh);
      ctx.lineTo(hw * 0.05, -hh * 0.05);
      ctx.lineTo(hw * 0.5, -hh * 0.05);
      ctx.lineTo(-hw * 0.3, hh);
      ctx.lineTo(-hw * 0.05, hh * 0.15);
      ctx.lineTo(-hw * 0.5, hh * 0.15);
      ctx.closePath();
      break;
    }

    case "cloud": {
      ctx.moveTo(-hw * 0.4, hh * 0.3);
      ctx.bezierCurveTo(-hw, hh * 0.3, -hw, -hh * 0.3, -hw * 0.4, -hh * 0.3);
      ctx.bezierCurveTo(-hw * 0.4, -hh, hw * 0.1, -hh, hw * 0.1, -hh * 0.3);
      ctx.bezierCurveTo(hw * 0.1, -hh * 0.8, hw * 0.8, -hh * 0.8, hw * 0.7, -hh * 0.15);
      ctx.bezierCurveTo(hw, -hh * 0.1, hw, hh * 0.3, hw * 0.5, hh * 0.3);
      ctx.closePath();
      break;
    }

    case "speech-bubble": {
      const bw = hw * 0.95;
      const bh = hh * 0.7;
      const cr = Math.min(bw, bh) * 0.25;
      traceRoundRect(ctx, -bw, -hh, bw * 2, bh * 2, cr);
      // Tail
      ctx.moveTo(-bw * 0.1, bh);
      ctx.lineTo(-bw * 0.3, hh);
      ctx.lineTo(bw * 0.2, bh);
      break;
    }

    case "ribbon": {
      const rh = hh * 0.6;
      ctx.moveTo(-hw, -rh);
      ctx.lineTo(hw, -rh);
      ctx.lineTo(hw, rh);
      ctx.lineTo(hw * 0.8, rh * 0.6);
      ctx.lineTo(hw, rh * 0.2);
      ctx.lineTo(hw, -rh);
      // right notch
      ctx.moveTo(-hw, -rh);
      ctx.lineTo(hw, -rh);
      ctx.lineTo(hw, rh);
      ctx.lineTo(0, rh * 0.7);
      ctx.lineTo(-hw, rh);
      ctx.closePath();
      break;
    }

    case "burst": {
      const burstPts = 12;
      const outerBurst = Math.min(hw, hh);
      const innerBurst = outerBurst * 0.55;
      for (let i = 0; i < burstPts * 2; i++) {
        const angle = (Math.PI * i) / burstPts - Math.PI / 2;
        const br = i % 2 === 0 ? outerBurst : innerBurst;
        const px = Math.cos(angle) * br;
        const py = Math.sin(angle) * br;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }

    case "spiral": {
      const maxR = Math.min(hw, hh) * 0.9;
      const turns = 3;
      const steps = turns * 60;
      for (let i = 0; i <= steps; i++) {
        const angle = (i / steps) * turns * Math.PI * 2;
        const sr = (i / steps) * maxR;
        const sx = Math.cos(angle) * sr;
        const sy = Math.sin(angle) * sr;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      break;
    }

    case "line":
      ctx.moveTo(-hw, 0);
      ctx.lineTo(hw, 0);
      break;

    case "arrow":
      ctx.moveTo(-hw, 0);
      ctx.lineTo(hw, 0);
      break;
  }

  // Fill (skip for line/arrow/spiral)
  if (obj.shapeType !== "line" && obj.shapeType !== "arrow" && obj.shapeType !== "spiral") {
    const fillStyle = createFillStyle(ctx, obj.fill, obj.width, obj.height);
    ctx.fillStyle = fillStyle as string;
    ctx.fill();
    // Item 6: Apply dithering to gradient fills to prevent visible banding
    if (isGradientFill(obj.fill) && obj.width > 100) {
      const hw = obj.width / 2, hh = obj.height / 2;
      applyGradientDither(ctx, Math.round(-hw), Math.round(-hh), Math.round(obj.width), Math.round(obj.height));
    }
  }

  // Item 7: Stroke with proper lineJoin/lineCap for professional output
  if (obj.stroke && obj.strokeWidth > 0) {
    ctx.strokeStyle = obj.stroke;
    ctx.lineWidth = obj.strokeWidth;
    ctx.lineJoin = "round";   // smooth corners instead of harsh miter points
    ctx.lineCap = "round";    // rounded line ends instead of flat butt caps
    if (obj.strokeDash === "dashed") ctx.setLineDash([8, 4]);
    else if (obj.strokeDash === "dotted") ctx.setLineDash([2, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (obj.shapeType === "line" || obj.shapeType === "arrow" || obj.shapeType === "spiral") {
    const fillStyle = createFillStyle(ctx, obj.fill, obj.width, obj.height);
    ctx.strokeStyle = fillStyle as string;
    ctx.lineWidth = obj.strokeWidth || 3;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    if (obj.strokeDash === "dashed") ctx.setLineDash([8, 4]);
    else if (obj.strokeDash === "dotted") ctx.setLineDash([2, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Arrow heads
  if (obj.shapeType === "arrow") {
    const arrowSize = 10;
    const fillStyle = createFillStyle(ctx, obj.fill, obj.width, obj.height);
    ctx.fillStyle = fillStyle as string;
    if (obj.arrowHead === "end" || obj.arrowHead === "both") {
      ctx.beginPath();
      ctx.moveTo(hw, 0);
      ctx.lineTo(hw - arrowSize, -arrowSize / 2);
      ctx.lineTo(hw - arrowSize, arrowSize / 2);
      ctx.closePath();
      ctx.fill();
    }
    if (obj.arrowHead === "start" || obj.arrowHead === "both") {
      ctx.beginPath();
      ctx.moveTo(-hw, 0);
      ctx.lineTo(-hw + arrowSize, -arrowSize / 2);
      ctx.lineTo(-hw + arrowSize, arrowSize / 2);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Reset shadow
  if (obj.shadow) {
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.shadowBlur = 0;
    ctx.shadowColor = "transparent";
  }
}
