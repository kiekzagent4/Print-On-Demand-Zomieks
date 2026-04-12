/**
 * Unit tests for export/exportPDF.ts — PDF/X variant spec table (#16).
 *
 * Building a real PDF requires createImageBitmap + CompressionStream which
 * jsdom doesn't provide. We instead validate the variant spec lookup so
 * regressions in PDF version / OutputIntent metadata are caught.
 */
import { describe, it, expect } from "vitest";
import { getPdfXVariantSpec, type PdfXVariant } from "../export/exportPDF";

describe("getPdfXVariantSpec", () => {
  it("X-4 keeps the existing PDF 1.6 + sRGB defaults (no behaviour change)", () => {
    const spec = getPdfXVariantSpec("X-4");
    expect(spec.pdfVersion).toBe("1.6");
    expect(spec.pdfXVersion).toBe("PDF/X-4");
    expect(spec.colorMode).toBe("rgb");
    expect(spec.outputIntent.identifier).toBe("sRGB IEC61966-2.1");
    expect(spec.pdfXConformance).toBeUndefined();
  });

  it("X-3 emits a PDF 1.4 header and the X-3:2002 conformance string", () => {
    const spec = getPdfXVariantSpec("X-3");
    expect(spec.pdfVersion).toBe("1.4");
    expect(spec.pdfXVersion).toBe("PDF/X-3:2002");
    expect(spec.colorMode).toBe("rgb");
    expect(spec.pdfXConformance).toBeUndefined();
  });

  it("X-1a downgrades to PDF 1.3, declares a CMYK output intent + conformance tag", () => {
    const spec = getPdfXVariantSpec("X-1a");
    expect(spec.pdfVersion).toBe("1.3");
    expect(spec.pdfXVersion).toBe("PDF/X-1a:2003");
    expect(spec.pdfXConformance).toBe("PDF/X-1a:2003");
    expect(spec.colorMode).toBe("cmyk");
    expect(spec.outputIntent.identifier).toBe("CGATS21_CRPC1");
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
