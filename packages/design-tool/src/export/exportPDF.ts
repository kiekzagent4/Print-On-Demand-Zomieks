/* ------------------------------------------------------------------ *
 *  F18: PDF Export — print-ready PDF/X with ICC profile & crop marks  *
 *                                                                      *
 *  Generates a valid PDF/X file in one of three variants:             *
 *   • PDF/X-1a:2003  PDF 1.3, DeviceCMYK only, no transparency        *
 *   • PDF/X-3:2002   PDF 1.4, RGB+CMYK with ICC, no transparency      *
 *   • PDF/X-4:2010   PDF 1.6, RGB with ICC + transparency (default)   *
 *                                                                      *
 *  Caller may pick the OutputIntent ICC profile (#10): sRGB (embedded), *
 *  Adobe RGB / ProPhoto RGB (declared), or one of the CMYK printing    *
 *  conditions (CGATS21, Fogra39, GRACoL 2013) declared by name.        *
 *                                                                      *
 *  Includes FlateDecode image data, crop/registration marks, and      *
 *  color bars. Uses raw PDF generation (no external dependency).      *
 * ------------------------------------------------------------------ */

import { getSrgbProfile, imageDataToCmyk } from "../engine/colorProfile";

/** PDF/X variant for the exported PDF. */
export type PdfXVariant = "X-1a" | "X-3" | "X-4";

/**
 * ICC profile choice for the OutputIntent. sRGB is the only profile whose
 * binary is embedded today; all others are declared by name (printers
 * substitute their own characterization). CMYK profiles are only valid
 * with PDF/X-1a; RGB profiles are only valid with PDF/X-3 or PDF/X-4.
 */
export type IccProfileChoice =
  | "sRGB"
  | "AdobeRGB"
  | "ProPhotoRGB"
  | "CGATS21_CRPC1"
  | "Fogra39"
  | "GRACoL2013";

export interface IccProfileSpec {
  /** Color mode this profile applies to. */
  colorMode: "rgb" | "cmyk";
  /** True if the binary ICC profile is embedded in the PDF. */
  embedded: boolean;
  /** OutputIntent dictionary metadata. */
  outputIntent: {
    identifier: string;
    info: string;
    registry?: string;
  };
}

const ICC_PROFILES: Record<IccProfileChoice, IccProfileSpec> = {
  sRGB: {
    colorMode: "rgb",
    embedded: true,
    outputIntent: {
      identifier: "sRGB IEC61966-2.1",
      info: "sRGB",
      registry: "http://www.color.org",
    },
  },
  AdobeRGB: {
    colorMode: "rgb",
    embedded: false,
    outputIntent: {
      identifier: "Adobe RGB (1998)",
      info: "Adobe RGB (1998)",
      registry: "http://www.color.org",
    },
  },
  ProPhotoRGB: {
    colorMode: "rgb",
    embedded: false,
    outputIntent: {
      identifier: "ROMM RGB",
      info: "ProPhoto RGB (ROMM-RGB)",
      registry: "http://www.color.org",
    },
  },
  CGATS21_CRPC1: {
    colorMode: "cmyk",
    embedded: false,
    outputIntent: {
      identifier: "CGATS21_CRPC1",
      info: "Characterized Reference Printing Condition 1",
      registry: "http://www.color.org",
    },
  },
  Fogra39: {
    colorMode: "cmyk",
    embedded: false,
    outputIntent: {
      identifier: "FOGRA39",
      info: "Coated FOGRA39 (ISO 12647-2:2004)",
      registry: "http://www.color.org",
    },
  },
  GRACoL2013: {
    colorMode: "cmyk",
    embedded: false,
    outputIntent: {
      identifier: "GRACoL2013_CRPC6",
      info: "GRACoL 2013 CRPC6",
      registry: "http://www.color.org",
    },
  },
};

export interface PdfXVariantSpec {
  /** PDF version header line (after %PDF-). */
  pdfVersion: string;
  /** Value for the /GTS_PDFXVersion metadata key. */
  pdfXVersion: string;
  /** Optional /GTS_PDFXConformance value (X-1a only per ISO 15930-4). */
  pdfXConformance?: string;
  /** "rgb" → image stays RGB; "cmyk" → image is converted to DeviceCMYK. */
  colorMode: "rgb" | "cmyk";
  /** Default ICC profile choice when caller doesn't override. */
  defaultIccProfile: IccProfileChoice;
  /** Convenience accessor — same as getIccProfileSpec(defaultIccProfile).outputIntent. */
  outputIntent: {
    identifier: string;
    info: string;
    registry?: string;
  };
}

const VARIANT_SPECS: Record<PdfXVariant, PdfXVariantSpec> = {
  "X-4": {
    pdfVersion: "1.6",
    pdfXVersion: "PDF/X-4",
    colorMode: "rgb",
    defaultIccProfile: "sRGB",
    outputIntent: ICC_PROFILES.sRGB.outputIntent,
  },
  "X-3": {
    pdfVersion: "1.4",
    pdfXVersion: "PDF/X-3:2002",
    colorMode: "rgb",
    defaultIccProfile: "sRGB",
    outputIntent: ICC_PROFILES.sRGB.outputIntent,
  },
  "X-1a": {
    pdfVersion: "1.3",
    pdfXVersion: "PDF/X-1a:2003",
    pdfXConformance: "PDF/X-1a:2003",
    colorMode: "cmyk",
    // CGATS-21 reference for SWOP-equivalent uncoated; printers typically substitute their own
    defaultIccProfile: "CGATS21_CRPC1",
    outputIntent: ICC_PROFILES.CGATS21_CRPC1.outputIntent,
  },
};

/**
 * Create a print-ready PDF containing the design image with crop marks.
 * The image should be the print area at 300 DPI (2480×3508 for A4).
 */
export async function exportAsPDF(
  printAreaBlob: Blob,
  options: {
    /** PDF/X variant. Default "X-4". */
    pdfXVariant?: PdfXVariant;
    /**
     * ICC profile for the OutputIntent. If omitted, uses the variant's
     * default (sRGB for X-3/X-4, CGATS21_CRPC1 for X-1a). The profile's
     * colorMode must match the variant's colorMode.
     */
    iccProfile?: IccProfileChoice;
    /** DPI for the output. Default 300. */
    dpi?: number;
    /** Whether to include crop marks. Default true. */
    cropMarks?: boolean;
    /** Whether to include registration marks. Default false. */
    registrationMarks?: boolean;
    /** Whether to include CMYK color bars. Default false. */
    colorBars?: boolean;
    /** Title metadata. */
    title?: string;
  } = {},
): Promise<Blob> {
  const {
    pdfXVariant = "X-4",
    iccProfile,
    dpi = 300,
    cropMarks = true,
    registrationMarks = false,
    colorBars = false,
    title = "Zomieks Design",
  } = options;
  const variant = getPdfXVariantSpec(pdfXVariant);
  const profileChoice = iccProfile ?? variant.defaultIccProfile;
  const profile = getIccProfileSpec(profileChoice);
  if (profile.colorMode !== variant.colorMode) {
    throw new Error(
      `ICC profile "${profileChoice}" (${profile.colorMode}) is incompatible with PDF/${pdfXVariant} (${variant.colorMode}). ` +
      `Use a ${variant.colorMode.toUpperCase()} profile or switch to a ${profile.colorMode.toUpperCase()} variant.`,
    );
  }

  // Read PNG dimensions from header
  const arrayBuffer = await printAreaBlob.arrayBuffer();
  const pngBytes = new Uint8Array(arrayBuffer);
  const { width: imgW, height: imgH } = readPngDimensions(pngBytes);

  // Decode PNG to raw RGB pixels using an offscreen canvas
  const rgbData = await decodeToRGB(printAreaBlob, imgW, imgH);

  // For X-1a, convert RGB → CMYK (4 channels). Other variants stay RGB.
  const imageBytes = variant.colorMode === "cmyk"
    ? rgbToCmykBytes(rgbData, imgW * imgH)
    : rgbData;

  // Compress the image data using Deflate
  const { data: compressedData, compressed: imgCompressed } = await deflateCompress(imageBytes);

  // Calculate page size in points (1 inch = 72 points)
  const pageW = (imgW / dpi) * 72;
  const pageH = (imgH / dpi) * 72;
  const bleed = cropMarks ? 12 : 0; // 3mm bleed in points

  const totalW = pageW + bleed * 2;
  const totalH = pageH + bleed * 2;

  // Build PDF with binary-safe approach
  const parts: (string | Uint8Array)[] = [];
  const offsets: number[] = [];
  let currentOffset = 0;

  const writeStr = (s: string) => {
    parts.push(s);
    currentOffset += s.length;
  };
  const writeBytes = (b: Uint8Array) => {
    parts.push(b);
    currentOffset += b.length;
  };

  // ICC profile binary — embedded only when the chosen profile is sRGB
  // (the only profile whose binary we ship). All other choices declare
  // intent by name and use Device color spaces for the image.
  const iccBinary = profile.embedded ? getSrgbProfile() : new Uint8Array(0);
  // If the caller asked to embed but the profile builder returned nothing,
  // drop to the non-embedded branch instead of writing an invalid PDF that
  // points at a zero-byte stream — print vendors reject those as untagged.
  const embedIccBinary = profile.embedded && iccBinary.length > 0;
  if (profile.embedded && !embedIccBinary) {
    console.warn("[exportPDF] sRGB ICC profile is empty — falling back to PDF without embedded profile.");
  }
  const { data: compressedIcc, compressed: iccCompressed } = embedIccBinary
    ? await deflateCompress(iccBinary)
    : { data: new Uint8Array(0), compressed: false };

  // PDF Header — version is variant-specific (X-1a→1.3, X-3→1.4, X-4→1.6)
  writeStr(`%PDF-${variant.pdfVersion}\n%\xE2\xE3\xCF\xD3\n`);

  // 1. Catalog with OutputIntents
  offsets.push(currentOffset);
  writeStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R /OutputIntents [8 0 R] /MarkInfo << /Marked true >> >>\nendobj\n");

  // 2. Pages
  offsets.push(currentOffset);
  writeStr("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  // 3. Page with MediaBox, TrimBox, BleedBox
  offsets.push(currentOffset);
  const trimBox = `[${bleed.toFixed(2)} ${bleed.toFixed(2)} ${(bleed + pageW).toFixed(2)} ${(bleed + pageH).toFixed(2)}]`;
  const bleedBox = `[0 0 ${totalW.toFixed(2)} ${totalH.toFixed(2)}]`;
  writeStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R ` +
    `/MediaBox [0 0 ${totalW.toFixed(2)} ${totalH.toFixed(2)}] ` +
    `/TrimBox ${trimBox} ` +
    `/BleedBox ${bleedBox} ` +
    `/Contents 5 0 R /Resources << /XObject << /Img 4 0 R >> >> >>\nendobj\n`
  );

  // 4. Image XObject — color space depends on the resolved ICC profile:
  //    embedded sRGB → reference the ICC profile stream (obj 7)
  //    declared RGB profile (Adobe RGB / ProPhoto) → /DeviceRGB
  //    any CMYK profile → /DeviceCMYK
  // Item 5: Only include /Filter when compression succeeded
  offsets.push(currentOffset);
  const imgFilter = imgCompressed ? "/Filter /FlateDecode " : "";
  const imgColorSpace = profile.colorMode === "cmyk"
    ? "/DeviceCMYK"
    : embedIccBinary
      ? "[/ICCBased 7 0 R]"
      : "/DeviceRGB";
  const imgHeader =
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} ` +
    `/ColorSpace ${imgColorSpace} /BitsPerComponent 8 ${imgFilter}` +
    `/Length ${compressedData.length} >>\nstream\n`;
  writeStr(imgHeader);
  writeBytes(compressedData);
  writeStr("\nendstream\nendobj\n");

  // 5. Content stream (draw image + marks)
  let contentStream = "";
  // Draw image scaled to page size, offset by bleed
  contentStream += `q\n${pageW.toFixed(2)} 0 0 ${pageH.toFixed(2)} ${bleed.toFixed(2)} ${bleed.toFixed(2)} cm\n/Img Do\nQ\n`;

  // Crop marks
  if (cropMarks) {
    contentStream += "0.3 w\n"; // thin line
    const markLen = 8;
    const gap = 2;
    // Top-left
    contentStream += `${bleed - gap} ${totalH - bleed} m ${bleed - gap - markLen} ${totalH - bleed} l S\n`;
    contentStream += `${bleed} ${totalH - bleed + gap} m ${bleed} ${totalH - bleed + gap + markLen} l S\n`;
    // Top-right
    contentStream += `${totalW - bleed + gap} ${totalH - bleed} m ${totalW - bleed + gap + markLen} ${totalH - bleed} l S\n`;
    contentStream += `${totalW - bleed} ${totalH - bleed + gap} m ${totalW - bleed} ${totalH - bleed + gap + markLen} l S\n`;
    // Bottom-left
    contentStream += `${bleed - gap} ${bleed} m ${bleed - gap - markLen} ${bleed} l S\n`;
    contentStream += `${bleed} ${bleed - gap} m ${bleed} ${bleed - gap - markLen} l S\n`;
    // Bottom-right
    contentStream += `${totalW - bleed + gap} ${bleed} m ${totalW - bleed + gap + markLen} ${bleed} l S\n`;
    contentStream += `${totalW - bleed} ${bleed - gap} m ${totalW - bleed} ${bleed - gap - markLen} l S\n`;
  }

  // Registration marks (crosshairs at corners outside trim area)
  if (registrationMarks && bleed > 0) {
    const r = 4; // crosshair radius
    const cx1 = bleed / 2;
    const cy1 = bleed / 2;
    const cx2 = totalW - bleed / 2;
    const cy2 = totalH - bleed / 2;
    for (const [cx, cy] of [[cx1, cy1], [cx2, cy1], [cx1, cy2], [cx2, cy2]]) {
      contentStream += `${cx - r} ${cy} m ${cx + r} ${cy} l S\n`;
      contentStream += `${cx} ${cy - r} m ${cx} ${cy + r} l S\n`;
      // Small circle
      const cr = 2;
      contentStream += `${cx + cr} ${cy} m `;
      contentStream += `${cx + cr} ${cy + cr * 0.552} ${cx + cr * 0.552} ${cy + cr} ${cx} ${cy + cr} c `;
      contentStream += `${cx - cr * 0.552} ${cy + cr} ${cx - cr} ${cy + cr * 0.552} ${cx - cr} ${cy} c `;
      contentStream += `${cx - cr} ${cy - cr * 0.552} ${cx - cr * 0.552} ${cy - cr} ${cx} ${cy - cr} c `;
      contentStream += `${cx + cr * 0.552} ${cy - cr} ${cx + cr} ${cy - cr * 0.552} ${cx + cr} ${cy} c S\n`;
    }
  }

  // E8: Color bars along bottom edge (for color verification).
  // Uses CMYK ink ops (`k` / `K`) for X-1a and RGB ops (`rg`) for X-3/X-4.
  if (colorBars && bleed > 0) {
    const barW = 8;
    const barH = bleed - 2;
    const barY = 1;
    const startX = bleed + 10;
    if (variant.colorMode === "cmyk") {
      // Pure-ink patches (C, M, Y, K) plus 50% K and paper white
      const cmykPatches: [number, number, number, number][] = [
        [1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1],
        [0, 0, 0, 0.5], [0, 0, 0, 0],
      ];
      for (let i = 0; i < cmykPatches.length; i++) {
        const [c, m, y, k] = cmykPatches[i];
        contentStream += `${c} ${m} ${y} ${k} k\n`;
        contentStream += `${startX + i * (barW + 2)} ${barY} ${barW} ${barH} re f\n`;
      }
      contentStream += "0 0 0 1 k\n"; // reset to 100% black
    } else {
      // C, M, Y, K, R, G, B reference patches simulated in RGB
      const rgbPatches: [number, number, number][] = [
        [0, 1, 1], [1, 0, 1], [1, 1, 0], [0, 0, 0],
        [1, 0, 0], [0, 1, 0], [0, 0, 1],
        [0.5, 0.5, 0.5], [1, 1, 1],
      ];
      for (let i = 0; i < rgbPatches.length; i++) {
        const [r, g, b] = rgbPatches[i];
        contentStream += `${r} ${g} ${b} rg\n`;
        contentStream += `${startX + i * (barW + 2)} ${barY} ${barW} ${barH} re f\n`;
      }
      contentStream += "0 0 0 rg\n"; // reset to black
    }
  }

  offsets.push(currentOffset);
  writeStr(
    `5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`
  );

  // 6. Info dictionary with PDF/X metadata.
  // X-1a additionally requires /GTS_PDFXConformance per ISO 15930-4.
  offsets.push(currentOffset);
  const conformanceTag = variant.pdfXConformance
    ? ` /GTS_PDFXConformance (${variant.pdfXConformance})`
    : "";
  writeStr(
    `6 0 obj\n<< /Title (${escPdfString(title)}) /Creator (Zomieks POD) /Producer (Zomieks Design Tool) ` +
    `/CreationDate (D:${pdfDate()}) /GTS_PDFXVersion (${variant.pdfXVersion})${conformanceTag} /Trapped /False >>\nendobj\n`
  );

  // 7. ICC Profile stream (sRGB IEC61966-2.1) — written when the chosen
  // profile is embedded; otherwise an empty placeholder keeps the xref
  // table consistent.
  offsets.push(currentOffset);
  if (embedIccBinary) {
    const iccFilter = iccCompressed ? " /Filter /FlateDecode" : "";
    const iccHeader = `7 0 obj\n<< /N 3 /Alternate /DeviceRGB /Length ${compressedIcc.length}${iccFilter} >>\nstream\n`;
    writeStr(iccHeader);
    writeBytes(compressedIcc);
    writeStr("\nendstream\nendobj\n");
  } else {
    writeStr("7 0 obj\n<< /Length 0 >>\nstream\n\nendstream\nendobj\n");
  }

  // 8. OutputIntent — when the profile is embedded we link DestOutputProfile
  // to obj 7; otherwise we declare the profile by name only.
  offsets.push(currentOffset);
  const oiRegistry = profile.outputIntent.registry
    ? ` /RegistryName (${profile.outputIntent.registry})`
    : "";
  const destProfileRef = embedIccBinary ? " /DestOutputProfile 7 0 R" : "";
  writeStr(
    `8 0 obj\n<< /Type /OutputIntent /S /GTS_PDFX ` +
    `/OutputConditionIdentifier (${profile.outputIntent.identifier})` +
    `${oiRegistry} /Info (${escPdfString(profile.outputIntent.info)})${destProfileRef} >>\nendobj\n`
  );

  // Cross-reference table
  const xrefOffset = currentOffset;
  const objCount = 8;
  writeStr(`xref\n0 ${objCount + 1}\n0000000000 65535 f \n`);
  for (const offset of offsets) {
    writeStr(`${offset.toString().padStart(10, "0")} 00000 n \n`);
  }

  // Trailer
  writeStr(`trailer\n<< /Size ${objCount + 1} /Root 1 0 R /Info 6 0 R >>\n`);
  writeStr(`startxref\n${xrefOffset}\n%%EOF\n`);

  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}


/**
 * Look up the spec for a given PDF/X variant.
 * Exposed so callers (and tests) can inspect the conformance metadata
 * without building a full PDF.
 */
export function getPdfXVariantSpec(variant: PdfXVariant): PdfXVariantSpec {
  return VARIANT_SPECS[variant];
}

/**
 * Look up the spec for a given ICC profile choice.
 * Exposed so callers (UI dropdowns, tests) can introspect colorMode and
 * OutputIntent metadata without building a full PDF.
 */
export function getIccProfileSpec(profile: IccProfileChoice): IccProfileSpec {
  return ICC_PROFILES[profile];
}

/** All ICC profile choices, in display order — useful for UI dropdowns. */
export const ICC_PROFILE_CHOICES: readonly IccProfileChoice[] = [
  "sRGB",
  "AdobeRGB",
  "ProPhotoRGB",
  "CGATS21_CRPC1",
  "Fogra39",
  "GRACoL2013",
];

/* ---- Helpers -------------------------------------------------------- */

/**
 * Convert a packed RGB byte array (R,G,B,R,G,B,...) to packed CMYK bytes
 * (C,M,Y,K,C,M,Y,K,...) using the simple UCR/GCR conversion in colorProfile.
 * Used for PDF/X-1a where DeviceCMYK is required.
 */
function rgbToCmykBytes(rgb: Uint8Array, pixelCount: number): Uint8Array {
  // imageDataToCmyk expects an RGBA Uint8ClampedArray; pack RGB→RGBA on the fly.
  const rgba = new Uint8ClampedArray(pixelCount * 4);
  for (let i = 0; i < pixelCount; i++) {
    rgba[i * 4] = rgb[i * 3];
    rgba[i * 4 + 1] = rgb[i * 3 + 1];
    rgba[i * 4 + 2] = rgb[i * 3 + 2];
    rgba[i * 4 + 3] = 255;
  }
  return imageDataToCmyk(rgba, pixelCount);
}

/** Decode a PNG/image blob to raw RGB Uint8Array via OffscreenCanvas or <canvas>. */
async function decodeToRGB(blob: Blob, w: number, h: number): Promise<Uint8Array> {
  const bmp = await createImageBitmap(blob);
  let ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

  if (typeof OffscreenCanvas !== "undefined") {
    const osc = new OffscreenCanvas(w, h);
    ctx = osc.getContext("2d")!;
  } else {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    ctx = c.getContext("2d")!;
  }

  ctx.drawImage(bmp, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;

  // Convert RGBA → RGB
  const rgb = new Uint8Array(w * h * 3);
  let si = 0;
  let di = 0;
  for (let i = 0; i < w * h; i++) {
    rgb[di++] = rgba[si++]; // R
    rgb[di++] = rgba[si++]; // G
    rgb[di++] = rgba[si++]; // B
    si++; // skip A
  }
  return rgb;
}

/** Compress data using Deflate via the browser's CompressionStream API.
 * Returns { data, compressed } — compressed=false means raw data (no /Filter needed).
 */
async function deflateCompress(data: Uint8Array): Promise<{ data: Uint8Array; compressed: boolean }> {
  // Use CompressionStream if available (Chrome 80+, Firefox 113+, Safari 16.4+)
  if (typeof CompressionStream !== "undefined") {
    const cs = new CompressionStream("deflate");
    const writer = cs.writable.getWriter();
    const reader = cs.readable.getReader();
    const chunks: Uint8Array[] = [];

    // Write data and close
    writer.write(data as unknown as BufferSource);
    writer.close();

    // Read compressed chunks
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
    }

    // Combine chunks
    const totalLen = chunks.reduce((s, c) => s + c.length, 0);
    const result = new Uint8Array(totalLen);
    let offset = 0;
    for (const chunk of chunks) {
      result.set(chunk, offset);
      offset += chunk.length;
    }
    return { data: result, compressed: true };
  }

  // Item 5: Fallback returns uncompressed with flag so PDF omits /Filter directive
  return { data, compressed: false };
}

/** Escape special characters in PDF string. */
function escPdfString(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

/** Generate PDF date string D:YYYYMMDDHHmmSS */
function pdfDate(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

/** Read PNG image dimensions from IHDR chunk. */
function readPngDimensions(data: Uint8Array): { width: number; height: number } {
  if (data[0] === 0x89 && data[1] === 0x50) {
    const view = new DataView(data.buffer, data.byteOffset);
    return {
      width: view.getUint32(16),
      height: view.getUint32(20),
    };
  }
  return { width: 2480, height: 3508 }; // A4 at 300 DPI fallback
}
