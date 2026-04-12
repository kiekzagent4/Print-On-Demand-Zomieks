/* ------------------------------------------------------------------ *
 *  plateSeparations — orchestrate plate-separations export (#17)       *
 *                                                                      *
 *  Wraps the existing primitives in professionalExport.ts:             *
 *    • generateCmykPlates   → 4 grayscale ink plates                   *
 *    • halftoneScreenPlate  → optional halftone screen per plate      *
 *    • generateSpotColorPlate → optional spot-colour plates           *
 *  …and the existing createZipFromBlobs in export/exportZip.ts.       *
 *                                                                      *
 *  This module owns three concerns:                                   *
 *    1. Filename / manifest construction (pure, node-testable).       *
 *    2. Spot-colour + halftone option validation (pure).              *
 *    3. The async orchestrator that turns a source canvas into a ZIP. *
 *                                                                      *
 *  The orchestrator runs only in the browser (touches HTMLCanvas +    *
 *  toBlob). All filename / manifest helpers stay node-testable so we  *
 *  can pin behaviour without a DOM.                                   *
 * ------------------------------------------------------------------ */

import {
  generateCmykPlates,
  generateSpotColorPlate,
  halftoneScreenPlate,
  CMYK_HALFTONE_ANGLES,
  type ColorPlate,
} from "./professionalExport";
import { createZipFromBlobs } from "../export/exportZip";

/* ---- Public types -------------------------------------------------- */

export interface SpotColorSpec {
  /** Display + filename label, e.g. "Pantone 286 C" */
  name: string;
  /** sRGB target colour (0-255 per channel). */
  color: { r: number; g: number; b: number };
  /** Match tolerance in RGB distance. Default 30. */
  tolerance?: number;
}

export interface HalftoneOptions {
  /** Lines per inch. Common screen-print values: 35-65. Default 45. */
  lpi: number;
  /** Output DPI. Default 300. */
  dpi: number;
  /**
   * Per-plate angle override. Keys match plate names ("Cyan", "Magenta",
   * "Yellow", "Black", or any spot colour name). Defaults to the
   * standard CMYK angles + 22.5° for unmapped spot plates.
   */
  anglesByPlate?: Record<string, number>;
}

export interface PlateSeparationsOptions {
  /** Emit C/M/Y/K plates. Default true. */
  includeCmyk?: boolean;
  /** Optional spot-colour plates. */
  spotColors?: SpotColorSpec[];
  /** Halftone every plate when present; raw grayscale plates when undefined. */
  halftone?: HalftoneOptions;
  /** Filename prefix for plate files. Default "plate". */
  filenamePrefix?: string;
  /** Include a manifest.json describing each plate. Default true. */
  includeManifest?: boolean;
}

export type PlateKind = "process" | "spot";

export interface PlateManifestEntry {
  filename: string;
  plate: string;
  kind: PlateKind;
  halftone: { lpi: number; angle: number } | null;
}

export interface PlateManifest {
  /** Schema version — bump when the manifest shape changes. */
  version: 1;
  generatedAt: string;
  source: { width: number; height: number };
  plates: PlateManifestEntry[];
}

/* ---- Pure helpers (node-testable) --------------------------------- */

/** Default fallback angle (degrees) for spot plates not in the angle table. */
export const DEFAULT_SPOT_HALFTONE_ANGLE = 22.5;

/**
 * Convert a plate name to a filesystem-safe slug (no spaces, no slashes,
 * lowercased). Keeps alphanumerics + dashes/underscores.
 */
export function slugifyPlateName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    || "plate";
}

/** "plate-cyan.png", "plate-pantone-286-c.png", etc. */
export function plateFilename(prefix: string, plateName: string): string {
  return `${slugifyPlateName(prefix)}-${slugifyPlateName(plateName)}.png`;
}

/** Pick the halftone angle for a plate, falling back to the standard table + spot default. */
export function resolveHalftoneAngle(
  plateName: string,
  override?: Record<string, number>,
): number {
  if (override && Object.prototype.hasOwnProperty.call(override, plateName)) {
    return override[plateName];
  }
  if (Object.prototype.hasOwnProperty.call(CMYK_HALFTONE_ANGLES, plateName)) {
    return CMYK_HALFTONE_ANGLES[plateName];
  }
  return DEFAULT_SPOT_HALFTONE_ANGLE;
}

/**
 * Validate user-supplied options before we touch the canvas. Returns a list
 * of human-readable messages; empty list means OK. Hosts can render these
 * inline rather than deferring to runtime errors.
 */
export function validatePlateSeparationsOptions(
  options: PlateSeparationsOptions,
): string[] {
  const errors: string[] = [];
  const includeCmyk = options.includeCmyk !== false;
  const spotCount = options.spotColors?.length ?? 0;
  if (!includeCmyk && spotCount === 0) {
    errors.push("Pick at least one of: CMYK plates or one spot colour.");
  }
  if (options.halftone) {
    const { lpi, dpi } = options.halftone;
    if (!Number.isFinite(lpi) || lpi <= 0) errors.push("Halftone LPI must be > 0.");
    if (!Number.isFinite(dpi) || dpi <= 0) errors.push("Halftone DPI must be > 0.");
    if (lpi >= dpi) errors.push("Halftone LPI should be smaller than DPI for usable dot spacing.");
  }
  if (options.spotColors) {
    for (let i = 0; i < options.spotColors.length; i++) {
      const sc = options.spotColors[i];
      if (!sc.name?.trim()) {
        errors.push(`Spot colour #${i + 1} needs a name.`);
        continue;
      }
      const c = sc.color;
      const valid = c &&
        Number.isFinite(c.r) && c.r >= 0 && c.r <= 255 &&
        Number.isFinite(c.g) && c.g >= 0 && c.g <= 255 &&
        Number.isFinite(c.b) && c.b >= 0 && c.b <= 255;
      if (!valid) errors.push(`Spot colour "${sc.name}" has an invalid RGB value.`);
      if (sc.tolerance !== undefined && (sc.tolerance < 0 || sc.tolerance > 255)) {
        errors.push(`Spot colour "${sc.name}" tolerance must be 0–255.`);
      }
    }
  }
  return errors;
}

/**
 * Build the manifest.json body — pure JSON, no canvas / DOM access. Exported
 * so the panel can preview the manifest before triggering the export.
 */
export function buildPlateManifest(
  source: { width: number; height: number },
  plates: Array<{ name: string; kind: PlateKind }>,
  options: PlateSeparationsOptions,
  now: () => Date = () => new Date(),
): PlateManifest {
  const prefix = options.filenamePrefix ?? "plate";
  const halftone = options.halftone;
  const entries: PlateManifestEntry[] = plates.map(({ name, kind }) => ({
    filename: plateFilename(prefix, name),
    plate: name,
    kind,
    halftone: halftone
      ? { lpi: halftone.lpi, angle: resolveHalftoneAngle(name, halftone.anglesByPlate) }
      : null,
  }));
  return {
    version: 1,
    generatedAt: now().toISOString(),
    source,
    plates: entries,
  };
}

/* ---- Browser-only orchestrator ------------------------------------ */

/**
 * Convert a canvas to a PNG blob via toBlob. Wrapped because toBlob's
 * callback can hand back null on failure (out-of-memory, tainted canvas).
 */
export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error(`Failed to encode plate "${canvas.width}x${canvas.height}" as PNG (toBlob returned null)`));
    }, "image/png");
  });
}

/**
 * Generate every requested plate (raw or halftoned) without bundling.
 * Useful when callers want the canvases for preview before exporting.
 */
export function generatePlateCanvases(
  source: HTMLCanvasElement,
  options: PlateSeparationsOptions,
): Array<ColorPlate & { kind: PlateKind }> {
  const validationErrors = validatePlateSeparationsOptions(options);
  if (validationErrors.length > 0) {
    throw new Error(`Invalid plate-separations options: ${validationErrors.join(" ")}`);
  }
  const includeCmyk = options.includeCmyk !== false;
  const out: Array<ColorPlate & { kind: PlateKind }> = [];

  if (includeCmyk) {
    for (const plate of generateCmykPlates(source)) {
      out.push({ ...plate, kind: "process" });
    }
  }
  for (const spec of options.spotColors ?? []) {
    const plate = generateSpotColorPlate(
      source,
      spec.color,
      spec.tolerance ?? 30,
      spec.name,
    );
    out.push({ ...plate, kind: "spot" });
  }

  if (options.halftone) {
    const ht = options.halftone;
    return out.map((p) => ({
      name: p.name,
      kind: p.kind,
      canvas: halftoneScreenPlate(
        p,
        resolveHalftoneAngle(p.name, ht.anglesByPlate),
        ht.lpi,
        ht.dpi,
      ),
    }));
  }
  return out;
}

/**
 * Full async export — generates plates, encodes each as PNG, optionally
 * adds a manifest.json, and bundles into a single ZIP blob.
 */
export async function exportPlateSeparationsAsZip(
  source: HTMLCanvasElement,
  options: PlateSeparationsOptions = {},
): Promise<Blob> {
  const plates = generatePlateCanvases(source, options);
  const prefix = options.filenamePrefix ?? "plate";
  const includeManifest = options.includeManifest !== false;

  const files: Array<{ name: string; blob: Blob }> = [];
  for (const plate of plates) {
    const blob = await canvasToPngBlob(plate.canvas);
    files.push({ name: plateFilename(prefix, plate.name), blob });
  }

  if (includeManifest) {
    const manifest = buildPlateManifest(
      { width: source.width, height: source.height },
      plates.map((p) => ({ name: p.name, kind: p.kind })),
      options,
    );
    const manifestBlob = new Blob(
      [JSON.stringify(manifest, null, 2)],
      { type: "application/json" },
    );
    files.push({ name: "manifest.json", blob: manifestBlob });
  }

  return createZipFromBlobs(files);
}
