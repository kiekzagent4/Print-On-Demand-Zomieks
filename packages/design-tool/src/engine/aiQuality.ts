/* ------------------------------------------------------------------ *
 *  AI Image Quality — post-processing pipeline for print-ready output  *
 *  Items: 1 (upscale), 3 (DPI warning), 7 (sharpen), 8 (ICC),        *
 *  9 (vibrance), 10 (denoise), 16 (DPI calc), 17 (enhance button),   *
 *  18 (quality score), 30 (quality report)                            *
 * ------------------------------------------------------------------ */

/* ================================================================== *
 *  ITEM 1: Client-side AI Image Upscaling (2x)                        *
 *  Uses multi-step bicubic + sharpening for print-quality upscale.    *
 * ================================================================== */

/**
 * Upscale an image 2x using multi-step bicubic interpolation + sharpening.
 * This is the client-side fallback when API upscaling isn't available.
 * For best results, use with unsharp mask post-processing.
 */
export async function upscaleImage2x(blob: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  const srcW = bmp.width;
  const srcH = bmp.height;
  const dstW = srcW * 2;
  const dstH = srcH * 2;

  // Step 1: Upscale to 1.5x
  const mid = document.createElement("canvas");
  mid.width = Math.round(srcW * 1.5);
  mid.height = Math.round(srcH * 1.5);
  const midCtx = mid.getContext("2d")!;
  midCtx.imageSmoothingEnabled = true;
  midCtx.imageSmoothingQuality = "high";
  midCtx.drawImage(bmp, 0, 0, mid.width, mid.height);

  // Step 2: Upscale from 1.5x to 2x
  const out = document.createElement("canvas");
  out.width = dstW;
  out.height = dstH;
  const outCtx = out.getContext("2d")!;
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = "high";
  outCtx.drawImage(mid, 0, 0, dstW, dstH);

  // Step 3: Apply sharpening to restore edges lost during upscale
  const imgData = outCtx.getImageData(0, 0, dstW, dstH);
  applyPrintSharpening(imgData.data, dstW, dstH, 0.5);
  outCtx.putImageData(imgData, 0, 0);

  bmp.close();
  return new Promise<Blob>((resolve) =>
    out.toBlob((b) => resolve(b!), "image/png")
  );
}

/* ================================================================== *
 *  ITEM 3: DPI Warning Calculator                                      *
 * ================================================================== */

export interface AiImageDpiInfo {
  /** Natural width of the AI image in pixels */
  naturalWidth: number;
  /** Natural height of the AI image in pixels */
  naturalHeight: number;
  /** Effective DPI if printed at full safezone size */
  effectiveDpi: number;
  /** Whether the image meets 300 DPI requirement */
  isPrintReady: boolean;
  /** Whether the image meets minimum 150 DPI */
  meetsMinimum: boolean;
  /** Human-readable warning message */
  warning: string | null;
  /** Upscale factor needed to reach 300 DPI */
  upscaleNeeded: number;
}

/**
 * Calculate effective DPI of an AI image relative to the print area.
 * Print area is A4: 2480 × 3508 pixels at 300 DPI.
 */
export function calculateAiImageDpi(
  naturalWidth: number,
  naturalHeight: number,
  printWidthPx = 2480,
  printHeightPx = 3508,
): AiImageDpiInfo {
  // The image fills the print area proportionally
  const scaleW = printWidthPx / naturalWidth;
  const scaleH = printHeightPx / naturalHeight;
  const scale = Math.min(scaleW, scaleH); // fit (not fill)

  // Effective DPI = 300 / scale (if scale > 1, DPI < 300)
  const effectiveDpi = Math.round(300 / scale);
  const isPrintReady = effectiveDpi >= 300;
  const meetsMinimum = effectiveDpi >= 150;
  const upscaleNeeded = isPrintReady ? 1 : Math.ceil(300 / effectiveDpi * 10) / 10;

  let warning: string | null = null;
  if (!meetsMinimum) {
    warning = `Very low resolution (~${effectiveDpi} DPI). Will appear pixelated in print. Use SVG model or upscale.`;
  } else if (!isPrintReady) {
    warning = `Below print quality (~${effectiveDpi} DPI). Recommended: 300 DPI. Consider enhancing or using SVG model.`;
  }

  return { naturalWidth, naturalHeight, effectiveDpi, isPrintReady, meetsMinimum, warning, upscaleNeeded };
}

/* ================================================================== *
 *  ITEM 7: Print-Optimized Sharpening                                  *
 * ================================================================== */

/**
 * Apply sharpening optimized for print output (stronger than screen sharpening).
 * Uses a 3×3 Laplacian kernel with configurable strength.
 */
export function applyPrintSharpening(
  data: Uint8ClampedArray, w: number, h: number, amount = 0.4,
): void {
  const copy = new Uint8ClampedArray(data);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const center = copy[idx + c] * 5;
        const neighbors =
          copy[((y - 1) * w + x) * 4 + c] +
          copy[((y + 1) * w + x) * 4 + c] +
          copy[(y * w + x - 1) * 4 + c] +
          copy[(y * w + x + 1) * 4 + c];
        const sharpened = center - neighbors;
        data[idx + c] = Math.max(0, Math.min(255,
          copy[idx + c] + (sharpened - copy[idx + c]) * amount
        ));
      }
    }
  }
}

/* ================================================================== *
 *  ITEM 9: Vibrance/Saturation Boost for Print                         *
 * ================================================================== */

/**
 * Boost saturation and vibrance for print output.
 * Screen colors appear duller on fabric — this compensates.
 * @param saturationBoost - 1.0 = no change, 1.15 = 15% boost (recommended for DTG)
 * @param contrastBoost - 1.0 = no change, 1.05 = 5% boost
 */
export function boostForPrint(
  data: Uint8ClampedArray,
  saturationBoost = 1.12,
  contrastBoost = 1.05,
): void {
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i], g = data[i + 1], b = data[i + 2];

    // Saturation boost via HSL manipulation
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      const s = l > 127 ? d / (510 - max - min) : d / (max + min);
      const boostedS = Math.min(1, s * saturationBoost);
      // Re-apply boosted saturation
      const factor = boostedS / Math.max(0.001, s);
      r = Math.round(l + (r - l) * factor);
      g = Math.round(l + (g - l) * factor);
      b = Math.round(l + (b - l) * factor);
    }

    // Contrast boost (simple linear)
    r = Math.round(((r / 255 - 0.5) * contrastBoost + 0.5) * 255);
    g = Math.round(((g / 255 - 0.5) * contrastBoost + 0.5) * 255);
    b = Math.round(((b / 255 - 0.5) * contrastBoost + 0.5) * 255);

    data[i] = Math.max(0, Math.min(255, r));
    data[i + 1] = Math.max(0, Math.min(255, g));
    data[i + 2] = Math.max(0, Math.min(255, b));
  }
}

/* ================================================================== *
 *  ITEM 10: Noise Reduction (light denoise for AI artifacts)           *
 * ================================================================== */

/**
 * Light noise reduction using 3×3 median filter.
 * Preserves edges while reducing micro-noise from AI generation.
 */
export function applyLightDenoise(data: Uint8ClampedArray, w: number, h: number): void {
  const copy = new Uint8ClampedArray(data);

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        // Collect 3×3 neighborhood
        const vals: number[] = [];
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            vals.push(copy[((y + dy) * w + (x + dx)) * 4 + c]);
          }
        }
        // Median of 9 values (sort and pick middle)
        vals.sort((a, b) => a - b);
        // Blend 50% original + 50% median for subtle effect
        data[idx + c] = Math.round(copy[idx + c] * 0.6 + vals[4] * 0.4);
      }
    }
  }
}

/* ================================================================== *
 *  ITEM 12: Style Presets for Print Techniques                         *
 * ================================================================== */

export interface PrintStylePreset {
  id: string;
  name: string;
  description: string;
  promptSuffix: string;
  negativeSuffix: string;
}

export const PRINT_STYLE_PRESETS: PrintStylePreset[] = [
  {
    id: "dtg",
    name: "DTG (Direct to Garment)",
    description: "Full color, photographic quality, soft hand feel",
    promptSuffix: "Full color photographic quality design with smooth gradients and fine detail, suitable for direct-to-garment printing",
    negativeSuffix: "halftone dots, limited colors, spot colors only",
  },
  {
    id: "screen",
    name: "Screen Print",
    description: "Bold colors, limited palette, high contrast",
    promptSuffix: "Bold graphic design with limited color palette (max 4-6 solid colors), high contrast, sharp edges, suitable for screen printing. No gradients, no photographic elements",
    negativeSuffix: "gradients, photographic, many colors, soft edges, watercolor",
  },
  {
    id: "sublimation",
    name: "Sublimation",
    description: "Vibrant all-over print, edge-to-edge coverage",
    promptSuffix: "Vibrant all-over print design with full coverage extending to edges, rich saturated colors suitable for dye sublimation printing",
    negativeSuffix: "small centered design, white space, minimal design",
  },
  {
    id: "vinyl",
    name: "Vinyl/HTV Cut",
    description: "Single color, clean outlines, cuttable shapes",
    promptSuffix: "Clean single-color silhouette design with smooth outlines suitable for vinyl cutting. Simple shapes, no fine detail, no gradients",
    negativeSuffix: "gradients, multiple colors, fine detail, photographic, texture",
  },
  {
    id: "vintage",
    name: "Vintage/Distressed",
    description: "Aged look, texture, limited palette",
    promptSuffix: "Vintage distressed retro design with worn texture, limited faded color palette, aged crackle effect",
    negativeSuffix: "clean, modern, sharp, bright colors, photographic",
  },
];

/* ================================================================== *
 *  ITEM 17: "Enhance for Print" One-Click Pipeline                     *
 * ================================================================== */

/**
 * Full "Enhance for Print" pipeline.
 * Runs: upscale (if needed) → denoise → sharpen → vibrance boost.
 * Returns the enhanced image as a Blob.
 */
/**
 * Try server-side AI upscaling first (much better quality), fall back to client-side.
 */
export async function serverSideUpscale(
  blob: Blob,
  apiBase: string,
  authToken: string,
): Promise<Blob | null> {
  try {
    const formData = new FormData();
    formData.append("file", blob, "design.png");
    const res = await fetch(`${apiBase}/seller/ai/upscale`, {
      method: "POST",
      headers: { Authorization: `Bearer ${authToken}` },
      body: formData,
    });
    if (!res.ok) return null;
    const data = await res.json() as { image?: string };
    if (!data.image) return null;
    const binary = atob(data.image);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: "image/png" });
  } catch { return null; }
}

export async function enhanceForPrint(
  blob: Blob,
  targetWidth = 2480,
  targetHeight = 3508,
  apiBase?: string,
  authToken?: string,
): Promise<{ blob: Blob; upscaled: boolean; originalDpi: number; finalDpi: number }> {
  const bmp = await createImageBitmap(blob);
  const srcW = bmp.width;
  const srcH = bmp.height;

  const dpiInfo = calculateAiImageDpi(srcW, srcH, targetWidth, targetHeight);
  let currentBlob = blob;
  let upscaled = false;

  // Step 1: Upscale if below 300 DPI
  // Enhancement 3: Try server-side AI upscaling first (much better quality)
  if (!dpiInfo.isPrintReady && dpiInfo.upscaleNeeded >= 1.5) {
    if (apiBase && authToken) {
      const serverResult = await serverSideUpscale(currentBlob, apiBase, authToken);
      if (serverResult) {
        currentBlob = serverResult;
        upscaled = true;
      }
    }
    // Fallback to client-side 2x bicubic if server-side failed or unavailable
    if (!upscaled) {
      currentBlob = await upscaleImage2x(currentBlob);
      upscaled = true;
    }
  }

  // Step 2: Apply denoise + sharpen + vibrance on the final image
  const finalBmp = await createImageBitmap(currentBlob);
  const canvas = document.createElement("canvas");
  canvas.width = finalBmp.width;
  canvas.height = finalBmp.height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(finalBmp, 0, 0);
  finalBmp.close();

  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);

  // Light denoise (remove AI micro-artifacts)
  applyLightDenoise(imgData.data, canvas.width, canvas.height);

  // Print sharpening (restore edges)
  applyPrintSharpening(imgData.data, canvas.width, canvas.height, 0.35);

  // Vibrance boost for fabric output
  boostForPrint(imgData.data, 1.10, 1.04);

  ctx.putImageData(imgData, 0, 0);

  const finalBlob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b!), "image/png")
  );

  const finalDpiInfo = calculateAiImageDpi(canvas.width, canvas.height, targetWidth, targetHeight);
  bmp.close();

  return {
    blob: finalBlob,
    upscaled,
    originalDpi: dpiInfo.effectiveDpi,
    finalDpi: finalDpiInfo.effectiveDpi,
  };
}

/* ================================================================== *
 *  ITEM 18: AI Image Quality Score                                     *
 * ================================================================== */

export interface AiQualityScore {
  overall: number; // 1-5 stars
  resolution: number; // 1-5
  sharpness: number; // 1-5
  colorRange: number; // 1-5
  printReadiness: string; // "Excellent" | "Good" | "Fair" | "Poor"
  recommendations: string[];
}

/**
 * Score an AI-generated image for print quality.
 */
export async function scoreAiImage(blob: Blob): Promise<AiQualityScore> {
  const bmp = await createImageBitmap(blob);
  const w = bmp.width;
  const h = bmp.height;
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(w, 512); // sample at reduced size
  canvas.height = Math.min(h, 512);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();

  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = imgData.data;
  const pixelCount = canvas.width * canvas.height;

  // Resolution score
  const totalPixels = w * h;
  const resScore = totalPixels >= 2480 * 3508 ? 5 :
    totalPixels >= 1536 * 2048 ? 4 :
    totalPixels >= 1024 * 1536 ? 3 :
    totalPixels >= 512 * 768 ? 2 : 1;

  // Sharpness score (edge variance)
  let edgeVariance = 0;
  for (let y = 1; y < canvas.height - 1; y++) {
    for (let x = 1; x < canvas.width - 1; x++) {
      const idx = (y * canvas.width + x) * 4;
      const diff = Math.abs(d[idx] - d[((y - 1) * canvas.width + x) * 4]) +
        Math.abs(d[idx] - d[(y * canvas.width + x - 1) * 4]);
      edgeVariance += diff;
    }
  }
  edgeVariance /= pixelCount;
  const sharpScore = edgeVariance > 30 ? 5 : edgeVariance > 20 ? 4 : edgeVariance > 12 ? 3 : edgeVariance > 6 ? 2 : 1;

  // Color range score
  let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 50) continue; // skip transparent
    minR = Math.min(minR, d[i]); maxR = Math.max(maxR, d[i]);
    minG = Math.min(minG, d[i + 1]); maxG = Math.max(maxG, d[i + 1]);
    minB = Math.min(minB, d[i + 2]); maxB = Math.max(maxB, d[i + 2]);
  }
  const colorRange = (maxR - minR) + (maxG - minG) + (maxB - minB);
  const colorScore = colorRange > 500 ? 5 : colorRange > 350 ? 4 : colorRange > 200 ? 3 : colorRange > 100 ? 2 : 1;

  const overall = Math.round((resScore + sharpScore + colorScore) / 3);
  const recommendations: string[] = [];
  if (resScore < 4) recommendations.push("Use HD model or SVG for higher resolution");
  if (sharpScore < 3) recommendations.push("Image appears soft — try 'Enhance for Print' to sharpen");
  if (colorScore < 3) recommendations.push("Limited color range — may look flat in print");

  return {
    overall,
    resolution: resScore,
    sharpness: sharpScore,
    colorRange: colorScore,
    printReadiness: overall >= 4 ? "Excellent" : overall >= 3 ? "Good" : overall >= 2 ? "Fair" : "Poor",
    recommendations,
  };
}

/* ================================================================== *
 *  ITEM 30: Export Quality Report Card                                  *
 * ================================================================== */

export interface QualityReportCard {
  overallScore: number; // 0-100
  grade: "A" | "B" | "C" | "D" | "F";
  checks: Array<{ name: string; passed: boolean; detail: string }>;
  recommendation: string;
}

export function generateQualityReport(
  dpiInfo: AiImageDpiInfo,
  qualityScore: AiQualityScore,
  hasTransparentBg: boolean,
  isSvg: boolean,
): QualityReportCard {
  const checks: Array<{ name: string; passed: boolean; detail: string }> = [];

  checks.push({
    name: "Resolution",
    passed: dpiInfo.isPrintReady,
    detail: dpiInfo.isPrintReady
      ? `${dpiInfo.effectiveDpi} DPI — meets 300 DPI requirement`
      : `${dpiInfo.effectiveDpi} DPI — below 300 DPI (needs ${dpiInfo.upscaleNeeded}x upscale)`,
  });

  checks.push({
    name: "Sharpness",
    passed: qualityScore.sharpness >= 3,
    detail: qualityScore.sharpness >= 3 ? "Good edge definition" : "Soft/blurry — enhance recommended",
  });

  checks.push({
    name: "Color Range",
    passed: qualityScore.colorRange >= 3,
    detail: qualityScore.colorRange >= 3 ? "Good color variety" : "Limited colors — may look flat",
  });

  checks.push({
    name: "Background",
    passed: hasTransparentBg,
    detail: hasTransparentBg ? "Transparent (print-ready)" : "Has background — may need removal",
  });

  checks.push({
    name: "Format",
    passed: isSvg,
    detail: isSvg ? "SVG vector (infinite resolution)" : "PNG raster (resolution-dependent)",
  });

  const passedCount = checks.filter((c) => c.passed).length;
  const overallScore = Math.round((passedCount / checks.length) * 100);
  const grade = overallScore >= 90 ? "A" : overallScore >= 75 ? "B" : overallScore >= 60 ? "C" : overallScore >= 40 ? "D" : "F";

  let recommendation = "";
  if (grade === "A") recommendation = "Excellent! This design is print-ready.";
  else if (grade === "B") recommendation = "Good quality. Minor improvements possible.";
  else if (grade === "C") recommendation = "Fair quality. Consider enhancing before publishing.";
  else recommendation = "Below print standards. Use 'Enhance for Print' or switch to SVG model.";

  return { overallScore, grade, checks, recommendation };
}
