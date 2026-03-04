/* ------------------------------------------------------------------ *
 *  Export helpers — native Canvas 2D engine                           *
 * ------------------------------------------------------------------ */

import type { CanvasHandle } from "../canvas/DesignCanvasV2";

/**
 * Export the full mockup (t-shirt + design) as a PNG blob.
 */
export async function exportDesignAsPng(handle: CanvasHandle): Promise<Blob> {
  return handle.exportFullMockup();
}

/**
 * Export only the chest safezone region as a high-res cropped PNG —
 * perfectly sized to A4 proportion (2480x3508 at 300dpi).
 */
export async function exportPrintArea(handle: CanvasHandle, dpi = 300): Promise<Blob> {
  return handle.exportPrintArea(dpi);
}

/**
 * Legacy overload — accepts an HTMLCanvasElement for
 * backward-compatible code paths (e.g. MockupPreview).
 */
export function exportCanvasAsPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Canvas export failed — toBlob returned null"));
      },
      "image/png",
      1.0,
    );
  });
}
