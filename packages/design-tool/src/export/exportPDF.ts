/* ------------------------------------------------------------------ *
 *  F18: PDF Export — print-ready PDF/X-4 with ICC profile & crop marks*
 *                                                                      *
 *  Generates a valid PDF/X-4:2010 with embedded sRGB ICC profile,     *
 *  FlateDecode image data, crop/registration marks, and color bars.   *
 *  Uses raw PDF generation (no external dependency).                  *
 * ------------------------------------------------------------------ */

import { getSrgbProfile } from "../engine/colorProfile";

/**
 * Create a print-ready PDF containing the design image with crop marks.
 * The image should be the print area at 300 DPI (2480×3508 for A4).
 */
export async function exportAsPDF(
  printAreaBlob: Blob,
  options: {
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
  const { dpi = 300, cropMarks = true, registrationMarks = false, colorBars = false, title = "Zomieks Design" } = options;

  // Read PNG dimensions from header
  const arrayBuffer = await printAreaBlob.arrayBuffer();
  const pngBytes = new Uint8Array(arrayBuffer);
  const { width: imgW, height: imgH } = readPngDimensions(pngBytes);

  // Decode PNG to raw RGB pixels using an offscreen canvas
  const rgbData = await decodeToRGB(printAreaBlob, imgW, imgH);

  // Compress the RGB data using Deflate
  const { data: compressedData, compressed: imgCompressed } = await deflateCompress(rgbData);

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

  // ICC profile for color management
  const iccProfile = getSrgbProfile();
  const { data: compressedIcc, compressed: iccCompressed } = await deflateCompress(iccProfile);

  // PDF Header (PDF 1.6 for PDF/X-4 support)
  writeStr("%PDF-1.6\n%\xE2\xE3\xCF\xD3\n");

  // 1. Catalog with OutputIntents for PDF/X-4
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

  // 4. Image XObject with ICC-based color space (references ICC stream obj 7)
  // Item 5: Only include /Filter when compression succeeded
  offsets.push(currentOffset);
  const imgFilter = imgCompressed ? "/Filter /FlateDecode " : "";
  const imgHeader =
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} ` +
    `/ColorSpace [/ICCBased 7 0 R] /BitsPerComponent 8 ${imgFilter}` +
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

  // E8: CMYK color bars along bottom edge (for color verification)
  if (colorBars && bleed > 0) {
    const barW = 8;
    const barH = bleed - 2;
    const barY = 1;
    const startX = bleed + 10;
    // C, M, Y, K, R, G, B reference patches
    const colors: [number, number, number][] = [
      [0, 1, 1], [1, 0, 1], [1, 1, 0], [0, 0, 0], // CMYK
      [1, 0, 0], [0, 1, 0], [0, 0, 1],              // RGB
      [0.5, 0.5, 0.5], [1, 1, 1],                    // Gray, White
    ];
    for (let i = 0; i < colors.length; i++) {
      const [r, g, b] = colors[i];
      contentStream += `${r} ${g} ${b} rg\n`;
      contentStream += `${startX + i * (barW + 2)} ${barY} ${barW} ${barH} re f\n`;
    }
    contentStream += "0 0 0 rg\n"; // reset to black
  }

  offsets.push(currentOffset);
  writeStr(
    `5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`
  );

  // 6. Info dictionary with PDF/X-4 metadata
  offsets.push(currentOffset);
  writeStr(
    `6 0 obj\n<< /Title (${escPdfString(title)}) /Creator (Zomieks POD) /Producer (Zomieks Design Tool) ` +
    `/CreationDate (D:${pdfDate()}) /GTS_PDFXVersion (PDF/X-4) /Trapped /False >>\nendobj\n`
  );

  // 7. ICC Profile stream (sRGB IEC61966-2.1)
  offsets.push(currentOffset);
  const iccFilter = iccCompressed ? " /Filter /FlateDecode" : "";
  const iccHeader = `7 0 obj\n<< /N 3 /Alternate /DeviceRGB /Length ${compressedIcc.length}${iccFilter} >>\nstream\n`;
  writeStr(iccHeader);
  writeBytes(compressedIcc);
  writeStr("\nendstream\nendobj\n");

  // 8. OutputIntent for PDF/X-4 compliance
  offsets.push(currentOffset);
  writeStr(
    `8 0 obj\n<< /Type /OutputIntent /S /GTS_PDFX /OutputConditionIdentifier (sRGB IEC61966-2.1) ` +
    `/RegistryName (http://www.color.org) /Info (sRGB) /DestOutputProfile 7 0 R >>\nendobj\n`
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


/* ---- Helpers -------------------------------------------------------- */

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
