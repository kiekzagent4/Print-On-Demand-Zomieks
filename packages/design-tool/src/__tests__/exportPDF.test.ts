/**
 * Unit tests for export/exportPDF.ts — PDF/X variant spec (#16) and ICC
 * profile chooser (#10).
 *
 * Building a real PDF requires createImageBitmap + CompressionStream which
 * jsdom doesn't provide. We validate the spec tables and compatibility
 * checks so regressions in PDF version / OutputIntent metadata are caught.
 */
import { describe, it, expect } from "vitest";
import {
  getPdfXVariantSpec,
  getIccProfileSpec,
  ICC_PROFILE_CHOICES,
  exportAsPDF,
  type PdfXVariant,
  type IccProfileChoice,
} from "../export/exportPDF";

describe("getPdfXVariantSpec", () => {
  it("X-4 keeps the existing PDF 1.6 + sRGB defaults (no behaviour change)", () => {
    const spec = getPdfXVariantSpec("X-4");
    expect(spec.pdfVersion).toBe("1.6");
    expect(spec.pdfXVersion).toBe("PDF/X-4");
    expect(spec.colorMode).toBe("rgb");
    expect(spec.outputIntent.identifier).toBe("sRGB IEC61966-2.1");
    expect(spec.pdfXConformance).toBeUndefined();
    expect(spec.defaultIccProfile).toBe("sRGB");
  });

  it("X-3 emits a PDF 1.4 header and the X-3:2002 conformance string", () => {
    const spec = getPdfXVariantSpec("X-3");
    expect(spec.pdfVersion).toBe("1.4");
    expect(spec.pdfXVersion).toBe("PDF/X-3:2002");
    expect(spec.colorMode).toBe("rgb");
    expect(spec.pdfXConformance).toBeUndefined();
    expect(spec.defaultIccProfile).toBe("sRGB");
  });

  it("X-1a downgrades to PDF 1.3, declares a CMYK output intent + conformance tag", () => {
    const spec = getPdfXVariantSpec("X-1a");
    expect(spec.pdfVersion).toBe("1.3");
    expect(spec.pdfXVersion).toBe("PDF/X-1a:2003");
    expect(spec.pdfXConformance).toBe("PDF/X-1a:2003");
    expect(spec.colorMode).toBe("cmyk");
    expect(spec.outputIntent.identifier).toBe("CGATS21_CRPC1");
    expect(spec.defaultIccProfile).toBe("CGATS21_CRPC1");
  });

  it("every variant declares a non-empty OutputIntent identifier and info", () => {
    const variants: PdfXVariant[] = ["X-1a", "X-3", "X-4"];
    for (const v of variants) {
      const spec = getPdfXVariantSpec(v);
      expect(spec.outputIntent.identifier.length).toBeGreaterThan(0);
      expect(spec.outputIntent.info.length).toBeGreaterThan(0);
      expect(spec.pdfVersion).toMatch(/^1\.\d$/);
    }
  });
});

describe("getIccProfileSpec", () => {
  it("sRGB is the only profile with an embedded binary", () => {
    expect(getIccProfileSpec("sRGB").embedded).toBe(true);
    for (const p of ICC_PROFILE_CHOICES) {
      if (p === "sRGB") continue;
      expect(getIccProfileSpec(p).embedded).toBe(false);
    }
  });

  it("classifies profiles into RGB and CMYK color modes correctly", () => {
    const rgb: IccProfileChoice[] = ["sRGB", "AdobeRGB", "ProPhotoRGB"];
    const cmyk: IccProfileChoice[] = ["CGATS21_CRPC1", "Fogra39", "GRACoL2013"];
    for (const p of rgb) expect(getIccProfileSpec(p).colorMode).toBe("rgb");
    for (const p of cmyk) expect(getIccProfileSpec(p).colorMode).toBe("cmyk");
  });

  it("each profile declares a non-empty identifier + info string", () => {
    for (const p of ICC_PROFILE_CHOICES) {
      const spec = getIccProfileSpec(p);
      expect(spec.outputIntent.identifier.length).toBeGreaterThan(0);
      expect(spec.outputIntent.info.length).toBeGreaterThan(0);
    }
  });

  it("ICC_PROFILE_CHOICES enumerates every key in the spec table", () => {
    expect(ICC_PROFILE_CHOICES).toHaveLength(6);
    expect(new Set(ICC_PROFILE_CHOICES).size).toBe(6);
  });
});

describe("exportAsPDF compatibility checks", () => {
  /** A 1×1 dummy PNG blob — exportAsPDF rejects with a clear error before
   *  it tries to decode it, so we never hit createImageBitmap in this test. */
  const dummyPng = new Blob([new Uint8Array(8)], { type: "image/png" });

  it("rejects an RGB profile paired with PDF/X-1a (CMYK)", async () => {
    await expect(
      exportAsPDF(dummyPng, { pdfXVariant: "X-1a", iccProfile: "sRGB" }),
    ).rejects.toThrow(/incompatible/i);
  });

  it("rejects a CMYK profile paired with PDF/X-4 (RGB)", async () => {
    await expect(
      exportAsPDF(dummyPng, { pdfXVariant: "X-4", iccProfile: "Fogra39" }),
    ).rejects.toThrow(/incompatible/i);
  });

  it("rejects a CMYK profile paired with PDF/X-3 (RGB)", async () => {
    await expect(
      exportAsPDF(dummyPng, { pdfXVariant: "X-3", iccProfile: "GRACoL2013" }),
    ).rejects.toThrow(/incompatible/i);
  });
});
