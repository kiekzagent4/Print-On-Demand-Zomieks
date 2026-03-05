/* ------------------------------------------------------------------ *
 *  Displacement Map Mockup Renderer                                    *
 *                                                                      *
 *  Applies a displacement/wrinkle map overlay on top of the design    *
 *  to create realistic fabric texture appearance on mockups.           *
 *  Uses Canvas 2D globalCompositeOperation for blending.              *
 * ------------------------------------------------------------------ */

/**
 * Apply a displacement-style overlay to make flat designs look like they
 * sit naturally on fabric. Uses multiply + overlay composite blending.
 *
 * @param designCanvas — The canvas containing the flat design render
 * @param displacementUrl — URL to a grayscale wrinkle/fabric texture image
 * @param intensity — How strongly the texture affects the result (0-1)
 * @returns A new canvas with the composited result
 */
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

  // Step 1: Draw the original design
  ctx.drawImage(designCanvas as any, 0, 0);

  // Step 2: Apply multiply blend with the displacement texture
  // This darkens areas where the fabric has creases
  ctx.globalCompositeOperation = "multiply";
  ctx.globalAlpha = intensity;
  ctx.drawImage(displacementImg, 0, 0, width, height);

  // Step 3: Apply soft-light for subtle highlights on raised areas
  ctx.globalCompositeOperation = "soft-light";
  ctx.globalAlpha = intensity * 0.6;
  ctx.drawImage(displacementImg, 0, 0, width, height);

  // Reset
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;

  return result;
}

/**
 * Generate a procedural wrinkle texture as a canvas.
 * Used as a fallback when no displacement map image is provided.
 */
export function generateProceduralWrinkleMap(
  width: number,
  height: number,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  // Base gray
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, width, height);

  // Add procedural noise-like wrinkle patterns
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      // Simple sine-based fabric texture
      const wave1 = Math.sin(x * 0.02 + y * 0.01) * 15;
      const wave2 = Math.sin(x * 0.005 + y * 0.03) * 10;
      const wave3 = Math.sin((x + y) * 0.015) * 8;
      const noise = (Math.random() - 0.5) * 6;
      const val = 128 + wave1 + wave2 + wave3 + noise;
      const clamped = Math.max(0, Math.min(255, val));
      data[i] = clamped;
      data[i + 1] = clamped;
      data[i + 2] = clamped;
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(imageData, 0, 0);

  // Gaussian-like blur by redrawing at lower res and scaling back up
  const tmp = document.createElement("canvas");
  const tmpW = Math.max(1, width >> 2);
  const tmpH = Math.max(1, height >> 2);
  tmp.width = tmpW;
  tmp.height = tmpH;
  const tmpCtx = tmp.getContext("2d")!;
  tmpCtx.drawImage(canvas, 0, 0, tmpW, tmpH);
  ctx.drawImage(tmp, 0, 0, width, height);

  return canvas;
}
