/* ------------------------------------------------------------------ *
 *  Print Quality Utilities — items 16-30                               *
 *  Performance, color accuracy, and export delivery tools              *
 * ------------------------------------------------------------------ */

/* ================================================================== *
 *  ITEM 17: Dirty Rectangle Tracking                                   *
 * ================================================================== */

export interface DirtyRect {
  x: number; y: number; w: number; h: number;
}

/** Merge a list of dirty rects into the minimum bounding rect. */
export function mergeDirtyRects(rects: DirtyRect[]): DirtyRect | null {
  if (rects.length === 0) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const r of rects) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.w);
    maxY = Math.max(maxY, r.y + r.h);
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/** Check if two rects overlap. */
export function rectsOverlap(a: DirtyRect, b: DirtyRect): boolean {
  return !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
}

/* ================================================================== *
 *  ITEM 21: OKLab Perceptual Color Interpolation                       *
 * ================================================================== */

/** Convert sRGB (0-1) to linear RGB. */
function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Convert linear RGB to sRGB (0-1). */
function linearToSrgb(c: number): number {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

/** Convert sRGB hex to OKLab [L, a, b]. */
export function hexToOklab(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;

  const lr = srgbToLinear(r), lg = srgbToLinear(g), lb = srgbToLinear(b);

  const l_ = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m_ = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s_ = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

  return [
    0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_,
  ];
}

/** Convert OKLab [L, a, b] to sRGB hex. */
export function oklabToHex(L: number, a: number, b: number): string {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const r = Math.max(0, Math.min(1, linearToSrgb(+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)));
  const g = Math.max(0, Math.min(1, linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)));
  const bl = Math.max(0, Math.min(1, linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)));

  const toHex = (v: number) => Math.round(v * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(bl)}`;
}

/**
 * Interpolate between two hex colors in OKLab space.
 * Produces perceptually uniform transitions (no muddy browns).
 */
export function interpolateOklab(hex1: string, hex2: string, t: number): string {
  const [L1, a1, b1] = hexToOklab(hex1);
  const [L2, a2, b2] = hexToOklab(hex2);
  return oklabToHex(
    L1 + (L2 - L1) * t,
    a1 + (a2 - a1) * t,
    b1 + (b2 - b1) * t,
  );
}

/* ================================================================== *
 *  ITEM 23: Gamut Warning Overlay                                      *
 * ================================================================== */

/**
 * Generate a gamut warning overlay — highlights pixels that will shift
 * color when converted from RGB to CMYK and back.
 * Red overlay = out-of-gamut (will look different in print).
 */
export function generateGamutWarning(imageData: ImageData): ImageData {
  const w = imageData.width;
  const h = imageData.height;
  const src = imageData.data;
  const out = new ImageData(w, h);
  const d = out.data;

  for (let i = 0; i < src.length; i += 4) {
    const r = src[i], g = src[i + 1], b = src[i + 2];

    // Convert to CMYK and back
    const k = 1 - Math.max(r, g, b) / 255;
    if (k >= 1) { d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 0; continue; }
    const invK = 255 / (1 - k);
    const c = (1 - r / 255 - k) * invK;
    const m = (1 - g / 255 - k) * invK;
    const y = (1 - b / 255 - k) * invK;

    // Convert back to RGB
    const r2 = Math.round((1 - c / 255) * (1 - k) * 255);
    const g2 = Math.round((1 - m / 255) * (1 - k) * 255);
    const b2 = Math.round((1 - y / 255) * (1 - k) * 255);

    // Color difference
    const deltaE = Math.sqrt((r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2);

    if (deltaE > 10) {
      // Out of gamut — show red overlay with intensity proportional to delta
      const alpha = Math.min(180, Math.round(deltaE * 3));
      d[i] = 255; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = alpha;
    } else {
      d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 0; // transparent
    }
  }
  return out;
}

/* ================================================================== *
 *  ITEM 24: Ink Coverage Heatmap                                       *
 * ================================================================== */

/**
 * Generate an ink coverage heatmap overlay.
 * Green = safe (<250% TAC), yellow = caution (250-300%), red = danger (>300%).
 */
export function generateInkHeatmap(imageData: ImageData): ImageData {
  const w = imageData.width;
  const h = imageData.height;
  const src = imageData.data;
  const out = new ImageData(w, h);
  const d = out.data;

  for (let i = 0; i < src.length; i += 4) {
    const r = src[i] / 255, g = src[i + 1] / 255, b = src[i + 2] / 255;
    const k = 1 - Math.max(r, g, b);
    if (k >= 1) { d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 100; continue; }
    const invK = 1 / (1 - k);
    const c = (1 - r - k) * invK;
    const m = (1 - g - k) * invK;
    const y = (1 - b - k) * invK;
    const tac = (c + m + y + k) * 100;

    if (tac > 300) {
      d[i] = 255; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 120; // red
    } else if (tac > 250) {
      d[i] = 255; d[i + 1] = 200; d[i + 2] = 0; d[i + 3] = 80; // yellow
    } else {
      d[i] = 0; d[i + 1] = 200; d[i + 2] = 0; d[i + 3] = 30; // green (subtle)
    }
  }
  return out;
}

/* ================================================================== *
 *  ITEM 25: White Underbase Preview                                    *
 * ================================================================== */

/**
 * Simulate white underbase printing for dark garments.
 * On dark fabric, white ink is printed first as a base layer, then
 * CMYK colors on top. This function simulates how the design will
 * look with the underbase opacity applied.
 *
 * @param designData - Design image data
 * @param garmentColor - Hex color of the garment
 * @param underbaseOpacity - White underbase opacity (0-1, typical 0.85)
 */
export function simulateWhiteUnderbase(
  designData: ImageData,
  garmentColor: string,
  underbaseOpacity = 0.85,
): ImageData {
  const d = designData.data;
  const gr = parseInt(garmentColor.slice(1, 3), 16);
  const gg = parseInt(garmentColor.slice(3, 5), 16);
  const gb = parseInt(garmentColor.slice(5, 7), 16);

  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255; // design alpha
    if (a < 0.01) continue; // transparent pixel — garment shows through

    // White underbase layer: garment → white (at underbaseOpacity) → design color
    const whiteR = gr + (255 - gr) * underbaseOpacity;
    const whiteG = gg + (255 - gg) * underbaseOpacity;
    const whiteB = gb + (255 - gb) * underbaseOpacity;

    // Design ink on top of white underbase
    d[i]     = Math.round(whiteR * (1 - a) + d[i] * a);
    d[i + 1] = Math.round(whiteG * (1 - a) + d[i + 1] * a);
    d[i + 2] = Math.round(whiteB * (1 - a) + d[i + 2] * a);
    d[i + 3] = 255; // fully opaque after compositing
  }
  return designData;
}

/* ================================================================== *
 *  ITEM 27: Trapping (spread/choke for adjacent colors)                *
 * ================================================================== */

/**
 * Apply basic trapping (spread) to prevent white gaps between adjacent colors.
 * Dilates colored regions by 1px to create overlap at boundaries.
 * This is critical for offset printing where registration isn't perfect.
 */
export function applyTrapping(imageData: ImageData, spreadPx = 1): ImageData {
  const w = imageData.width;
  const h = imageData.height;
  const src = new Uint8ClampedArray(imageData.data);
  const d = imageData.data;

  for (let y = spreadPx; y < h - spreadPx; y++) {
    for (let x = spreadPx; x < w - spreadPx; x++) {
      const ci = (y * w + x) * 4;
      if (src[ci + 3] > 200) continue; // already opaque — no trapping needed

      // Check if any neighbor has color (spread into this empty pixel)
      let found = false;
      let bestR = 0, bestG = 0, bestB = 0, bestA = 0;
      for (let dy = -spreadPx; dy <= spreadPx && !found; dy++) {
        for (let dx = -spreadPx; dx <= spreadPx && !found; dx++) {
          if (dx === 0 && dy === 0) continue;
          const ni = ((y + dy) * w + (x + dx)) * 4;
          if (src[ni + 3] > 200) {
            bestR = src[ni]; bestG = src[ni + 1]; bestB = src[ni + 2]; bestA = src[ni + 3];
            found = true;
          }
        }
      }

      if (found && src[ci + 3] < 50) {
        // Spread: fill this edge pixel with neighbor's color at reduced alpha
        d[ci] = bestR; d[ci + 1] = bestG; d[ci + 2] = bestB;
        d[ci + 3] = Math.round(bestA * 0.5); // 50% alpha for soft trap
      }
    }
  }
  return imageData;
}

/* ================================================================== *
 *  ITEM 20: IndexedDB Bitmap Cache (session persistence)               *
 * ================================================================== */

const IDB_NAME = "zomieks_bitmap_cache";
const IDB_STORE = "bitmaps";

/** Store a decoded bitmap blob in IndexedDB for cross-session reuse. */
export async function cacheBitmapToIDB(key: string, blob: Blob): Promise<void> {
  try {
    const db = await openIDB();
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put({ key, blob, timestamp: Date.now() }, key);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch { /* IndexedDB unavailable — skip caching */ }
}

/** Retrieve a cached bitmap blob from IndexedDB. */
export async function getCachedBitmapFromIDB(key: string): Promise<Blob | null> {
  try {
    const db = await openIDB();
    const tx = db.transaction(IDB_STORE, "readonly");
    const result = await new Promise<{ blob: Blob } | undefined>((resolve, reject) => {
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result?.blob ?? null;
  } catch { return null; }
}

function openIDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(IDB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/* ================================================================== *
 *  ITEM 28: Vector-preserving export helpers                           *
 * ================================================================== */

/**
 * Serialize design objects to SVG string for vector-accurate export.
 * Maintains path/text data as vectors instead of rasterizing.
 */
export function designToSVG(
  objects: Array<{ type: string; x: number; y: number; width: number; height: number;
    scaleX: number; scaleY: number; rotation: number; visible: boolean;
    fill?: string; stroke?: string; strokeWidth?: number; text?: string;
    fontFamily?: string; fontSize?: number; svgPath?: string; shapeType?: string }>,
  viewBox: { x: number; y: number; width: number; height: number },
): string {
  const sorted = [...objects].filter(o => o.visible).sort((a, b) => 0); // preserve order

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}">\n`;

  for (const obj of sorted) {
    const transform = `translate(${obj.x},${obj.y}) rotate(${(obj.rotation * 180 / Math.PI).toFixed(2)}) scale(${obj.scaleX},${obj.scaleY})`;

    if (obj.type === "text" && obj.text) {
      svg += `  <text transform="${transform}" font-family="${obj.fontFamily ?? 'sans-serif'}" font-size="${obj.fontSize ?? 24}" fill="${obj.fill ?? '#000'}" text-anchor="middle" dominant-baseline="central">${escapeXml(obj.text)}</text>\n`;
    } else if (obj.type === "shape" && obj.svgPath) {
      svg += `  <g transform="${transform}"><path d="${obj.svgPath}" fill="${obj.fill ?? '#000'}" stroke="${obj.stroke ?? 'none'}" stroke-width="${obj.strokeWidth ?? 0}" /></g>\n`;
    } else if (obj.type === "shape" && obj.shapeType === "rectangle") {
      svg += `  <rect transform="${transform}" x="${-obj.width/2}" y="${-obj.height/2}" width="${obj.width}" height="${obj.height}" fill="${obj.fill ?? '#000'}" stroke="${obj.stroke ?? 'none'}" stroke-width="${obj.strokeWidth ?? 0}" />\n`;
    } else if (obj.type === "shape" && obj.shapeType === "circle") {
      svg += `  <ellipse transform="${transform}" rx="${obj.width/2}" ry="${obj.height/2}" fill="${obj.fill ?? '#000'}" stroke="${obj.stroke ?? 'none'}" stroke-width="${obj.strokeWidth ?? 0}" />\n`;
    }
  }

  svg += `</svg>`;
  return svg;
}

function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
