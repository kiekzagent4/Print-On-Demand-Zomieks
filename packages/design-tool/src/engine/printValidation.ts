/* ------------------------------------------------------------------ *
 *  F23: Print Validation — check design for print readiness           *
 * ------------------------------------------------------------------ */

import type { DesignObject, TextObject, ImageObject } from "./types";
import { getSafezoneForSide, CANVAS_W, CANVAS_H } from "../templates/tshirt";

export type ValidationSeverity = "error" | "warning" | "info";

export interface ValidationResult {
  severity: ValidationSeverity;
  code: string;
  message: string;
  objectId?: string;
}

/**
 * Validate a design for print readiness.
 * Returns an array of validation issues.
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

  for (const obj of objects) {
    if (!obj.visible) continue;

    // Safezone overflow check
    const hw = (obj.width * obj.scaleX) / 2;
    const hh = (obj.height * obj.scaleY) / 2;
    const left = obj.x - hw;
    const right = obj.x + hw;
    const top = obj.y - hh;
    const bottom = obj.y + hh;

    if (left < sz.x || right > sz.x + sz.width ||
        top < sz.y || bottom > sz.y + sz.height) {
      results.push({
        severity: "warning",
        code: "SAFEZONE_OVERFLOW",
        message: `Object extends outside the print safe zone`,
        objectId: obj.id,
      });
    }

    // Image DPI check
    if (obj.type === "image") {
      const img = obj as ImageObject;
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        // Calculate effective DPI at print size (300 DPI target)
        const printWidth = (obj.width * obj.scaleX) / CANVAS_W * 2480; // A4 at 300 DPI
        const effectiveDpi = (img.naturalWidth / printWidth) * 300;
        if (effectiveDpi < 150) {
          results.push({
            severity: "warning",
            code: "LOW_DPI",
            message: `Image resolution is low (~${Math.round(effectiveDpi)} DPI). Recommended: 150+ DPI for quality prints`,
            objectId: obj.id,
          });
        }
      }
    }

    // Text contrast check
    if (obj.type === "text") {
      const text = obj as TextObject;
      const textColor = text.fill.toLowerCase();
      const bgColor = tshirtColor.toLowerCase();
      if (textColor === bgColor || (isLight(textColor) && isLight(bgColor)) || (isDark(textColor) && isDark(bgColor))) {
        results.push({
          severity: "warning",
          code: "LOW_CONTRAST",
          message: `Text may have poor contrast against the t-shirt color`,
          objectId: obj.id,
        });
      }
    }

    // Minimum stroke width check
    if (obj.type === "text") {
      const text = obj as TextObject;
      if (text.outline && text.outline.width < 0.5) {
        results.push({
          severity: "info",
          code: "THIN_STROKE",
          message: `Text outline is very thin and may not print well`,
          objectId: obj.id,
        });
      }
    }

    // Very small text check
    if (obj.type === "text") {
      const text = obj as TextObject;
      const effectiveSize = text.fontSize * obj.scaleY;
      if (effectiveSize < 8) {
        results.push({
          severity: "warning",
          code: "SMALL_TEXT",
          message: `Text is very small (${Math.round(effectiveSize)}px) and may be illegible when printed`,
          objectId: obj.id,
        });
      }
    }
  }

  return results;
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
