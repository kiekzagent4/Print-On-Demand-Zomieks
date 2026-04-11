/* ------------------------------------------------------------------ *
 *  Export Worker — offloads high-DPI print-area rendering off the     *
 *  main thread.  Receives serialised design objects + DPI, renders    *
 *  to OffscreenCanvas, returns a PNG Blob.                            *
 * ------------------------------------------------------------------ */

import type { SerializedObject, SerializedTextObject, SerializedImageObject } from "./types";
import { CHEST_SAFEZONE } from "../templates/tshirt";

/* ---- Message types ---------------------------------------------- */

export interface ExportRequest {
  kind: "export-print-area";
  objects: SerializedObject[];
  dpi: number;
}

export interface ExportResponse {
  kind: "export-done";
  blob: Blob;
}

export interface ExportError {
  kind: "export-error";
  message: string;
}

/* ---- Render helpers (duplicated from engine — no DOM dependency) -- */

function applyTextTransform(text: string, transform?: SerializedTextObject["textTransform"]): string {
  if (!transform || transform === "none") return text;
  switch (transform) {
    case "uppercase": return text.toUpperCase();
    case "lowercase": return text.toLowerCase();
    case "capitalize": return text.replace(/\b\w/g, (c) => c.toUpperCase());
    default: return text;
  }
}

function renderTextOnCtx(
  ctx: OffscreenCanvasRenderingContext2D,
  obj: SerializedTextObject,
): void {
  /* Apply text transform before any measuring/rendering */
  const displayText = applyTextTransform(obj.text, obj.textTransform);

  const style = `${obj.fontStyle} ${obj.fontWeight} ${obj.fontSize}px ${obj.fontFamily}`;
  ctx.font = style;
  ctx.textAlign = obj.textAlign;
  ctx.textBaseline = "middle";

  if (obj.letterSpacing && obj.letterSpacing !== 0) {
    (ctx as any).letterSpacing = `${obj.letterSpacing}px`;
  }

  const lines = displayText.split("\n");
  const lineHeight = obj.fontSize * (obj.lineHeight ?? 1.25);
  const totalHeight = lines.length * lineHeight;
  let startY = -totalHeight / 2 + lineHeight / 2;

  let alignX = 0;
  if (obj.textAlign === "left") alignX = -obj.width / 2;
  else if (obj.textAlign === "right") alignX = obj.width / 2;

  /* Text background box */
  if (obj.textBackground) {
    const bgPad = obj.textBackground.padding ?? 8;
    const bgRadius = obj.textBackground.borderRadius ?? 4;
    let maxLineWidth = 0;
    for (const line of lines) {
      const m = ctx.measureText(line);
      if (m.width > maxLineWidth) maxLineWidth = m.width;
    }
    const bgW = maxLineWidth + bgPad * 2;
    const bgH = totalHeight + bgPad * 2;
    const bgX = -bgW / 2;
    const bgY = -totalHeight / 2 - bgPad;
    ctx.save();
    ctx.fillStyle = obj.textBackground.color;
    ctx.beginPath();
    if (bgRadius > 0 && typeof (ctx as any).roundRect === "function") {
      (ctx as any).roundRect(bgX, bgY, bgW, bgH, bgRadius);
    } else {
      ctx.rect(bgX, bgY, bgW, bgH);
    }
    ctx.fill();
    ctx.restore();
  }

  for (const line of lines) {
    if (obj.shadow) {
      ctx.save();
      ctx.shadowOffsetX = obj.shadow.offsetX;
      ctx.shadowOffsetY = obj.shadow.offsetY;
      ctx.shadowBlur = obj.shadow.blur;
      ctx.shadowColor = obj.shadow.color;
      ctx.fillStyle = obj.fill;
      ctx.fillText(line, alignX, startY);
      ctx.restore();
    }

    if (obj.outline) {
      ctx.strokeStyle = obj.outline.color;
      ctx.lineWidth = obj.outline.width;
      ctx.lineJoin = "round";
      ctx.strokeText(line, alignX, startY);
    }

    ctx.fillStyle = obj.fill;
    ctx.fillText(line, alignX, startY);
    startY += lineHeight;
  }

  if (obj.letterSpacing && obj.letterSpacing !== 0) {
    (ctx as any).letterSpacing = "0px";
  }
}

async function renderImageOnCtx(
  ctx: OffscreenCanvasRenderingContext2D,
  obj: SerializedImageObject,
): Promise<void> {
  try {
    const resp = await fetch(obj.src);
    const imgBlob = await resp.blob();
    const bmp = await createImageBitmap(imgBlob);
    // Apply image filters if present
    if (obj.filters) {
      const f = obj.filters;
      const parts: string[] = [];
      if (f.brightness !== 100) parts.push(`brightness(${f.brightness}%)`);
      if (f.contrast !== 100) parts.push(`contrast(${f.contrast}%)`);
      if (f.saturation !== 100) parts.push(`saturate(${f.saturation}%)`);
      if (f.hueRotate !== 0) parts.push(`hue-rotate(${f.hueRotate}deg)`);
      if (f.blur > 0) parts.push(`blur(${f.blur}px)`);
      if (parts.length > 0) ctx.filter = parts.join(" ");
    }
    ctx.drawImage(bmp, -obj.width / 2, -obj.height / 2, obj.width, obj.height);
    ctx.filter = "none";
    bmp.close();
  } catch {
    // Silently skip images that fail to load in worker
  }
}

/* ---- Worker entry point ----------------------------------------- */

self.onmessage = async (e: MessageEvent<ExportRequest>) => {
  const { objects, dpi } = e.data;

  try {
    const sz = CHEST_SAFEZONE;
    // A4 print area: 8.27in wide. Scale = (8.27 * 300) / safezoneWidth at 300 DPI.
    const PRINT_WIDTH_INCHES = 8.27;
    const baseScale = (PRINT_WIDTH_INCHES * 300) / sz.width;
    const multiplier = (dpi / 300) * baseScale;
    const exportW = Math.round(sz.width * multiplier);
    const exportH = Math.round(sz.height * multiplier);

    const canvas = new OffscreenCanvas(exportW, exportH);
    const ctx = canvas.getContext("2d")!;

    const scaleX = exportW / sz.width;
    const scaleY = exportH / sz.height;
    ctx.setTransform(scaleX, 0, 0, scaleY, -sz.x * scaleX, -sz.y * scaleY);

    const sorted = [...objects].sort((a, b) => a.zIndex - b.zIndex);

    for (const obj of sorted) {
      ctx.save();
      ctx.translate(obj.x, obj.y);
      ctx.rotate(obj.rotation);
      ctx.scale(obj.scaleX, obj.scaleY);

      if (obj.type === "text") {
        renderTextOnCtx(ctx, obj as SerializedTextObject);
      } else if (obj.type === "image") {
        await renderImageOnCtx(ctx, obj as SerializedImageObject);
      }

      ctx.restore();
    }

    const blob = await canvas.convertToBlob({ type: "image/png" });
    (self as any).postMessage({ kind: "export-done", blob } satisfies ExportResponse);
  } catch (err) {
    (self as any).postMessage({
      kind: "export-error",
      message: err instanceof Error ? err.message : "Export worker failed",
    } satisfies ExportError);
  }
};
