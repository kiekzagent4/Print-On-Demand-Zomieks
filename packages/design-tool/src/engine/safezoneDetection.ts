/**
 * Safezone Auto-Detection (P10)
 *
 * Analyzes a blank garment source image to suggest:
 * - garment bounds
 * - printable area
 * - safezone (inset from printable area)
 * - alignment anchors
 * - confidence scores
 *
 * Uses deterministic image analysis (edge detection, alpha channel) —
 * no AI required for this step.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DetectionResult {
  garmentBounds: Rect;
  printArea: Rect;
  safezone: Rect;
  horizontalAnchor: number;
  verticalAnchor: number;
  confidence: number;
  method: string;
  warnings: string[];
}

export type GarmentType = "tshirt" | "hoodie" | "longsleeve" | "tanktop" | "polo";

/* ------------------------------------------------------------------ */
/*  Garment-specific heuristics                                        */
/* ------------------------------------------------------------------ */

interface GarmentHeuristics {
  /** Fraction of garment height where the neckline starts (from top of garment) */
  necklineOffset: number;
  /** Fraction of garment width to exclude on each side for sleeves */
  sleeveMargin: number;
  /** Fraction of garment height to exclude at bottom (hem area) */
  hemMargin: number;
  /** Fraction to inset print area from garment edges (each side) */
  printAreaInset: number;
  /** Additional safezone inset from print area (each side) */
  safezoneInset: number;
}

const HEURISTICS: Record<GarmentType, Record<"front" | "back", GarmentHeuristics>> = {
  tshirt: {
    front: { necklineOffset: 0.12, sleeveMargin: 0.18, hemMargin: 0.08, printAreaInset: 0.05, safezoneInset: 0.03 },
    back: { necklineOffset: 0.10, sleeveMargin: 0.18, hemMargin: 0.08, printAreaInset: 0.05, safezoneInset: 0.03 },
  },
  hoodie: {
    front: { necklineOffset: 0.18, sleeveMargin: 0.20, hemMargin: 0.10, printAreaInset: 0.06, safezoneInset: 0.04 },
    back: { necklineOffset: 0.15, sleeveMargin: 0.20, hemMargin: 0.10, printAreaInset: 0.06, safezoneInset: 0.04 },
  },
  longsleeve: {
    front: { necklineOffset: 0.12, sleeveMargin: 0.22, hemMargin: 0.08, printAreaInset: 0.05, safezoneInset: 0.03 },
    back: { necklineOffset: 0.10, sleeveMargin: 0.22, hemMargin: 0.08, printAreaInset: 0.05, safezoneInset: 0.03 },
  },
  tanktop: {
    front: { necklineOffset: 0.15, sleeveMargin: 0.12, hemMargin: 0.08, printAreaInset: 0.04, safezoneInset: 0.03 },
    back: { necklineOffset: 0.12, sleeveMargin: 0.12, hemMargin: 0.08, printAreaInset: 0.04, safezoneInset: 0.03 },
  },
  polo: {
    front: { necklineOffset: 0.14, sleeveMargin: 0.18, hemMargin: 0.08, printAreaInset: 0.05, safezoneInset: 0.03 },
    back: { necklineOffset: 0.10, sleeveMargin: 0.18, hemMargin: 0.08, printAreaInset: 0.05, safezoneInset: 0.03 },
  },
};

/* ------------------------------------------------------------------ */
/*  Core detection                                                     */
/* ------------------------------------------------------------------ */

/**
 * Detect garment bounds from an image's alpha channel.
 * Returns the bounding box of non-transparent content.
 */
function detectGarmentBounds(imageData: ImageData): Rect & { area: number } {
  const { data, width, height } = imageData;
  let minX = width, maxX = 0, minY = height, maxY = 0;
  let opaquePixels = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > 30) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        opaquePixels++;
      }
    }
  }

  if (opaquePixels === 0) {
    return { x: 0, y: 0, width, height, area: 0 };
  }

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
    area: opaquePixels,
  };
}

/**
 * Find the horizontal center of mass (weighted by alpha).
 */
function findCenterOfMass(imageData: ImageData, bounds: Rect): { cx: number; cy: number } {
  const { data, width } = imageData;
  let sumX = 0, sumY = 0, totalWeight = 0;

  for (let y = bounds.y; y < bounds.y + bounds.height; y++) {
    for (let x = bounds.x; x < bounds.x + bounds.width; x++) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > 30) {
        sumX += x * alpha;
        sumY += y * alpha;
        totalWeight += alpha;
      }
    }
  }

  return totalWeight > 0
    ? { cx: sumX / totalWeight, cy: sumY / totalWeight }
    : { cx: bounds.x + bounds.width / 2, cy: bounds.y + bounds.height / 2 };
}

/**
 * Detect the torso region by finding the widest horizontal span
 * in the middle portion of the garment (excludes shoulders/sleeves).
 */
function detectTorsoWidth(imageData: ImageData, bounds: Rect): { left: number; right: number; confidence: number } {
  const { data, width } = imageData;
  const midY = bounds.y + Math.floor(bounds.height * 0.45); // Scan at 45% height (chest area)
  const scanRows = Math.max(5, Math.floor(bounds.height * 0.1)); // Average over 10% of height

  let totalLeft = 0, totalRight = 0, validRows = 0;

  for (let dy = -scanRows; dy <= scanRows; dy++) {
    const y = midY + dy;
    if (y < bounds.y || y >= bounds.y + bounds.height) continue;

    let rowLeft = width, rowRight = 0;
    for (let x = bounds.x; x < bounds.x + bounds.width; x++) {
      if (data[(y * width + x) * 4 + 3] > 30) {
        if (x < rowLeft) rowLeft = x;
        if (x > rowRight) rowRight = x;
      }
    }
    if (rowRight > rowLeft) {
      totalLeft += rowLeft;
      totalRight += rowRight;
      validRows++;
    }
  }

  if (validRows === 0) {
    return { left: bounds.x, right: bounds.x + bounds.width, confidence: 0 };
  }

  return {
    left: Math.round(totalLeft / validRows),
    right: Math.round(totalRight / validRows),
    confidence: Math.min(100, validRows * 5),
  };
}

/* ------------------------------------------------------------------ */
/*  Main detection function                                            */
/* ------------------------------------------------------------------ */

/**
 * Auto-detect safezone, print area, and garment bounds from a source image.
 *
 * @param imageData — ImageData from a canvas with the garment image
 * @param canvasWidth — Reference canvas width (default 500)
 * @param canvasHeight — Reference canvas height (default 600)
 * @param garmentType — Type of garment for heuristic selection
 * @param view — front or back
 */
export function detectSafezone(
  imageData: ImageData,
  canvasWidth = 500,
  canvasHeight = 600,
  garmentType: GarmentType = "tshirt",
  view: "front" | "back" = "front",
): DetectionResult {
  const warnings: string[] = [];
  const h = HEURISTICS[garmentType]?.[view] || HEURISTICS.tshirt.front;

  // Step 1: Detect garment bounds
  const bounds = detectGarmentBounds(imageData);
  if (bounds.area === 0) {
    warnings.push("No garment detected — image appears fully transparent.");
    return {
      garmentBounds: { x: 0, y: 0, width: canvasWidth, height: canvasHeight },
      printArea: { x: canvasWidth * 0.2, y: canvasHeight * 0.15, width: canvasWidth * 0.6, height: canvasHeight * 0.6 },
      safezone: { x: canvasWidth * 0.25, y: canvasHeight * 0.2, width: canvasWidth * 0.5, height: canvasHeight * 0.5 },
      horizontalAnchor: canvasWidth / 2,
      verticalAnchor: canvasHeight * 0.4,
      confidence: 0,
      method: "fallback",
      warnings,
    };
  }

  // Step 2: Scale bounds to reference canvas
  const scaleX = canvasWidth / imageData.width;
  const scaleY = canvasHeight / imageData.height;

  const garmentBounds: Rect = {
    x: Math.round(bounds.x * scaleX),
    y: Math.round(bounds.y * scaleY),
    width: Math.round(bounds.width * scaleX),
    height: Math.round(bounds.height * scaleY),
  };

  // Step 3: Detect torso and center of mass
  const torso = detectTorsoWidth(imageData, bounds);
  const com = findCenterOfMass(imageData, bounds);

  // Step 4: Compute print area using heuristics
  const torsoLeft = Math.round(torso.left * scaleX);
  const torsoRight = Math.round(torso.right * scaleX);
  const torsoWidth = torsoRight - torsoLeft;

  const printAreaX = torsoLeft + Math.round(torsoWidth * h.sleeveMargin);
  const printAreaRight = torsoRight - Math.round(torsoWidth * h.sleeveMargin);
  const printAreaY = garmentBounds.y + Math.round(garmentBounds.height * h.necklineOffset) + Math.round(garmentBounds.height * h.printAreaInset);
  const printAreaBottom = garmentBounds.y + garmentBounds.height - Math.round(garmentBounds.height * h.hemMargin) - Math.round(garmentBounds.height * h.printAreaInset);

  const printArea: Rect = {
    x: printAreaX,
    y: printAreaY,
    width: Math.max(40, printAreaRight - printAreaX),
    height: Math.max(60, printAreaBottom - printAreaY),
  };

  // Step 5: Compute safezone (inset from print area)
  const insetX = Math.round(printArea.width * h.safezoneInset);
  const insetY = Math.round(printArea.height * h.safezoneInset);

  const safezone: Rect = {
    x: printArea.x + insetX,
    y: printArea.y + insetY,
    width: printArea.width - insetX * 2,
    height: printArea.height - insetY * 2,
  };

  // Step 6: Anchors
  const horizontalAnchor = Math.round(com.cx * scaleX);
  const verticalAnchor = Math.round((garmentBounds.y + garmentBounds.height * 0.38) * 1); // Chest center

  // Step 7: Confidence scoring
  const coverage = bounds.area / (imageData.width * imageData.height);
  let confidence = torso.confidence;
  if (coverage < 0.15) { confidence -= 20; warnings.push("Garment covers less than 15% of the image."); }
  if (coverage > 0.9) { confidence -= 10; warnings.push("Garment fills most of the image — limited margin."); }

  const centerOffset = Math.abs(horizontalAnchor - canvasWidth / 2) / canvasWidth;
  if (centerOffset > 0.1) { confidence -= 15; warnings.push("Garment appears off-center."); }

  confidence = Math.max(0, Math.min(100, confidence));

  return {
    garmentBounds,
    printArea,
    safezone,
    horizontalAnchor,
    verticalAnchor,
    confidence,
    method: `heuristic-${garmentType}-${view}`,
    warnings,
  };
}
