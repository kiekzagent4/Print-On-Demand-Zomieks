/* ------------------------------------------------------------------ *
 *  Typography Pro — Phase 4 (items 16-20)                             *
 *  Text-on-path offset/flip, OpenType features, numeric figures,     *
 *  variable font animation, CJK vertical text                        *
 * ------------------------------------------------------------------ */

/* ================================================================== *
 *  ITEM 16: Text-on-Path Offset & Flip                                *
 * ================================================================== */

export interface TextOnPathOptions {
  /** Start position as percentage along path (0-100) */
  startOffset?: number;
  /** Direction: normal or reversed */
  flip?: boolean;
  /** Side of path: above or below */
  side?: "above" | "below";
  /** Letter spacing in pixels */
  letterSpacing?: number;
}

/**
 * Sample a point on a quadratic bezier path at parameter t.
 */
export function samplePath(
  pathPoints: Array<{ x: number; y: number }>,
  t: number,
): { x: number; y: number; angle: number } {
  if (pathPoints.length < 2) return { x: 0, y: 0, angle: 0 };

  // Find cumulative lengths
  const lengths: number[] = [0];
  let totalLen = 0;
  for (let i = 1; i < pathPoints.length; i++) {
    const d = Math.hypot(
      pathPoints[i].x - pathPoints[i - 1].x,
      pathPoints[i].y - pathPoints[i - 1].y,
    );
    totalLen += d;
    lengths.push(totalLen);
  }

  const targetLen = Math.max(0, Math.min(1, t)) * totalLen;

  // Find segment
  for (let i = 0; i < lengths.length - 1; i++) {
    if (targetLen >= lengths[i] && targetLen <= lengths[i + 1]) {
      const segLen = lengths[i + 1] - lengths[i];
      const localT = segLen > 0 ? (targetLen - lengths[i]) / segLen : 0;
      const p1 = pathPoints[i];
      const p2 = pathPoints[i + 1];
      const x = p1.x + (p2.x - p1.x) * localT;
      const y = p1.y + (p2.y - p1.y) * localT;
      const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
      return { x, y, angle };
    }
  }
  const last = pathPoints[pathPoints.length - 1];
  return { x: last.x, y: last.y, angle: 0 };
}

/**
 * Render text along a path with configurable start offset, flip, and side.
 */
export function renderTextOnPath(
  ctx: CanvasRenderingContext2D,
  text: string,
  pathPoints: Array<{ x: number; y: number }>,
  font: string,
  fillColor: string,
  options: TextOnPathOptions = {},
): void {
  const { startOffset = 0, flip = false, side = "above", letterSpacing = 0 } = options;

  ctx.save();
  ctx.font = font;
  ctx.fillStyle = fillColor;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  // Compute total path length
  let totalLen = 0;
  for (let i = 1; i < pathPoints.length; i++) {
    totalLen += Math.hypot(
      pathPoints[i].x - pathPoints[i - 1].x,
      pathPoints[i].y - pathPoints[i - 1].y,
    );
  }
  if (totalLen === 0) { ctx.restore(); return; }

  const chars = flip ? [...text].reverse() : [...text];
  let cumulativeLen = (startOffset / 100) * totalLen;

  for (const ch of chars) {
    const charWidth = ctx.measureText(ch).width + letterSpacing;

    // Position for this character's start
    const t = cumulativeLen / totalLen;
    if (t > 1) break;

    const sample = samplePath(pathPoints, t);
    const sideMultiplier = side === "below" ? -1 : 1;

    ctx.save();
    ctx.translate(sample.x, sample.y);
    ctx.rotate(flip ? sample.angle + Math.PI : sample.angle);

    // Offset perpendicular to path for "above"/"below"
    if (side === "below") ctx.translate(0, 12); // baseline offset for below path
    ctx.fillText(ch, 0, 0);
    ctx.restore();

    cumulativeLen += charWidth * sideMultiplier;
  }

  ctx.restore();
}

/* ================================================================== *
 *  ITEM 17: OpenType Feature Settings                                 *
 * ================================================================== */

export interface OpenTypeFeatures {
  /** Small caps */
  smcp?: boolean;
  /** Stylistic alternates */
  salt?: boolean;
  /** Stylistic set 01-20 */
  ss01?: boolean; ss02?: boolean; ss03?: boolean; ss04?: boolean;
  ss05?: boolean; ss06?: boolean; ss07?: boolean; ss08?: boolean;
  /** Swash capitals */
  swsh?: boolean;
  /** Discretionary ligatures */
  dlig?: boolean;
  /** Contextual alternates */
  calt?: boolean;
  /** Historical forms */
  hist?: boolean;
  /** Titling alternates */
  titl?: boolean;
}

/**
 * Build font-feature-settings CSS string from feature flags.
 */
export function buildFontFeatureSettings(features: OpenTypeFeatures): string {
  const parts: string[] = [];
  for (const [key, enabled] of Object.entries(features)) {
    if (enabled) parts.push(`"${key}" 1`);
  }
  return parts.length > 0 ? parts.join(", ") : "normal";
}

/**
 * Apply OpenType features to a canvas context before text rendering.
 */
export function applyOpenTypeFeatures(
  ctx: CanvasRenderingContext2D,
  features: OpenTypeFeatures,
): void {
  const settings = buildFontFeatureSettings(features);
  (ctx as unknown as { fontFeatureSettings?: string }).fontFeatureSettings = settings;
  // Also set via font variant if available
  try {
    const anyCtx = ctx as unknown as { fontVariantCaps?: string };
    if (features.smcp) anyCtx.fontVariantCaps = "small-caps";
  } catch { /* noop */ }
}

/**
 * Complete list of standard OpenType features with human-readable names.
 */
export const OPENTYPE_FEATURE_CATALOG: Record<string, string> = {
  smcp: "Small Caps",
  c2sc: "Petite Caps from Caps",
  salt: "Stylistic Alternates",
  ss01: "Stylistic Set 1",
  ss02: "Stylistic Set 2",
  ss03: "Stylistic Set 3",
  ss04: "Stylistic Set 4",
  swsh: "Swashes",
  cswh: "Contextual Swashes",
  dlig: "Discretionary Ligatures",
  liga: "Standard Ligatures",
  calt: "Contextual Alternates",
  hist: "Historical Forms",
  titl: "Titling Alternates",
  cpsp: "Capital Spacing",
  case: "Case-Sensitive Forms",
  frac: "Fractions",
  ordn: "Ordinals",
  sups: "Superscript",
  subs: "Subscript",
};

/* ================================================================== *
 *  ITEM 18: Numeric Figure Styles                                     *
 * ================================================================== */

export type FigureStyle = "default" | "lining" | "oldstyle" | "tabular" | "proportional";

export interface NumericFigureOptions {
  /** Width: tabular (fixed) or proportional (variable) */
  width?: "tabular" | "proportional";
  /** Alignment: lining (uppercase height) or old-style (mixed heights) */
  alignment?: "lining" | "oldstyle";
  /** Fractions: diagonal or nut (stacked) */
  fractions?: "diagonal" | "stacked";
}

/**
 * Build font-variant-numeric CSS string.
 */
export function buildFontVariantNumeric(opts: NumericFigureOptions): string {
  const parts: string[] = [];
  if (opts.width === "tabular") parts.push("tabular-nums");
  else if (opts.width === "proportional") parts.push("proportional-nums");
  if (opts.alignment === "lining") parts.push("lining-nums");
  else if (opts.alignment === "oldstyle") parts.push("oldstyle-nums");
  if (opts.fractions === "diagonal") parts.push("diagonal-fractions");
  else if (opts.fractions === "stacked") parts.push("stacked-fractions");
  return parts.length > 0 ? parts.join(" ") : "normal";
}

/**
 * Build font-feature-settings for numeric figures (fallback for older browsers).
 */
export function buildNumericFeatures(opts: NumericFigureOptions): OpenTypeFeatures {
  const features: OpenTypeFeatures = {};
  // Map numeric styles to OpenType features
  if (opts.width === "tabular") (features as Record<string, boolean>).tnum = true;
  if (opts.width === "proportional") (features as Record<string, boolean>).pnum = true;
  if (opts.alignment === "lining") (features as Record<string, boolean>).lnum = true;
  if (opts.alignment === "oldstyle") (features as Record<string, boolean>).onum = true;
  if (opts.fractions === "diagonal") (features as Record<string, boolean>).frac = true;
  if (opts.fractions === "stacked") (features as Record<string, boolean>).afrc = true;
  return features;
}

/* ================================================================== *
 *  ITEM 19: Variable Font Animation                                   *
 * ================================================================== */

export interface FontAxisKeyframe {
  /** Time in ms (0 = start) */
  time: number;
  /** Axis values at this keyframe */
  values: Record<string, number>; // e.g., { wght: 400, wdth: 100 }
}

export interface VariableFontAnimation {
  keyframes: FontAxisKeyframe[];
  /** Loop mode */
  loop?: "none" | "loop" | "pingpong";
  /** Total duration in ms */
  duration: number;
}

/**
 * Sample variable font axis values at a given animation time.
 * Uses linear interpolation between keyframes.
 */
export function sampleVariableFontAtTime(
  animation: VariableFontAnimation,
  time: number,
): Record<string, number> {
  let t = time;
  if (animation.loop === "loop") {
    t = t % animation.duration;
  } else if (animation.loop === "pingpong") {
    const cycle = animation.duration * 2;
    t = t % cycle;
    if (t > animation.duration) t = cycle - t;
  } else {
    t = Math.max(0, Math.min(animation.duration, t));
  }

  const kfs = [...animation.keyframes].sort((a, b) => a.time - b.time);
  if (kfs.length === 0) return {};
  if (kfs.length === 1) return kfs[0].values;

  // Find surrounding keyframes
  let prev = kfs[0];
  let next = kfs[kfs.length - 1];
  for (let i = 0; i < kfs.length - 1; i++) {
    if (t >= kfs[i].time && t <= kfs[i + 1].time) {
      prev = kfs[i];
      next = kfs[i + 1];
      break;
    }
  }

  const span = next.time - prev.time;
  const localT = span > 0 ? (t - prev.time) / span : 0;

  // Interpolate each axis
  const allAxes = new Set([...Object.keys(prev.values), ...Object.keys(next.values)]);
  const result: Record<string, number> = {};
  for (const axis of allAxes) {
    const a = prev.values[axis] ?? 0;
    const b = next.values[axis] ?? 0;
    result[axis] = a + (b - a) * localT;
  }
  return result;
}

/**
 * Build font-variation-settings CSS string from axis values.
 */
export function buildFontVariationSettings(values: Record<string, number>): string {
  const parts: string[] = [];
  for (const [axis, value] of Object.entries(values)) {
    parts.push(`"${axis}" ${value}`);
  }
  return parts.length > 0 ? parts.join(", ") : "normal";
}

/**
 * Render multi-frame animation for variable font → APNG or GIF export.
 * Returns an array of canvases, one per frame.
 */
export function renderVariableFontAnimationFrames(
  text: string,
  font: string,
  animation: VariableFontAnimation,
  fps: number = 30,
  canvasW: number = 800,
  canvasH: number = 200,
): HTMLCanvasElement[] {
  const frames: HTMLCanvasElement[] = [];
  const frameCount = Math.ceil((animation.duration / 1000) * fps);

  for (let i = 0; i < frameCount; i++) {
    const t = (i / frameCount) * animation.duration;
    const axisValues = sampleVariableFontAtTime(animation, t);

    const canvas = document.createElement("canvas");
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext("2d")!;

    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvasW, canvasH);

    ctx.font = font;
    (ctx as unknown as { fontVariationSettings?: string }).fontVariationSettings =
      buildFontVariationSettings(axisValues);
    ctx.fillStyle = "#000";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillText(text, canvasW / 2, canvasH / 2);

    frames.push(canvas);
  }

  return frames;
}

/* ================================================================== *
 *  ITEM 20: CJK Vertical Text                                         *
 * ================================================================== */

export type WritingMode = "horizontal-tb" | "vertical-rl" | "vertical-lr";

export interface CjkTextOptions {
  writingMode?: WritingMode;
  /** Text orientation for characters in vertical mode */
  textOrientation?: "mixed" | "upright" | "sideways";
}

/**
 * Determine if a character should rotate in vertical writing mode.
 * CJK characters stay upright, Latin rotates 90°.
 */
export function shouldRotateInVertical(char: string): boolean {
  const code = char.charCodeAt(0);
  // CJK Unified Ideographs
  if (code >= 0x4E00 && code <= 0x9FFF) return false;
  // Hiragana
  if (code >= 0x3040 && code <= 0x309F) return false;
  // Katakana
  if (code >= 0x30A0 && code <= 0x30FF) return false;
  // Hangul
  if (code >= 0xAC00 && code <= 0xD7AF) return false;
  // Full-width punctuation
  if (code >= 0xFF00 && code <= 0xFFEF) return false;
  return true; // Latin, numbers, etc. rotate
}

/**
 * Render vertical CJK text on canvas.
 * Characters stack top-to-bottom; lines arrange right-to-left (vertical-rl) or left-to-right.
 */
export function renderVerticalText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number, y: number,
  font: string,
  fillColor: string,
  options: CjkTextOptions = {},
): void {
  const { writingMode = "vertical-rl", textOrientation = "mixed" } = options;

  ctx.save();
  ctx.font = font;
  ctx.fillStyle = fillColor;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";

  const fontSize = parseInt(font.match(/(\d+)px/)?.[1] || "24", 10);
  const lineHeight = fontSize * 1.2;
  const lineSpacing = fontSize * 1.4; // gap between vertical lines

  const lines = text.split("\n");
  const columnDirection = writingMode === "vertical-rl" ? -1 : 1; // rtl or ltr columns
  let columnX = x;

  for (const line of lines) {
    let charY = y;
    for (const ch of line) {
      const shouldRotate = textOrientation === "sideways"
        || (textOrientation === "mixed" && shouldRotateInVertical(ch));

      ctx.save();
      ctx.translate(columnX, charY);
      if (shouldRotate) ctx.rotate(Math.PI / 2);
      ctx.fillText(ch, 0, 0);
      ctx.restore();

      charY += lineHeight;
    }
    columnX += columnDirection * lineSpacing;
  }

  ctx.restore();
}

/**
 * Measure vertical text bounds.
 */
export function measureVerticalText(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: string,
): { width: number; height: number } {
  ctx.save();
  ctx.font = font;
  const fontSize = parseInt(font.match(/(\d+)px/)?.[1] || "24", 10);
  const lineHeight = fontSize * 1.2;
  const lineSpacing = fontSize * 1.4;

  const lines = text.split("\n");
  const maxLineLen = Math.max(...lines.map((line) => line.length));
  ctx.restore();

  return {
    width: lines.length * lineSpacing,
    height: maxLineLen * lineHeight,
  };
}

/**
 * Detect if a text string is primarily CJK (requires vertical rendering consideration).
 */
export function isCjkText(text: string): boolean {
  let cjkCount = 0;
  let totalCount = 0;
  for (const ch of text) {
    if (/\s/.test(ch)) continue;
    totalCount++;
    if (!shouldRotateInVertical(ch)) cjkCount++;
  }
  return totalCount > 0 && cjkCount / totalCount > 0.5;
}
