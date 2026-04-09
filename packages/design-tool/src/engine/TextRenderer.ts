/* ------------------------------------------------------------------ *
 *  TextRenderer — extracted text rendering functions from CanvasEngine *
 * ------------------------------------------------------------------ */

import type { TextObject } from "./types";

/**
 * F8: Apply text transform (visual only — does not modify the original text on the object).
 */
function applyTextTransform(text: string, transform?: TextObject["textTransform"]): string {
  if (!transform || transform === "none") return text;
  switch (transform) {
    case "uppercase": return text.toUpperCase();
    case "lowercase": return text.toLowerCase();
    case "capitalize": return text.replace(/\b\w/g, (c) => c.toUpperCase());
    default: return text;
  }
}

/**
 * Render straight (non-curved, non-warped) text onto a canvas context.
 * The context should already be translated/rotated/scaled to the object's transform.
 */
export function renderText(ctx: CanvasRenderingContext2D, obj: TextObject): void {
  /* F8: Text Transform — apply before any measuring/rendering */
  const displayText = applyTextTransform(obj.text, obj.textTransform);

  /* F6: Auto-fit — scale fontSize to fill bounding box width */
  let fontSize = obj.fontSize;
  if (obj.autoFit && obj.width > 0) {
    const testFont = `${obj.fontStyle} ${obj.fontWeight} ${obj.fontSize}px ${obj.fontFamily}`;
    ctx.font = testFont;
    const lines = displayText.split("\n");
    let maxWidth = 0;
    for (const line of lines) {
      const m = ctx.measureText(line);
      if (m.width > maxWidth) maxWidth = m.width;
    }
    if (maxWidth > 0) {
      const targetWidth = obj.width * obj.scaleX;
      const ratio = targetWidth / maxWidth;
      fontSize = Math.max(8, Math.min(200, Math.round(obj.fontSize * ratio)));
    }
  }

  const style = `${obj.fontStyle} ${obj.fontWeight} ${fontSize}px ${obj.fontFamily}`;
  ctx.font = style;
  ctx.textAlign = obj.textAlign;
  ctx.textBaseline = "middle";

  // Enable sub-pixel rendering
  (ctx as any).imageSmoothingEnabled = true;
  (ctx as any).imageSmoothingQuality = "high";

  // Letter spacing
  if (obj.letterSpacing && obj.letterSpacing !== 0) {
    (ctx as any).letterSpacing = `${obj.letterSpacing}px`;
  }

  const lines = displayText.split("\n");
  const lineHeightMultiplier = obj.lineHeight ?? 1.25;
  const lineHeight = obj.fontSize * lineHeightMultiplier;
  const totalHeight = lines.length * lineHeight;
  let startY = -totalHeight / 2 + lineHeight / 2;

  // Alignment x-offset
  let alignX = 0;
  if (obj.textAlign === "left") alignX = -obj.width / 2;
  else if (obj.textAlign === "right") alignX = obj.width / 2;

  /* F7: Text Background Box — draw a filled rounded rect behind all text lines */
  if (obj.textBackground) {
    const bgPad = obj.textBackground.padding ?? 8;
    const bgRadius = obj.textBackground.borderRadius ?? 4;
    // Measure max line width for the background rect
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
    if (bgRadius > 0 && typeof ctx.roundRect === "function") {
      ctx.roundRect(bgX, bgY, bgW, bgH, bgRadius);
    } else {
      ctx.rect(bgX, bgY, bgW, bgH);
    }
    ctx.fill();
    ctx.restore();
  }

  for (const line of lines) {
    // Shadow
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

    // Outline / stroke
    if (obj.outline) {
      ctx.strokeStyle = obj.outline.color;
      ctx.lineWidth = obj.outline.width;
      ctx.lineJoin = "round";
      ctx.strokeText(line, alignX, startY);
    }

    // Fill
    ctx.fillStyle = obj.fill;
    ctx.fillText(line, alignX, startY);

    // Text decoration (underline / strikethrough)
    if (obj.textDecoration && obj.textDecoration !== "none") {
      const m = ctx.measureText(line);
      const lineW = m.width;
      let decoX = alignX;
      if (obj.textAlign === "left") decoX = alignX;
      else if (obj.textAlign === "right") decoX = alignX - lineW;
      else decoX = alignX - lineW / 2;

      ctx.save();
      ctx.strokeStyle = obj.fill;
      ctx.lineWidth = Math.max(1, obj.fontSize / 16);
      if (obj.textDecoration === "underline" || obj.textDecoration === "underline-strikethrough") {
        const underY = startY + obj.fontSize * 0.35;
        ctx.beginPath();
        ctx.moveTo(decoX, underY);
        ctx.lineTo(decoX + lineW, underY);
        ctx.stroke();
      }
      if (obj.textDecoration === "strikethrough" || obj.textDecoration === "underline-strikethrough") {
        ctx.beginPath();
        ctx.moveTo(decoX, startY);
        ctx.lineTo(decoX + lineW, startY);
        ctx.stroke();
      }
      ctx.restore();
    }

    startY += lineHeight;
  }

  // Reset letter spacing
  if (obj.letterSpacing && obj.letterSpacing !== 0) {
    (ctx as any).letterSpacing = "0px";
  }
}

/**
 * Render text along a circular arc.
 * The context should already be translated/rotated/scaled to the object's transform.
 */
export function renderCurvedText(ctx: CanvasRenderingContext2D, obj: TextObject): void {
  const radius = Math.abs(obj.arcRadius);
  if (radius < 1) return; // Prevent division by zero / near-zero producing Infinity in trig
  const clockwise = obj.arcRadius > 0;
  const text = applyTextTransform(obj.text, obj.textTransform);
  const style = `${obj.fontStyle} ${obj.fontWeight} ${obj.fontSize}px ${obj.fontFamily}`;
  ctx.font = style;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Measure total arc length needed
  const charWidths: number[] = [];
  let totalWidth = 0;
  for (let i = 0; i < text.length; i++) {
    const w = ctx.measureText(text[i]).width + (obj.letterSpacing || 0);
    charWidths.push(w);
    totalWidth += w;
  }

  // Calculate the angular span
  const totalAngle = totalWidth / radius;
  let startAngle = -totalAngle / 2;

  // If curving upward (positive arcRadius), characters go along top of arc
  // If curving downward (negative), go along the bottom
  const direction = clockwise ? 1 : -1;

  for (let i = 0; i < text.length; i++) {
    const halfCharAngle = (charWidths[i] / 2) / radius;
    const angle = startAngle + halfCharAngle;

    ctx.save();

    // Position on the arc, centered at object origin
    const x = radius * Math.sin(angle * direction);
    const rawY = -radius * Math.cos(angle * direction);
    // Offset so the arc midpoint sits at y=0 (stable anchor)
    const arcCenterY = clockwise ? -radius : radius;
    const y = rawY - arcCenterY;

    ctx.translate(x, y);
    ctx.rotate(angle * direction);

    // Shadow
    if (obj.shadow) {
      ctx.save();
      ctx.shadowOffsetX = obj.shadow.offsetX;
      ctx.shadowOffsetY = obj.shadow.offsetY;
      ctx.shadowBlur = obj.shadow.blur;
      ctx.shadowColor = obj.shadow.color;
      ctx.fillStyle = obj.fill;
      ctx.fillText(text[i], 0, 0);
      ctx.restore();
    }

    // Outline
    if (obj.outline) {
      ctx.strokeStyle = obj.outline.color;
      ctx.lineWidth = obj.outline.width;
      ctx.lineJoin = "round";
      ctx.strokeText(text[i], 0, 0);
    }

    ctx.fillStyle = obj.fill;
    ctx.fillText(text[i], 0, 0);

    ctx.restore();

    startAngle += (charWidths[i] / radius);
  }
}

/**
 * Render text with warp effects (wave, flag, inflate, bridge, valley).
 * The context should already be translated/rotated/scaled to the object's transform.
 */
export function renderWarpedText(ctx: CanvasRenderingContext2D, obj: TextObject): void {
  const warpType = obj.warpType ?? "none";
  const intensity = (obj.warpIntensity ?? 50) / 100;
  const text = applyTextTransform(obj.text, obj.textTransform);
  const style = `${obj.fontStyle} ${obj.fontWeight} ${obj.fontSize}px ${obj.fontFamily}`;
  ctx.font = style;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Measure characters
  const charWidths: number[] = [];
  let totalWidth = 0;
  for (let i = 0; i < text.length; i++) {
    const w = ctx.measureText(text[i]).width + (obj.letterSpacing || 0);
    charWidths.push(w);
    totalWidth += w;
  }

  const amplitude = obj.fontSize * intensity * 0.8;
  let xPos = -totalWidth / 2;

  for (let i = 0; i < text.length; i++) {
    const halfChar = charWidths[i] / 2;
    const charCenter = xPos + halfChar;
    const t = totalWidth > 0 ? (charCenter + totalWidth / 2) / totalWidth : 0.5; // 0-1 across text

    let yOffset = 0;
    let rotation = 0;

    switch (warpType) {
      case "wave":
        yOffset = Math.sin(t * Math.PI * 2) * amplitude;
        rotation = Math.cos(t * Math.PI * 2) * intensity * 0.3;
        break;
      case "flag":
        yOffset = Math.sin(t * Math.PI * 3) * amplitude * (0.3 + t * 0.7);
        rotation = Math.cos(t * Math.PI * 3) * intensity * 0.2 * (0.3 + t * 0.7);
        break;
      case "inflate": {
        const dist = Math.abs(t - 0.5) * 2; // 0 at center, 1 at edges
        yOffset = -(1 - dist * dist) * amplitude;
        break;
      }
      case "bridge":
        yOffset = -(1 - Math.pow(t * 2 - 1, 2)) * amplitude;
        break;
      case "valley":
        yOffset = (1 - Math.pow(t * 2 - 1, 2)) * amplitude;
        break;
    }

    ctx.save();
    ctx.translate(charCenter, yOffset);
    ctx.rotate(rotation);

    // Shadow
    if (obj.shadow) {
      ctx.save();
      ctx.shadowOffsetX = obj.shadow.offsetX;
      ctx.shadowOffsetY = obj.shadow.offsetY;
      ctx.shadowBlur = obj.shadow.blur;
      ctx.shadowColor = obj.shadow.color;
      ctx.fillStyle = obj.fill;
      ctx.fillText(text[i], 0, 0);
      ctx.restore();
    }

    // Outline
    if (obj.outline) {
      ctx.strokeStyle = obj.outline.color;
      ctx.lineWidth = obj.outline.width;
      ctx.lineJoin = "round";
      ctx.strokeText(text[i], 0, 0);
    }

    ctx.fillStyle = obj.fill;
    ctx.fillText(text[i], 0, 0);
    ctx.restore();

    xPos += charWidths[i];
  }
}

/**
 * Dispatch text rendering to the appropriate function based on warp/arc settings.
 */
export function renderTextObject(ctx: CanvasRenderingContext2D, obj: TextObject): void {
  const warpType = obj.warpType ?? "none";
  if (warpType !== "none" && warpType !== "arc") {
    renderWarpedText(ctx, obj);
  } else if (obj.arcRadius && obj.arcRadius !== 0) {
    renderCurvedText(ctx, obj);
  } else {
    renderText(ctx, obj);
  }
}

/**
 * Cached text width measurement to avoid redundant measureText calls.
 * Uses an external cache map provided by the caller.
 */
export function measureTextCached(
  ctx: CanvasRenderingContext2D,
  text: string,
  fontStyle: string,
  cache: Map<string, number>,
  cacheLimit: number,
): number {
  const key = `${fontStyle}|${text}`;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  // Evict oldest entries if cache is too large
  if (cache.size >= cacheLimit) {
    const firstKey = cache.keys().next().value;
    if (firstKey !== undefined) cache.delete(firstKey);
  }
  ctx.font = fontStyle;
  const width = ctx.measureText(text).width;
  cache.set(key, width);
  return width;
}
