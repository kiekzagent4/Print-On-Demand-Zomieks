/**
 * Preset-variant generation (plan #3 + #4 + #29).
 *
 * The seller's publish flow already exports a single 6×-scale realistic
 * mockup (~3000×3600 PNG/WebP). That's correct for archival + print-partner
 * delivery, but way too big for a 280px storefront tile or an 800px PDP
 * hero — browsers end up downloading ~2 MB and scaling it 10× down.
 *
 * This helper takes that full mockup Blob and produces smaller variants by
 * decoding it into a canvas and feeding it through the design-tool
 * package's `renderPreset` function (which handles fit math, background,
 * and compression per preset config).
 *
 * Each variant is produced independently; if any fail we still return the
 * ones that succeeded so publish doesn't fail wholesale because of one
 * broken preset.
 */

import { renderPreset, PREVIEW_PRESETS } from "@zomieks/design-tool";

export type MockupPresetVariants = {
  /** 400×400 webp ~0.9 — storefront grid tile (covers the container) */
  card: Blob | null;
  /** 800×960 webp ~0.95 — PDP hero image */
  hero: Blob | null;
};

/**
 * Decode a mockup Blob and produce card + hero preset variants.
 *
 * Returns both entries; either (or both) may be null on failure — callers
 * should check and fall back to the full mockup URL when a variant is
 * missing.
 */
export async function generateMockupPresetVariants(blob: Blob): Promise<MockupPresetVariants> {
  // Decode once; both presets read from the same source canvas.
  let sourceCanvas: HTMLCanvasElement | null = null;
  try {
    const bitmap = await createImageBitmap(blob);
    sourceCanvas = document.createElement("canvas");
    sourceCanvas.width = bitmap.width;
    sourceCanvas.height = bitmap.height;
    const ctx = sourceCanvas.getContext("2d");
    if (!ctx) throw new Error("2d context unavailable");
    ctx.drawImage(bitmap, 0, 0);
  } catch (err) {
    console.warn("[presetVariants] decode failed:", err);
    return { card: null, hero: null };
  }

  // Render each preset; swallow individual failures so the other still lands.
  const card = await renderPreset(sourceCanvas, PREVIEW_PRESETS.storefront_card)
    .catch((err) => {
      console.warn("[presetVariants] card render failed:", err);
      return null;
    });

  const hero = await renderPreset(sourceCanvas, PREVIEW_PRESETS.pdp_main)
    .catch((err) => {
      console.warn("[presetVariants] hero render failed:", err);
      return null;
    });

  return { card, hero };
}
