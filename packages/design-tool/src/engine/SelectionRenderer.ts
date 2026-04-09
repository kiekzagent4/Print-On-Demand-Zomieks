/* ------------------------------------------------------------------ *
 *  SelectionRenderer — extracted selection/guide rendering from        *
 *  CanvasEngine                                                       *
 * ------------------------------------------------------------------ */

import type { DesignObject, ImageObject, SnapGuide } from "./types";
import { getCorners, getMidpoints, getAABB } from "./hitTest";
import { CANVAS_W } from "../templates/tshirt";

const HANDLE_SIZE = 8;
const GUIDE_COLOR = "rgba(236, 72, 153, 0.8)";

/**
 * Draw the selection chrome (bounding box, corner handles, rotation handle)
 * around the given object.
 */
export function drawSelection(ctx: CanvasRenderingContext2D, obj: DesignObject): void {
  const corners = getCorners(obj);
  const { tl, tr, bl, br, rotateHandle } = corners;

  ctx.save();

  // Selection box
  ctx.beginPath();
  ctx.moveTo(tl[0], tl[1]);
  ctx.lineTo(tr[0], tr[1]);
  ctx.lineTo(br[0], br[1]);
  ctx.lineTo(bl[0], bl[1]);
  ctx.closePath();
  ctx.strokeStyle = "#4f46e5";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([]);
  ctx.stroke();

  // Corner handles
  const handleR = HANDLE_SIZE / 2;
  for (const [cx, cy] of [tl, tr, bl, br]) {
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "#4f46e5";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.rect(cx - handleR, cy - handleR, HANDLE_SIZE, HANDLE_SIZE);
    ctx.fill();
    ctx.stroke();
  }

  // Edge midpoint handles (smaller rectangles for single-axis resize)
  const midpoints = getMidpoints(obj);
  const EDGE_SIZE = 6;
  const edgeR = EDGE_SIZE / 2;
  for (const [mx, my] of [
    midpoints.mt, midpoints.mb, midpoints.ml, midpoints.mr,
  ]) {
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "#4f46e5";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.rect(mx - edgeR, my - edgeR, EDGE_SIZE, EDGE_SIZE);
    ctx.fill();
    ctx.stroke();
  }

  // Rotation handle line
  const topMid: [number, number] = [(tl[0] + tr[0]) / 2, (tl[1] + tr[1]) / 2];
  ctx.beginPath();
  ctx.moveTo(topMid[0], topMid[1]);
  ctx.lineTo(rotateHandle[0], rotateHandle[1]);
  ctx.strokeStyle = "#4f46e5";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Rotation handle circle
  ctx.beginPath();
  ctx.arc(rotateHandle[0], rotateHandle[1], 5, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.strokeStyle = "#4f46e5";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Rotation icon
  ctx.fillStyle = "#4f46e5";
  ctx.font = "9px system-ui";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("\u21BB", rotateHandle[0], rotateHandle[1]);

  // DPI quality badge for image objects
  if (obj.type === "image") {
    const imgObj = obj as ImageObject;
    if (imgObj.naturalWidth > 0 && imgObj.naturalHeight > 0) {
      const printWidth = (obj.width * obj.scaleX) / CANVAS_W * 2480;
      const effectiveDpi = Math.round((imgObj.naturalWidth / printWidth) * 300);
      const isGood = effectiveDpi >= 200;
      const isOk = effectiveDpi >= 150;
      const badgeColor = isGood ? "rgba(22,163,74,0.85)" : isOk ? "rgba(234,179,8,0.85)" : "rgba(220,38,38,0.85)";
      const label = `${effectiveDpi} DPI`;
      const bx = br[0] + 4;
      const by = br[1] + 4;
      ctx.font = "bold 9px Inter, system-ui, sans-serif";
      const tw = ctx.measureText(label).width;
      const pad = 4;
      ctx.fillStyle = badgeColor;
      ctx.beginPath();
      ctx.roundRect(bx, by, tw + pad * 2, 16, 3);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(label, bx + pad, by + 3);
    }
  }

  ctx.restore();
}

/**
 * Draw snap guides (alignment lines) within the safezone.
 *
 * @param ctx - The canvas 2D rendering context.
 * @param snapGuides - Array of active snap guides.
 * @param safezone - The safezone rectangle {x, y, width, height}.
 * @param selectedObj - The currently selected object (for distance labels), or null.
 */
export function drawSnapGuides(
  ctx: CanvasRenderingContext2D,
  snapGuides: SnapGuide[],
  safezone: { x: number; y: number; width: number; height: number },
  selectedObj: DesignObject | null,
): void {
  if (snapGuides.length === 0) return;
  const sz = safezone;
  ctx.save();
  ctx.strokeStyle = GUIDE_COLOR;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 3]);

  for (const guide of snapGuides) {
    ctx.beginPath();
    if (guide.axis === "x") {
      ctx.moveTo(guide.position, sz.y);
      ctx.lineTo(guide.position, sz.y + sz.height);
    } else {
      ctx.moveTo(sz.x, guide.position);
      ctx.lineTo(sz.x + sz.width, guide.position);
    }
    ctx.stroke();
  }

  ctx.setLineDash([]);

  // Equal-spacing distance labels between objects
  for (const guide of snapGuides) {
    if (guide.distanceLabel) {
      const dl = guide.distanceLabel;
      ctx.font = "bold 9px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const tw = ctx.measureText(dl.text).width + 6;
      ctx.fillStyle = "rgba(236, 72, 153, 0.85)";
      ctx.beginPath();
      ctx.roundRect(dl.x - tw / 2, dl.y - 7, tw, 14, 3);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillText(dl.text, dl.x, dl.y);
    }
  }

  // E5: Distance labels — show pixel distance from object edges to safezone
  if (selectedObj) {
    const aabb = getAABB(selectedObj);
    ctx.font = "bold 9px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const distLeft = Math.round(aabb.x - sz.x);
    const distRight = Math.round((sz.x + sz.width) - (aabb.x + aabb.width));
    const distTop = Math.round(aabb.y - sz.y);
    const distBottom = Math.round((sz.y + sz.height) - (aabb.y + aabb.height));

    const drawDistLabel = (x: number, y: number, text: string) => {
      const tw = ctx.measureText(text).width + 6;
      ctx.fillStyle = "rgba(79, 70, 229, 0.85)";
      ctx.beginPath();
      ctx.roundRect(x - tw / 2, y - 7, tw, 14, 3);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillText(text, x, y);
    };

    // Show distances for snap guides that are active
    for (const guide of snapGuides) {
      if (guide.axis === "x") {
        // Vertical guide — show horizontal distances
        if (distLeft >= 0 && distLeft < 200) {
          const labelY = aabb.y + aabb.height / 2;
          drawDistLabel(sz.x + distLeft / 2, labelY, `${distLeft}px`);
        }
        if (distRight >= 0 && distRight < 200) {
          const labelY = aabb.y + aabb.height / 2;
          drawDistLabel(aabb.x + aabb.width + distRight / 2, labelY, `${distRight}px`);
        }
      } else {
        // Horizontal guide — show vertical distances
        if (distTop >= 0 && distTop < 200) {
          const labelX = aabb.x + aabb.width / 2;
          drawDistLabel(labelX, sz.y + distTop / 2, `${distTop}px`);
        }
        if (distBottom >= 0 && distBottom < 200) {
          const labelX = aabb.x + aabb.width / 2;
          drawDistLabel(labelX, aabb.y + aabb.height + distBottom / 2, `${distBottom}px`);
        }
      }
    }
  }

  ctx.restore();
}

/**
 * Draw the snap-angle tooltip (e.g. "90deg") near the rotation handle.
 */
export function drawSnapAngleTooltip(
  ctx: CanvasRenderingContext2D,
  label: string,
  pos: [number, number],
): void {
  const [tx, ty] = pos;

  ctx.save();
  ctx.font = "bold 11px Inter, system-ui, sans-serif";
  const w = ctx.measureText(label).width + 12;
  const h = 22;
  const x = tx - w / 2;
  const y = ty - h - 8;

  // Rounded rect background
  ctx.fillStyle = "rgba(79, 70, 229, 0.9)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();

  // Text
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, tx, y + h / 2);
  ctx.restore();
}

/**
 * Draw a marquee selection rectangle.
 */
export function drawMarquee(
  ctx: CanvasRenderingContext2D,
  marquee: { x1: number; y1: number; x2: number; y2: number },
): void {
  ctx.save();
  const { x1, y1, x2, y2 } = marquee;
  ctx.fillStyle = "rgba(79, 70, 229, 0.08)";
  ctx.strokeStyle = "rgba(79, 70, 229, 0.5)";
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
  ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * Draw a dashed group bounding box for multi-selected objects.
 */
export function drawGroupBounds(
  ctx: CanvasRenderingContext2D,
  bounds: { x: number; y: number; width: number; height: number },
): void {
  ctx.save();
  ctx.strokeStyle = "#4f46e5";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(bounds.x, bounds.y, bounds.width, bounds.height);
  ctx.setLineDash([]);
  ctx.restore();
}
