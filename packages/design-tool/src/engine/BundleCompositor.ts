/**
 * BundleCompositor — Multi-layer mockup composition pipeline.
 *
 * Composites technical bundle layers (source garment, alpha mask, print mask,
 * shadow, highlight, displacement) into realistic product previews.
 *
 * All processing is client-side (Canvas 2D) since Workers has no Canvas API.
 */

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Layer URLs for a single view (front/back) */
export interface ViewLayers {
  source: string;
  printMask?: string;
  alphaMask?: string;
  shadow?: string;
  highlight?: string;
  displacement?: string;
  colorVariants?: Record<string, { source: string }>;
}

/** Runtime manifest describing all available layers */
export interface BundleManifest {
  templateId: string;
  version: number;
  canvasWidth: number;
  canvasHeight: number;
  views: Record<string, ViewLayers>;
  colors: Array<{ id: string; hex: string; name: string }>;
  safezones: Record<string, Rect>;
  printAreas: Record<string, Rect>;
}

/** Loaded image assets ready for compositing */
export interface LoadedLayers {
  source: ImageBitmap | HTMLImageElement;
  printMask?: ImageBitmap | HTMLImageElement;
  alphaMask?: ImageBitmap | HTMLImageElement;
  shadow?: ImageBitmap | HTMLImageElement;
  highlight?: ImageBitmap | HTMLImageElement;
  displacement?: ImageBitmap | HTMLImageElement;
}

export interface CompositeOptions {
  /** Overall realism intensity (0-1, default 0.35) */
  intensity?: number;
  /** Enable/disable individual layers for debugging */
  enableShadow?: boolean;
  enableHighlight?: boolean;
  enableDisplacement?: boolean;
  enableAlphaMask?: boolean;
  /** Quality mode: "preview" (fast) or "export" (high quality) */
  quality?: "preview" | "export";
  /** Item 24: Garment type for per-product displacement profiles */
  garmentType?: string;
  /** Item 25: Lighting angle in degrees (0=top, 90=right, 180=bottom). Default 315 (top-left) */
  lightAngle?: number;
}

/**
 * Item 24: Per-garment displacement intensity profiles.
 * Different garment types wrinkle differently based on fabric weight and cut.
 */
const GARMENT_DISPLACEMENT: Record<string, { intensity: number; shadow: number; highlight: number }> = {
  tshirt:     { intensity: 0.35, shadow: 0.9, highlight: 0.7 },
  hoodie:     { intensity: 0.45, shadow: 1.0, highlight: 0.6 }, // heavier fabric, deeper folds
  tank_top:   { intensity: 0.25, shadow: 0.7, highlight: 0.8 }, // lighter fabric, less wrinkle
  longsleeve: { intensity: 0.38, shadow: 0.85, highlight: 0.65 },
  crop_top:   { intensity: 0.28, shadow: 0.75, highlight: 0.75 },
  sweatshirt: { intensity: 0.42, shadow: 0.95, highlight: 0.55 }, // thick fleece
  polo:       { intensity: 0.30, shadow: 0.8, highlight: 0.7 },
};

/* ------------------------------------------------------------------ */
/*  Image loading                                                      */
/* ------------------------------------------------------------------ */

async function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load: ${url}`));
    img.src = url;
  });
}

/**
 * Load all layer images in parallel.
 * Missing optional layers are silently skipped.
 */
export async function loadBundleImages(layers: ViewLayers): Promise<LoadedLayers> {
  const [source, printMask, alphaMask, shadow, highlight, displacement] = await Promise.all([
    loadImage(layers.source),
    layers.printMask ? loadImage(layers.printMask).catch(() => undefined) : undefined,
    layers.alphaMask ? loadImage(layers.alphaMask).catch(() => undefined) : undefined,
    layers.shadow ? loadImage(layers.shadow).catch(() => undefined) : undefined,
    layers.highlight ? loadImage(layers.highlight).catch(() => undefined) : undefined,
    layers.displacement ? loadImage(layers.displacement).catch(() => undefined) : undefined,
  ]);

  return { source, printMask, alphaMask, shadow, highlight, displacement };
}

/* ------------------------------------------------------------------ */
/*  Core composition pipeline                                          */
/* ------------------------------------------------------------------ */

/**
 * Composite a full mockup from bundle layers + optional design overlay.
 *
 * Pipeline:
 *   1. Draw source garment image
 *   2. Apply color tint via multiply blend (if colorHex differs from source)
 *   3. Clip and draw design canvas onto print area
 *   4. Apply displacement map for fabric texture
 *   5. Apply shadow layer via multiply blend
 *   6. Apply highlight layer via screen blend
 *   7. Apply alpha mask to cut out background
 */
export function compositeColorMockup(
  sourceImg: HTMLImageElement | ImageBitmap,
  colorHex: string | undefined,
  layers: LoadedLayers,
  designCanvas?: HTMLCanvasElement | OffscreenCanvas,
  printArea?: Rect,
  options: CompositeOptions = {},
): HTMLCanvasElement {
  const width = sourceImg.width;
  const height = sourceImg.height;
  // Item 24: Use per-garment displacement profile if available
  const garmentProfile = GARMENT_DISPLACEMENT[options.garmentType ?? ""] ?? GARMENT_DISPLACEMENT.tshirt;
  const intensity = options.intensity ?? garmentProfile.intensity;
  const shadowIntensity = garmentProfile.shadow;
  const highlightIntensity = garmentProfile.highlight;
  const enableShadow = options.enableShadow !== false;
  const enableHighlight = options.enableHighlight !== false;
  const enableDisplacement = options.enableDisplacement !== false;
  const enableAlphaMask = options.enableAlphaMask !== false;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  // Step 1: Draw source garment
  ctx.drawImage(sourceImg, 0, 0, width, height);

  // Step 2: Color tint (multiply blend — shifts garment color)
  if (colorHex) {
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = colorHex;
    ctx.fillRect(0, 0, width, height);
    // Restore garment brightness via the source alpha
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(sourceImg, 0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
  }

  // Step 3: Draw design onto print area (clipped to print mask or area)
  if (designCanvas && printArea) {
    ctx.save();

    if (layers.printMask) {
      // Item 9: Feathered print mask clipping for clean design-to-garment boundary
      const maskCanvas = document.createElement("canvas");
      maskCanvas.width = width;
      maskCanvas.height = height;
      const maskCtx = maskCanvas.getContext("2d")!;
      maskCtx.imageSmoothingEnabled = true;
      maskCtx.imageSmoothingQuality = "high";
      maskCtx.drawImage(layers.printMask, 0, 0, width, height);

      // Apply 1px Gaussian-approximate feather to mask edges
      // This prevents hard aliased edges where design meets garment
      maskCtx.filter = "blur(0.5px)";
      maskCtx.globalCompositeOperation = "source-in";
      maskCtx.drawImage(maskCanvas, 0, 0);
      maskCtx.filter = "none";

      // Draw design into print area
      const designClipped = document.createElement("canvas");
      designClipped.width = width;
      designClipped.height = height;
      const dcCtx = designClipped.getContext("2d")!;
      dcCtx.imageSmoothingEnabled = true;
      dcCtx.imageSmoothingQuality = "high";
      dcCtx.drawImage(
        designCanvas as HTMLCanvasElement,
        0, 0, designCanvas.width, designCanvas.height,
        printArea.x, printArea.y, printArea.width, printArea.height,
      );
      // Clip design to feathered mask
      dcCtx.globalCompositeOperation = "destination-in";
      dcCtx.drawImage(maskCanvas, 0, 0);

      // Composite onto garment
      ctx.drawImage(designClipped, 0, 0);
    } else {
      // Fallback: clip to print area rectangle
      ctx.beginPath();
      ctx.rect(printArea.x, printArea.y, printArea.width, printArea.height);
      ctx.clip();
      ctx.drawImage(
        designCanvas as HTMLCanvasElement,
        0, 0, designCanvas.width, designCanvas.height,
        printArea.x, printArea.y, printArea.width, printArea.height,
      );
    }

    ctx.restore();
  }

  // Step 4: Displacement map for fabric texture (enhanced intensity for realism)
  if (enableDisplacement && layers.displacement) {
    // Primary wrinkle depth via multiply
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = intensity * 1.1;
    ctx.drawImage(layers.displacement, 0, 0, width, height);

    // Fabric weave texture via soft-light (stronger for tactile feel)
    ctx.globalCompositeOperation = "soft-light";
    ctx.globalAlpha = intensity * 0.85;
    ctx.drawImage(layers.displacement, 0, 0, width, height);

    // Subtle surface detail via overlay
    ctx.globalCompositeOperation = "overlay";
    ctx.globalAlpha = intensity * 0.35;
    ctx.drawImage(layers.displacement, 0, 0, width, height);

    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  // Step 5: Shadow layer (multiply blend — adds depth in creases)
  if (enableShadow && layers.shadow) {
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = intensity * shadowIntensity;
    ctx.drawImage(layers.shadow, 0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  // Step 6: Highlight layer (screen blend — adds shine on fold peaks)
  if (enableHighlight && layers.highlight) {
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = intensity * highlightIntensity;
    ctx.drawImage(layers.highlight, 0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  // Step 6a: Ambient occlusion — darken creases/folds (item 22)
  // Uses shadow layer with stronger multiply to deepen crevices
  if (enableShadow && layers.shadow) {
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = intensity * 0.3;
    ctx.drawImage(layers.shadow, 0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  // Step 6b: Specular highlight pass — adds subtle fabric sheen
  if (enableHighlight && layers.highlight) {
    ctx.globalCompositeOperation = "color-dodge";
    ctx.globalAlpha = intensity * 0.12;
    ctx.drawImage(layers.highlight, 0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  // Step 7: Alpha mask (cuts out background)
  if (enableAlphaMask && layers.alphaMask) {
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(layers.alphaMask, 0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
  }

  return canvas;
}

/* ------------------------------------------------------------------ */
/*  Convenience wrappers                                               */
/* ------------------------------------------------------------------ */

/**
 * Composite a design preview using a bundle manifest.
 * Used by the design tool for real-time preview.
 */
export async function compositeDesignPreview(
  manifest: BundleManifest,
  designCanvas: HTMLCanvasElement | OffscreenCanvas,
  colorHex: string,
  viewName: string,
  options?: CompositeOptions,
): Promise<HTMLCanvasElement> {
  const viewLayers = manifest.views[viewName];
  if (!viewLayers) {
    throw new Error(`No bundle layers for view: ${viewName}`);
  }

  // Check for color-specific source variant
  const effectiveLayers: ViewLayers = { ...viewLayers };
  if (viewLayers.colorVariants?.[colorHex]?.source) {
    effectiveLayers.source = viewLayers.colorVariants[colorHex].source;
  }

  const loaded = await loadBundleImages(effectiveLayers);
  const printArea = manifest.printAreas[viewName] || manifest.safezones[viewName];

  return compositeColorMockup(loaded.source, colorHex, loaded, designCanvas, printArea, options);
}

/**
 * Generate a single color mockup without design overlay.
 * Used for pre-rendering color variants for storefront cards.
 */
export async function generateColorVariant(
  manifest: BundleManifest,
  colorHex: string,
  viewName: string,
  options?: CompositeOptions,
): Promise<Blob> {
  const viewLayers = manifest.views[viewName];
  if (!viewLayers) {
    throw new Error(`No bundle layers for view: ${viewName}`);
  }

  const effectiveLayers: ViewLayers = { ...viewLayers };
  if (viewLayers.colorVariants?.[colorHex]?.source) {
    effectiveLayers.source = viewLayers.colorVariants[colorHex].source;
  }

  const loaded = await loadBundleImages(effectiveLayers);
  const canvas = compositeColorMockup(loaded.source, colorHex, loaded, undefined, undefined, options);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Failed to export canvas to blob"))),
      "image/png",
      1.0,
    );
  });
}

/**
 * Batch generate all color × view combinations.
 * Returns a Map keyed by "{viewName}|{colorHex}".
 */
export async function generateAllColorVariants(
  manifest: BundleManifest,
  onProgress?: (done: number, total: number) => void,
): Promise<Map<string, Blob>> {
  const results = new Map<string, Blob>();
  const viewNames = Object.keys(manifest.views);
  const total = viewNames.length * manifest.colors.length;
  let done = 0;

  for (const viewName of viewNames) {
    for (const color of manifest.colors) {
      try {
        const blob = await generateColorVariant(manifest, color.hex, viewName);
        results.set(`${viewName}|${color.hex}`, blob);
      } catch (err) {
        console.warn(`[BundleCompositor] Failed to generate ${viewName}|${color.hex}:`, err);
      }
      done++;
      onProgress?.(done, total);
    }
  }

  return results;
}

/* ------------------------------------------------------------------ */
/*  Multi-layer composite utility (reusable from displacementMap.ts)   */
/* ------------------------------------------------------------------ */

/**
 * Apply multiple technical layers to a base canvas.
 * Standalone utility that can be used independently of the full bundle system.
 */
export function applyMultiLayerComposite(
  baseCanvas: HTMLCanvasElement,
  layers: {
    shadow?: HTMLImageElement | ImageBitmap;
    highlight?: HTMLImageElement | ImageBitmap;
    displacement?: HTMLImageElement | ImageBitmap;
    alphaMask?: HTMLImageElement | ImageBitmap;
  },
  intensity = 0.35,
): HTMLCanvasElement {
  const width = baseCanvas.width;
  const height = baseCanvas.height;

  const result = document.createElement("canvas");
  result.width = width;
  result.height = height;
  const ctx = result.getContext("2d")!;

  // Base
  ctx.drawImage(baseCanvas, 0, 0);

  // Displacement (multi-pass)
  if (layers.displacement) {
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = intensity;
    ctx.drawImage(layers.displacement, 0, 0, width, height);

    ctx.globalCompositeOperation = "soft-light";
    ctx.globalAlpha = intensity * 0.7;
    ctx.drawImage(layers.displacement, 0, 0, width, height);

    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  // Shadow
  if (layers.shadow) {
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = intensity * 0.8;
    ctx.drawImage(layers.shadow, 0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  // Highlight
  if (layers.highlight) {
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = intensity * 0.6;
    ctx.drawImage(layers.highlight, 0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  // Alpha mask (cut background)
  if (layers.alphaMask) {
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(layers.alphaMask, 0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
  }

  return result;
}

/* ------------------------------------------------------------------ */
/*  Validation helpers                                                 */
/* ------------------------------------------------------------------ */

/**
 * Check if a source image is suitable for bundle derivation.
 * Returns validation result with confidence scores.
 */
export interface SourceValidation {
  isValid: boolean;
  hasTransparentBackground: boolean;
  isCentered: boolean;
  confidence: number;
  warnings: string[];
}

export function validateSourceImage(imageData: ImageData): SourceValidation {
  const { data, width, height } = imageData;
  const warnings: string[] = [];

  // Check for transparent background (sample corners)
  let transparentCornerPixels = 0;
  const cornerSamples = [
    [0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1],
    [10, 10], [width - 11, 10], [10, height - 11], [width - 11, height - 11],
  ];
  for (const [x, y] of cornerSamples) {
    const idx = (y * width + x) * 4;
    if (data[idx + 3] < 10) transparentCornerPixels++;
  }
  const hasTransparentBackground = transparentCornerPixels >= 6;
  if (!hasTransparentBackground) {
    warnings.push("Image does not appear to have a transparent background. Consider removing the background first.");
  }

  // Check centering: find bounding box of non-transparent pixels
  let minX = width, maxX = 0, minY = height, maxY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const contentWidth = maxX - minX;
  const contentHeight = maxY - minY;
  const centerX = (minX + maxX) / 2;
  const expectedCenterX = width / 2;
  const centerOffset = Math.abs(centerX - expectedCenterX) / width;
  const isCentered = centerOffset < 0.05;
  if (!isCentered) {
    warnings.push("Garment does not appear to be centered horizontally.");
  }

  // Coverage check: garment should occupy a reasonable portion
  const coverage = (contentWidth * contentHeight) / (width * height);
  if (coverage < 0.15) {
    warnings.push("Garment appears very small in the image. Consider using a larger image.");
  }
  if (coverage > 0.95) {
    warnings.push("Garment fills almost the entire image. Consider adding some padding.");
  }

  const confidence = (hasTransparentBackground ? 40 : 10)
    + (isCentered ? 30 : 10)
    + (coverage > 0.2 && coverage < 0.9 ? 30 : 15);

  return {
    isValid: hasTransparentBackground && confidence >= 60,
    hasTransparentBackground,
    isCentered,
    confidence: Math.min(100, confidence),
    warnings,
  };
}
