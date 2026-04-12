/* ------------------------------------------------------------------ *
 *  ExportManager — extracted export/serialization logic from          *
 *  CanvasEngine                                                       *
 * ------------------------------------------------------------------ */

import {
  CANVAS_W,
  CANVAS_H,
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
import { getSrgbProfile, imageDataToCmyk } from "./colorProfile";

/* ================================================================ *
 *  ITEM 27: RESOLUTION VERIFICATION                                  *
 * ================================================================ */

/**
 * Verify an export blob meets minimum quality standards before upload.
 * Returns validation result with dimensions and estimated DPI.
 */
export async function verifyExportResolution(
  blob: Blob,
  minWidth = 2000,
  minHeight = 2000,
): Promise<{ valid: boolean; width: number; height: number; reason?: string }> {
  try {
    const bmp = await createImageBitmap(blob);
    const w = bmp.width;
    const h = bmp.height;
    bmp.close();

    if (w < minWidth || h < minHeight) {
      return {
        valid: false, width: w, height: h,
        reason: `Image resolution ${w}x${h} is below minimum ${minWidth}x${minHeight}`,
      };
    }
    if (blob.size < 1000) {
      return { valid: false, width: w, height: h, reason: "Export appears corrupt (< 1KB)" };
    }
    return { valid: true, width: w, height: h };
  } catch {
    return { valid: false, width: 0, height: 0, reason: "Failed to decode exported image" };
  }
}

/* ================================================================ *
 *  ITEM 29: PRINT FORMAT SELECTOR TYPES                              *
 * ================================================================ */

export type PrintFormat = "png" | "pdf" | "tiff" | "cmyk-tiff";

/**
 * Get human-readable description and recommended use case for each format.
 */
export function getPrintFormatInfo(format: PrintFormat): { label: string; description: string; extension: string } {
  switch (format) {
    case "png": return { label: "PNG (RGB)", description: "Lossless RGB — universal compatibility", extension: ".png" };
    case "pdf": return { label: "PDF/X-4", description: "Print-ready with ICC profile and crop marks", extension: ".pdf" };
    case "tiff": return { label: "TIFF (RGB)", description: "Professional print format with PackBits compression", extension: ".tiff" };
    case "cmyk-tiff": return { label: "TIFF (CMYK)", description: "CMYK color separation for offset/DTG printing", extension: ".tiff" };
  }
}

/* ================================================================ *
 *  ITEM 30: PRINT DELIVERY METADATA                                   *
 * ================================================================ */

export interface PrintDeliveryMetadata {
  /** Product ID this print file belongs to */
  productId: string;
  /** Design side: front or back */
  side: "front" | "back";
  /** Export format */
  format: PrintFormat;
  /** DPI of the exported file */
  dpi: number;
  /** Pixel dimensions */
  width: number;
  height: number;
  /** File size in bytes */
  fileSize: number;
  /** Color space */
  colorSpace: "sRGB" | "CMYK";
  /** Whether ICC profile is embedded */
  iccProfileEmbedded: boolean;
  /** Whether crop marks are included (PDF only) */
  cropMarks: boolean;
  /** Timestamp of generation */
  generatedAt: string;
  /** Checksum for integrity verification */
  checksum?: string;
}

/**
 * Build delivery metadata for a print file export.
 */
export function buildPrintDeliveryMetadata(
  productId: string,
  side: "front" | "back",
  format: PrintFormat,
  dpi: number,
  blob: Blob,
  width: number,
  height: number,
): PrintDeliveryMetadata {
  return {
    productId,
    side,
    format,
    dpi,
    width,
    height,
    fileSize: blob.size,
    colorSpace: format === "cmyk-tiff" ? "CMYK" : "sRGB",
    iccProfileEmbedded: format === "pdf",
    cropMarks: format === "pdf",
    generatedAt: new Date().toISOString(),
  };
}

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
        textDecoration: t.textDecoration,
        groupId: t.groupId,
        visible: t.visible,
        locked: t.locked,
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
        groupId: img.groupId,
        visible: img.visible,
        locked: img.locked,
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
        groupId: shape.groupId,
        visible: shape.visible,
        locked: shape.locked,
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
        visible: t.visible ?? true,
        locked: t.locked ?? false,
        opacity: t.opacity ?? 1,
        arcRadius: t.arcRadius ?? 0,
        warpType: t.warpType,
        warpIntensity: t.warpIntensity,
        autoFit: t.autoFit,
        textDecoration: t.textDecoration,
        groupId: t.groupId,
      };
      measureTextFn(obj);
      textObjects.push(obj);
    } else if (s.type === "image") {
      imageEntries.push({ s: s as SerializedImageObject, idx: i });
    } else if (s.type === "shape") {
      const sh = s as SerializedShapeObject;
      shapeObjects.push({
        ...sh,
        visible: sh.visible ?? true,
        locked: sh.locked ?? false,
        opacity: sh.opacity ?? 1,
        blendMode: sh.blendMode,
        groupId: sh.groupId,
      });
    }
  }

  // A2: Load all images in parallel — resolve relative /assets/ URLs through API
  const resolveUrl = (url: string): string => {
    if (!url || url.startsWith("http") || url.startsWith("data:") || url.startsWith("blob:")) return url;
    // In production, relative /assets/ paths need the API origin
    const apiBase = typeof window !== "undefined" && window.location.hostname !== "localhost"
      ? "https://api.zomieks.com" : "/api";
    return `${apiBase}${url.startsWith("/") ? "" : "/"}${url}`;
  };
  const imageLoadResults = await Promise.allSettled(
    imageEntries.map(async ({ s }) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject();
        img.src = resolveUrl(s.src);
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
        visible: s.visible ?? true,
        locked: s.locked ?? false,
        opacity: s.opacity ?? 1,
        bitmap,
        imageElement,
        filters: s.filters,
        groupId: s.groupId,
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
 * Draw a neutral studio background when no admin mockup is available.
 */
function drawNeutralBackground(
  ctx: CanvasRenderingContext2D,
): void {
  const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  grad.addColorStop(0, "#edeff1");
  grad.addColorStop(0.5, "#edeff1");
  grad.addColorStop(1, "#edeff1");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

/* ================================================================ *
 *  PRINT TRIM MARKS (#10)                                           *
 * ================================================================ */

/**
 * Draw L-shaped trim marks at each corner of the print area.
 * Marks extend 10px outward from the corner with 0.5px black lines.
 * The scaleX parameter compensates for the export transform.
 */
/**
 * Item 29: Inject pHYs chunk into PNG binary to set physical DPI metadata.
 * Print software (Photoshop, CorelDRAW, Illustrator) reads this to size the image correctly.
 * Without it, print software defaults to 72 DPI making the print sizing wrong.
 */
async function injectPngDpi(blob: Blob, dpi: number): Promise<Blob> {
  try {
    const buf = await blob.arrayBuffer();
    const src = new Uint8Array(buf);

    // PNG signature = 8 bytes, then chunks start
    // Each chunk: 4 bytes length + 4 bytes type + data + 4 bytes CRC
    // We need to insert pHYs before the first IDAT chunk

    // Build pHYs chunk: 9 bytes data (4+4+1)
    const ppm = Math.round(dpi / 0.0254); // pixels per meter
    const phys = new Uint8Array(21); // 4 len + 4 type + 9 data + 4 crc
    const pv = new DataView(phys.buffer);
    pv.setUint32(0, 9); // data length
    phys[4] = 0x70; phys[5] = 0x48; phys[6] = 0x59; phys[7] = 0x73; // "pHYs"
    pv.setUint32(8, ppm);  // X pixels per unit
    pv.setUint32(12, ppm); // Y pixels per unit
    phys[16] = 1; // unit = meter
    // CRC over type + data (bytes 4-16)
    const crc = crc32Png(phys.subarray(4, 17));
    pv.setUint32(17, crc);

    // Find first IDAT chunk to insert before it
    let offset = 8; // skip PNG signature
    while (offset < src.length - 8) {
      const chunkLen = (src[offset] << 24) | (src[offset + 1] << 16) | (src[offset + 2] << 8) | src[offset + 3];
      const chunkType = String.fromCharCode(src[offset + 4], src[offset + 5], src[offset + 6], src[offset + 7]);
      if (chunkType === "IDAT") {
        // Insert pHYs here
        const result = new Uint8Array(src.length + 21);
        result.set(src.subarray(0, offset), 0);
        result.set(phys, offset);
        result.set(src.subarray(offset), offset + 21);
        return new Blob([result], { type: "image/png" });
      }
      offset += 12 + chunkLen; // 4 len + 4 type + data + 4 crc
    }
  } catch { /* fallback: return original blob without DPI */ }
  return blob;
}

/** CRC-32 for PNG chunks (same polynomial as ZIP). */
function crc32Png(data: Uint8Array): number {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0);
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function drawTrimMarks(
  ctx: CanvasRenderingContext2D,
  exportW: number,
  exportH: number,
  exportScale: number,
): void {
  ctx.save();
  // Reset transform to work in pixel coordinates
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  const markLen = 10 * exportScale; // 10px in output space, scaled
  const offset = 2 * exportScale;  // small gap between mark and edge
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 0.5 * exportScale;
  ctx.lineCap = "butt";

  // Top-left corner
  ctx.beginPath();
  ctx.moveTo(0, offset + markLen);
  ctx.lineTo(0, offset);
  ctx.lineTo(offset + markLen, offset);
  ctx.stroke();

  // Top-right corner
  ctx.beginPath();
  ctx.moveTo(exportW, offset + markLen);
  ctx.lineTo(exportW, offset);
  ctx.lineTo(exportW - offset - markLen, offset);
  ctx.stroke();

  // Bottom-left corner
  ctx.beginPath();
  ctx.moveTo(0, exportH - offset - markLen);
  ctx.lineTo(0, exportH - offset);
  ctx.lineTo(offset + markLen, exportH - offset);
  ctx.stroke();

  // Bottom-right corner
  ctx.beginPath();
  ctx.moveTo(exportW, exportH - offset - markLen);
  ctx.lineTo(exportW, exportH - offset);
  ctx.lineTo(exportW - offset - markLen, exportH - offset);
  ctx.stroke();

  ctx.restore();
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
  // Print area maps to A4 (210×297mm = 8.27×11.69in).
  // At 300 DPI the target is 2480×3508 px. The canvas safezone is ~160×226 px.
  const PRINT_WIDTH_INCHES = 8.27; // A4 width
  const baseScale = (PRINT_WIDTH_INCHES * 300) / sz.width;
  const multiplier = (dpi / 300) * baseScale;
  const exportW = Math.ceil(sz.width * multiplier);
  const exportH = Math.ceil(sz.height * multiplier);

  // Add bleed margin so objects touching the safezone edges are fully captured.
  // Objects centered AT the boundary extend half their size outside — the bleed
  // ensures they render, then we clip to the exact safezone at the end.
  const BLEED_PX = 40; // canvas pixels of bleed on each side
  const bleedW = Math.ceil((sz.width + BLEED_PX * 2) * multiplier);
  const bleedH = Math.ceil((sz.height + BLEED_PX * 2) * multiplier);

  let bleedCanvas: HTMLCanvasElement | OffscreenCanvas;
  let bleedCtx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

  if (typeof OffscreenCanvas !== "undefined") {
    bleedCanvas = new OffscreenCanvas(bleedW, bleedH);
    bleedCtx = bleedCanvas.getContext("2d")!;
  } else {
    bleedCanvas = document.createElement("canvas");
    bleedCanvas.width = bleedW;
    bleedCanvas.height = bleedH;
    bleedCtx = bleedCanvas.getContext("2d")!;
  }

  bleedCtx.imageSmoothingEnabled = true;
  bleedCtx.imageSmoothingQuality = "high";

  // Transform: map (safezone - bleed) to export canvas origin
  const scaleX = exportW / sz.width;
  const scaleY = exportH / sz.height;
  const translateX = Math.round(-(sz.x - BLEED_PX) * scaleX);
  const translateY = Math.round(-(sz.y - BLEED_PX) * scaleY);
  bleedCtx.setTransform(scaleX, 0, 0, scaleY, translateX, translateY);

  renderUserObjects(bleedCtx as CanvasRenderingContext2D, objects, renderImageFn);

  // Clip to exact safezone (remove bleed margin)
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
  const bleedOffset = Math.round(BLEED_PX * scaleX);
  ctx.drawImage(bleedCanvas as HTMLCanvasElement, bleedOffset, bleedOffset, exportW, exportH, 0, 0, exportW, exportH);

  // #10: Print trim marks — L-shaped corner marks at each corner of the print area
  drawTrimMarks(ctx as CanvasRenderingContext2D, exportW, exportH, scaleX);

  // Item 29: Convert to PNG and inject pHYs DPI metadata for print software
  let rawBlob: Blob;
  if (canvas instanceof OffscreenCanvas) {
    rawBlob = await canvas.convertToBlob({ type: "image/png" });
  } else {
    rawBlob = await new Promise<Blob>((resolve, reject) => {
      (canvas as HTMLCanvasElement).toBlob(
        (blob) => blob ? resolve(blob) : reject(new Error("toBlob failed")),
        "image/png",
        1.0,
      );
    });
  }
  return injectPngDpi(rawBlob, dpi);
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
  const scale = 6; // 6x for ultra-HD PDP quality (3000×3600 px)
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
    drawNeutralBackground(ctx);
  }
  renderUserObjects(ctx, objects, renderImageFn);

  return canvasToOptimalBlob(canvas);
}

/**
 * E9: Export design objects on a transparent background (no garment/mockup).
 * Perfect for marketplace listings, social media, or layered compositions.
 * Returns PNG (not WebP) to preserve alpha channel.
 */
export async function exportTransparentMockup(
  objects: DesignObject[],
  safezone: { x: number; y: number; width: number; height: number },
  renderImageFn: (ctx: CanvasRenderingContext2D, obj: ImageObject) => void,
  scale = 4,
): Promise<Blob> {
  const exportW = Math.round(safezone.width * scale);
  const exportH = Math.round(safezone.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = exportW;
  canvas.height = exportH;
  const ctx = canvas.getContext("2d")!;

  // Scale and offset so objects render relative to safezone origin
  ctx.setTransform(scale, 0, 0, scale, -safezone.x * scale, -safezone.y * scale);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  // Render only user objects — no background, no mockup garment
  renderUserObjects(ctx, objects, renderImageFn);

  // Use PNG to preserve transparency
  return new Promise<Blob>((resolve) => {
    canvas.toBlob((blob) => resolve(blob!), "image/png");
  });
}

/**
 * Convert canvas to the smallest high-quality format available.
 * Priority: WebP (0.95) → JPEG (0.92) → PNG (lossless).
 * WebP is 30-50% smaller than PNG; JPEG is universal fallback for older clients.
 */
async function canvasToOptimalBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const toBlobTimeout = 10_000;

  const tryFormat = (type: string, quality: number): Promise<Blob | null> => {
    return new Promise<Blob | null>((resolve) => {
      const timer = setTimeout(() => resolve(null), toBlobTimeout);
      canvas.toBlob(
        (blob) => {
          clearTimeout(timer);
          resolve(blob && blob.size > 0 ? blob : null);
        },
        type,
        quality,
      );
    });
  };

  // Try WebP first (best compression)
  const webpBlob = await tryFormat("image/webp", 0.95);
  if (webpBlob) return webpBlob;

  // JPEG fallback (universal browser support, good quality at 0.92)
  const jpegBlob = await tryFormat("image/jpeg", 0.92);
  if (jpegBlob) return jpegBlob;

  // PNG fallback (guaranteed support, lossless)
  const pngBlob = await tryFormat("image/png", 1.0);
  if (pngBlob) return pngBlob;

  throw new Error("All image export formats failed");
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
  const scale = 6; // 6x for ultra-HD PDP quality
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

  drawNeutralBackground(ctx);
  renderUserObjects(ctx, objects, renderImageFn);

  // Apply displacement overlay with HD wrinkle map
  // Increased intensity for more realistic fabric texture on PDP images
  let resultCanvas: HTMLCanvasElement;
  if (displacementUrl) {
    resultCanvas = await applyDisplacementOverlay(baseCanvas, displacementUrl, 0.45);
  } else {
    const wrinkleMap = generateHDWrinkleMap(exportW, exportH);
    const wrinkleUrl = wrinkleMap.toDataURL("image/png");
    resultCanvas = await applyDisplacementOverlay(baseCanvas, wrinkleUrl, 0.38);
  }

  return canvasToOptimalBlob(resultCanvas);
}

/**
 * Export the print area as an uncompressed TIFF at 300 DPI.
 * TIFF format preserves color accuracy and is preferred by some professional print partners.
 * Uses minimal TIFF header + raw RGB pixel data (no LZW/deflate for maximum compatibility).
 */
export async function exportPrintAreaTIFF(
  objects: DesignObject[],
  safezone: { x: number; y: number; width: number; height: number },
  renderImageFn: (ctx: CanvasRenderingContext2D, obj: ImageObject) => void,
  dpi = 300,
): Promise<Blob> {
  const sz = safezone;
  const PRINT_WIDTH_INCHES = 8.27;
  const baseScale = (PRINT_WIDTH_INCHES * 300) / sz.width;
  const multiplier = (dpi / 300) * baseScale;
  const exportW = Math.ceil(sz.width * multiplier);
  const exportH = Math.ceil(sz.height * multiplier);

  const canvas = document.createElement("canvas");
  canvas.width = exportW;
  canvas.height = exportH;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const scaleX = exportW / sz.width;
  const scaleY = exportH / sz.height;
  ctx.setTransform(scaleX, 0, 0, scaleY, Math.round(-sz.x * scaleX), Math.round(-sz.y * scaleY));
  renderUserObjects(ctx, objects, renderImageFn);

  const imageData = ctx.getImageData(0, 0, exportW, exportH);
  return buildTiffBlob(imageData.data, exportW, exportH, dpi);
}

/**
 * Export the print area as a CMYK TIFF at specified DPI.
 * Converts RGB to CMYK using simple UCR/GCR algorithm.
 * CMYK TIFF is preferred by professional offset and DTG print houses.
 */
export async function exportPrintAreaCMYK(
  objects: DesignObject[],
  safezone: { x: number; y: number; width: number; height: number },
  renderImageFn: (ctx: CanvasRenderingContext2D, obj: ImageObject) => void,
  dpi = 300,
): Promise<Blob> {
  const sz = safezone;
  const PRINT_WIDTH_INCHES = 8.27;
  const baseScale = (PRINT_WIDTH_INCHES * 300) / sz.width;
  const multiplier = (dpi / 300) * baseScale;
  const exportW = Math.ceil(sz.width * multiplier);
  const exportH = Math.ceil(sz.height * multiplier);

  const canvas = document.createElement("canvas");
  canvas.width = exportW;
  canvas.height = exportH;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const scaleX = exportW / sz.width;
  const scaleY = exportH / sz.height;
  ctx.setTransform(scaleX, 0, 0, scaleY, Math.round(-sz.x * scaleX), Math.round(-sz.y * scaleY));
  renderUserObjects(ctx, objects, renderImageFn);

  const imageData = ctx.getImageData(0, 0, exportW, exportH);
  const pixelCount = exportW * exportH;
  const cmykData = imageDataToCmyk(imageData.data, pixelCount);
  return buildCmykTiffBlob(cmykData, exportW, exportH, dpi);
}

/** Build a CMYK TIFF (4 channels, PhotometricInterpretation=5). */
function buildCmykTiffBlob(cmyk: Uint8Array, w: number, h: number, dpi: number): Blob {
  const pixelCount = w * h;
  const rowSize = w * 4; // 4 channels: C, M, Y, K

  // PackBits compress row by row
  const compressedRows: Uint8Array[] = [];
  let totalCompressedSize = 0;
  for (let y = 0; y < h; y++) {
    const row = cmyk.subarray(y * rowSize, (y + 1) * rowSize);
    const packed = packBitsEncode(row);
    compressedRows.push(packed);
    totalCompressedSize += packed.length;
  }

  // TIFF structure with CMYK tags
  const headerSize = 8;
  const numTags = 13; // 12 standard + InkSet
  const ifdSize = 2 + numTags * 12 + 4;
  const dpiOffset = headerSize + ifdSize;
  const bpsOffset = dpiOffset + 16;
  const stripOffsetsStart = bpsOffset + 8; // 4 SHORT values (8,8,8,8)
  const stripCountsStart = stripOffsetsStart + h * 4;
  const stripDataStart = stripCountsStart + h * 4;
  const totalSize = stripDataStart + totalCompressedSize;

  const buf = new ArrayBuffer(totalSize);
  const view = new DataView(buf);
  const u8 = new Uint8Array(buf);

  u8[0] = 0x49; u8[1] = 0x49;
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);

  let offset = 8;
  view.setUint16(offset, numTags, true); offset += 2;

  const writeTag = (tag: number, type: number, count: number, value: number) => {
    view.setUint16(offset, tag, true); offset += 2;
    view.setUint16(offset, type, true); offset += 2;
    view.setUint32(offset, count, true); offset += 4;
    view.setUint32(offset, value, true); offset += 4;
  };

  writeTag(256, 3, 1, w);                    // ImageWidth
  writeTag(257, 3, 1, h);                    // ImageLength
  writeTag(258, 3, 4, bpsOffset);             // BitsPerSample → offset to (8,8,8,8)
  writeTag(259, 3, 1, 32773);                // Compression: PackBits
  writeTag(262, 3, 1, 5);                    // PhotometricInterpretation: CMYK (5)
  writeTag(273, 4, h, stripOffsetsStart);    // StripOffsets
  writeTag(277, 3, 1, 4);                    // SamplesPerPixel: 4 (CMYK)
  writeTag(278, 4, 1, 1);                    // RowsPerStrip: 1
  writeTag(279, 4, h, stripCountsStart);     // StripByteCounts
  writeTag(282, 5, 1, dpiOffset);            // XResolution
  writeTag(283, 5, 1, dpiOffset + 8);        // YResolution
  writeTag(296, 3, 1, 2);                    // ResolutionUnit: inch
  writeTag(332, 3, 1, 1);                    // InkSet: CMYK (1)

  view.setUint32(offset, 0, true); // next IFD

  // DPI rationals
  view.setUint32(dpiOffset, dpi, true);
  view.setUint32(dpiOffset + 4, 1, true);
  view.setUint32(dpiOffset + 8, dpi, true);
  view.setUint32(dpiOffset + 12, 1, true);

  // BitsPerSample: 4 SHORT values (8, 8, 8, 8)
  view.setUint16(bpsOffset, 8, true);
  view.setUint16(bpsOffset + 2, 8, true);
  view.setUint16(bpsOffset + 4, 8, true);
  view.setUint16(bpsOffset + 6, 8, true);

  // Write strip offsets, byte counts, and compressed data
  let dataOffset = stripDataStart;
  for (let y = 0; y < h; y++) {
    view.setUint32(stripOffsetsStart + y * 4, dataOffset, true);
    view.setUint32(stripCountsStart + y * 4, compressedRows[y].length, true);
    u8.set(compressedRows[y], dataOffset);
    dataOffset += compressedRows[y].length;
  }

  return new Blob([buf], { type: "image/tiff" });
}

/**
 * Build a TIFF file from RGBA pixel data.
 * Uses PackBits compression (RLE) for 2-3x file size reduction vs uncompressed.
 * PackBits is universally supported and fast to encode.
 */
function buildTiffBlob(rgba: Uint8ClampedArray, w: number, h: number, dpi: number): Blob {
  const pixelCount = w * h;

  // Convert RGBA → RGB first
  const rgb = new Uint8Array(pixelCount * 3);
  let si = 0;
  let di = 0;
  for (let i = 0; i < pixelCount; i++) {
    rgb[di++] = rgba[si++]; // R
    rgb[di++] = rgba[si++]; // G
    rgb[di++] = rgba[si++]; // B
    si++; // skip A
  }

  // PackBits compress row by row
  const rowSize = w * 3;
  const compressedRows: Uint8Array[] = [];
  let totalCompressedSize = 0;

  for (let y = 0; y < h; y++) {
    const row = rgb.subarray(y * rowSize, (y + 1) * rowSize);
    const packed = packBitsEncode(row);
    compressedRows.push(packed);
    totalCompressedSize += packed.length;
  }

  // Build TIFF structure
  const headerSize = 8;
  const numTags = 12;
  const ifdSize = 2 + numTags * 12 + 4;
  const dpiOffset = headerSize + ifdSize;
  const bpsOffset = dpiOffset + 16;

  // Strip offsets and byte counts (one strip per row)
  const stripOffsetsStart = bpsOffset + 6;
  const stripCountsStart = stripOffsetsStart + h * 4;
  const stripDataStart = stripCountsStart + h * 4;
  const totalSize = stripDataStart + totalCompressedSize;

  const buf = new ArrayBuffer(totalSize);
  const view = new DataView(buf);
  const u8 = new Uint8Array(buf);

  // TIFF header (little-endian)
  u8[0] = 0x49; u8[1] = 0x49; // "II" little-endian
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);

  let offset = 8;
  view.setUint16(offset, numTags, true); offset += 2;

  const writeTag = (tag: number, type: number, count: number, value: number) => {
    view.setUint16(offset, tag, true); offset += 2;
    view.setUint16(offset, type, true); offset += 2;
    view.setUint32(offset, count, true); offset += 4;
    view.setUint32(offset, value, true); offset += 4;
  };

  writeTag(256, 3, 1, w);                    // ImageWidth
  writeTag(257, 3, 1, h);                    // ImageLength
  writeTag(258, 3, 3, bpsOffset);             // BitsPerSample → offset to (8,8,8)
  writeTag(259, 3, 1, 32773);                // Compression: PackBits
  writeTag(262, 3, 1, 2);                    // PhotometricInterpretation: RGB
  writeTag(273, 4, h, stripOffsetsStart);    // StripOffsets → offset array
  writeTag(277, 3, 1, 3);                    // SamplesPerPixel
  writeTag(278, 4, 1, 1);                    // RowsPerStrip: 1 row
  writeTag(279, 4, h, stripCountsStart);     // StripByteCounts → offset array
  writeTag(282, 5, 1, dpiOffset);            // XResolution
  writeTag(283, 5, 1, dpiOffset + 8);        // YResolution
  writeTag(296, 3, 1, 2);                    // ResolutionUnit: inch

  view.setUint32(offset, 0, true); // next IFD (none)

  // DPI rationals
  view.setUint32(dpiOffset, dpi, true);
  view.setUint32(dpiOffset + 4, 1, true);
  view.setUint32(dpiOffset + 8, dpi, true);
  view.setUint32(dpiOffset + 12, 1, true);

  // BitsPerSample values
  view.setUint16(bpsOffset, 8, true);
  view.setUint16(bpsOffset + 2, 8, true);
  view.setUint16(bpsOffset + 4, 8, true);

  // Write strip offsets and byte counts, then compressed data
  let dataOffset = stripDataStart;
  for (let y = 0; y < h; y++) {
    view.setUint32(stripOffsetsStart + y * 4, dataOffset, true);
    view.setUint32(stripCountsStart + y * 4, compressedRows[y].length, true);
    u8.set(compressedRows[y], dataOffset);
    dataOffset += compressedRows[y].length;
  }

  return new Blob([buf], { type: "image/tiff" });
}

/**
 * PackBits (RLE) encoder — TIFF compression type 32773.
 * Simple run-length encoding: 2-3x compression on typical t-shirt designs
 * (large areas of solid color compress very well).
 */
function packBitsEncode(input: Uint8Array): Uint8Array {
  const output: number[] = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    // Look for a run of identical bytes
    let runLen = 1;
    while (i + runLen < len && runLen < 128 && input[i + runLen] === input[i]) {
      runLen++;
    }

    if (runLen >= 3) {
      // Encode as a run: header byte = -(runLen - 1), then the repeated byte
      output.push(256 - (runLen - 1));
      output.push(input[i]);
      i += runLen;
    } else {
      // Encode as literals: collect non-repeating bytes
      const litStart = i;
      let litLen = 0;
      while (i + litLen < len && litLen < 128) {
        // Check if next 3 bytes are identical (start a run instead)
        if (i + litLen + 2 < len &&
            input[i + litLen] === input[i + litLen + 1] &&
            input[i + litLen] === input[i + litLen + 2]) {
          break;
        }
        litLen++;
      }
      if (litLen === 0) litLen = 1; // Safety: always advance

      // Header byte = litLen - 1, followed by the literal bytes
      output.push(litLen - 1);
      for (let j = 0; j < litLen; j++) {
        output.push(input[litStart + j]);
      }
      i += litLen;
    }
  }

  return new Uint8Array(output);
}
