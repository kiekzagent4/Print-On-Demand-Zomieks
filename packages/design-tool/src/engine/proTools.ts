/* ------------------------------------------------------------------ *
 *  Pro Tools — CorelDRAW Parity Phases 3-4                            *
 *  Items 7, 9, 10, 12, 15, 18, 19, 21-25, 27-30                     *
 * ------------------------------------------------------------------ */

/* ================================================================== *
 *  ITEM 9: Baseline Shift (superscript/subscript)                      *
 * ================================================================== */

/**
 * Baseline shift per text run. Positive = raised, negative = lowered.
 * Typical values: trademark symbol ™ = +30% of font size, footnote = -25%.
 */
export interface BaselineShift {
  start: number;
  end: number;
  shift: number; // pixels, negative = down
}

/**
 * Calculate Y offset for a character at a given position, applying baseline shifts.
 */
export function getBaselineShiftAt(shifts: BaselineShift[], charIdx: number): number {
  for (const s of shifts) {
    if (charIdx >= s.start && charIdx < s.end) return s.shift;
  }
  return 0;
}

/* ================================================================== *
 *  ITEM 10: Tab Stops and Indentation                                  *
 * ================================================================== */

export interface TabStop {
  position: number; // X offset in pixels from text origin
  align: "left" | "center" | "right" | "decimal";
}

/**
 * Split a text line into segments based on tab characters, returning
 * the positioned segments for rendering.
 */
export function splitTextByTabs(
  line: string,
  tabStops: TabStop[],
  startX: number,
  measureFn: (text: string) => number,
): Array<{ text: string; x: number }> {
  const parts = line.split("\t");
  if (parts.length === 1) return [{ text: line, x: startX }];

  const segments: Array<{ text: string; x: number }> = [];
  let currentX = startX;

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];

    if (i === 0) {
      // First segment — render at start, advance X
      segments.push({ text: part, x: currentX });
      currentX += measureFn(part);
    } else {
      // Find next tab stop after current X
      const nextStop = tabStops.find((t) => t.position > currentX - startX);
      const targetX = nextStop ? startX + nextStop.position : currentX;

      let alignedX = targetX;
      if (nextStop) {
        const textWidth = measureFn(part);
        if (nextStop.align === "right") alignedX = targetX - textWidth;
        else if (nextStop.align === "center") alignedX = targetX - textWidth / 2;
        else if (nextStop.align === "decimal") {
          // Align decimal point at stop position
          const decimalIdx = part.indexOf(".");
          if (decimalIdx >= 0) {
            const beforeDec = part.slice(0, decimalIdx);
            alignedX = targetX - measureFn(beforeDec);
          }
        }
      }

      segments.push({ text: part, x: alignedX });
      currentX = alignedX + measureFn(part);
    }
  }

  return segments;
}

/* ================================================================== *
 *  ITEM 12: User Color Palette                                         *
 * ================================================================== */

export interface ColorPalette {
  id: string;
  name: string;
  colors: string[]; // hex strings
  created: number;
  modified: number;
}

const PALETTE_STORAGE_KEY = "zomieks_user_palettes";

export function loadUserPalettes(): ColorPalette[] {
  try {
    return JSON.parse(localStorage.getItem(PALETTE_STORAGE_KEY) || "[]");
  } catch { return []; }
}

export function saveUserPalette(palette: ColorPalette): void {
  const existing = loadUserPalettes();
  const idx = existing.findIndex((p) => p.id === palette.id);
  if (idx >= 0) existing[idx] = { ...palette, modified: Date.now() };
  else existing.push({ ...palette, created: Date.now(), modified: Date.now() });
  localStorage.setItem(PALETTE_STORAGE_KEY, JSON.stringify(existing));
}

export function deleteUserPalette(id: string): void {
  const filtered = loadUserPalettes().filter((p) => p.id !== id);
  localStorage.setItem(PALETTE_STORAGE_KEY, JSON.stringify(filtered));
}

export function createPalette(name: string, colors: string[] = []): ColorPalette {
  return {
    id: `pal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    colors,
    created: Date.now(),
    modified: Date.now(),
  };
}

/** Export palette as JSON for sharing/backup. */
export function exportPaletteJson(palette: ColorPalette): string {
  return JSON.stringify(palette, null, 2);
}

/** Import palette from JSON. */
export function importPaletteJson(json: string): ColorPalette | null {
  try {
    const parsed = JSON.parse(json);
    if (!parsed.name || !Array.isArray(parsed.colors)) return null;
    return {
      id: parsed.id || `pal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: parsed.name,
      colors: parsed.colors.filter((c: unknown) => typeof c === "string"),
      created: parsed.created || Date.now(),
      modified: Date.now(),
    };
  } catch { return null; }
}

/* ================================================================== *
 *  ITEM 15: Extended Color Harmony Modes                               *
 * ================================================================== */

export type HarmonyMode =
  | "complementary" | "analogous" | "triadic"
  | "split-complementary" | "tetradic" | "square" | "monochromatic";

/**
 * Generate a color harmony palette from a base hex color.
 */
export function generateHarmony(baseHex: string, mode: HarmonyMode): string[] {
  const [h, s, l] = hexToHsl(baseHex);

  switch (mode) {
    case "complementary":
      return [baseHex, hslToHex((h + 180) % 360, s, l)];
    case "analogous":
      return [baseHex, hslToHex((h + 30) % 360, s, l), hslToHex((h - 30 + 360) % 360, s, l)];
    case "triadic":
      return [baseHex, hslToHex((h + 120) % 360, s, l), hslToHex((h + 240) % 360, s, l)];
    case "split-complementary":
      return [baseHex, hslToHex((h + 150) % 360, s, l), hslToHex((h + 210) % 360, s, l)];
    case "tetradic":
      return [
        baseHex,
        hslToHex((h + 90) % 360, s, l),
        hslToHex((h + 180) % 360, s, l),
        hslToHex((h + 270) % 360, s, l),
      ];
    case "square":
      return [
        baseHex,
        hslToHex((h + 90) % 360, s, l),
        hslToHex((h + 180) % 360, s, l),
        hslToHex((h + 270) % 360, s, l),
      ];
    case "monochromatic":
      return [
        baseHex,
        hslToHex(h, s, Math.max(10, l - 30)),
        hslToHex(h, s, Math.max(5, l - 15)),
        hslToHex(h, s, Math.min(95, l + 15)),
        hslToHex(h, s, Math.min(100, l + 30)),
      ];
  }
}

function hexToHsl(hex: string): [number, number, number] {
  const m = hex.match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
  if (!m) return [0, 0, 50];
  const r = parseInt(m[1], 16) / 255;
  const g = parseInt(m[2], 16) / 255;
  const b = parseInt(m[3], 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  return [h, s * 100, l * 100];
}

function hslToHex(h: number, s: number, l: number): string {
  s /= 100; l /= 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((h / 60) % 2 - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/* ================================================================== *
 *  ITEM 18: Align Modes (Page vs Selection)                            *
 * ================================================================== */

export type AlignMode = "page" | "selection";

/**
 * Compute alignment reference bounds based on mode.
 */
export function getAlignReference(
  mode: AlignMode,
  pageSafezone: { x: number; y: number; width: number; height: number },
  selectedObjects: Array<{ x: number; y: number; width: number; height: number; scaleX: number; scaleY: number }>,
): { x: number; y: number; width: number; height: number } {
  if (mode === "page" || selectedObjects.length === 0) return pageSafezone;

  // Selection bounds
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const o of selectedObjects) {
    const hw = (o.width * o.scaleX) / 2;
    const hh = (o.height * o.scaleY) / 2;
    minX = Math.min(minX, o.x - hw);
    maxX = Math.max(maxX, o.x + hw);
    minY = Math.min(minY, o.y - hh);
    maxY = Math.max(maxY, o.y + hh);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/* ================================================================== *
 *  ITEM 19: Step and Repeat (clone with offset)                        *
 * ================================================================== */

export interface StepRepeatOptions {
  copies: number;
  offsetX: number;
  offsetY: number;
  rotationStep?: number; // degrees
  scaleStep?: number; // 1.0 = no change
}

/**
 * Generate array of clone transforms for step-and-repeat.
 * Returns delta positions relative to the original.
 */
export function generateStepRepeat(
  options: StepRepeatOptions,
): Array<{ dx: number; dy: number; dRotation: number; dScale: number }> {
  const results: Array<{ dx: number; dy: number; dRotation: number; dScale: number }> = [];
  const { copies, offsetX, offsetY, rotationStep = 0, scaleStep = 1 } = options;

  let cumulativeScale = 1;
  for (let i = 1; i <= copies; i++) {
    cumulativeScale *= scaleStep;
    results.push({
      dx: offsetX * i,
      dy: offsetY * i,
      dRotation: (rotationStep * i) * Math.PI / 180,
      dScale: cumulativeScale,
    });
  }

  return results;
}

/* ================================================================== *
 *  ITEM 21: Sub-pixel Snapping for Crisp Rendering                    *
 * ================================================================== */

/**
 * Snap coordinate to half-pixel boundary for optimal anti-aliasing.
 * Use during interactive rendering, not export.
 */
export function snapToHalfPixel(v: number): number {
  return Math.round(v * 2) / 2;
}

/* ================================================================== *
 *  ITEM 22: Canvas Buffer Memory Check                                 *
 * ================================================================== */

/**
 * Check if effective canvas buffer exceeds safe GPU memory limits.
 * Returns warning message or null.
 */
export function checkCanvasBufferLimit(
  logicalW: number, logicalH: number,
  dpr: number, zoom: number,
): { exceeds: boolean; megapixels: number; warning: string | null } {
  const effW = logicalW * dpr * zoom;
  const effH = logicalH * dpr * zoom;
  const mp = (effW * effH) / 1_000_000;

  if (effW > 8192 || effH > 8192) {
    return {
      exceeds: true,
      megapixels: mp,
      warning: `Canvas dimension exceeds 8192px (${Math.round(effW)}×${Math.round(effH)}). Some GPUs will fail — reduce zoom.`,
    };
  }
  if (mp > 67) {
    return {
      exceeds: true,
      megapixels: mp,
      warning: `Canvas buffer is ${Math.round(mp)}MP — may crash on low-end devices.`,
    };
  }
  return { exceeds: false, megapixels: mp, warning: null };
}

/* ================================================================== *
 *  ITEM 28: Zoom to Fit / Zoom to Selection                            *
 * ================================================================== */

/**
 * Calculate zoom level and pan offset to fit bounds within viewport.
 */
export function calculateFitZoom(
  bounds: { x: number; y: number; width: number; height: number },
  viewportW: number, viewportH: number,
  padding: number = 0.1, // 10% padding
): { zoom: number; panX: number; panY: number } {
  const paddedW = bounds.width * (1 + padding);
  const paddedH = bounds.height * (1 + padding);
  const zoomX = viewportW / paddedW;
  const zoomY = viewportH / paddedH;
  const zoom = Math.min(3, Math.min(zoomX, zoomY));

  const centerX = bounds.x + bounds.width / 2;
  const centerY = bounds.y + bounds.height / 2;
  const panX = viewportW / 2 - centerX * zoom;
  const panY = viewportH / 2 - centerY * zoom;

  return { zoom, panX, panY };
}

/* ================================================================== *
 *  ITEM 27: Configurable Grid Spacing                                  *
 * ================================================================== */

export interface GridConfig {
  majorSpacing: number; // pixels between major lines
  subdivisions: number; // minor lines per major
  majorColor: string;
  minorColor: string;
  snapToGrid: boolean;
  unit: "px" | "mm" | "in";
}

export const DEFAULT_GRID: GridConfig = {
  majorSpacing: 50,
  subdivisions: 5,
  majorColor: "rgba(99, 102, 241, 0.2)",
  minorColor: "rgba(99, 102, 241, 0.08)",
  snapToGrid: false,
  unit: "px",
};

/**
 * Render a configurable grid overlay on canvas.
 */
export function renderGrid(
  ctx: CanvasRenderingContext2D,
  config: GridConfig,
  width: number, height: number,
): void {
  const minorSpacing = config.majorSpacing / config.subdivisions;

  ctx.save();
  // Minor lines first (behind)
  ctx.strokeStyle = config.minorColor;
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  for (let x = 0; x < width; x += minorSpacing) {
    if (x % config.majorSpacing !== 0) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
    }
  }
  for (let y = 0; y < height; y += minorSpacing) {
    if (y % config.majorSpacing !== 0) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
  }
  ctx.stroke();

  // Major lines
  ctx.strokeStyle = config.majorColor;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let x = 0; x < width; x += config.majorSpacing) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, height);
  }
  for (let y = 0; y < height; y += config.majorSpacing) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(width, y + 0.5);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Snap a coordinate to grid if grid snapping is enabled.
 */
export function snapToGridPoint(
  x: number, y: number, config: GridConfig,
): { x: number; y: number } {
  if (!config.snapToGrid) return { x, y };
  const spacing = config.majorSpacing / config.subdivisions;
  return {
    x: Math.round(x / spacing) * spacing,
    y: Math.round(y / spacing) * spacing,
  };
}

/* ================================================================== *
 *  ITEM 29: Lock Indicator Rendering                                   *
 * ================================================================== */

/**
 * Render a small padlock icon at the corner of a locked object.
 */
export function renderLockIndicator(
  ctx: CanvasRenderingContext2D,
  objX: number, objY: number,
  objWidth: number, objHeight: number,
  scaleX: number, scaleY: number,
): void {
  const hw = (objWidth * scaleX) / 2;
  const hh = (objHeight * scaleY) / 2;
  const iconX = objX - hw + 6;
  const iconY = objY - hh + 6;
  const size = 10;

  ctx.save();
  // Background circle
  ctx.fillStyle = "rgba(239, 68, 68, 0.9)";
  ctx.beginPath();
  ctx.arc(iconX, iconY, size, 0, Math.PI * 2);
  ctx.fill();

  // Padlock shape (simplified)
  ctx.strokeStyle = "#fff";
  ctx.fillStyle = "#fff";
  ctx.lineWidth = 1.2;

  // Shackle (top arc)
  ctx.beginPath();
  ctx.arc(iconX, iconY - 1, 3, Math.PI, 0);
  ctx.stroke();

  // Body (square)
  ctx.fillRect(iconX - 3.5, iconY - 1, 7, 6);

  // Keyhole
  ctx.fillStyle = "rgba(239, 68, 68, 0.9)";
  ctx.beginPath();
  ctx.arc(iconX, iconY + 2, 0.9, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/* ================================================================== *
 *  ITEM 30: Pixel-Perfect Mode                                         *
 * ================================================================== */

/**
 * Snap all object coordinates to integer pixels.
 * Used for web/screen designs that need crisp edges.
 */
export function applyPixelPerfect<T extends { x: number; y: number; width: number; height: number }>(
  obj: T,
): T {
  return {
    ...obj,
    x: Math.round(obj.x),
    y: Math.round(obj.y),
    width: Math.round(obj.width),
    height: Math.round(obj.height),
  };
}
