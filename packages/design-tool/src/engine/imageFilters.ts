/* ------------------------------------------------------------------ *
 *  Image Filters — per-pixel processing for design tool               *
 *  Features: pixelate, posterize, invert, emboss, noise               *
 * ------------------------------------------------------------------ */

/**
 * Apply pixelation effect (mosaic / 8-bit look).
 * Downscales to blockSize resolution using nearest-neighbor, then upscales.
 */
export function applyPixelate(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, blockSize: number): void {
  if (blockSize < 2 || w === 0 || h === 0) return;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const bs = Math.min(blockSize, Math.min(w, h));

  for (let y = 0; y < h; y += bs) {
    for (let x = 0; x < w; x += bs) {
      // Average color of this block
      let r = 0, g = 0, b = 0, a = 0, count = 0;
      for (let dy = 0; dy < bs && y + dy < h; dy++) {
        for (let dx = 0; dx < bs && x + dx < w; dx++) {
          const i = ((y + dy) * w + (x + dx)) * 4;
          r += d[i]; g += d[i + 1]; b += d[i + 2]; a += d[i + 3];
          count++;
        }
      }
      r = Math.round(r / count);
      g = Math.round(g / count);
      b = Math.round(b / count);
      a = Math.round(a / count);

      // Fill block with average color
      for (let dy = 0; dy < bs && y + dy < h; dy++) {
        for (let dx = 0; dx < bs && x + dx < w; dx++) {
          const i = ((y + dy) * w + (x + dx)) * 4;
          d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a;
        }
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Apply posterize effect (reduce color levels per channel).
 * Creates bold, screen-print-ready artwork.
 */
export function applyPosterize(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, levels: number): void {
  if (levels < 2 || levels > 255) return;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const factor = 255 / (levels - 1);

  for (let i = 0; i < d.length; i += 4) {
    d[i]     = Math.round(Math.round(d[i] / factor) * factor);
    d[i + 1] = Math.round(Math.round(d[i + 1] / factor) * factor);
    d[i + 2] = Math.round(Math.round(d[i + 2] / factor) * factor);
  }
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Invert all colors (photographic negative).
 */
export function applyInvert(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number): void {
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i]     = 255 - d[i];
    d[i + 1] = 255 - d[i + 1];
    d[i + 2] = 255 - d[i + 2];
    // Alpha preserved
  }
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Apply noise/grain effect (film grain texture).
 * @param amount - Intensity 1-100
 */
export function applyNoise(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, amount: number): void {
  if (amount <= 0) return;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const strength = amount * 2.55; // scale to 0-255

  for (let i = 0; i < d.length; i += 4) {
    const noise = (Math.random() - 0.5) * strength;
    d[i]     = Math.max(0, Math.min(255, d[i] + noise));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + noise));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + noise));
  }
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Apply emboss effect (3D raised/carved appearance).
 * Uses a 3×3 convolution kernel for directional embossing.
 * @param intensity - Strength 0.1-2.0
 */
export function applyEmboss(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, intensity: number): void {
  if (intensity <= 0 || w < 3 || h < 3) return;
  const imgData = ctx.getImageData(0, 0, w, h);
  const src = new Uint8ClampedArray(imgData.data);
  const d = imgData.data;

  // Emboss kernel (bottom-right lighting direction)
  const kernel = [
    -2 * intensity, -1 * intensity, 0,
    -1 * intensity,  1,             1 * intensity,
     0,              1 * intensity, 2 * intensity,
  ];

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const di = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            const si = ((y + ky) * w + (x + kx)) * 4 + c;
            sum += src[si] * kernel[(ky + 1) * 3 + (kx + 1)];
          }
        }
        d[di + c] = Math.max(0, Math.min(255, sum + 128));
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Apply all pixel-level filters in sequence on a canvas.
 * Called after CSS filter-based effects (brightness, contrast, etc.)
 * which are handled by the browser's filter property.
 */
export function applyPixelFilters(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  w: number, h: number,
  filters: { pixelate?: number; posterize?: number; invert?: boolean; noise?: number; emboss?: number },
): void {
  // Order matters: structural changes first, then color, then noise
  if (filters.pixelate && filters.pixelate >= 2) applyPixelate(ctx, w, h, filters.pixelate);
  if (filters.posterize && filters.posterize >= 2) applyPosterize(ctx, w, h, filters.posterize);
  if (filters.invert) applyInvert(ctx, w, h);
  if (filters.emboss && filters.emboss > 0) applyEmboss(ctx, w, h, filters.emboss);
  if (filters.noise && filters.noise > 0) applyNoise(ctx, w, h, filters.noise);
}
