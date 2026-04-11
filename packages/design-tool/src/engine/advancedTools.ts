/* ------------------------------------------------------------------ *
 *  Advanced Design Tools — new features for the design engine          *
 *  Items: 3 (lasso), 4 (magic wand), 16 (curves), 17 (levels),       *
 *  18 (auto palette), 19 (color blind sim), 22 (style presets),       *
 *  23 (repeat pattern), 25 (version compare)                          *
 * ------------------------------------------------------------------ */

/* ---- Item 16: Curves Adjustment --------------------------------- */

export interface CurvePoint { x: number; y: number }

/**
 * Build a 256-entry lookup table from cubic spline control points.
 * Used for curves adjustment (Photoshop-style RGB curves).
 */
export function buildCurveLUT(points: CurvePoint[]): Uint8Array {
  const lut = new Uint8Array(256);
  if (points.length < 2) {
    for (let i = 0; i < 256; i++) lut[i] = i;
    return lut;
  }

  // Sort by x
  const sorted = [...points].sort((a, b) => a.x - b.x);

  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    // Find the two surrounding control points
    let p0 = sorted[0], p1 = sorted[sorted.length - 1];
    for (let j = 0; j < sorted.length - 1; j++) {
      if (t >= sorted[j].x && t <= sorted[j + 1].x) {
        p0 = sorted[j];
        p1 = sorted[j + 1];
        break;
      }
    }
    // Linear interpolation between control points
    const range = p1.x - p0.x;
    const local = range > 0 ? (t - p0.x) / range : 0;
    // Smooth cubic interpolation (smoothstep)
    const smooth = local * local * (3 - 2 * local);
    const value = p0.y + (p1.y - p0.y) * smooth;
    lut[i] = Math.max(0, Math.min(255, Math.round(value * 255)));
  }
  return lut;
}

/**
 * Apply curves LUT to ImageData (separate LUTs per channel).
 */
export function applyCurves(
  imageData: ImageData,
  rLut: Uint8Array, gLut: Uint8Array, bLut: Uint8Array,
): void {
  const d = imageData.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i]     = rLut[d[i]];
    d[i + 1] = gLut[d[i + 1]];
    d[i + 2] = bLut[d[i + 2]];
  }
}

/* ---- Item 17: Levels Adjustment --------------------------------- */

/**
 * Apply levels adjustment to ImageData.
 * @param black - Input black point (0-255)
 * @param gamma - Midtone gamma (0.1-10, 1.0 = neutral)
 * @param white - Input white point (0-255)
 */
export function applyLevels(
  imageData: ImageData,
  black: number, gamma: number, white: number,
  channel: "rgb" | "r" | "g" | "b" = "rgb",
): void {
  const d = imageData.data;
  const range = Math.max(1, white - black);
  const invGamma = 1 / gamma;

  // Build LUT for speed
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    const normalized = Math.max(0, Math.min(1, (i - black) / range));
    lut[i] = Math.round(Math.pow(normalized, invGamma) * 255);
  }

  const channels = channel === "rgb" ? [0, 1, 2] : channel === "r" ? [0] : channel === "g" ? [1] : [2];
  for (let i = 0; i < d.length; i += 4) {
    for (const c of channels) {
      d[i + c] = lut[d[i + c]];
    }
  }
}

/* ---- Item 18: Auto Palette from Image --------------------------- */

/**
 * Extract dominant colors from image data using k-means clustering.
 * @param imageData - Source image data (will be sampled)
 * @param k - Number of colors to extract (default 6)
 * @returns Array of hex color strings sorted by prominence
 */
export function extractPalette(imageData: ImageData, k = 6): string[] {
  const d = imageData.data;
  const w = imageData.width;
  const h = imageData.height;

  // Sample every 10th pixel for performance
  const samples: [number, number, number][] = [];
  for (let y = 0; y < h; y += 3) {
    for (let x = 0; x < w; x += 3) {
      const i = (y * w + x) * 4;
      if (d[i + 3] < 128) continue; // skip transparent
      samples.push([d[i], d[i + 1], d[i + 2]]);
    }
  }
  if (samples.length < k) return [];

  // Initialize centroids randomly from samples
  const centroids: [number, number, number][] = [];
  const used = new Set<number>();
  while (centroids.length < k) {
    const idx = Math.floor(Math.random() * samples.length);
    if (!used.has(idx)) {
      used.add(idx);
      centroids.push([...samples[idx]]);
    }
  }

  // K-means iterations
  const assignments = new Uint16Array(samples.length);
  for (let iter = 0; iter < 15; iter++) {
    // Assign samples to nearest centroid
    for (let i = 0; i < samples.length; i++) {
      let minDist = Infinity;
      for (let c = 0; c < k; c++) {
        const dr = samples[i][0] - centroids[c][0];
        const dg = samples[i][1] - centroids[c][1];
        const db = samples[i][2] - centroids[c][2];
        const dist = dr * dr + dg * dg + db * db;
        if (dist < minDist) { minDist = dist; assignments[i] = c; }
      }
    }
    // Update centroids
    const sums: number[][] = Array.from({ length: k }, () => [0, 0, 0, 0]);
    for (let i = 0; i < samples.length; i++) {
      const c = assignments[i];
      sums[c][0] += samples[i][0];
      sums[c][1] += samples[i][1];
      sums[c][2] += samples[i][2];
      sums[c][3]++;
    }
    for (let c = 0; c < k; c++) {
      if (sums[c][3] > 0) {
        centroids[c][0] = sums[c][0] / sums[c][3];
        centroids[c][1] = sums[c][1] / sums[c][3];
        centroids[c][2] = sums[c][2] / sums[c][3];
      }
    }
  }

  // Count cluster sizes for sorting by prominence
  const counts = new Array(k).fill(0);
  for (let i = 0; i < samples.length; i++) counts[assignments[i]]++;

  // Sort by prominence and convert to hex
  return centroids
    .map((c, i) => ({ r: Math.round(c[0]), g: Math.round(c[1]), b: Math.round(c[2]), count: counts[i] }))
    .sort((a, b) => b.count - a.count)
    .map(({ r, g, b }) => `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`);
}

/* ---- Item 19: Color Blind Simulation ----------------------------- */

/**
 * Color vision deficiency simulation matrices.
 * Based on Brettel/Viénot transformation for accurate simulation.
 */
const CVD_MATRICES: Record<string, number[]> = {
  // Protanopia (no red cones)
  protanopia: [
    0.567, 0.433, 0.000,
    0.558, 0.442, 0.000,
    0.000, 0.242, 0.758,
  ],
  // Deuteranopia (no green cones)
  deuteranopia: [
    0.625, 0.375, 0.000,
    0.700, 0.300, 0.000,
    0.000, 0.300, 0.700,
  ],
  // Tritanopia (no blue cones)
  tritanopia: [
    0.950, 0.050, 0.000,
    0.000, 0.433, 0.567,
    0.000, 0.475, 0.525,
  ],
};

export type CVDType = "protanopia" | "deuteranopia" | "tritanopia";

/**
 * Apply color blindness simulation to ImageData.
 */
export function applyColorBlindSim(imageData: ImageData, type: CVDType): void {
  const m = CVD_MATRICES[type];
  if (!m) return;
  const d = imageData.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    d[i]     = Math.min(255, Math.round(m[0] * r + m[1] * g + m[2] * b));
    d[i + 1] = Math.min(255, Math.round(m[3] * r + m[4] * g + m[5] * b));
    d[i + 2] = Math.min(255, Math.round(m[6] * r + m[7] * g + m[8] * b));
  }
}

/* ---- Item 22: Style Presets ------------------------------------- */

export interface StylePreset {
  name: string;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  blendMode?: string;
  dropShadow?: { offsetX: number; offsetY: number; blur: number; color: string } | null;
  glowEffect?: { blur: number; color: string } | null;
}

const STYLE_STORAGE_KEY = "zomieks_style_presets";

export function saveStylePreset(preset: StylePreset): void {
  const existing = loadStylePresets();
  existing.push(preset);
  localStorage.setItem(STYLE_STORAGE_KEY, JSON.stringify(existing));
}

export function loadStylePresets(): StylePreset[] {
  try {
    return JSON.parse(localStorage.getItem(STYLE_STORAGE_KEY) || "[]");
  } catch { return []; }
}

export function deleteStylePreset(name: string): void {
  const existing = loadStylePresets().filter((p) => p.name !== name);
  localStorage.setItem(STYLE_STORAGE_KEY, JSON.stringify(existing));
}

/* ---- Item 23: Repeat Pattern Generator -------------------------- */

/**
 * Generate a seamless tiling pattern from a source canvas region.
 * @param source - Source canvas with the pattern element
 * @param tileW - Tile width
 * @param tileH - Tile height
 * @param cols - Number of columns
 * @param rows - Number of rows
 * @param offset - Brick offset (0=grid, 0.5=half-drop)
 */
export function generateRepeatPattern(
  source: HTMLCanvasElement | OffscreenCanvas,
  tileW: number, tileH: number,
  cols: number, rows: number,
  offset = 0,
  gap = 0,
): HTMLCanvasElement {
  const outW = cols * (tileW + gap);
  const outH = rows * (tileH + gap);
  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d")!;

  for (let row = 0; row < rows; row++) {
    const rowOffset = row % 2 === 1 ? offset * (tileW + gap) : 0;
    for (let col = 0; col < cols; col++) {
      const x = col * (tileW + gap) + rowOffset;
      const y = row * (tileH + gap);
      ctx.drawImage(source as HTMLCanvasElement, x, y, tileW, tileH);
    }
  }

  return canvas;
}

/* ---- Item 20: Image Trace (simplified edge detection) ----------- */

/**
 * Basic edge detection using Sobel operator.
 * Returns a binary edge image as ImageData.
 */
export function detectEdges(imageData: ImageData, threshold = 50): ImageData {
  const w = imageData.width;
  const h = imageData.height;
  const src = imageData.data;
  const out = new ImageData(w, h);
  const d = out.data;

  // Convert to grayscale and apply Sobel
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const getGray = (px: number, py: number) => {
        const i = (py * w + px) * 4;
        return 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2];
      };

      // Sobel X
      const gx = -getGray(x - 1, y - 1) + getGray(x + 1, y - 1)
        - 2 * getGray(x - 1, y) + 2 * getGray(x + 1, y)
        - getGray(x - 1, y + 1) + getGray(x + 1, y + 1);

      // Sobel Y
      const gy = -getGray(x - 1, y - 1) - 2 * getGray(x, y - 1) - getGray(x + 1, y - 1)
        + getGray(x - 1, y + 1) + 2 * getGray(x, y + 1) + getGray(x + 1, y + 1);

      const mag = Math.sqrt(gx * gx + gy * gy);
      const i = (y * w + x) * 4;
      const isEdge = mag > threshold ? 255 : 0;
      d[i] = isEdge;
      d[i + 1] = isEdge;
      d[i + 2] = isEdge;
      d[i + 3] = 255;
    }
  }
  return out;
}

/* ---- Item 30: Ruler / Dimension Annotations --------------------- */

export interface DimensionAnnotation {
  id: string;
  x1: number; y1: number;
  x2: number; y2: number;
  label?: string;
}

/**
 * Render a dimension annotation line with arrowheads and measurement label.
 */
export function renderDimensionLine(
  ctx: CanvasRenderingContext2D,
  ann: DimensionAnnotation,
  pxPerMm: number,
): void {
  const { x1, y1, x2, y2 } = ann;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.sqrt(dx * dx + dy * dy);
  const angle = Math.atan2(dy, dx);
  const mmLen = len / pxPerMm;
  const label = ann.label ?? `${mmLen.toFixed(1)} mm`;

  ctx.save();
  ctx.strokeStyle = "#e11d48";
  ctx.fillStyle = "#e11d48";
  ctx.lineWidth = 1;
  ctx.font = "bold 10px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";

  // Main line
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  // Arrowheads
  const arrowLen = 6;
  for (const [px, py, dir] of [[x1, y1, 1], [x2, y2, -1]] as const) {
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(
      px + dir * arrowLen * Math.cos(angle - 0.4),
      py + dir * arrowLen * Math.sin(angle - 0.4),
    );
    ctx.moveTo(px, py);
    ctx.lineTo(
      px + dir * arrowLen * Math.cos(angle + 0.4),
      py + dir * arrowLen * Math.sin(angle + 0.4),
    );
    ctx.stroke();
  }

  // Label at midpoint
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  ctx.save();
  ctx.translate(mx, my);
  const textAngle = angle > Math.PI / 2 || angle < -Math.PI / 2 ? angle + Math.PI : angle;
  ctx.rotate(textAngle);
  ctx.fillText(label, 0, -4);
  ctx.restore();

  ctx.restore();
}
