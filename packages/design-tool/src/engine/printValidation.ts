/* ------------------------------------------------------------------ *
 *  F23: Print Validation — check design for print readiness           *
 * ------------------------------------------------------------------ */

import type { DesignObject, TextObject, ImageObject, ShapeObject } from "./types";
import { getSafezoneForSide, CANVAS_W, CANVAS_H } from "../templates/tshirt";
import { rgbToCmyk } from "./colorProfile";

export type ValidationSeverity = "error" | "warning" | "info";

export interface ValidationResult {
  severity: ValidationSeverity;
  code: string;
  message: string;
  objectId?: string;
  suggestion?: string;
}

/**
 * Compute a preflight readiness score (0-100) from validation results.
 */
export function computePreflightScore(results: ValidationResult[]): number {
  if (results.some((r) => r.severity === "error")) return 0;
  const warnings = results.filter((r) => r.severity === "warning").length;
  const infos = results.filter((r) => r.severity === "info").length;
  return Math.max(0, 100 - warnings * 15 - infos * 5);
}

/**
 * Validate a design for print readiness.
 * Returns an array of validation issues grouped by severity.
 */
export function validateDesign(
  objects: DesignObject[],
  side: "front" | "back",
  tshirtColor: string,
  safezone?: { x: number; y: number; width: number; height: number },
): ValidationResult[] {
  const results: ValidationResult[] = [];
  const sz = safezone ?? getSafezoneForSide(side);

  // Empty design check
  if (objects.length === 0) {
    results.push({
      severity: "error",
      code: "EMPTY_DESIGN",
      message: "Design is empty — add text, images, or shapes before publishing",
    });
    return results;
  }

  // Track design coverage for impact check
  let totalDesignArea = 0;
  const safezoneArea = sz.width * sz.height;
  const textFonts = new Set<string>();

  for (const obj of objects) {
    if (!obj.visible) continue;

    // Compute object bounds
    const objW = obj.width * obj.scaleX;
    const objH = obj.height * obj.scaleY;
    const hw = objW / 2;
    const hh = objH / 2;
    const left = obj.x - hw;
    const right = obj.x + hw;
    const top = obj.y - hh;
    const bottom = obj.y + hh;

    totalDesignArea += objW * objH;

    // Safezone overflow check
    if (left < sz.x || right > sz.x + sz.width ||
        top < sz.y || bottom > sz.y + sz.height) {
      results.push({
        severity: "warning",
        code: "SAFEZONE_OVERFLOW",
        message: "Object extends outside the print safe zone",
        objectId: obj.id,
        suggestion: "Move or resize the object to fit within the dashed print area",
      });
    }

    // Neckline proximity (top of safezone) — within 15px of top edge
    if (top >= sz.y && top < sz.y + 15 && side === "front") {
      results.push({
        severity: "warning",
        code: "NECKLINE_PROXIMITY",
        message: "Design element is very close to the neckline — it may be cut off during printing",
        objectId: obj.id,
        suggestion: "Move the element at least 15px lower",
      });
    }

    // Hem/bottom proximity — within 15px of safezone bottom
    if (bottom <= sz.y + sz.height && bottom > sz.y + sz.height - 15) {
      results.push({
        severity: "info",
        code: "HEM_PROXIMITY",
        message: "Design element is close to the hem — check placement on final garment",
        objectId: obj.id,
      });
    }

    // Image DPI check — 300 DPI required for print quality, <150 is an error
    if (obj.type === "image") {
      const img = obj as ImageObject;
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        const printWidth = (objW) / CANVAS_W * 2480;
        const effectiveDpi = (img.naturalWidth / printWidth) * 300;
        if (effectiveDpi < 150) {
          results.push({
            severity: "error",
            code: "VERY_LOW_DPI",
            message: `Image resolution is too low (~${Math.round(effectiveDpi)} DPI). Minimum 150 DPI required — will appear pixelated in print`,
            objectId: obj.id,
            suggestion: "Replace with a higher resolution image (at least 150 DPI, ideally 300 DPI)",
          });
        } else if (effectiveDpi < 300) {
          results.push({
            severity: "warning",
            code: "LOW_DPI",
            message: `Image resolution (~${Math.round(effectiveDpi)} DPI) is below print quality standard of 300 DPI`,
            objectId: obj.id,
            suggestion: "Use a higher resolution image or reduce the element size for sharper prints",
          });
        }
      }
    }

    // Text checks
    if (obj.type === "text") {
      const text = obj as TextObject;
      const textColor = text.fill.toLowerCase();
      const bgColor = tshirtColor.toLowerCase();

      // Track font for clashing check
      if (text.fontFamily) textFonts.add(text.fontFamily);

      // Low contrast check
      if (textColor === bgColor || (isLight(textColor) && isLight(bgColor)) || (isDark(textColor) && isDark(bgColor))) {
        results.push({
          severity: "warning",
          code: "LOW_CONTRAST",
          message: "Text may have poor contrast against the t-shirt color",
          objectId: obj.id,
          suggestion: isDark(bgColor)
            ? "Use a lighter text color for dark garments"
            : "Use a darker text color for light garments",
        });
      }

      // Thin stroke check
      if (text.outline && text.outline.width < 0.5) {
        results.push({
          severity: "info",
          code: "THIN_STROKE",
          message: "Text outline is very thin and may not print well",
          objectId: obj.id,
          suggestion: "Increase outline width to at least 0.5px",
        });
      }

      // Very small text check
      const effectiveSize = text.fontSize * obj.scaleY;
      if (effectiveSize < 8) {
        results.push({
          severity: "warning",
          code: "SMALL_TEXT",
          message: `Text is very small (${Math.round(effectiveSize)}px) and may be illegible when printed`,
          objectId: obj.id,
          suggestion: `Increase text size to at least ${Math.ceil(8 / obj.scaleY)}pt`,
        });
      }
    }
  }

  // Design too small for visual impact
  const coverageRatio = totalDesignArea / safezoneArea;
  if (objects.length > 0 && coverageRatio < 0.05) {
    results.push({
      severity: "warning",
      code: "LOW_IMPACT",
      message: `Design covers only ${Math.round(coverageRatio * 100)}% of the print area — it may look very small on the garment`,
      suggestion: "Scale up your design or add more elements for visual impact",
    });
  }

  // Too many different fonts
  if (textFonts.size > 3) {
    results.push({
      severity: "info",
      code: "TOO_MANY_FONTS",
      message: `Design uses ${textFonts.size} different fonts — this can look cluttered`,
      suggestion: "Limit to 2-3 fonts for a more cohesive look",
    });
  }

  // Bleed edge proximity — design elements touching the very edge of safezone
  // will get cut off in printing without bleed margin
  const BLEED_MARGIN = 3; // 3px from safezone edge
  for (const obj of objects) {
    if (!obj.visible) continue;
    const hw = (obj.width * obj.scaleX) / 2;
    const hh = (obj.height * obj.scaleY) / 2;
    const left = obj.x - hw;
    const right = obj.x + hw;
    const top = obj.y - hh;
    const bottom = obj.y + hh;

    if (left < sz.x + BLEED_MARGIN || right > sz.x + sz.width - BLEED_MARGIN ||
        top < sz.y + BLEED_MARGIN || bottom > sz.y + sz.height - BLEED_MARGIN) {
      if (left >= sz.x && right <= sz.x + sz.width &&
          top >= sz.y && bottom <= sz.y + sz.height) {
        results.push({
          severity: "info",
          code: "NO_BLEED_MARGIN",
          message: "Design element is very close to the print edge — it may get clipped during production",
          objectId: obj.id,
          suggestion: "Leave at least 3mm margin from the edge for safe printing",
        });
        break; // Only warn once
      }
    }
  }

  // Item 16: Ink limit check — total area coverage (C+M+Y+K) should be < 300%
  // Checks solid fill colors on shapes and text for excessive ink coverage
  for (const obj of objects) {
    if (!obj.visible) continue;
    let fillColor: string | null = null;

    if (obj.type === "text") {
      fillColor = (obj as TextObject).fill;
    } else if (obj.type === "shape") {
      const shape = obj as ShapeObject;
      if (typeof shape.fill === "string") fillColor = shape.fill;
    }

    if (fillColor) {
      const rgb = hexToRgb(fillColor);
      if (rgb) {
        const [c, m, y, k] = rgbToCmyk(rgb.r, rgb.g, rgb.b);
        const tac = (c + m + y + k) * 100;
        if (tac > 300) {
          results.push({
            severity: "warning",
            code: "HIGH_INK_COVERAGE",
            message: `Element color has ${Math.round(tac)}% ink coverage (max 300% recommended for DTG)`,
            objectId: obj.id,
            suggestion: "Use a slightly lighter shade to reduce ink density and prevent bleeding",
          });
          break; // Only warn once
        }
      }
    }
  }

  // Item 18: Dark garment warning — designs on dark backgrounds need white underbase
  if (isDark(tshirtColor)) {
    const hasLightElements = objects.some((o) => {
      if (!o.visible) return false;
      if (o.type === "text") {
        return isLight((o as TextObject).fill);
      }
      if (o.type === "shape" && typeof (o as ShapeObject).fill === "string") {
        return isLight((o as ShapeObject).fill as string);
      }
      return false;
    });
    if (hasLightElements) {
      results.push({
        severity: "info",
        code: "DARK_GARMENT_UNDERBASE",
        message: "Light design elements on a dark garment will require a white underbase layer during printing",
        suggestion: "Preview may differ from print — white ink is printed first, then colors on top",
      });
    }
  }

  return results;
}

/** Item 19: Spot color reference — common Pantone-like named colors for brand consistency. */
export const SPOT_COLORS: Record<string, { hex: string; pantone: string }> = {
  "Zomieks Purple": { hex: "#7b2cbf", pantone: "PMS 2685 C" },
  "Safety Orange": { hex: "#ff6600", pantone: "PMS 151 C" },
  "Coca-Cola Red": { hex: "#f40009", pantone: "PMS 484 C" },
  "Tiffany Blue": { hex: "#0abab5", pantone: "PMS 1837 C" },
  "Barbie Pink": { hex: "#da1884", pantone: "PMS 219 C" },
  "Racing Green": { hex: "#004225", pantone: "PMS 350 C" },
  "Royal Blue": { hex: "#002366", pantone: "PMS 280 C" },
  "Gold": { hex: "#ffd700", pantone: "PMS 116 C" },
  "Pure Black": { hex: "#000000", pantone: "PMS Black C" },
  "Rich Black": { hex: "#0a0a0a", pantone: "PMS Black 6 C" },
};

/** Find the closest spot color match for a given hex color (within ΔE < 15). */
export function findClosestSpotColor(hex: string): { name: string; pantone: string } | null {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;

  let bestMatch: { name: string; pantone: string } | null = null;
  let bestDist = 15; // max acceptable distance

  for (const [name, { hex: spotHex, pantone }] of Object.entries(SPOT_COLORS)) {
    const spotRgb = hexToRgb(spotHex);
    if (!spotRgb) continue;
    const dr = rgb.r - spotRgb.r;
    const dg = rgb.g - spotRgb.g;
    const db = rgb.b - spotRgb.b;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db) / 4.42; // normalize to ~0-100
    if (dist < bestDist) {
      bestDist = dist;
      bestMatch = { name, pantone };
    }
  }

  return bestMatch;
}

// Simple color brightness helpers
function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const match = hex.match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
  if (!match) return null;
  return { r: parseInt(match[1], 16), g: parseInt(match[2], 16), b: parseInt(match[3], 16) };
}

function luminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0.5;
  return (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
}

function isLight(hex: string): boolean { return luminance(hex) > 0.7; }
function isDark(hex: string): boolean { return luminance(hex) < 0.3; }
