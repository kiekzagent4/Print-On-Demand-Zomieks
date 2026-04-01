/* ------------------------------------------------------------------ *
 *  T-shirt drawing helpers — polygon silhouette removed in favour of  *
 *  admin-uploaded mockup images. Only safezone/background helpers     *
 *  remain.                                                            *
 * ------------------------------------------------------------------ */

import {
  CANVAS_W,
  CANVAS_H,
  type Rect,
} from "../templates/tshirt";

/**
 * Draw a solid color fill as the shirt placeholder.
 * Admin mockup images replace this when loaded.
 */
export function drawTshirt(
  ctx: CanvasRenderingContext2D,
  color: string,
  canvasW: number,
  canvasH: number,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvasW, canvasH);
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
