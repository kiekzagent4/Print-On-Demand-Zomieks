/* ------------------------------------------------------------------ *
 *  DEPRECATED — Fabric.js v6 builds shirt silhouette as Fabric objects *
 *  in DesignCanvas.tsx.  This file is kept as a stub.                 *
 *                                                                      *
 *  The raw-canvas helpers are retained for MockupPreview which uses a *
 *  StaticCanvas and still needs them.                                  *
 * ------------------------------------------------------------------ */

import {
  CANVAS_W,
  CANVAS_H,
  TSHIRT_PATH,
  COLLAR,
  type Rect,
} from "../templates/tshirt";

/* ---- T-shirt body ------------------------------------------------ */

function traceTshirtPath(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  const [first, ...rest] = TSHIRT_PATH;
  ctx.beginPath();
  ctx.moveTo(first[0] * sx, first[1] * sy);
  for (const [px, py] of rest) {
    ctx.lineTo(px * sx, py * sy);
  }
  ctx.closePath();
}

function traceCollar(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  const { cx, cy, rx, ry } = COLLAR;
  ctx.beginPath();
  ctx.ellipse(cx * sx, cy * sy, rx * sx, ry * sy, 0, 0, Math.PI * 2);
  ctx.closePath();
}

export function drawTshirt(
  ctx: CanvasRenderingContext2D,
  color: string,
  canvasW: number,
  canvasH: number,
): void {
  const sx = canvasW / CANVAS_W;
  const sy = canvasH / CANVAS_H;

  traceTshirtPath(ctx, sx, sy);
  ctx.fillStyle = color;
  ctx.fill();

  traceTshirtPath(ctx, sx, sy);
  ctx.strokeStyle = "rgba(0,0,0,0.12)";
  ctx.lineWidth = 2 * Math.min(sx, sy);
  ctx.stroke();

  traceCollar(ctx, sx, sy);
  ctx.fillStyle = "#f5f8ff";
  ctx.fill();

  traceCollar(ctx, sx, sy);
  ctx.strokeStyle = "rgba(0,0,0,0.18)";
  ctx.lineWidth = 1.5 * Math.min(sx, sy);
  ctx.stroke();
}

export function drawSafezone(
  ctx: CanvasRenderingContext2D,
  safezone: Rect,
  canvasW: number,
  canvasH: number,
  showLabel = true,
): void {
  const sx = canvasW / CANVAS_W;
  const sy = canvasH / CANVAS_H;
  const x = safezone.x * sx;
  const y = safezone.y * sy;
  const w = safezone.width * sx;
  const h = safezone.height * sy;

  ctx.save();
  ctx.setLineDash([6 * sx, 4 * sx]);
  ctx.strokeStyle = "rgba(79, 70, 229, 0.45)";
  ctx.lineWidth = 1.5 * Math.min(sx, sy);
  ctx.strokeRect(x, y, w, h);
  ctx.setLineDash([]);

  if (showLabel) {
    const fontSize = Math.round(10 * Math.min(sx, sy));
    ctx.font = `${fontSize}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = "rgba(79, 70, 229, 0.55)";
    ctx.textAlign = "center";
    ctx.fillText("Print Area", x + w / 2, y - 5 * sy);
  }
  ctx.restore();
}

export function drawBackground(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
): void {
  const grad = ctx.createLinearGradient(0, 0, 0, canvasH);
  grad.addColorStop(0, "#f5f8ff");
  grad.addColorStop(1, "#eef2ff");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvasW, canvasH);
}

