/**
 * Preview Preset Generation (P12)
 *
 * Generates consistent preview outputs at multiple sizes/crops from
 * the same underlying bundle + design data.
 *
 * Presets:
 * - editor: full canvas for design tool
 * - pdp_main: PDP hero image
 * - pdp_thumb: PDP thumbnail
 * - storefront_card: product card image
 * - admin_inspect: admin preview
 * - og_image: social sharing (Open Graph)
 * - square: Instagram/social square crop
 */

import type { BundleManifest, ViewLayers } from "./BundleCompositor";

/* ------------------------------------------------------------------ */
/*  Preset Definitions                                                 */
/* ------------------------------------------------------------------ */

export interface PresetConfig {
  id: string;
  label: string;
  width: number;
  height: number;
  /** How to fit the garment into the output */
  cropMode: "contain" | "cover" | "fill";
  /** Background for transparent areas */
  background: "transparent" | "white" | "light-gray" | "dark-gray";
  /** Use realism layers (shadow, highlight, displacement) */
  enableRealism: boolean;
  /** Which layers to include */
  includeLayers: {
    source: boolean;
    shadow: boolean;
    highlight: boolean;
    displacement: boolean;
    alphaMask: boolean;
  };
  /** Output quality */
  quality: number; // 0-1 for JPEG, always 1.0 for PNG
  /** Output format */
  format: "png" | "webp" | "jpeg";
}

export const PREVIEW_PRESETS: Record<string, PresetConfig> = {
  editor: {
    id: "editor",
    label: "Editor Preview",
    width: 500,
    height: 600,
    cropMode: "contain",
    background: "light-gray",
    enableRealism: true,
    includeLayers: { source: true, shadow: true, highlight: true, displacement: true, alphaMask: true },
    quality: 0.92,
    format: "webp",
  },
  pdp_main: {
    id: "pdp_main",
    label: "PDP Main Image",
    width: 800,
    height: 960,
    cropMode: "contain",
    background: "white",
    enableRealism: true,
    includeLayers: { source: true, shadow: true, highlight: true, displacement: true, alphaMask: true },
    quality: 0.95,
    format: "webp",
  },
  pdp_thumb: {
    id: "pdp_thumb",
    label: "PDP Thumbnail",
    width: 200,
    height: 240,
    cropMode: "contain",
    background: "white",
    enableRealism: false,
    includeLayers: { source: true, shadow: false, highlight: false, displacement: false, alphaMask: true },
    quality: 0.85,
    format: "webp",
  },
  storefront_card: {
    id: "storefront_card",
    label: "Storefront Card",
    width: 400,
    height: 400,
    cropMode: "cover",
    background: "white",
    enableRealism: true,
    includeLayers: { source: true, shadow: true, highlight: false, displacement: false, alphaMask: true },
    quality: 0.9,
    format: "webp",
  },
  admin_inspect: {
    id: "admin_inspect",
    label: "Admin Inspect",
    width: 600,
    height: 720,
    cropMode: "contain",
    background: "light-gray",
    enableRealism: true,
    includeLayers: { source: true, shadow: true, highlight: true, displacement: true, alphaMask: false },
    quality: 0.9,
    format: "png",
  },
  og_image: {
    id: "og_image",
    label: "OG / Social Share",
    width: 1200,
    height: 630,
    cropMode: "contain",
    background: "white",
    enableRealism: true,
    includeLayers: { source: true, shadow: true, highlight: true, displacement: false, alphaMask: true },
    quality: 0.9,
    format: "jpeg",
  },
  square: {
    id: "square",
    label: "Square (Instagram)",
    width: 1080,
    height: 1080,
    cropMode: "contain",
    background: "white",
    enableRealism: true,
    includeLayers: { source: true, shadow: true, highlight: true, displacement: false, alphaMask: true },
    quality: 0.92,
    format: "jpeg",
  },
};

/* ------------------------------------------------------------------ */
/*  Preset Renderer                                                    */
/* ------------------------------------------------------------------ */

const BG_COLORS: Record<string, string> = {
  transparent: "rgba(0,0,0,0)",
  white: "#ffffff",
  "light-gray": "#f1f5f9",
  "dark-gray": "#1e293b",
};

/**
 * Render a preview preset from a composited garment canvas.
 *
 * @param sourceCanvas — The full composited garment (from BundleCompositor)
 * @param preset — The preset configuration
 * @returns Blob of the rendered preview
 */
export async function renderPreset(
  sourceCanvas: HTMLCanvasElement,
  preset: PresetConfig,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = preset.width;
  canvas.height = preset.height;
  const ctx = canvas.getContext("2d")!;

  // Fill background
  const bgColor = BG_COLORS[preset.background] || BG_COLORS.white;
  if (preset.background !== "transparent") {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, preset.width, preset.height);
  }

  // Calculate fit
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  let drawX = 0, drawY = 0, drawW = preset.width, drawH = preset.height;

  if (preset.cropMode === "contain") {
    const ratio = Math.min(preset.width / srcW, preset.height / srcH);
    drawW = srcW * ratio;
    drawH = srcH * ratio;
    drawX = (preset.width - drawW) / 2;
    drawY = (preset.height - drawH) / 2;
  } else if (preset.cropMode === "cover") {
    const ratio = Math.max(preset.width / srcW, preset.height / srcH);
    drawW = srcW * ratio;
    drawH = srcH * ratio;
    drawX = (preset.width - drawW) / 2;
    drawY = (preset.height - drawH) / 2;
  }

  ctx.drawImage(sourceCanvas, drawX, drawY, drawW, drawH);

  // Export
  const mimeType = preset.format === "png" ? "image/png"
    : preset.format === "webp" ? "image/webp"
    : "image/jpeg";

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error("Failed to render preset")),
      mimeType,
      preset.quality,
    );
  });
}

/**
 * Batch render all presets from a composited canvas.
 * Returns a Map of presetId → Blob.
 */
export async function renderAllPresets(
  sourceCanvas: HTMLCanvasElement,
  presetIds?: string[],
  onProgress?: (done: number, total: number) => void,
): Promise<Map<string, Blob>> {
  const ids = presetIds || Object.keys(PREVIEW_PRESETS);
  const results = new Map<string, Blob>();
  let done = 0;

  for (const id of ids) {
    const preset = PREVIEW_PRESETS[id];
    if (!preset) continue;
    try {
      const blob = await renderPreset(sourceCanvas, preset);
      results.set(id, blob);
    } catch (err) {
      console.warn(`[previewPresets] Failed to render ${id}:`, err);
    }
    done++;
    onProgress?.(done, ids.length);
  }

  return results;
}

/**
 * Get the cache key for a preset render.
 * Includes template version and design hash for invalidation.
 */
export function presetCacheKey(
  presetId: string,
  templateId: string,
  version: number,
  colorHex: string,
  viewName: string,
  designHash?: string,
): string {
  return `preset:${presetId}:${templateId}:v${version}:${viewName}:${colorHex}:${designHash || "none"}`;
}
