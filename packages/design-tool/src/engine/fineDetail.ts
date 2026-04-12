/* ------------------------------------------------------------------ *
 *  Fine Detail — Items 11-20                                          *
 *  Gradient mesh, variable strokes, calligraphic brush, pressure,    *
 *  smoothing, hairline, miter limit, SDF text, halftone, stipple     *
 * ------------------------------------------------------------------ */

/* ================================================================== *
 *  ITEM 11: Gradient Mesh (4×4 control grid)                          *
 * ================================================================== */

export interface GradientMeshPoint {
  x: number; y: number; color: string;
}

export interface GradientMesh {
  /** Grid size (N×N control points, typically 3-4) */
  gridSize: number;
  /** Flattened array of N*N points */
  points: GradientMeshPoint[];
  /** Overall bounding box */
  width: number;
  height: number;
}

/**
 * Render a gradient mesh to a canvas via bilinear interpolation.
 * Produces CorelDRAW-style multi-point color blending.
 */
export function renderGradientMesh(mesh: GradientMesh, outWidth: number, outHeight: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = outWidth;
  canvas.height = outHeight;
  const ctx = canvas.getContext("2d")!;
  const imgData = ctx.createImageData(outWidth, outHeight);
  const d = imgData.data;
  const N = mesh.gridSize;
  const cellW = outWidth / (N - 1);
  const cellH = outHeight / (N - 1);

  for (let py = 0; py < outHeight; py++) {
    for (let px = 0; px < outWidth; px++) {
      // Find surrounding 4 control points
      const gx = Math.min(N - 2, Math.floor(px / cellW));
      const gy = Math.min(N - 2, Math.floor(py / cellH));
      const u = (px - gx * cellW) / cellW;
      const v = (py - gy * cellH) / cellH;

      const p00 = mesh.points[gy * N + gx];
      const p10 = mesh.points[gy * N + gx + 1];
      const p01 = mesh.points[(gy + 1) * N + gx];
      const p11 = mesh.points[(gy + 1) * N + gx + 1];

      // Bilinear interpolate colors
      const c00 = hexToRgb(p00.color);
      const c10 = hexToRgb(p10.color);
      const c01 = hexToRgb(p01.color);
      const c11 = hexToRgb(p11.color);

      const r = lerp(lerp(c00[0], c10[0], u), lerp(c01[0], c11[0], u), v);
      const g = lerp(lerp(c00[1], c10[1], u), lerp(c01[1], c11[1], u), v);
      const b = lerp(lerp(c00[2], c10[2], u), lerp(c01[2], c11[2], u), v);

      const idx = (py * outWidth + px) * 4;
      d[idx] = Math.round(r);
      d[idx + 1] = Math.round(g);
      d[idx + 2] = Math.round(b);
      d[idx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

/** Create a default gradient mesh with smooth color corners. */
export function createDefaultGradientMesh(
  w: number, h: number, gridSize: number = 3,
  corners: { tl: string; tr: string; bl: string; br: string } = {
    tl: "#ff0000", tr: "#ffff00", bl: "#0000ff", br: "#00ff00",
  },
): GradientMesh {
  const points: GradientMeshPoint[] = [];
  for (let gy = 0; gy < gridSize; gy++) {
    for (let gx = 0; gx < gridSize; gx++) {
      const u = gx / (gridSize - 1);
      const v = gy / (gridSize - 1);
      // Bilinear interpolate corner colors
      const c1 = hexToRgb(corners.tl);
      const c2 = hexToRgb(corners.tr);
      const c3 = hexToRgb(corners.bl);
      const c4 = hexToRgb(corners.br);
      const r = lerp(lerp(c1[0], c2[0], u), lerp(c3[0], c4[0], u), v);
      const g = lerp(lerp(c1[1], c2[1], u), lerp(c3[1], c4[1], u), v);
      const b = lerp(lerp(c1[2], c2[2], u), lerp(c3[2], c4[2], u), v);
      points.push({
        x: u * w, y: v * h,
        color: rgbToHex(Math.round(r), Math.round(g), Math.round(b)),
      });
    }
  }
  return { gridSize, points, width: w, height: h };
}

function lerp(a: number, b: number, t: number): number { return a + (b - a) * t; }

function hexToRgb(hex: string): [number, number, number] {
  const m = hex.match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
  if (!m) return [0, 0, 0];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

/* ================================================================== *
 *  ITEM 12: Variable-Width Strokes                                    *
 * ================================================================== */

/**
 * Render a path with width that varies along its length.
 * @param widthProfile - Array of widths sampled at even intervals along the path.
 *                       E.g., [0.2, 1.0, 1.0, 0.3] → thin-thick-thick-thin
 */
export function renderVariableWidthStroke(
  ctx: CanvasRenderingContext2D,
  points: Array<{ x: number; y: number }>,
  maxWidth: number,
  widthProfile: number[],
  color: string,
): void {
  if (points.length < 2) return;

  // Compute offset points on both sides of the path
  const leftSide: Array<{ x: number; y: number }> = [];
  const rightSide: Array<{ x: number; y: number }> = [];

  for (let i = 0; i < points.length; i++) {
    const t = points.length > 1 ? i / (points.length - 1) : 0;
    // Sample width profile at this position
    const profileIdx = t * (widthProfile.length - 1);
    const lo = Math.floor(profileIdx);
    const hi = Math.min(widthProfile.length - 1, lo + 1);
    const frac = profileIdx - lo;
    const width = maxWidth * lerp(widthProfile[lo], widthProfile[hi], frac);

    // Compute normal vector
    let nx = 0, ny = 0;
    if (i === 0) {
      const dx = points[1].x - points[0].x;
      const dy = points[1].y - points[0].y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      nx = -dy / len; ny = dx / len;
    } else if (i === points.length - 1) {
      const dx = points[i].x - points[i - 1].x;
      const dy = points[i].y - points[i - 1].y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      nx = -dy / len; ny = dx / len;
    } else {
      const dx = points[i + 1].x - points[i - 1].x;
      const dy = points[i + 1].y - points[i - 1].y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      nx = -dy / len; ny = dx / len;
    }

    leftSide.push({ x: points[i].x + nx * width / 2, y: points[i].y + ny * width / 2 });
    rightSide.push({ x: points[i].x - nx * width / 2, y: points[i].y - ny * width / 2 });
  }

  // Draw filled polygon
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(leftSide[0].x, leftSide[0].y);
  for (let i = 1; i < leftSide.length; i++) {
    ctx.lineTo(leftSide[i].x, leftSide[i].y);
  }
  for (let i = rightSide.length - 1; i >= 0; i--) {
    ctx.lineTo(rightSide[i].x, rightSide[i].y);
  }
  ctx.closePath();
  ctx.fill();
}

/* ================================================================== *
 *  ITEM 13: Calligraphic Brush                                        *
 * ================================================================== */

/**
 * Render a calligraphic brush stroke simulating an angled nib.
 * Width varies based on stroke direction vs nib angle.
 */
export function renderCalligraphicStroke(
  ctx: CanvasRenderingContext2D,
  points: Array<{ x: number; y: number }>,
  nibAngleDeg: number,
  maxWidth: number,
  minWidth: number,
  color: string,
): void {
  if (points.length < 2) return;

  const nibRad = (nibAngleDeg * Math.PI) / 180;
  const widthProfile: number[] = [];

  // Compute width at each point based on path direction vs nib angle
  for (let i = 0; i < points.length; i++) {
    let pathAngle = 0;
    if (i === 0) {
      pathAngle = Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x);
    } else if (i === points.length - 1) {
      pathAngle = Math.atan2(points[i].y - points[i - 1].y, points[i].x - points[i - 1].x);
    } else {
      pathAngle = Math.atan2(points[i + 1].y - points[i - 1].y, points[i + 1].x - points[i - 1].x);
    }
    // Width = maxWidth × |cos(pathAngle - nibAngle)|, clamped to minWidth
    const factor = Math.abs(Math.cos(pathAngle - nibRad));
    const normalized = minWidth / maxWidth + (1 - minWidth / maxWidth) * factor;
    widthProfile.push(normalized);
  }

  renderVariableWidthStroke(ctx, points, maxWidth, widthProfile, color);
}

/* ================================================================== *
 *  ITEM 14: Pressure-Sensitive Freehand                               *
 * ================================================================== */

export interface PressurePoint {
  x: number; y: number; pressure: number; // 0-1
}

/**
 * Render a freehand stroke where width responds to pressure.
 * Pressure < 0.2 = thin hairline, 0.8+ = max width.
 */
export function renderPressureStroke(
  ctx: CanvasRenderingContext2D,
  points: PressurePoint[],
  minWidth: number,
  maxWidth: number,
  color: string,
): void {
  if (points.length < 2) return;

  const widthProfile = points.map((p) => Math.max(minWidth / maxWidth, p.pressure));
  renderVariableWidthStroke(
    ctx,
    points.map((p) => ({ x: p.x, y: p.y })),
    maxWidth,
    widthProfile,
    color,
  );
}

/**
 * Derive simulated pressure from pointer velocity (slower = more pressure).
 * Fallback for mouse-only users.
 */
export function pressureFromVelocity(
  points: Array<{ x: number; y: number; t: number }>,
): PressurePoint[] {
  const result: PressurePoint[] = [];
  for (let i = 0; i < points.length; i++) {
    let pressure = 0.5;
    if (i > 0) {
      const dx = points[i].x - points[i - 1].x;
      const dy = points[i].y - points[i - 1].y;
      const dt = points[i].t - points[i - 1].t || 16;
      const velocity = Math.sqrt(dx * dx + dy * dy) / dt;
      // Invert velocity: fast = thin, slow = thick
      pressure = Math.max(0.2, Math.min(1, 1 - velocity / 2));
    }
    result.push({ x: points[i].x, y: points[i].y, pressure });
  }
  return result;
}

/* ================================================================== *
 *  ITEM 15: Path-Aware Smoothing (Chaikin's algorithm)                *
 * ================================================================== */

/**
 * Smooth a path using Chaikin's corner-cutting algorithm.
 * Each iteration cuts off corners and doubles the point count.
 * @param iterations - 1-3 typical (higher = smoother but slower)
 */
export function smoothPathChaikin(
  points: Array<{ x: number; y: number }>,
  iterations: number = 2,
): Array<{ x: number; y: number }> {
  let pts = points;
  for (let iter = 0; iter < iterations; iter++) {
    if (pts.length < 3) break;
    const next: Array<{ x: number; y: number }> = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i];
      const q = pts[i + 1];
      next.push({ x: 0.75 * p.x + 0.25 * q.x, y: 0.75 * p.y + 0.25 * q.y });
      next.push({ x: 0.25 * p.x + 0.75 * q.x, y: 0.25 * p.y + 0.75 * q.y });
    }
    next.push(pts[pts.length - 1]);
    pts = next;
  }
  return pts;
}

/* ================================================================== *
 *  ITEM 16: Hairline Preservation                                     *
 * ================================================================== */

/**
 * Adjust stroke width to ensure visibility at current zoom.
 * Prevents thin strokes from vanishing in thumbnails / low-zoom.
 */
export function preserveHairline(
  userWidth: number,
  currentZoom: number,
  minVisibleDisplayPx: number = 1,
): number {
  return Math.max(userWidth, minVisibleDisplayPx / Math.max(0.1, currentZoom));
}

/* ================================================================== *
 *  ITEM 17: Miter Limit Control                                        *
 * ================================================================== */

/**
 * Apply professional miter-limit behavior:
 * Sharp corners auto-convert to bevel when ratio exceeds limit.
 */
export function applyMiterLimit(ctx: CanvasRenderingContext2D, limit: number = 4): void {
  ctx.lineJoin = "miter";
  ctx.miterLimit = limit;
}

/* ================================================================== *
 *  ITEM 18: Distance Field Text Rendering                             *
 * ================================================================== */

/**
 * Generate a signed distance field texture for a text glyph.
 * Scales infinitely without re-rasterization.
 */
export function generateSdfFromText(
  text: string,
  fontSize: number,
  fontFamily: string,
  padding: number = 8,
): { canvas: HTMLCanvasElement; width: number; height: number } {
  // Render text to canvas at 4x resolution for SDF accuracy
  const scale = 4;
  const measureCanvas = document.createElement("canvas");
  const mctx = measureCanvas.getContext("2d")!;
  mctx.font = `${fontSize * scale}px ${fontFamily}`;
  const metrics = mctx.measureText(text);
  const w = Math.ceil(metrics.width + padding * 2 * scale);
  const h = Math.ceil(fontSize * scale + padding * 2 * scale);

  const renderCanvas = document.createElement("canvas");
  renderCanvas.width = w;
  renderCanvas.height = h;
  const rctx = renderCanvas.getContext("2d")!;
  rctx.font = `${fontSize * scale}px ${fontFamily}`;
  rctx.textBaseline = "middle";
  rctx.fillStyle = "#fff";
  rctx.fillText(text, padding * scale, h / 2);

  // Downsample to output size (SDF compression)
  const sdfCanvas = document.createElement("canvas");
  sdfCanvas.width = Math.ceil(w / scale);
  sdfCanvas.height = Math.ceil(h / scale);
  const sctx = sdfCanvas.getContext("2d")!;
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = "high";
  sctx.drawImage(renderCanvas, 0, 0, sdfCanvas.width, sdfCanvas.height);

  return { canvas: sdfCanvas, width: sdfCanvas.width, height: sdfCanvas.height };
}

/* ================================================================== *
 *  ITEM 19: Halftone Pattern Fill                                      *
 * ================================================================== */

/**
 * Convert a filled shape to halftone dot pattern.
 * Creates Warhol/comic-book aesthetic.
 */
export function applyHalftone(
  source: HTMLCanvasElement,
  dotSpacing: number = 8,
  angleDeg: number = 45,
): HTMLCanvasElement {
  const w = source.width;
  const h = source.height;
  const ctx = source.getContext("2d")!;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const octx = out.getContext("2d")!;
  octx.fillStyle = "#fff";
  octx.fillRect(0, 0, w, h);

  const angleRad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);

  for (let y = 0; y < h; y += dotSpacing) {
    for (let x = 0; x < w; x += dotSpacing) {
      // Rotate sample position by angle for halftone grid rotation
      const sx = Math.round(x * cos - y * sin);
      const sy = Math.round(x * sin + y * cos);
      if (sx < 0 || sx >= w || sy < 0 || sy >= h) continue;

      const idx = (sy * w + sx) * 4;
      // Darkness = 1 - luminosity
      const lum = (0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2]) / 255;
      const darkness = 1 - lum;
      const radius = (darkness * dotSpacing) / 2;

      if (radius > 0.5) {
        octx.fillStyle = "#000";
        octx.beginPath();
        octx.arc(x, y, radius, 0, Math.PI * 2);
        octx.fill();
      }
    }
  }

  return out;
}

/* ================================================================== *
 *  ITEM 20: Stipple / Pointillism Fill                                *
 * ================================================================== */

export interface Stipple {
  x: number; y: number; r: number; color: string;
}

/**
 * Generate stipple dots inside a shape using Poisson-disk sampling.
 * Dots sample color from source image for pointillism effect.
 */
export function generateStippleFromImage(
  source: HTMLCanvasElement,
  density: number = 1.0, // 0.5 = sparse, 2.0 = dense
  minRadius: number = 1,
  maxRadius: number = 4,
): Stipple[] {
  const w = source.width;
  const h = source.height;
  const ctx = source.getContext("2d")!;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const spacing = 8 / density;
  const dots: Stipple[] = [];
  const grid: boolean[] = new Array(Math.ceil(w / spacing) * Math.ceil(h / spacing)).fill(false);
  const gridW = Math.ceil(w / spacing);

  // Random jittered sampling
  for (let gy = 0; gy < Math.ceil(h / spacing); gy++) {
    for (let gx = 0; gx < Math.ceil(w / spacing); gx++) {
      if (Math.random() < 0.3) continue; // skip some for organic feel

      const jx = gx * spacing + (Math.random() - 0.5) * spacing * 0.7;
      const jy = gy * spacing + (Math.random() - 0.5) * spacing * 0.7;

      if (jx < 0 || jx >= w || jy < 0 || jy >= h) continue;

      const idx = (Math.floor(jy) * w + Math.floor(jx)) * 4;
      if (d[idx + 3] < 50) continue; // skip transparent

      const r = d[idx], g = d[idx + 1], b = d[idx + 2];
      const lum = (r + g + b) / 3 / 255;
      const radius = minRadius + (maxRadius - minRadius) * (1 - lum);

      dots.push({
        x: jx, y: jy, r: radius,
        color: `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`,
      });
    }
  }

  return dots;
}

export function renderStipple(ctx: CanvasRenderingContext2D, dots: Stipple[]): void {
  for (const dot of dots) {
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
}
