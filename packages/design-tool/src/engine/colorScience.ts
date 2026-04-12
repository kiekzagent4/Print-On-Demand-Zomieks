/* ------------------------------------------------------------------ *
 *  Color Science — Phase 2 (items 6-10)                               *
 *  Delta-E 2000, ProPhoto RGB, Lab editing, chromatic adaptation,    *
 *  Rec.2020 display output                                           *
 * ------------------------------------------------------------------ */

/* ================================================================== *
 *  SHARED UTILITIES — sRGB, XYZ, Lab conversions                      *
 * ================================================================== */

/** sRGB → linear RGB (remove gamma). */
function srgbToLinear(c: number): number {
  const n = c / 255;
  return n <= 0.04045 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
}

/** Linear RGB → sRGB (apply gamma). */
function linearToSrgb(c: number): number {
  const v = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(v * 255)));
}

/** sRGB → XYZ (D65 illuminant). */
export function srgbToXyz(r: number, g: number, b: number): [number, number, number] {
  const lR = srgbToLinear(r);
  const lG = srgbToLinear(g);
  const lB = srgbToLinear(b);
  // sRGB → XYZ (D65) matrix
  return [
    lR * 0.4124564 + lG * 0.3575761 + lB * 0.1804375,
    lR * 0.2126729 + lG * 0.7151522 + lB * 0.0721750,
    lR * 0.0193339 + lG * 0.1191920 + lB * 0.9503041,
  ];
}

/** XYZ → sRGB (D65 illuminant). */
export function xyzToSrgb(x: number, y: number, z: number): [number, number, number] {
  const lR = x *  3.2404542 + y * -1.5371385 + z * -0.4985314;
  const lG = x * -0.9692660 + y *  1.8760108 + z *  0.0415560;
  const lB = x *  0.0556434 + y * -0.2040259 + z *  1.0572252;
  return [linearToSrgb(lR), linearToSrgb(lG), linearToSrgb(lB)];
}

/** XYZ (D65) → CIELAB. */
export function xyzToLab(x: number, y: number, z: number): [number, number, number] {
  // Normalize to D65 reference white
  const xn = x / 0.95047;
  const yn = y / 1.00000;
  const zn = z / 1.08883;

  const f = (t: number): number => t > 0.008856 ? Math.cbrt(t) : (7.787 * t + 16 / 116);
  const fx = f(xn), fy = f(yn), fz = f(zn);

  const L = 116 * fy - 16;
  const a = 500 * (fx - fy);
  const b = 200 * (fy - fz);
  return [L, a, b];
}

/** CIELAB → XYZ (D65). */
export function labToXyz(L: number, a: number, b: number): [number, number, number] {
  const fy = (L + 16) / 116;
  const fx = a / 500 + fy;
  const fz = fy - b / 200;

  const fInv = (t: number): number => {
    const t3 = t * t * t;
    return t3 > 0.008856 ? t3 : (t - 16 / 116) / 7.787;
  };

  return [fInv(fx) * 0.95047, fInv(fy) * 1.00000, fInv(fz) * 1.08883];
}

/** sRGB hex → Lab */
export function hexToLab(hex: string): [number, number, number] {
  const m = hex.match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
  if (!m) return [0, 0, 0];
  const r = parseInt(m[1], 16);
  const g = parseInt(m[2], 16);
  const b = parseInt(m[3], 16);
  const [x, y, z] = srgbToXyz(r, g, b);
  return xyzToLab(x, y, z);
}

/** Lab → sRGB hex */
export function labToHex(L: number, a: number, b: number): string {
  const [x, y, z] = labToXyz(L, a, b);
  const [r, g, bl] = xyzToSrgb(x, y, z);
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${bl.toString(16).padStart(2, "0")}`;
}

/* ================================================================== *
 *  ITEM 6: Delta-E 2000 Color Difference                              *
 * ================================================================== */

/**
 * CIEDE2000 color difference formula — most perceptually accurate.
 * Returns 0 (identical) to ~100 (opposite colors).
 *
 * Typical interpretation:
 *   < 1.0  = not perceptible by human eyes
 *   1-2    = perceptible through close observation
 *   2-10   = perceptible at a glance
 *   10-49  = colors are more similar than opposite
 *   100    = colors are exactly the opposite
 */
export function deltaE2000(
  lab1: [number, number, number],
  lab2: [number, number, number],
  kL: number = 1, kC: number = 1, kH: number = 1,
): number {
  const [L1, a1, b1] = lab1;
  const [L2, a2, b2] = lab2;

  const C1 = Math.sqrt(a1 * a1 + b1 * b1);
  const C2 = Math.sqrt(a2 * a2 + b2 * b2);
  const Cmean = (C1 + C2) / 2;

  const G = 0.5 * (1 - Math.sqrt(Math.pow(Cmean, 7) / (Math.pow(Cmean, 7) + Math.pow(25, 7))));
  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;

  const C1p = Math.sqrt(a1p * a1p + b1 * b1);
  const C2p = Math.sqrt(a2p * a2p + b2 * b2);

  const h1p = hueAngle(a1p, b1);
  const h2p = hueAngle(a2p, b2);

  const dLp = L2 - L1;
  const dCp = C2p - C1p;

  let dhp = 0;
  if (C1p * C2p !== 0) {
    let diff = h2p - h1p;
    if (diff > 180) diff -= 360;
    else if (diff < -180) diff += 360;
    dhp = diff;
  }

  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * Math.PI / 180);

  const Lmean = (L1 + L2) / 2;
  const Cpmean = (C1p + C2p) / 2;

  let hpmean: number;
  if (C1p * C2p === 0) {
    hpmean = h1p + h2p;
  } else if (Math.abs(h1p - h2p) <= 180) {
    hpmean = (h1p + h2p) / 2;
  } else if (h1p + h2p < 360) {
    hpmean = (h1p + h2p + 360) / 2;
  } else {
    hpmean = (h1p + h2p - 360) / 2;
  }

  const T = 1 - 0.17 * Math.cos((hpmean - 30) * Math.PI / 180)
    + 0.24 * Math.cos((2 * hpmean) * Math.PI / 180)
    + 0.32 * Math.cos((3 * hpmean + 6) * Math.PI / 180)
    - 0.20 * Math.cos((4 * hpmean - 63) * Math.PI / 180);

  const dTheta = 30 * Math.exp(-Math.pow((hpmean - 275) / 25, 2));
  const Rc = 2 * Math.sqrt(Math.pow(Cpmean, 7) / (Math.pow(Cpmean, 7) + Math.pow(25, 7)));
  const Sl = 1 + (0.015 * Math.pow(Lmean - 50, 2)) / Math.sqrt(20 + Math.pow(Lmean - 50, 2));
  const Sc = 1 + 0.045 * Cpmean;
  const Sh = 1 + 0.015 * Cpmean * T;
  const Rt = -Math.sin(2 * dTheta * Math.PI / 180) * Rc;

  const dE = Math.sqrt(
    Math.pow(dLp / (kL * Sl), 2) +
    Math.pow(dCp / (kC * Sc), 2) +
    Math.pow(dHp / (kH * Sh), 2) +
    Rt * (dCp / (kC * Sc)) * (dHp / (kH * Sh))
  );

  return dE;
}

function hueAngle(a: number, b: number): number {
  if (a === 0 && b === 0) return 0;
  const angle = Math.atan2(b, a) * 180 / Math.PI;
  return angle >= 0 ? angle : angle + 360;
}

/** Convenience: compute delta-E 2000 between two hex colors. */
export function deltaE2000Hex(hex1: string, hex2: string): number {
  return deltaE2000(hexToLab(hex1), hexToLab(hex2));
}

/** Find the closest color in a palette using delta-E 2000. */
export function findClosestColor(
  target: string,
  palette: string[],
): { color: string; deltaE: number } | null {
  if (palette.length === 0) return null;
  const targetLab = hexToLab(target);
  let best = { color: palette[0], deltaE: Infinity };
  for (const candidate of palette) {
    const de = deltaE2000(targetLab, hexToLab(candidate));
    if (de < best.deltaE) best = { color: candidate, deltaE: de };
  }
  return best;
}

/* ================================================================== *
 *  ITEM 7: ProPhoto RGB Workflow                                       *
 * ================================================================== */

/**
 * Convert sRGB → ProPhoto RGB for wider-gamut editing.
 * ProPhoto covers ~90% of visible gamut vs sRGB ~35%.
 */
export function srgbToProPhoto(r: number, g: number, b: number): [number, number, number] {
  // sRGB → XYZ (D65)
  const [x, y, z] = srgbToXyz(r, g, b);

  // XYZ D65 → XYZ D50 (ProPhoto uses D50 illuminant)
  const [x50, y50, z50] = bradfordD65ToD50(x, y, z);

  // XYZ D50 → ProPhoto linear
  const pR =  1.3459433 * x50 - 0.2556075 * y50 - 0.0511118 * z50;
  const pG = -0.5445989 * x50 + 1.5081673 * y50 + 0.0205351 * z50;
  const pB =  0.0000000 * x50 + 0.0000000 * y50 + 1.2118128 * z50;

  // Apply ProPhoto gamma (1.8)
  const toPro = (c: number): number => {
    const v = Math.max(0, Math.min(1, c));
    return v >= 0.001953125 ? Math.pow(v, 1 / 1.8) : 16 * v;
  };

  return [toPro(pR) * 255, toPro(pG) * 255, toPro(pB) * 255];
}

/** ProPhoto RGB → sRGB */
export function proPhotoToSrgb(r: number, g: number, b: number): [number, number, number] {
  const fromPro = (c: number): number => {
    const v = c / 255;
    return v >= 0.03125 ? Math.pow(v, 1.8) : v / 16;
  };

  const pR = fromPro(r), pG = fromPro(g), pB = fromPro(b);

  const x50 = pR * 0.7976749 + pG * 0.1351917 + pB * 0.0313534;
  const y50 = pR * 0.2880402 + pG * 0.7118741 + pB * 0.0000857;
  const z50 = pR * 0.0000000 + pG * 0.0000000 + pB * 0.8252100;

  const [x, y, z] = bradfordD50ToD65(x50, y50, z50);
  return xyzToSrgb(x, y, z);
}

/* ================================================================== *
 *  ITEM 8: Lab Color Space Editing                                     *
 * ================================================================== */

export interface LabAdjustments {
  /** Lightness delta (-100 to +100) */
  lightness?: number;
  /** a* channel delta — shifts green↔red (-128 to +128) */
  greenRed?: number;
  /** b* channel delta — shifts blue↔yellow (-128 to +128) */
  blueYellow?: number;
  /** Chroma scale (0-2, 1=neutral) — affects saturation without hue shift */
  chroma?: number;
}

/**
 * Edit a color in Lab space — adjust lightness without shifting hue/chroma.
 * This is the correct way to brighten/darken without color drift.
 */
export function adjustColorInLab(hex: string, adj: LabAdjustments): string {
  const [L, a, b] = hexToLab(hex);

  let newL = L + (adj.lightness ?? 0);
  let newA = a + (adj.greenRed ?? 0);
  let newB = b + (adj.blueYellow ?? 0);

  if (adj.chroma !== undefined && adj.chroma !== 1) {
    // Scale chroma (distance from gray axis)
    newA *= adj.chroma;
    newB *= adj.chroma;
  }

  // Clamp to valid Lab ranges
  newL = Math.max(0, Math.min(100, newL));
  newA = Math.max(-128, Math.min(128, newA));
  newB = Math.max(-128, Math.min(128, newB));

  return labToHex(newL, newA, newB);
}

/**
 * Apply Lab adjustments to an entire ImageData.
 * Enables "Adjust Lightness" and similar operations that preserve hue.
 */
export function applyLabAdjustments(imgData: ImageData, adj: LabAdjustments): void {
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 1) continue; // skip fully transparent
    const [x, y, z] = srgbToXyz(d[i], d[i + 1], d[i + 2]);
    const [L, a, b] = xyzToLab(x, y, z);

    let newL = L + (adj.lightness ?? 0);
    let newA = a + (adj.greenRed ?? 0);
    let newB = b + (adj.blueYellow ?? 0);

    if (adj.chroma !== undefined && adj.chroma !== 1) {
      newA *= adj.chroma;
      newB *= adj.chroma;
    }

    newL = Math.max(0, Math.min(100, newL));
    newA = Math.max(-128, Math.min(128, newA));
    newB = Math.max(-128, Math.min(128, newB));

    const [nx, ny, nz] = labToXyz(newL, newA, newB);
    const [r, g, bl] = xyzToSrgb(nx, ny, nz);
    d[i] = r; d[i + 1] = g; d[i + 2] = bl;
  }
}

/**
 * Convert a Lab color to LCh (Lightness, Chroma, Hue) — more intuitive than Lab.
 */
export function labToLch(L: number, a: number, b: number): [number, number, number] {
  const C = Math.sqrt(a * a + b * b);
  let H = Math.atan2(b, a) * 180 / Math.PI;
  if (H < 0) H += 360;
  return [L, C, H];
}

export function lchToLab(L: number, C: number, H: number): [number, number, number] {
  const hRad = H * Math.PI / 180;
  return [L, C * Math.cos(hRad), C * Math.sin(hRad)];
}

/* ================================================================== *
 *  ITEM 9: Chromatic Adaptation (Bradford Transform)                   *
 * ================================================================== */

/**
 * Bradford chromatic adaptation: XYZ under D65 → XYZ under D50.
 * D65 (6500K) is screen illuminant, D50 (5003K) is print illuminant.
 * Using this prevents white-point shift when chaining color spaces.
 */
export function bradfordD65ToD50(x: number, y: number, z: number): [number, number, number] {
  return [
    x *  1.0478112 + y *  0.0228866 + z * -0.0501270,
    x *  0.0295424 + y *  0.9904844 + z * -0.0170491,
    x * -0.0092345 + y *  0.0150436 + z *  0.7521316,
  ];
}

/** Bradford chromatic adaptation: XYZ under D50 → XYZ under D65. */
export function bradfordD50ToD65(x: number, y: number, z: number): [number, number, number] {
  return [
    x *  0.9555766 + y * -0.0230393 + z *  0.0631636,
    x * -0.0282895 + y *  1.0099416 + z *  0.0210077,
    x *  0.0122982 + y * -0.0204830 + z *  1.3299098,
  ];
}

/**
 * Generic chromatic adaptation between arbitrary white points.
 * @param srcWhite - Source white point [X, Y, Z]
 * @param dstWhite - Destination white point [X, Y, Z]
 */
export function chromaticAdaptation(
  x: number, y: number, z: number,
  srcWhite: [number, number, number],
  dstWhite: [number, number, number],
): [number, number, number] {
  // Bradford cone response domain matrix
  const Ma = [
    [ 0.8951000,  0.2664000, -0.1614000],
    [-0.7502000,  1.7135000,  0.0367000],
    [ 0.0389000, -0.0685000,  1.0296000],
  ];
  const MaInv = [
    [ 0.9869929, -0.1470543,  0.1599627],
    [ 0.4323053,  0.5183603,  0.0492912],
    [-0.0085287,  0.0400428,  0.9684867],
  ];

  // Cone response to each white point
  const srcCone = matVec(Ma, srcWhite);
  const dstCone = matVec(Ma, dstWhite);

  // Diagonal scale matrix
  const scale = [
    [dstCone[0] / srcCone[0], 0, 0],
    [0, dstCone[1] / srcCone[1], 0],
    [0, 0, dstCone[2] / srcCone[2]],
  ];

  // Combined matrix: MaInv * scale * Ma
  const temp = matMul(MaInv, scale);
  const M = matMul(temp, Ma);

  return matVec(M, [x, y, z]);
}

function matVec(m: number[][], v: [number, number, number]): [number, number, number] {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}

function matMul(a: number[][], b: number[][]): number[][] {
  const result: number[][] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      for (let k = 0; k < 3; k++) {
        result[i][j] += a[i][k] * b[k][j];
      }
    }
  }
  return result;
}

/** Standard illuminant white points in XYZ. */
export const ILLUMINANTS = {
  D50: [0.96422, 1.00000, 0.82521] as [number, number, number],
  D55: [0.95682, 1.00000, 0.92149] as [number, number, number],
  D65: [0.95047, 1.00000, 1.08883] as [number, number, number], // sRGB/Rec.709 default
  D75: [0.94972, 1.00000, 1.22638] as [number, number, number],
};

/* ================================================================== *
 *  ITEM 10: Rec.2020 Wide-Gamut Display Output                        *
 * ================================================================== */

/**
 * Detect whether the user's display supports Rec.2020 wide gamut.
 * Uses CSS color-gamut media query.
 */
export function supportsRec2020(): boolean {
  try {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(color-gamut: rec2020)").matches;
  } catch {
    return false;
  }
}

export function supportsP3(): boolean {
  try {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(color-gamut: p3)").matches;
  } catch {
    return false;
  }
}

/**
 * Convert sRGB → Rec.2020.
 * Rec.2020 covers ~76% of visible gamut (vs sRGB ~36%).
 */
export function srgbToRec2020(r: number, g: number, b: number): [number, number, number] {
  // sRGB → linear
  const lR = srgbToLinear(r);
  const lG = srgbToLinear(g);
  const lB = srgbToLinear(b);

  // sRGB (D65 linear) → Rec.2020 (D65 linear) matrix
  const r2020 = lR * 0.6274040 + lG * 0.3292820 + lB * 0.0433136;
  const g2020 = lR * 0.0690970 + lG * 0.9195400 + lB * 0.0113612;
  const b2020 = lR * 0.0163916 + lG * 0.0880132 + lB * 0.8955950;

  // Apply Rec.2020 transfer function (BT.2020 OETF, simplified as 2.4 gamma)
  const toRec = (c: number): number => {
    const v = Math.max(0, Math.min(1, c));
    return v < 0.018053968510807 ? 4.5 * v : 1.0992968 * Math.pow(v, 0.45) - 0.0992968;
  };

  return [toRec(r2020) * 255, toRec(g2020) * 255, toRec(b2020) * 255];
}

/**
 * Wrap a canvas with color-gamut meta for wide-gamut rendering.
 * Sets `color-profile` and creates a canvas with display-p3 color space if supported.
 */
export function createWideGamutCanvas(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  try {
    const ctx = (canvas as HTMLCanvasElement).getContext("2d", {
      colorSpace: supportsRec2020() ? "display-p3" : "srgb",
    } as CanvasRenderingContext2DSettings);
    if (ctx) return canvas;
  } catch { /* fallback: regular sRGB canvas */ }
  return canvas;
}

/**
 * CSS `color()` string for wide-gamut output.
 * Modern browsers render these with full gamut on capable displays.
 */
export function toWideGamutCss(r: number, g: number, b: number, colorSpace: "display-p3" | "rec2020" = "display-p3"): string {
  const rN = (r / 255).toFixed(4);
  const gN = (g / 255).toFixed(4);
  const bN = (b / 255).toFixed(4);
  return `color(${colorSpace} ${rN} ${gN} ${bN})`;
}
