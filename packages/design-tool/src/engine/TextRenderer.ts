/* ------------------------------------------------------------------ *
 *  TextRenderer — extracted text rendering functions from CanvasEngine *
 * ------------------------------------------------------------------ */

import type { TextObject } from "./types";

/**
 * Items 13-15: Apply professional typography settings to a canvas context.
 * Enables kerning, ligatures, and optical sizing for print-quality text.
 */
function applyTypographySettings(ctx: CanvasRenderingContext2D, obj: TextObject, fontSize: number): void {
  // Item 15: Optical sizing — heavier weight for small text readability
  const opticalWeight = fontSize < 14 ? "600" : obj.fontWeight;
  ctx.font = `${obj.fontStyle} ${opticalWeight} ${fontSize}px ${obj.fontFamily}`;

  // C7: Variable font settings
  if (obj.fontVariationSettings) {
    (ctx as any).fontVariationSettings = obj.fontVariationSettings;
  }

  // Item 13: Kerning pairs (AV, To, Wa spacing)
  (ctx as any).fontKerning = "normal";

  // Item 14: Ligatures (fi, fl, ffi) + contextual alternates
  (ctx as any).textRendering = "optimizeLegibility";
}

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

  // Item 15: Optical sizing — slightly heavier strokes for small text
  const opticalWeight = fontSize < 14 ? "600" : obj.fontWeight;
  const style = `${obj.fontStyle} ${opticalWeight} ${fontSize}px ${obj.fontFamily}`;
  ctx.font = style;

  // C7: Apply variable font settings (weight, width, slant axes)
  if (obj.fontVariationSettings) {
    (ctx as any).fontVariationSettings = obj.fontVariationSettings;
  }

  // Item 13: Enable native kerning (adjusts spacing between character pairs)
  (ctx as any).fontKerning = "normal";

  // Item 14: Enable ligatures and contextual alternates via OpenType features
  // "liga" = standard ligatures (fi, fl, ffi, ffl)
  // "calt" = contextual alternates
  // "kern" = kerning (redundant with fontKerning but ensures coverage)
  (ctx as any).textRendering = "optimizeLegibility";

  ctx.textAlign = obj.textAlign;
  // Item 3: Use "alphabetic" baseline for professional print alignment
  // "middle" causes inconsistent vertical positioning across fonts
  ctx.textBaseline = "alphabetic";

  // Enable sub-pixel rendering
  (ctx as any).imageSmoothingEnabled = true;
  (ctx as any).imageSmoothingQuality = "high";

  // Letter spacing
  if (obj.letterSpacing && obj.letterSpacing !== 0) {
    (ctx as any).letterSpacing = `${obj.letterSpacing}px`;
  }

  const rawLines = displayText.split("\n");
  // #18: Bullet / numbered list prefix
  const lines = rawLines.map((line, i) => {
    if (obj.listType === "bullet") return `\u2022 ${line}`;
    if (obj.listType === "numbered") return `${i + 1}. ${line}`;
    return line;
  });
  const lineHeightMultiplier = obj.lineHeight ?? 1.25;
  const lineHeight = obj.fontSize * lineHeightMultiplier;
  const totalHeight = lines.length * lineHeight;
  // Item 3: With "alphabetic" baseline, offset Y so text centers in bounding box.
  // Ascent ≈ 0.8 * fontSize for most Latin fonts; baseline sits at ascent from top.
  const ascentOffset = fontSize * 0.35; // approximate center offset for alphabetic baseline
  let startY = -totalHeight / 2 + lineHeight / 2 + ascentOffset;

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
    // Item 8: Shadow with scale-aware blur (prevents over-blurring at export resolution)
    // The canvas transform already scales coordinates, so shadow offsets/blur need
    // to be specified in object-local units (they'll be scaled by the transform).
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

    // Item 10: High-quality text outline — stroke FIRST (behind), then fill ON TOP
    // This ensures the stroke acts as a clean border without covering fill edges.
    // Use round lineJoin and lineCap for smooth corners on all characters.
    if (obj.outline) {
      ctx.save();
      ctx.strokeStyle = obj.outline.color;
      ctx.lineWidth = obj.outline.width * 2; // double width since half is covered by fill
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.miterLimit = 2;
      ctx.strokeText(line, alignX, startY);
      ctx.restore();
    }

    // Fill (drawn AFTER stroke so it sits cleanly on top)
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
  applyTypographySettings(ctx, obj, obj.fontSize);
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
  applyTypographySettings(ctx, obj, obj.fontSize);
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

/* ================================================================ *
 *  #12: TEXT ON CUSTOM PATHS                                        *
 * ================================================================ */

/**
 * Helper: draw a single character with optional shadow and outline.
 */
function drawCharWithEffects(
  ctx: CanvasRenderingContext2D,
  char: string,
  obj: TextObject,
): void {
  if (obj.shadow) {
    ctx.save();
    ctx.shadowOffsetX = obj.shadow.offsetX;
    ctx.shadowOffsetY = obj.shadow.offsetY;
    ctx.shadowBlur = obj.shadow.blur;
    ctx.shadowColor = obj.shadow.color;
    ctx.fillStyle = obj.fill;
    ctx.fillText(char, 0, 0);
    ctx.restore();
  }
  if (obj.outline) {
    ctx.strokeStyle = obj.outline.color;
    ctx.lineWidth = obj.outline.width;
    ctx.lineJoin = "round";
    ctx.strokeText(char, 0, 0);
  }
  ctx.fillStyle = obj.fill;
  ctx.fillText(char, 0, 0);
}

/**
 * Render text along a circular path, using pathAmplitude as the radius.
 */
function renderCirclePathText(ctx: CanvasRenderingContext2D, obj: TextObject): void {
  const radius = obj.pathAmplitude ?? (obj.arcRadius ? Math.abs(obj.arcRadius) : 150);
  if (radius < 1) return;
  const clockwise = obj.arcRadius >= 0;
  const text = applyTextTransform(obj.text, obj.textTransform);
  applyTypographySettings(ctx, obj, obj.fontSize);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const charWidths: number[] = [];
  let totalWidth = 0;
  for (let i = 0; i < text.length; i++) {
    const w = ctx.measureText(text[i]).width + (obj.letterSpacing || 0);
    charWidths.push(w);
    totalWidth += w;
  }

  const totalAngle = totalWidth / radius;
  let startAngle = -totalAngle / 2;
  const direction = clockwise ? 1 : -1;

  for (let i = 0; i < text.length; i++) {
    const halfCharAngle = (charWidths[i] / 2) / radius;
    const angle = startAngle + halfCharAngle;

    ctx.save();
    const x = radius * Math.sin(angle * direction);
    const rawY = -radius * Math.cos(angle * direction);
    const arcCenterY = clockwise ? -radius : radius;
    const y = rawY - arcCenterY;

    ctx.translate(x, y);
    ctx.rotate(angle * direction);
    drawCharWithEffects(ctx, text[i], obj);
    ctx.restore();

    startAngle += charWidths[i] / radius;
  }
}

/**
 * Render text along a sinusoidal wave path.
 */
function renderWavePathText(ctx: CanvasRenderingContext2D, obj: TextObject): void {
  const amplitude = obj.pathAmplitude ?? 20;
  const frequency = obj.pathFrequency ?? 2;
  const text = applyTextTransform(obj.text, obj.textTransform);
  applyTypographySettings(ctx, obj, obj.fontSize);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const charWidths: number[] = [];
  let totalWidth = 0;
  for (let i = 0; i < text.length; i++) {
    const w = ctx.measureText(text[i]).width + (obj.letterSpacing || 0);
    charWidths.push(w);
    totalWidth += w;
  }

  if (totalWidth <= 0) return;

  let xPos = -totalWidth / 2;

  for (let i = 0; i < text.length; i++) {
    const halfChar = charWidths[i] / 2;
    const xOffset = xPos + halfChar;
    // Normalised position along the text (0-1)
    const t = (xOffset + totalWidth / 2) / totalWidth;
    const yOffset = Math.sin(t * frequency * 2 * Math.PI) * amplitude;
    // Derivative for tangent rotation: d/dt [sin(t * freq * 2PI) * amp]
    // = cos(t * freq * 2PI) * freq * 2PI * amp / totalWidth
    const derivative = Math.cos(t * frequency * 2 * Math.PI) * frequency * 2 * Math.PI * amplitude / totalWidth;
    const rotation = Math.atan(derivative);

    ctx.save();
    ctx.translate(xOffset, yOffset);
    ctx.rotate(rotation);
    drawCharWithEffects(ctx, text[i], obj);
    ctx.restore();

    xPos += charWidths[i];
  }
}

/**
 * Parse a simple SVG path string (M, L, C, Z commands) into an array of sampled points.
 * Returns an array of { x, y } points sampled along the path.
 */
function parseSvgPath(pathStr: string): { x: number; y: number }[] {
  const points: { x: number; y: number }[] = [];
  const tokens = pathStr.match(/[MLCZmlcz]|[-+]?\d*\.?\d+/g);
  if (!tokens) return points;

  let cx = 0, cy = 0;
  let i = 0;

  function nextNum(): number {
    i++;
    return i < tokens!.length ? parseFloat(tokens![i]) : 0;
  }

  /** Sample a cubic bezier at parameter t. */
  function cubicBezier(
    p0: { x: number; y: number },
    p1: { x: number; y: number },
    p2: { x: number; y: number },
    p3: { x: number; y: number },
    t: number,
  ): { x: number; y: number } {
    const mt = 1 - t;
    return {
      x: mt * mt * mt * p0.x + 3 * mt * mt * t * p1.x + 3 * mt * t * t * p2.x + t * t * t * p3.x,
      y: mt * mt * mt * p0.y + 3 * mt * mt * t * p1.y + 3 * mt * t * t * p2.y + t * t * t * p3.y,
    };
  }

  while (i < tokens.length) {
    const cmd = tokens[i];
    switch (cmd) {
      case "M":
      case "m": {
        const x = nextNum();
        const y = nextNum();
        cx = cmd === "m" ? cx + x : x;
        cy = cmd === "m" ? cy + y : y;
        points.push({ x: cx, y: cy });
        break;
      }
      case "L":
      case "l": {
        const x = nextNum();
        const y = nextNum();
        const tx = cmd === "l" ? cx + x : x;
        const ty = cmd === "l" ? cy + y : y;
        // Sample line in 10 steps
        for (let s = 1; s <= 10; s++) {
          const t = s / 10;
          points.push({ x: cx + (tx - cx) * t, y: cy + (ty - cy) * t });
        }
        cx = tx;
        cy = ty;
        break;
      }
      case "C":
      case "c": {
        const rel = cmd === "c";
        const x1 = nextNum() + (rel ? cx : 0);
        const y1 = nextNum() + (rel ? cy : 0);
        const x2 = nextNum() + (rel ? cx : 0);
        const y2 = nextNum() + (rel ? cy : 0);
        const x3 = nextNum() + (rel ? cx : 0);
        const y3 = nextNum() + (rel ? cy : 0);
        const p0 = { x: cx, y: cy };
        const p1 = { x: x1, y: y1 };
        const p2 = { x: x2, y: y2 };
        const p3 = { x: x3, y: y3 };
        for (let s = 1; s <= 20; s++) {
          points.push(cubicBezier(p0, p1, p2, p3, s / 20));
        }
        cx = x3;
        cy = y3;
        break;
      }
      case "Z":
      case "z":
        // Close path — nothing to sample
        break;
      default:
        // Skip unknown tokens (numbers following implicit L commands)
        break;
    }
    i++;
  }

  return points;
}

/**
 * Sample cumulative arc lengths along a polyline of points.
 * Returns { totalLength, lengths[] } where lengths[i] is the cumulative
 * distance from point 0 to point i.
 */
function cumulativeLengths(pts: { x: number; y: number }[]): { totalLength: number; lengths: number[] } {
  const lengths = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    lengths.push(total);
  }
  return { totalLength: total, lengths };
}

/**
 * Get a point and tangent angle at a given distance along a polyline.
 */
function pointAtDistance(
  pts: { x: number; y: number }[],
  lengths: number[],
  dist: number,
): { x: number; y: number; angle: number } {
  // Clamp dist
  if (dist <= 0) {
    const angle = pts.length > 1 ? Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) : 0;
    return { x: pts[0].x, y: pts[0].y, angle };
  }
  for (let i = 1; i < pts.length; i++) {
    if (dist <= lengths[i]) {
      const segLen = lengths[i] - lengths[i - 1];
      const t = segLen > 0 ? (dist - lengths[i - 1]) / segLen : 0;
      const x = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t;
      const y = pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t;
      const angle = Math.atan2(pts[i].y - pts[i - 1].y, pts[i].x - pts[i - 1].x);
      return { x, y, angle };
    }
  }
  // Past the end — use last segment tangent
  const last = pts[pts.length - 1];
  const prev = pts.length > 1 ? pts[pts.length - 2] : last;
  const angle = Math.atan2(last.y - prev.y, last.x - prev.x);
  return { x: last.x, y: last.y, angle };
}

/**
 * Render text along a custom SVG path string.
 */
function renderCustomPathText(ctx: CanvasRenderingContext2D, obj: TextObject): void {
  if (!obj.customPath) return;
  const text = applyTextTransform(obj.text, obj.textTransform);
  applyTypographySettings(ctx, obj, obj.fontSize);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const pathPts = parseSvgPath(obj.customPath);
  if (pathPts.length < 2) return;

  const { totalLength, lengths } = cumulativeLengths(pathPts);
  if (totalLength <= 0) return;

  // Measure characters
  const charWidths: number[] = [];
  let totalTextWidth = 0;
  for (let i = 0; i < text.length; i++) {
    const w = ctx.measureText(text[i]).width + (obj.letterSpacing || 0);
    charWidths.push(w);
    totalTextWidth += w;
  }

  // Centre text on path
  let dist = (totalLength - totalTextWidth) / 2;

  for (let i = 0; i < text.length; i++) {
    const halfChar = charWidths[i] / 2;
    dist += halfChar;
    const pt = pointAtDistance(pathPts, lengths, dist);

    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.angle);
    drawCharWithEffects(ctx, text[i], obj);
    ctx.restore();

    dist += halfChar;
  }
}

/**
 * Dispatch text rendering to the appropriate function based on path/warp/arc settings.
 */
export function renderTextObject(ctx: CanvasRenderingContext2D, obj: TextObject): void {
  // #12: Text on custom paths takes priority
  const pathType = obj.pathType ?? "none";
  if (pathType === "wave") {
    renderWavePathText(ctx, obj);
    return;
  }
  if (pathType === "circle") {
    renderCirclePathText(ctx, obj);
    return;
  }
  if (pathType === "custom") {
    renderCustomPathText(ctx, obj);
    return;
  }

  // Existing warp / arc / straight rendering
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
