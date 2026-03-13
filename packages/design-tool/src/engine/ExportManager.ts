/* ------------------------------------------------------------------ *
 *  ExportManager — extracted export/serialization logic from          *
 *  CanvasEngine                                                       *
 * ------------------------------------------------------------------ */

import {
  CANVAS_W,
  CANVAS_H,
  TSHIRT_PATH,
  COLLAR,
} from "../templates/tshirt";
import type {
  DesignObject,
  TextObject,
  ImageObject,
  ShapeObject,
  SerializedObject,
  SerializedTextObject,
  SerializedImageObject,
  SerializedShapeObject,
  ImageFilters,
} from "./types";
import { generateHDWrinkleMap, applyDisplacementOverlay } from "./displacementMap";
import { renderTextObject } from "./TextRenderer";
import { renderShape } from "./ShapeRenderer";

/* ================================================================ *
 *  SERIALISATION                                                    *
 * ================================================================ */

/**
 * Serialize an array of DesignObjects to a JSON string.
 */
export function serializeObjects(objects: DesignObject[]): string {
  const serialised: SerializedObject[] = objects.map((obj) => {
    if (obj.type === "text") {
      const t = obj as TextObject;
      return {
        type: "text" as const,
        id: t.id,
        x: t.x, y: t.y,
        width: t.width, height: t.height,
        scaleX: t.scaleX, scaleY: t.scaleY,
        rotation: t.rotation, zIndex: t.zIndex,
        opacity: t.opacity ?? 1,
        text: t.text,
        fontFamily: t.fontFamily, fontSize: t.fontSize,
        fill: t.fill,
        fontWeight: t.fontWeight, fontStyle: t.fontStyle,
        letterSpacing: t.letterSpacing,
        textAlign: t.textAlign,
        shadow: t.shadow,
        outline: t.outline,
        arcRadius: t.arcRadius ?? 0,
        warpType: t.warpType,
        warpIntensity: t.warpIntensity,
        autoFit: t.autoFit,
      } satisfies SerializedTextObject;
    } else if (obj.type === "image") {
      const img = obj as ImageObject;
      return {
        type: "image" as const,
        id: img.id,
        x: img.x, y: img.y,
        width: img.width, height: img.height,
        scaleX: img.scaleX, scaleY: img.scaleY,
        rotation: img.rotation, zIndex: img.zIndex,
        opacity: img.opacity ?? 1,
        src: img.src,
        naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight,
        filters: img.filters,
      } satisfies SerializedImageObject;
    } else {
      const shape = obj as ShapeObject;
      return {
        type: "shape" as const,
        id: shape.id,
        x: shape.x, y: shape.y,
        width: shape.width, height: shape.height,
        scaleX: shape.scaleX, scaleY: shape.scaleY,
        rotation: shape.rotation, zIndex: shape.zIndex,
        opacity: shape.opacity ?? 1,
        blendMode: shape.blendMode,
        shapeType: shape.shapeType,
        fill: shape.fill,
        stroke: shape.stroke,
        strokeWidth: shape.strokeWidth,
        cornerRadius: shape.cornerRadius,
        points: shape.points,
        arrowHead: shape.arrowHead,
        svgPath: shape.svgPath,
      } satisfies SerializedShapeObject;
    }
  });
  return JSON.stringify({ objects: serialised });
}

/**
 * Deserialize objects from a JSON string.
 * Returns an object with the deserialized objects array and the nextZIndex.
 * Image objects are loaded in parallel for performance.
 *
 * @param json - The JSON string to parse.
 * @param measureTextFn - A callback to measure/update TextObject dimensions.
 */
export async function deserializeObjects(
  json: string,
  measureTextFn: (obj: TextObject) => void,
): Promise<{ objects: DesignObject[]; nextZIndex: number }> {
  const parsed = JSON.parse(json);
  if (!parsed.objects || !Array.isArray(parsed.objects)) {
    return { objects: [], nextZIndex: 1 };
  }

  let nextZIndex = 1;
  const serialized = parsed.objects as SerializedObject[];
  const textObjects: TextObject[] = [];
  const shapeObjects: ShapeObject[] = [];
  const imageEntries: { s: SerializedImageObject; idx: number }[] = [];

  // A2: Separate text/shape (sync) and image (async) objects
  for (let i = 0; i < serialized.length; i++) {
    const s = serialized[i];
    if (s.zIndex >= nextZIndex) nextZIndex = s.zIndex + 1;

    if (s.type === "text") {
      const t = s as SerializedTextObject;
      const obj: TextObject = {
        ...t,
        visible: true,
        locked: false,
        opacity: t.opacity ?? 1,
        arcRadius: t.arcRadius ?? 0,
        warpType: t.warpType,
        warpIntensity: t.warpIntensity,
        autoFit: t.autoFit,
      };
      measureTextFn(obj);
      textObjects.push(obj);
    } else if (s.type === "image") {
      imageEntries.push({ s: s as SerializedImageObject, idx: i });
    } else if (s.type === "shape") {
      const sh = s as SerializedShapeObject;
      shapeObjects.push({
        ...sh,
        visible: true,
        locked: false,
        opacity: sh.opacity ?? 1,
        blendMode: sh.blendMode,
      });
    }
  }

  // A2: Load all images in parallel
  const imageLoadResults = await Promise.allSettled(
    imageEntries.map(async ({ s }) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject();
        img.src = s.src;
      });
      let bitmap: ImageBitmap | null = null;
      try { bitmap = await createImageBitmap(img); } catch { /* ok */ }
      return { s, bitmap, imageElement: img } as const;
    }),
  );

  const imageObjects: ImageObject[] = [];
  for (const result of imageLoadResults) {
    if (result.status === "fulfilled") {
      const { s, bitmap, imageElement } = result.value;
      imageObjects.push({
        ...s,
        visible: true,
        locked: false,
        opacity: s.opacity ?? 1,
        bitmap,
        imageElement,
        filters: s.filters,
      });
    } else {
      console.warn("Failed to reload image during parallel load");
    }
  }

  // Merge text + shapes + images, sort by original zIndex
  const objects = [...textObjects, ...shapeObjects, ...imageObjects].sort(
    (a, b) => a.zIndex - b.zIndex,
  );

  return { objects, nextZIndex };
}

/* ================================================================ *
 *  RENDER HELPERS (shared by export functions)                      *
 * ================================================================ */

/**
 * Render all visible user objects onto a given context.
 * Used by both print-area and mockup export.
 */
function renderUserObjects(
  ctx: CanvasRenderingContext2D,
  objects: DesignObject[],
  renderImageFn: (ctx: CanvasRenderingContext2D, obj: ImageObject) => void,
): void {
  const sorted = [...objects]
    .filter((o) => o.visible)
    .sort((a, b) => a.zIndex - b.zIndex);

  for (const obj of sorted) {
    ctx.save();
    ctx.translate(obj.x, obj.y);
    ctx.rotate(obj.rotation);
    ctx.scale(obj.scaleX, obj.scaleY);

    if (obj.type === "text") {
      renderTextObject(ctx, obj as TextObject);
    } else if (obj.type === "image") {
      renderImageFn(ctx, obj as ImageObject);
    } else if (obj.type === "shape") {
      renderShape(ctx, obj as ShapeObject);
    }

    ctx.restore();
  }
}

/**
 * Draw the t-shirt body (background, shadow, fabric shading, collar, seam)
 * onto a context at canvas-coordinate scale.
 */
function drawMockupTshirt(
  ctx: CanvasRenderingContext2D,
  tshirtColor: string,
  sideView: "front" | "back",
): void {
  // Studio background gradient
  const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  grad.addColorStop(0, "#f8faff");
  grad.addColorStop(0.5, "#f1f5ff");
  grad.addColorStop(1, "#e8eeff");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Drop shadow
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.12)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 8;
  ctx.beginPath();
  const [first, ...rest] = TSHIRT_PATH;
  ctx.moveTo(first[0], first[1]);
  for (const [px, py] of rest) ctx.lineTo(px, py);
  ctx.closePath();
  ctx.fillStyle = tshirtColor;
  ctx.fill();
  ctx.restore();

  // T-shirt body (clean fill)
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  for (const [px, py] of rest) ctx.lineTo(px, py);
  ctx.closePath();
  ctx.fillStyle = tshirtColor;
  ctx.fill();

  // Subtle edge stroke
  ctx.strokeStyle = "rgba(0,0,0,0.10)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Fabric shading gradient overlay
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  for (const [px, py] of rest) ctx.lineTo(px, py);
  ctx.closePath();
  ctx.clip();
  const fabricGrad = ctx.createRadialGradient(
    CANVAS_W / 2, CANVAS_H * 0.38, 30,
    CANVAS_W / 2, CANVAS_H * 0.38, CANVAS_W * 0.5,
  );
  fabricGrad.addColorStop(0, "rgba(255,255,255,0.08)");
  fabricGrad.addColorStop(0.5, "rgba(0,0,0,0.0)");
  fabricGrad.addColorStop(1, "rgba(0,0,0,0.06)");
  ctx.fillStyle = fabricGrad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.restore();

  // Seam stitching — vertical centre line
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  for (const [px, py] of rest) ctx.lineTo(px, py);
  ctx.closePath();
  ctx.clip();
  ctx.setLineDash([3, 4]);
  ctx.strokeStyle = "rgba(0,0,0,0.05)";
  ctx.lineWidth = 0.8;
  const seamTop = COLLAR.cy + COLLAR.ry + 2;
  const seamBottom = CANVAS_H - 65;
  ctx.beginPath();
  ctx.moveTo(CANVAS_W / 2, seamTop);
  ctx.lineTo(CANVAS_W / 2, seamBottom);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Collar
  if (sideView === "front") {
    ctx.beginPath();
    ctx.ellipse(COLLAR.cx, COLLAR.cy, COLLAR.rx, COLLAR.ry, 0, 0, Math.PI * 2);
    ctx.closePath();
    const collarGrad = ctx.createRadialGradient(
      COLLAR.cx, COLLAR.cy - 4, 5,
      COLLAR.cx, COLLAR.cy, COLLAR.rx,
    );
    collarGrad.addColorStop(0, "#f0f4ff");
    collarGrad.addColorStop(1, "#e2e8f0");
    ctx.fillStyle = collarGrad;
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.15)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Inner collar shadow
    ctx.beginPath();
    ctx.ellipse(COLLAR.cx, COLLAR.cy + 3, COLLAR.rx - 4, COLLAR.ry - 4, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(0,0,0,0.06)";
    ctx.lineWidth = 1;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(COLLAR.cx - COLLAR.rx, COLLAR.cy);
    ctx.quadraticCurveTo(COLLAR.cx, COLLAR.cy - 10, COLLAR.cx + COLLAR.rx, COLLAR.cy);
    ctx.strokeStyle = "rgba(0,0,0,0.15)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
}

/* ================================================================ *
 *  EXPORT FUNCTIONS                                                 *
 * ================================================================ */

/**
 * Export just the safezone (print area) as a transparent PNG.
 * Main-thread implementation.
 *
 * @param objects - Array of design objects to render.
 * @param safezone - The safezone rect {x, y, width, height}.
 * @param renderImageFn - A callback for rendering image objects (handles caching/filters).
 * @param dpi - Target DPI (default 300).
 */
export async function exportPrintAreaMainThread(
  objects: DesignObject[],
  safezone: { x: number; y: number; width: number; height: number },
  renderImageFn: (ctx: CanvasRenderingContext2D, obj: ImageObject) => void,
  dpi = 300,
): Promise<Blob> {
  const sz = safezone;
  const multiplier = (dpi / 300) * 15.5;
  const exportW = Math.round(sz.width * multiplier);
  const exportH = Math.round(sz.height * multiplier);

  let canvas: HTMLCanvasElement | OffscreenCanvas;
  let ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

  if (typeof OffscreenCanvas !== "undefined") {
    canvas = new OffscreenCanvas(exportW, exportH);
    ctx = canvas.getContext("2d")!;
  } else {
    canvas = document.createElement("canvas");
    canvas.width = exportW;
    canvas.height = exportH;
    ctx = canvas.getContext("2d")!;
  }

  const scaleX = exportW / sz.width;
  const scaleY = exportH / sz.height;
  ctx.setTransform(scaleX, 0, 0, scaleY, -sz.x * scaleX, -sz.y * scaleY);

  renderUserObjects(ctx as CanvasRenderingContext2D, objects, renderImageFn);

  if (canvas instanceof OffscreenCanvas) {
    return canvas.convertToBlob({ type: "image/png" });
  }
  return new Promise<Blob>((resolve, reject) => {
    (canvas as HTMLCanvasElement).toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error("toBlob failed")),
      "image/png",
      1.0,
    );
  });
}

/**
 * Export the full mockup (tshirt + design) as a PNG.
 *
 * @param objects - Array of design objects to render.
 * @param tshirtColor - The t-shirt fill color.
 * @param sideView - "front" or "back".
 * @param renderImageFn - A callback for rendering image objects.
 * @param adminMockup - Optional admin-uploaded mockup image to use as background.
 */
export async function exportFullMockup(
  objects: DesignObject[],
  tshirtColor: string,
  sideView: "front" | "back",
  renderImageFn: (ctx: CanvasRenderingContext2D, obj: ImageObject) => void,
  adminMockup?: HTMLImageElement | ImageBitmap | null,
): Promise<Blob> {
  const scale = 4; // 4x for HD quality
  const exportW = CANVAS_W * scale;
  const exportH = CANVAS_H * scale;
  const canvas = document.createElement("canvas");
  canvas.width = exportW;
  canvas.height = exportH;
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  // Enable high-quality rendering
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (adminMockup) {
    ctx.drawImage(adminMockup as CanvasImageSource, 0, 0, CANVAS_W, CANVAS_H);
  } else {
    drawMockupTshirt(ctx, tshirtColor, sideView);
  }
  renderUserObjects(ctx, objects, renderImageFn);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error("toBlob failed")),
      "image/png",
      1.0,
    );
  });
}

/**
 * Export a realistic mockup with fabric texture displacement applied.
 *
 * @param objects - Array of design objects to render.
 * @param tshirtColor - The t-shirt fill color.
 * @param sideView - "front" or "back".
 * @param renderImageFn - A callback for rendering image objects.
 * @param displacementUrl - Optional URL to a custom displacement map.
 */
export async function exportRealisticMockup(
  objects: DesignObject[],
  tshirtColor: string,
  sideView: "front" | "back",
  renderImageFn: (ctx: CanvasRenderingContext2D, obj: ImageObject) => void,
  displacementUrl?: string,
): Promise<Blob> {
  const scale = 4; // 4x for HD
  const exportW = CANVAS_W * scale;
  const exportH = CANVAS_H * scale;
  const baseCanvas = document.createElement("canvas");
  baseCanvas.width = exportW;
  baseCanvas.height = exportH;
  const ctx = baseCanvas.getContext("2d")!;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  // Enable high-quality rendering
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  drawMockupTshirt(ctx, tshirtColor, sideView);
  renderUserObjects(ctx, objects, renderImageFn);

  // Apply displacement overlay with HD wrinkle map
  let resultCanvas: HTMLCanvasElement;
  if (displacementUrl) {
    resultCanvas = await applyDisplacementOverlay(baseCanvas, displacementUrl, 0.35);
  } else {
    // Use HD wrinkle map for better quality
    const wrinkleMap = generateHDWrinkleMap(exportW, exportH);
    const wrinkleUrl = wrinkleMap.toDataURL("image/png");
    resultCanvas = await applyDisplacementOverlay(baseCanvas, wrinkleUrl, 0.28);
  }

  return new Promise<Blob>((resolve, reject) => {
    resultCanvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error("toBlob failed")),
      "image/png",
      1.0,
    );
  });
}
