/* ------------------------------------------------------------------ *
 *  Displacement Map Mockup Renderer — HD Quality                      *
 *                                                                      *
 *  Multi-pass compositing pipeline to make flat designs look like     *
 *  they naturally sit on real fabric. Uses Canvas 2D composite ops    *
 *  for high-performance GPU-accelerated blending.                     *
 * ------------------------------------------------------------------ */

/* ---- Simplex-style noise for fabric texture ---------------------- */

function hash2d(x: number, y: number): number {
  let h = x * 374761393 + y * 668265263;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) & 0x7fffffff) / 0x7fffffff;
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  // Smooth interpolation (hermite)
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash2d(ix, iy);
  const n10 = hash2d(ix + 1, iy);
  const n01 = hash2d(ix, iy + 1);
  const n11 = hash2d(ix + 1, iy + 1);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

/** Multi-octave fractal noise. Returns 0-1. */
function fbmNoise(x: number, y: number, octaves = 5): number {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;
  let maxValue = 0;
  for (let i = 0; i < octaves; i++) {
    value += smoothNoise(x * frequency, y * frequency) * amplitude;
    maxValue += amplitude;
    amplitude *= 0.5;
    frequency *= 2.0;
  }
  return value / maxValue;
}

/* ---- Blending pipeline ------------------------------------------- */

/**
 * Apply a multi-pass displacement overlay for realistic fabric appearance.
 *
 * Pipeline:
 *   1. Base design (source)
 *   2. Multiply pass — darkens creases
 *   3. Soft-light pass — subtle highlight/shadow modulation
 *   4. Overlay pass — enhances contrast in fabric folds
 *   5. Edge vignette — soft darkening around shirt edges for 3D depth
 *
 * @param designCanvas — Canvas with the flat mockup render
 * @param displacementUrl — Grayscale wrinkle/fabric texture URL
 * @param intensity — Overall effect strength (0-1, default 0.35)
 */
/**
 * Item 11: True per-pixel geometric displacement mapping.
 * Unlike blend overlay (which only changes brightness), this actually
 * remaps pixel positions based on displacement map values — creating
 * real fabric deformation like CorelDRAW/Photoshop displacement filters.
 *
 * @param source - Source design canvas
 * @param dispMap - Grayscale displacement map (128=neutral, 0=max negative, 255=max positive)
 * @param maxOffset - Maximum pixel offset at full displacement (default 3px)
 */
export function applyGeometricDisplacement(
  source: HTMLCanvasElement,
  dispMap: HTMLCanvasElement | HTMLImageElement,
  maxOffset = 3,
): HTMLCanvasElement {
  const w = source.width;
  const h = source.height;

  // Read source pixels
  const srcCtx = source.getContext("2d")!;
  const srcData = srcCtx.getImageData(0, 0, w, h);
  const src = srcData.data;

  // Read displacement map
  const dCanvas = document.createElement("canvas");
  dCanvas.width = w;
  dCanvas.height = h;
  const dCtx = dCanvas.getContext("2d")!;
  dCtx.drawImage(dispMap, 0, 0, w, h);
  const dData = dCtx.getImageData(0, 0, w, h).data;

  // Create output
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const outCtx = out.getContext("2d")!;
  const outData = outCtx.createImageData(w, h);
  const dst = outData.data;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const di = (y * w + x) * 4;
      // Displacement value: 128=neutral, <128=negative offset, >128=positive
      const dispVal = (dData[di] - 128) / 128; // -1 to +1
      const offsetX = Math.round(dispVal * maxOffset);
      const offsetY = Math.round(dispVal * maxOffset * 0.7); // less vertical

      // Sample from offset position with bounds clamping
      const sx = Math.max(0, Math.min(w - 1, x + offsetX));
      const sy = Math.max(0, Math.min(h - 1, y + offsetY));
      const si = (sy * w + sx) * 4;

      dst[di]     = src[si];
      dst[di + 1] = src[si + 1];
      dst[di + 2] = src[si + 2];
      dst[di + 3] = src[si + 3];
    }
  }

  outCtx.putImageData(outData, 0, 0);
  return out;
}

export async function applyDisplacementOverlay(
  designCanvas: HTMLCanvasElement | OffscreenCanvas,
  displacementUrl: string,
  intensity = 0.35,
): Promise<HTMLCanvasElement> {
  const width = designCanvas.width;
  const height = designCanvas.height;

  // Load displacement map texture
  const displacementImg = new Image();
  displacementImg.crossOrigin = "anonymous";
  await new Promise<void>((resolve, reject) => {
    displacementImg.onload = () => resolve();
    displacementImg.onerror = () => reject(new Error("Failed to load displacement map"));
    displacementImg.src = displacementUrl;
  });

  // Create result canvas
  const result = document.createElement("canvas");
  result.width = width;
  result.height = height;
  const ctx = result.getContext("2d")!;

  // Pass 1: Draw original design
  ctx.drawImage(designCanvas as HTMLCanvasElement, 0, 0);

  // Pass 2: Multiply blend — darkens crease areas
  ctx.globalCompositeOperation = "multiply";
  ctx.globalAlpha = intensity;
  ctx.drawImage(displacementImg, 0, 0, width, height);

  // Pass 3: Soft-light — modulates mid-tones for fabric depth
  ctx.globalCompositeOperation = "soft-light";
  ctx.globalAlpha = intensity * 0.7;
  ctx.drawImage(displacementImg, 0, 0, width, height);

  // Pass 4: Overlay — enhances contrast in fold areas
  ctx.globalCompositeOperation = "overlay";
  ctx.globalAlpha = intensity * 0.25;
  ctx.drawImage(displacementImg, 0, 0, width, height);

  // Pass 5: Edge vignette for 3D depth
  ctx.globalCompositeOperation = "multiply";
  ctx.globalAlpha = 0.12;
  const vigGrad = ctx.createRadialGradient(
    width / 2, height * 0.42, width * 0.18,
    width / 2, height * 0.42, width * 0.52,
  );
  vigGrad.addColorStop(0, "rgba(255,255,255,1)");
  vigGrad.addColorStop(0.6, "rgba(240,240,240,1)");
  vigGrad.addColorStop(1, "rgba(180,180,190,1)");
  ctx.fillStyle = vigGrad;
  ctx.fillRect(0, 0, width, height);

  // Reset
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;

  return result;
}

/* ---- Procedural wrinkle map generators --------------------------- */

/**
 * Generate a high-quality procedural wrinkle/fabric texture.
 * Uses multi-octave noise with directional fabric weave pattern,
 * vertical seam highlights, and shoulder fold lines.
 */
export function generateProceduralWrinkleMap(
  width: number,
  height: number,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  // Base neutral gray
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, width, height);

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  const cx = width / 2;
  const cy = height * 0.42; // chest centre

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const nx = x / width;
      const ny = y / height;

      // Large-scale fabric folds (low frequency)
      const fold1 = fbmNoise(nx * 3.0, ny * 2.5, 3) * 20 - 10;
      // Medium wrinkles
      const fold2 = fbmNoise(nx * 8.0 + 5.3, ny * 6.0 + 2.1, 4) * 12 - 6;
      // Fine fabric weave texture (high frequency)
      const weave = (Math.sin(x * 0.8) * Math.cos(y * 0.8)) * 3;
      // Micro grain
      const grain = (Math.random() - 0.5) * 4;

      // Vertical centre seam — subtle light line
      const distFromCenter = Math.abs(x - cx) / width;
      const seamLine = distFromCenter < 0.005 ? 8 : 0;

      // Shoulder fold emphasis (diagonal lines from collar area)
      const shoulderL = Math.abs((x - cx) + (y - height * 0.12) * 1.5);
      const shoulderR = Math.abs((x - cx) - (y - height * 0.12) * 1.5);
      const shoulderFold =
        (shoulderL < width * 0.02 ? 5 : 0) +
        (shoulderR < width * 0.02 ? 5 : 0);

      // Radial falloff — more wrinkles towards edges
      const dx = (x - cx) / width;
      const dy = (y - cy) / height;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const edgeIntensity = 1 + dist * 0.4;

      const val = 128 + (fold1 + fold2 + weave + grain + seamLine + shoulderFold) * edgeIntensity;
      const clamped = Math.max(0, Math.min(255, val));
      data[i] = clamped;
      data[i + 1] = clamped;
      data[i + 2] = clamped;
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(imageData, 0, 0);

  // Smooth pass — blur for natural look (scale down, then back up)
  const tmp = document.createElement("canvas");
  const tmpW = Math.max(1, width >> 2);
  const tmpH = Math.max(1, height >> 2);
  tmp.width = tmpW;
  tmp.height = tmpH;
  const tmpCtx = tmp.getContext("2d")!;
  tmpCtx.drawImage(canvas, 0, 0, tmpW, tmpH);
  ctx.globalAlpha = 0.7;
  ctx.drawImage(tmp, 0, 0, width, height);
  ctx.globalAlpha = 1;

  return canvas;
}

/**
 * Generate an HD wrinkle map (4× base) for high-quality export.
 * Uses more octaves of noise for finer detail at print resolution.
 */
export function generateHDWrinkleMap(
  width: number,
  height: number,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, width, height);

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  const cx = width / 2;
  const cy = height * 0.42;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const nx = x / width;
      const ny = y / height;

      // Multi-octave noise for realistic fabric wrinkles
      const fold1 = fbmNoise(nx * 3.0, ny * 2.5, 6) * 24 - 12;
      const fold2 = fbmNoise(nx * 10.0 + 5.3, ny * 8.0 + 2.1, 5) * 16 - 8;
      const fold3 = fbmNoise(nx * 20.0 + 9.1, ny * 18.0 + 7.3, 4) * 8 - 4;
      // Fine fabric weave texture (more pronounced for cotton feel)
      const weave = (Math.sin(x * 0.8) * Math.cos(y * 0.8)) * 2.5;
      const microWeave = (Math.sin(x * 2.4 + 0.7) * Math.cos(y * 2.4 + 0.3)) * 1.2;
      const grain = (Math.random() - 0.5) * 1.5;

      // Item 21: Procedural seam & stitch detail
      // Center seam line (vertical stitch)
      const distFromCenter = Math.abs(x - cx) / width;
      const seamLine = distFromCenter < 0.003 ? 8 : 0;

      // Collar shadow (top area darkening for depth)
      const collarDark = ny < 0.15 ? (0.15 - ny) * 30 : 0;

      // Collar stitch (curved line near neckline)
      const collarDist = Math.abs(ny - 0.12);
      const collarCurve = Math.abs(nx - 0.5) * 0.8; // flatter at center
      const collarStitch = collarDist + collarCurve < 0.03 ? Math.abs(Math.sin(nx * 120)) * 5 : 0;

      // Sleeve seam lines (left and right edges at ~25% and ~75% width)
      const leftSleeve = Math.abs(nx - 0.22);
      const rightSleeve = Math.abs(nx - 0.78);
      const sleeveSeam = (leftSleeve < 0.004 || rightSleeve < 0.004) && ny > 0.08 && ny < 0.55 ? 6 : 0;

      // Hem stitch (bottom edge texture)
      const hemStitch = ny > 0.92 ? Math.abs(Math.sin(nx * 80)) * 4 : 0;

      // Shoulder seam (horizontal line across top)
      const shoulderSeam = Math.abs(ny - 0.10) < 0.003 && nx > 0.2 && nx < 0.8 ? 5 : 0;

      const dx = (x - cx) / width;
      const dy = (y - cy) / height;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const edgeIntensity = 1 + dist * 0.4;

      const val = 128 + (fold1 + fold2 + fold3 + weave + microWeave + grain + seamLine + collarStitch + sleeveSeam + shoulderSeam - collarDark + hemStitch) * edgeIntensity;
      const clamped = Math.max(0, Math.min(255, val));
      data[i] = clamped;
      data[i + 1] = clamped;
      data[i + 2] = clamped;
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(imageData, 0, 0);

  // Multi-pass blur for smooth result
  const tmp = document.createElement("canvas");
  const tmpW = Math.max(1, width >> 3);
  const tmpH = Math.max(1, height >> 3);
  tmp.width = tmpW;
  tmp.height = tmpH;
  const tmpCtx = tmp.getContext("2d")!;
  tmpCtx.drawImage(canvas, 0, 0, tmpW, tmpH);
  ctx.globalAlpha = 0.6;
  ctx.drawImage(tmp, 0, 0, width, height);
  ctx.globalAlpha = 1;

  return canvas;
}
