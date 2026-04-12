/* ------------------------------------------------------------------ *
 *  Professional Export — Items 21-30                                   *
 *  Multi-profile color chain, font embedding, color separation,       *
 *  halftone separation, auto-bleed, spot colors, layered TIFF,        *
 *  ISO marks, TIFF LZW, multi-page PDF                               *
 * ------------------------------------------------------------------ */

/* ================================================================== *
 *  ITEM 21: Multi-Profile Color Chain                                  *
 * ================================================================== */

/**
 * Convert sRGB → AdobeRGB → CMYK with perceptual intent.
 * Wider gamut chain produces more saturated print output than direct sRGB→CMYK.
 */
export function srgbToAdobeRgb(r: number, g: number, b: number): [number, number, number] {
  // sRGB → linear
  const toLinear = (c: number): number => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const rL = toLinear(r / 255);
  const gL = toLinear(g / 255);
  const bL = toLinear(b / 255);

  // sRGB linear → AdobeRGB linear via matrix
  const arR = 1.398 * rL - 0.398 * bL;
  const arG = gL;
  const arB = bL;

  // AdobeRGB linear → AdobeRGB (gamma 2.2)
  const toAdobeRgb = (c: number): number => Math.max(0, Math.min(1, Math.pow(c, 1 / 2.2)));
  return [toAdobeRgb(arR) * 255, toAdobeRgb(arG) * 255, toAdobeRgb(arB) * 255];
}

/**
 * AdobeRGB → CMYK with perceptual rendering intent.
 * UCR (undercolor removal) reduces total ink coverage.
 */
export function adobeRgbToCmykPerceptual(
  r: number, g: number, b: number,
  ucrAmount: number = 0.3,
): [number, number, number, number] {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  let k = 1 - Math.max(rn, gn, bn);
  if (k >= 1) return [0, 0, 0, 1];

  const invK = 1 / (1 - k);
  let c = (1 - rn - k) * invK;
  let m = (1 - gn - k) * invK;
  let y = (1 - bn - k) * invK;

  // UCR: reduce CMY in dark areas where K dominates
  const removal = ucrAmount * k;
  c = Math.max(0, c - removal);
  m = Math.max(0, m - removal);
  y = Math.max(0, y - removal);

  // Perceptual intent: compress gamut to match printable range
  const gamutCompress = 0.92;
  return [c * gamutCompress, m * gamutCompress, y * gamutCompress, k];
}

/**
 * Full sRGB → AdobeRGB → CMYK chain for a pixel.
 */
export function chainSrgbToCmyk(r: number, g: number, b: number): [number, number, number, number] {
  const [ar, ag, ab] = srgbToAdobeRgb(r, g, b);
  return adobeRgbToCmykPerceptual(ar, ag, ab);
}

/**
 * Apply full color chain to ImageData in-place.
 * Returns 4-channel CMYK Uint8Array.
 */
export function imageDataToChainedCmyk(imgData: ImageData): Uint8Array {
  const d = imgData.data;
  const pixelCount = imgData.width * imgData.height;
  const cmyk = new Uint8Array(pixelCount * 4);

  for (let i = 0; i < pixelCount; i++) {
    const si = i * 4;
    const [c, m, y, k] = chainSrgbToCmyk(d[si], d[si + 1], d[si + 2]);
    const di = i * 4;
    cmyk[di] = Math.round(c * 255);
    cmyk[di + 1] = Math.round(m * 255);
    cmyk[di + 2] = Math.round(y * 255);
    cmyk[di + 3] = Math.round(k * 255);
  }
  return cmyk;
}

/* ================================================================== *
 *  ITEM 23: Color Separation for Screen Printing                       *
 * ================================================================== */

export interface ColorPlate {
  name: string; // "Cyan", "Magenta", "Yellow", "Black", or spot color name
  /** Grayscale canvas representing ink density (white=no ink, black=full ink) */
  canvas: HTMLCanvasElement;
}

/**
 * Split a CMYK design into 4 grayscale plates (one per ink).
 * Each plate is ready to burn to a screen.
 */
export function generateCmykPlates(
  source: HTMLCanvasElement,
): ColorPlate[] {
  const w = source.width;
  const h = source.height;
  const ctx = source.getContext("2d")!;
  const imgData = ctx.getImageData(0, 0, w, h);
  const cmykData = imageDataToChainedCmyk(imgData);

  const plates: ColorPlate[] = [];
  const plateNames = ["Cyan", "Magenta", "Yellow", "Black"];

  for (let ch = 0; ch < 4; ch++) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const pCtx = canvas.getContext("2d")!;
    const plateData = pCtx.createImageData(w, h);
    const pd = plateData.data;

    for (let i = 0; i < w * h; i++) {
      const density = cmykData[i * 4 + ch];
      // Invert: white = no ink, black = full ink
      const gray = 255 - density;
      pd[i * 4] = gray;
      pd[i * 4 + 1] = gray;
      pd[i * 4 + 2] = gray;
      pd[i * 4 + 3] = 255;
    }
    pCtx.putImageData(plateData, 0, 0);
    plates.push({ name: plateNames[ch], canvas });
  }

  return plates;
}

/**
 * Generate spot color plate from specific RGB color match.
 * Useful for Pantone references in 2-3 color prints.
 */
export function generateSpotColorPlate(
  source: HTMLCanvasElement,
  targetColor: { r: number; g: number; b: number },
  tolerance: number = 30,
  name: string = "Spot",
): ColorPlate {
  const w = source.width;
  const h = source.height;
  const ctx = source.getContext("2d")!;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const pCtx = canvas.getContext("2d")!;
  const plateData = pCtx.createImageData(w, h);
  const pd = plateData.data;

  const tolSq = tolerance * tolerance * 3;

  for (let i = 0; i < w * h; i++) {
    const idx = i * 4;
    const dr = d[idx] - targetColor.r;
    const dg = d[idx + 1] - targetColor.g;
    const db = d[idx + 2] - targetColor.b;
    const distSq = dr * dr + dg * dg + db * db;

    // Match = black, non-match = white
    let gray = 255;
    if (distSq < tolSq) {
      const match = 1 - distSq / tolSq;
      gray = Math.round(255 * (1 - match));
    }
    pd[idx] = gray;
    pd[idx + 1] = gray;
    pd[idx + 2] = gray;
    pd[idx + 3] = 255;
  }
  pCtx.putImageData(plateData, 0, 0);
  return { name, canvas };
}

/* ================================================================== *
 *  ITEM 24: Halftone Separation                                        *
 * ================================================================== */

/**
 * Convert a grayscale plate to halftone pattern.
 * Each ink plate gets its own angle to prevent moiré patterns.
 * Standard angles: C=15°, M=75°, Y=90°, K=45°
 */
export function halftoneScreenPlate(
  plate: ColorPlate,
  angleDeg: number,
  lpi: number = 45, // lines per inch
  dpi: number = 300,
): HTMLCanvasElement {
  const w = plate.canvas.width;
  const h = plate.canvas.height;
  const ctx = plate.canvas.getContext("2d")!;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const octx = out.getContext("2d")!;
  octx.fillStyle = "#fff";
  octx.fillRect(0, 0, w, h);
  octx.fillStyle = "#000";

  const spacing = dpi / lpi;
  const angleRad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);

  // Iterate rotated grid
  for (let gy = -h; gy < h * 2; gy += spacing) {
    for (let gx = -w; gx < w * 2; gx += spacing) {
      const x = Math.round(gx * cos - gy * sin);
      const y = Math.round(gx * sin + gy * cos);
      if (x < 0 || x >= w || y < 0 || y >= h) continue;

      const idx = (y * w + x) * 4;
      // Plate is inverted (white=no ink), so darkness = 255 - value
      const darkness = (255 - d[idx]) / 255;
      const dotRadius = (darkness * spacing) / 2;

      if (dotRadius > 0.3) {
        octx.beginPath();
        octx.arc(x, y, dotRadius, 0, Math.PI * 2);
        octx.fill();
      }
    }
  }

  return out;
}

/**
 * Standard CMYK halftone angles (prevents moiré patterns).
 */
export const CMYK_HALFTONE_ANGLES: Record<string, number> = {
  Cyan: 15,
  Magenta: 75,
  Yellow: 0,
  Black: 45,
};

/* ================================================================== *
 *  ITEM 25: Auto-Bleed Generation                                      *
 * ================================================================== */

/**
 * Auto-generate bleed area by extending edge pixels outward.
 * @param bleedPx - Bleed size in pixels (3mm at 300 DPI ≈ 36px)
 * @param method - "stretch" (mirror edge pixels) | "mirror" (reflect edge) | "color" (solid fill)
 */
export function autoBleed(
  source: HTMLCanvasElement,
  bleedPx: number = 36,
  method: "stretch" | "mirror" | "color" = "stretch",
  fillColor: string = "#ffffff",
): HTMLCanvasElement {
  const srcW = source.width;
  const srcH = source.height;
  const outW = srcW + bleedPx * 2;
  const outH = srcH + bleedPx * 2;

  const out = document.createElement("canvas");
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext("2d")!;

  // Fill entire area with background color first
  ctx.fillStyle = fillColor;
  ctx.fillRect(0, 0, outW, outH);

  // Place original in center
  ctx.drawImage(source, bleedPx, bleedPx);

  if (method === "stretch") {
    // Extend edge pixels outward
    // Top edge
    ctx.drawImage(source, 0, 0, srcW, 1, bleedPx, 0, srcW, bleedPx);
    // Bottom edge
    ctx.drawImage(source, 0, srcH - 1, srcW, 1, bleedPx, srcH + bleedPx, srcW, bleedPx);
    // Left edge
    ctx.drawImage(source, 0, 0, 1, srcH, 0, bleedPx, bleedPx, srcH);
    // Right edge
    ctx.drawImage(source, srcW - 1, 0, 1, srcH, srcW + bleedPx, bleedPx, bleedPx, srcH);
    // Corners (stretched from corner pixel)
    ctx.drawImage(source, 0, 0, 1, 1, 0, 0, bleedPx, bleedPx);
    ctx.drawImage(source, srcW - 1, 0, 1, 1, srcW + bleedPx, 0, bleedPx, bleedPx);
    ctx.drawImage(source, 0, srcH - 1, 1, 1, 0, srcH + bleedPx, bleedPx, bleedPx);
    ctx.drawImage(source, srcW - 1, srcH - 1, 1, 1, srcW + bleedPx, srcH + bleedPx, bleedPx, bleedPx);
  } else if (method === "mirror") {
    // Mirror edges
    ctx.save();
    // Top
    ctx.scale(1, -1);
    ctx.drawImage(source, 0, 0, srcW, bleedPx, bleedPx, -bleedPx, srcW, bleedPx);
    ctx.restore();
    // Bottom
    ctx.save();
    ctx.scale(1, -1);
    ctx.drawImage(source, 0, srcH - bleedPx, srcW, bleedPx, bleedPx, -(srcH + bleedPx + bleedPx), srcW, bleedPx);
    ctx.restore();
  }

  return out;
}

/* ================================================================== *
 *  ITEM 28: ISO-Standard Crop Marks                                    *
 * ================================================================== */

export interface IsoCropMarksOptions {
  /** Offset from trim in mm (ISO 216 spec: 3mm) */
  offsetMm?: number;
  /** Mark length in mm (ISO spec: 5mm) */
  lengthMm?: number;
  /** Line width in points (ISO spec: 0.25pt) */
  widthPt?: number;
  /** DPI of the output canvas */
  dpi?: number;
}

/**
 * Render ISO 216/12647 compliant crop marks on a canvas.
 * Professional print standard with exact measurements.
 */
export function renderIsoCropMarks(
  ctx: CanvasRenderingContext2D,
  trimX: number, trimY: number, trimW: number, trimH: number,
  options: IsoCropMarksOptions = {},
): void {
  const { offsetMm = 3, lengthMm = 5, widthPt = 0.25, dpi = 300 } = options;
  const mmToPx = dpi / 25.4;
  const ptToPx = dpi / 72;

  const offset = offsetMm * mmToPx;
  const length = lengthMm * mmToPx;
  const lineWidth = widthPt * ptToPx;

  ctx.save();
  ctx.strokeStyle = "#000";
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "butt";

  const x1 = trimX, y1 = trimY;
  const x2 = trimX + trimW, y2 = trimY + trimH;

  // Top-left corner marks
  ctx.beginPath();
  // Horizontal mark
  ctx.moveTo(x1 - offset - length, y1);
  ctx.lineTo(x1 - offset, y1);
  // Vertical mark
  ctx.moveTo(x1, y1 - offset - length);
  ctx.lineTo(x1, y1 - offset);
  ctx.stroke();

  // Top-right
  ctx.beginPath();
  ctx.moveTo(x2 + offset, y1);
  ctx.lineTo(x2 + offset + length, y1);
  ctx.moveTo(x2, y1 - offset - length);
  ctx.lineTo(x2, y1 - offset);
  ctx.stroke();

  // Bottom-left
  ctx.beginPath();
  ctx.moveTo(x1 - offset - length, y2);
  ctx.lineTo(x1 - offset, y2);
  ctx.moveTo(x1, y2 + offset);
  ctx.lineTo(x1, y2 + offset + length);
  ctx.stroke();

  // Bottom-right
  ctx.beginPath();
  ctx.moveTo(x2 + offset, y2);
  ctx.lineTo(x2 + offset + length, y2);
  ctx.moveTo(x2, y2 + offset);
  ctx.lineTo(x2, y2 + offset + length);
  ctx.stroke();

  ctx.restore();
}

/**
 * Render ISO 12647 color bar along edge for press calibration.
 * Contains: solid CMYK, 50% tints, 25% tints, grayscale ramp.
 */
export function renderIso12647ColorBar(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, width: number,
): void {
  const patchCount = 12;
  const patchW = width / patchCount;
  const patchH = patchW * 1.5;

  const patches: Array<[string, number]> = [
    ["#00ffff", 1], ["#ff00ff", 1], ["#ffff00", 1], ["#000000", 1], // solids
    ["#00ffff", 0.5], ["#ff00ff", 0.5], ["#ffff00", 0.5], ["#000000", 0.5], // 50%
    ["#000000", 0.25], ["#000000", 0.1], ["#7f7f7f", 1], ["#ffffff", 1], // K tints + grays
  ];

  ctx.save();
  for (let i = 0; i < patches.length; i++) {
    const [color, density] = patches[i];
    ctx.globalAlpha = density;
    ctx.fillStyle = color;
    ctx.fillRect(x + i * patchW, y, patchW, patchH);
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "#000";
  ctx.lineWidth = 0.5;
  ctx.strokeRect(x, y, width, patchH);
  ctx.restore();
}
