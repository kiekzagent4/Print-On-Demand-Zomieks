/**
 * Unit tests for engine/plateSeparations.ts (#17).
 *
 * Covers the pure helpers (filename, manifest, validation, halftone-angle
 * resolution) — node env, no canvas needed. The browser-only orchestrator
 * (generatePlateCanvases / exportPlateSeparationsAsZip) is exercised
 * indirectly via canvasToPngBlob's contract; full browser integration is
 * left to a Playwright spec.
 */
import { describe, it, expect } from "vitest";
import {
  DEFAULT_SPOT_HALFTONE_ANGLE,
  slugifyPlateName,
  plateFilename,
  resolveHalftoneAngle,
  validatePlateSeparationsOptions,
  buildPlateManifest,
  type PlateSeparationsOptions,
} from "../engine/plateSeparations";
import { CMYK_HALFTONE_ANGLES } from "../engine/professionalExport";

describe("slugifyPlateName", () => {
  it("lowercases, strips spaces, and collapses non-alphanumeric runs to single dashes", () => {
    expect(slugifyPlateName("Cyan")).toBe("cyan");
    expect(slugifyPlateName("Pantone 286 C")).toBe("pantone-286-c");
    expect(slugifyPlateName("  Spot //  Color!  ")).toBe("spot-color");
  });
  it("returns 'plate' on degenerate input rather than empty string", () => {
    expect(slugifyPlateName("")).toBe("plate");
    expect(slugifyPlateName("///")).toBe("plate");
  });
});

describe("plateFilename", () => {
  it("joins prefix and plate name with a dash and .png extension", () => {
    expect(plateFilename("plate", "Cyan")).toBe("plate-cyan.png");
    expect(plateFilename("design01", "Pantone 286 C")).toBe("design01-pantone-286-c.png");
  });
  it("slugifies the prefix too (defensive against user input)", () => {
    expect(plateFilename("My Job!", "Black")).toBe("my-job-black.png");
  });
});

describe("resolveHalftoneAngle", () => {
  it("returns the standard table angle for CMYK plates", () => {
    expect(resolveHalftoneAngle("Cyan")).toBe(CMYK_HALFTONE_ANGLES.Cyan);
    expect(resolveHalftoneAngle("Magenta")).toBe(CMYK_HALFTONE_ANGLES.Magenta);
    expect(resolveHalftoneAngle("Yellow")).toBe(CMYK_HALFTONE_ANGLES.Yellow);
    expect(resolveHalftoneAngle("Black")).toBe(CMYK_HALFTONE_ANGLES.Black);
  });
  it("falls back to DEFAULT_SPOT_HALFTONE_ANGLE for unknown plates", () => {
    expect(resolveHalftoneAngle("Pantone 286 C")).toBe(DEFAULT_SPOT_HALFTONE_ANGLE);
  });
  it("override map wins over both the table and the default", () => {
    const override = { Cyan: 33, "Pantone 286 C": 7.5 };
    expect(resolveHalftoneAngle("Cyan", override)).toBe(33);
    expect(resolveHalftoneAngle("Pantone 286 C", override)).toBe(7.5);
    expect(resolveHalftoneAngle("Magenta", override)).toBe(CMYK_HALFTONE_ANGLES.Magenta);
  });
});

describe("validatePlateSeparationsOptions", () => {
  it("returns no errors for the default-shaped options", () => {
    expect(validatePlateSeparationsOptions({})).toEqual([]);
    expect(validatePlateSeparationsOptions({ includeCmyk: true })).toEqual([]);
  });
  it("requires at least one plate (CMYK or spot)", () => {
    const errs = validatePlateSeparationsOptions({ includeCmyk: false });
    expect(errs.some((e) => /at least one/i.test(e))).toBe(true);
  });
  it("a single spot plate satisfies the at-least-one rule", () => {
    const errs = validatePlateSeparationsOptions({
      includeCmyk: false,
      spotColors: [{ name: "Spot", color: { r: 0, g: 0, b: 0 } }],
    });
    expect(errs).toEqual([]);
  });
  it("rejects non-positive halftone LPI / DPI", () => {
    expect(validatePlateSeparationsOptions({ halftone: { lpi: 0, dpi: 300 } }))
      .toContain("Halftone LPI must be > 0.");
    expect(validatePlateSeparationsOptions({ halftone: { lpi: 45, dpi: -1 } }))
      .toContain("Halftone DPI must be > 0.");
  });
  it("warns when LPI ≥ DPI (dot spacing degenerates)", () => {
    const errs = validatePlateSeparationsOptions({ halftone: { lpi: 300, dpi: 300 } });
    expect(errs.some((e) => /smaller than DPI/i.test(e))).toBe(true);
  });
  it("rejects spots with empty names or out-of-range RGB or tolerance", () => {
    const errs = validatePlateSeparationsOptions({
      spotColors: [
        { name: "  ", color: { r: 0, g: 0, b: 0 } },
        { name: "OOB", color: { r: 999, g: 0, b: 0 } },
        { name: "BadTol", color: { r: 0, g: 0, b: 0 }, tolerance: 999 },
      ],
    });
    expect(errs.length).toBe(3);
    expect(errs.some((e) => /needs a name/i.test(e))).toBe(true);
    expect(errs.some((e) => /invalid RGB/i.test(e))).toBe(true);
    expect(errs.some((e) => /tolerance must be 0–255/.test(e))).toBe(true);
  });
});

describe("buildPlateManifest", () => {
  const fixedNow = () => new Date("2026-04-12T10:00:00.000Z");

  it("emits one entry per plate with the expected filename and kind", () => {
    const manifest = buildPlateManifest(
      { width: 1200, height: 1500 },
      [
        { name: "Cyan", kind: "process" },
        { name: "Magenta", kind: "process" },
        { name: "Yellow", kind: "process" },
        { name: "Black", kind: "process" },
        { name: "Pantone 286 C", kind: "spot" },
      ],
      {},
      fixedNow,
    );
    expect(manifest.version).toBe(1);
    expect(manifest.generatedAt).toBe("2026-04-12T10:00:00.000Z");
    expect(manifest.source).toEqual({ width: 1200, height: 1500 });
    expect(manifest.plates).toHaveLength(5);
    expect(manifest.plates[0]).toMatchObject({ filename: "plate-cyan.png", plate: "Cyan", kind: "process", halftone: null });
    expect(manifest.plates[4]).toMatchObject({ filename: "plate-pantone-286-c.png", plate: "Pantone 286 C", kind: "spot" });
  });

  it("populates halftone metadata using the resolved angles when halftone is enabled", () => {
    const options: PlateSeparationsOptions = {
      halftone: { lpi: 55, dpi: 360, anglesByPlate: { "Pantone 286 C": 12 } },
    };
    const manifest = buildPlateManifest(
      { width: 100, height: 100 },
      [
        { name: "Cyan", kind: "process" },
        { name: "Pantone 286 C", kind: "spot" },
      ],
      options,
      fixedNow,
    );
    expect(manifest.plates[0].halftone).toEqual({ lpi: 55, angle: CMYK_HALFTONE_ANGLES.Cyan });
    expect(manifest.plates[1].halftone).toEqual({ lpi: 55, angle: 12 });
  });

  it("uses the custom filename prefix everywhere", () => {
    const manifest = buildPlateManifest(
      { width: 10, height: 10 },
      [{ name: "Cyan", kind: "process" }],
      { filenamePrefix: "Job 42" },
      fixedNow,
    );
    expect(manifest.plates[0].filename).toBe("job-42-cyan.png");
  });
});
