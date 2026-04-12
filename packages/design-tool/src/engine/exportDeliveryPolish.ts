/* ------------------------------------------------------------------ *
 *  Export & Delivery Polish — Phase 6 (items 26-30)                   *
 *  APNG animated export, PDF bookmarks/TOC, tagged PDF (PDF/UA),     *
 *  JPEG XL detection/export, printer-optimized output profiles       *
 * ------------------------------------------------------------------ */

/* ================================================================== *
 *  ITEM 26: APNG Animated Export                                      *
 *  Build an animated PNG from an array of frames (for hover swaps,    *
 *  variable-font previews, etc.). Pure-JS encoder — no deps.          *
 * ================================================================== */

export interface ApngFrame {
  canvas: HTMLCanvasElement;
  delayMs: number;
}

/** Compute CRC32 for PNG chunks. */
function crc32(buf: Uint8Array): number {
  let c: number;
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function writeChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crcBuf = new Uint8Array(4 + data.length);
  for (let i = 0; i < 4; i++) crcBuf[i] = type.charCodeAt(i);
  crcBuf.set(data, 4);
  dv.setUint32(8 + data.length, crc32(crcBuf));
  return out;
}

/**
 * Build an animated PNG from frames. Encodes each frame as raw PNG
 * data (via toBlob) and assembles APNG chunks (acTL + fcTL + fdAT).
 */
export async function buildApng(
  frames: ApngFrame[],
  loopCount: number = 0,
): Promise<Blob> {
  if (frames.length === 0) throw new Error("At least one frame required");
  const { width, height } = frames[0].canvas;

  // Decode each frame's PNG to extract IDAT
  const frameData: Array<{ idats: Uint8Array[]; delayMs: number }> = [];
  for (const f of frames) {
    const blob: Blob = await new Promise((resolve) => f.canvas.toBlob((b) => resolve(b!), "image/png"));
    const buf = new Uint8Array(await blob.arrayBuffer());
    const idats: Uint8Array[] = [];
    let pos = 8; // skip PNG signature
    while (pos < buf.length) {
      const len = (buf[pos] << 24) | (buf[pos + 1] << 16) | (buf[pos + 2] << 8) | buf[pos + 3];
      const type = String.fromCharCode(buf[pos + 4], buf[pos + 5], buf[pos + 6], buf[pos + 7]);
      if (type === "IDAT") idats.push(buf.slice(pos + 8, pos + 8 + len));
      if (type === "IEND") break;
      pos += 12 + len;
    }
    frameData.push({ idats, delayMs: f.delayMs });
  }

  // Build IHDR from first frame (extract from its PNG)
  const firstBlob: Blob = await new Promise((r) => frames[0].canvas.toBlob((b) => r(b!), "image/png"));
  const firstBuf = new Uint8Array(await firstBlob.arrayBuffer());
  const ihdrStart = 8;
  const ihdrLen = (firstBuf[ihdrStart] << 24) | (firstBuf[ihdrStart + 1] << 16) | (firstBuf[ihdrStart + 2] << 8) | firstBuf[ihdrStart + 3];
  const ihdrData = firstBuf.slice(ihdrStart + 8, ihdrStart + 8 + ihdrLen);

  // acTL chunk
  const acTL = new Uint8Array(8);
  new DataView(acTL.buffer).setUint32(0, frames.length);
  new DataView(acTL.buffer).setUint32(4, loopCount);

  const chunks: Uint8Array[] = [
    new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), // signature
    writeChunk("IHDR", ihdrData),
    writeChunk("acTL", acTL),
  ];

  let seq = 0;
  frameData.forEach((fd, i) => {
    const delayNum = Math.round(fd.delayMs);
    const fcTL = new Uint8Array(26);
    const dv = new DataView(fcTL.buffer);
    dv.setUint32(0, seq++);
    dv.setUint32(4, width);
    dv.setUint32(8, height);
    dv.setUint32(12, 0); // x offset
    dv.setUint32(16, 0); // y offset
    dv.setUint16(20, delayNum);
    dv.setUint16(22, 1000); // denominator = 1000 ms
    fcTL[24] = 0; // dispose op
    fcTL[25] = 0; // blend op
    chunks.push(writeChunk("fcTL", fcTL));

    if (i === 0) {
      for (const idat of fd.idats) chunks.push(writeChunk("IDAT", idat));
    } else {
      for (const idat of fd.idats) {
        const fdAT = new Uint8Array(4 + idat.length);
        new DataView(fdAT.buffer).setUint32(0, seq++);
        fdAT.set(idat, 4);
        chunks.push(writeChunk("fdAT", fdAT));
      }
    }
  });

  chunks.push(writeChunk("IEND", new Uint8Array(0)));

  const total = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.length; }
  return new Blob([out.buffer as ArrayBuffer], { type: "image/apng" });
}

/* ================================================================== *
 *  ITEM 27: PDF Bookmarks & Table of Contents                         *
 * ================================================================== */

export interface PdfBookmark {
  title: string;
  pageIndex: number;
  children?: PdfBookmark[];
}

/**
 * Build a PDF outline (bookmarks) dictionary as a string fragment.
 * Caller splices into the PDF's cross-reference table; returns object
 * definitions that form a `/Outlines` tree.
 */
export function buildPdfOutlines(
  bookmarks: PdfBookmark[],
  pageObjectIds: number[],
  startObjectId: number,
): { objects: string[]; rootId: number; count: number } {
  const objects: string[] = [];
  let nextId = startObjectId;
  const rootId = nextId++;

  function emit(bm: PdfBookmark, parentId: number): { id: number; kidCount: number } {
    const id = nextId++;
    const kids = bm.children ?? [];
    const childInfos = kids.map((k) => emit(k, id));
    const firstChild = childInfos[0]?.id ?? 0;
    const lastChild = childInfos[childInfos.length - 1]?.id ?? 0;
    const pageId = pageObjectIds[bm.pageIndex] ?? pageObjectIds[0];

    let body = `<< /Title (${bm.title.replace(/([()\\])/g, "\\$1")}) /Parent ${parentId} 0 R`;
    body += ` /Dest [${pageId} 0 R /XYZ null null 0]`;
    if (firstChild) body += ` /First ${firstChild} 0 R /Last ${lastChild} 0 R /Count ${childInfos.length}`;
    body += " >>";

    objects.push(`${id} 0 obj\n${body}\nendobj\n`);
    return { id, kidCount: 1 + childInfos.reduce((s, c) => s + c.kidCount, 0) };
  }

  const topInfos = bookmarks.map((bm) => emit(bm, rootId));
  const firstTop = topInfos[0]?.id ?? 0;
  const lastTop = topInfos[topInfos.length - 1]?.id ?? 0;
  const count = topInfos.reduce((s, t) => s + t.kidCount, 0);

  let rootBody = `<< /Type /Outlines /Count ${count}`;
  if (firstTop) rootBody += ` /First ${firstTop} 0 R /Last ${lastTop} 0 R`;
  rootBody += " >>";
  objects.unshift(`${rootId} 0 obj\n${rootBody}\nendobj\n`);

  return { objects, rootId, count };
}

/** Generate a simple Table-of-Contents page as canvas for embedding. */
export function renderTocPage(
  bookmarks: PdfBookmark[],
  width: number,
  height: number,
  options: { title?: string; font?: string } = {},
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#000";
  ctx.font = options.font ?? "bold 28px sans-serif";
  ctx.fillText(options.title ?? "Table of Contents", 60, 80);

  ctx.font = "16px sans-serif";
  let y = 140;
  function drawRec(items: PdfBookmark[], depth: number) {
    for (const bm of items) {
      const indent = 60 + depth * 24;
      ctx.fillText(bm.title, indent, y);
      const pageLabel = `${bm.pageIndex + 1}`;
      const pageX = width - 60 - ctx.measureText(pageLabel).width;
      ctx.fillText(pageLabel, pageX, y);
      // dotted leader
      const titleWidth = ctx.measureText(bm.title).width;
      const dotsStart = indent + titleWidth + 8;
      const dotsEnd = pageX - 8;
      ctx.fillStyle = "#999";
      for (let x = dotsStart; x < dotsEnd; x += 6) ctx.fillText(".", x, y);
      ctx.fillStyle = "#000";
      y += 26;
      if (bm.children) drawRec(bm.children, depth + 1);
    }
  }
  drawRec(bookmarks, 0);
  return canvas;
}

/* ================================================================== *
 *  ITEM 28: Tagged PDF (PDF/UA accessibility)                         *
 * ================================================================== */

export interface PdfStructureElement {
  tag: "Document" | "H1" | "H2" | "H3" | "P" | "Figure" | "Caption" | "Sect";
  text?: string;
  altText?: string;
  pageIndex: number;
  children?: PdfStructureElement[];
}

/**
 * Build a PDF StructTreeRoot dictionary with StructElem children.
 * Provides the skeleton needed for PDF/UA compliance (tagged content,
 * alt-text on images, reading order). Full conformance also requires
 * MarkInfo, Lang, DisplayDocTitle, and /Marked true entries in catalog.
 */
export function buildStructTree(
  elements: PdfStructureElement[],
  startObjectId: number,
): { objects: string[]; rootId: number; markInfoEntries: string } {
  const objects: string[] = [];
  let nextId = startObjectId;
  const rootId = nextId++;

  function emit(el: PdfStructureElement, parentId: number): number {
    const id = nextId++;
    const children = el.children ?? [];
    const childIds = children.map((c) => emit(c, id));

    let body = `<< /Type /StructElem /S /${el.tag} /P ${parentId} 0 R`;
    if (el.altText) body += ` /Alt (${el.altText.replace(/([()\\])/g, "\\$1")})`;
    if (el.text) body += ` /ActualText (${el.text.replace(/([()\\])/g, "\\$1")})`;
    if (childIds.length > 0) {
      body += ` /K [${childIds.map((cid) => `${cid} 0 R`).join(" ")}]`;
    }
    body += " >>";

    objects.push(`${id} 0 obj\n${body}\nendobj\n`);
    return id;
  }

  const topIds = elements.map((el) => emit(el, rootId));
  const rootBody = `<< /Type /StructTreeRoot /K [${topIds.map((t) => `${t} 0 R`).join(" ")}] >>`;
  objects.unshift(`${rootId} 0 obj\n${rootBody}\nendobj\n`);

  const markInfoEntries = "/MarkInfo << /Marked true >> /Lang (en-ZA) /ViewerPreferences << /DisplayDocTitle true >>";

  return { objects, rootId, markInfoEntries };
}

/** Generate alt-text candidate from image analysis (simple heuristic). */
export function generateAltTextCandidate(imageLabel: string | null, context?: string): string {
  if (imageLabel) return imageLabel;
  if (context) return `Design element: ${context}`;
  return "Design graphic";
}

/* ================================================================== *
 *  ITEM 29: JPEG XL Detection & Export                                *
 * ================================================================== */

/**
 * Detect whether the current browser supports JPEG XL via canvas.toBlob.
 * Resolves true if browser can encode JXL, false otherwise.
 */
export async function supportsJpegXl(): Promise<boolean> {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1; canvas.height = 1;
    const blob: Blob | null = await new Promise((resolve) => {
      try { canvas.toBlob((b) => resolve(b), "image/jxl"); }
      catch { resolve(null); }
    });
    return blob !== null && blob.type === "image/jxl";
  } catch { return false; }
}

/**
 * Export canvas as best available next-gen format: JXL > AVIF > WebP > PNG.
 * Returns both the blob and the MIME type actually used.
 */
export async function exportBestFormat(
  canvas: HTMLCanvasElement,
  quality: number = 0.9,
): Promise<{ blob: Blob; mime: string; format: "jxl" | "avif" | "webp" | "png" }> {
  const candidates: Array<{ mime: string; format: "jxl" | "avif" | "webp" | "png" }> = [
    { mime: "image/jxl", format: "jxl" },
    { mime: "image/avif", format: "avif" },
    { mime: "image/webp", format: "webp" },
    { mime: "image/png", format: "png" },
  ];
  for (const c of candidates) {
    const blob: Blob | null = await new Promise((resolve) => {
      try { canvas.toBlob((b) => resolve(b), c.mime, quality); }
      catch { resolve(null); }
    });
    if (blob && blob.type === c.mime) return { blob, mime: c.mime, format: c.format };
  }
  // final fallback
  const fallback: Blob = await new Promise((r) => canvas.toBlob((b) => r(b!), "image/png"));
  return { blob: fallback, mime: "image/png", format: "png" };
}

/**
 * Build a <picture> element source set with format fallbacks for best
 * browser coverage. Returns HTML string to embed.
 */
export function buildPictureElement(
  sources: Partial<Record<"jxl" | "avif" | "webp" | "png", string>>,
  alt: string,
  width: number,
  height: number,
): string {
  const parts: string[] = ["<picture>"];
  if (sources.jxl)  parts.push(`<source type="image/jxl" srcset="${sources.jxl}">`);
  if (sources.avif) parts.push(`<source type="image/avif" srcset="${sources.avif}">`);
  if (sources.webp) parts.push(`<source type="image/webp" srcset="${sources.webp}">`);
  parts.push(`<img src="${sources.png ?? sources.webp ?? ""}" alt="${alt}" width="${width}" height="${height}" loading="lazy" decoding="async">`);
  parts.push("</picture>");
  return parts.join("");
}

/* ================================================================== *
 *  ITEM 30: Printer-Optimized Output Profiles                         *
 * ================================================================== */

export type PrintTechnique = "dtg" | "dtf" | "screen" | "sublimation" | "embroidery" | "vinyl";

export interface PrinterOutputProfile {
  technique: PrintTechnique;
  /** Target DPI for rasterization */
  dpi: number;
  /** ICC profile name (embedded where possible) */
  iccProfile: string;
  /** Maximum ink coverage (total area coverage, %) */
  maxInkCoverage: number;
  /** Minimum line weight in points */
  minLineWeightPt: number;
  /** Minimum font size in points */
  minFontSizePt: number;
  /** Should white underbase be auto-generated for dark garments? */
  autoUnderbase: boolean;
  /** Color mode: CMYK, spot, RGB, or mixed */
  colorMode: "CMYK" | "Spot" | "RGB" | "Mixed";
  /** Recommended file format */
  preferredFormat: "PDF/X-4" | "TIFF" | "PNG" | "EPS" | "SVG" | "DST";
  /** Extra guidance notes shown in export dialog */
  notes: string[];
}

export const PRINTER_PROFILES: Record<PrintTechnique, PrinterOutputProfile> = {
  dtg: {
    technique: "dtg",
    dpi: 300,
    iccProfile: "GRACoL2013_CRPC6",
    maxInkCoverage: 240,
    minLineWeightPt: 0.5,
    minFontSizePt: 5,
    autoUnderbase: true,
    colorMode: "CMYK",
    preferredFormat: "PNG",
    notes: [
      "Transparent PNG at 300 DPI",
      "White underbase auto-added for dark garments",
      "Avoid very thin strokes (<0.5pt) — they may drop out",
    ],
  },
  dtf: {
    technique: "dtf",
    dpi: 300,
    iccProfile: "FOGRA39L_coated",
    maxInkCoverage: 260,
    minLineWeightPt: 0.4,
    minFontSizePt: 4,
    autoUnderbase: true,
    colorMode: "CMYK",
    preferredFormat: "PNG",
    notes: [
      "DTF transfers tolerate finer detail than DTG",
      "Auto-underbase + fine-detail preservation enabled",
    ],
  },
  screen: {
    technique: "screen",
    dpi: 300,
    iccProfile: "SWOP_CGATS_TR001",
    maxInkCoverage: 300,
    minLineWeightPt: 1.0,
    minFontSizePt: 6,
    autoUnderbase: true,
    colorMode: "Spot",
    preferredFormat: "EPS",
    notes: [
      "Vector output with spot-color separations",
      "Halftone angles: C15 / M75 / Y0 / K45",
      "Minimum trap: 0.5pt on dark garments",
    ],
  },
  sublimation: {
    technique: "sublimation",
    dpi: 300,
    iccProfile: "Epson_SubliMax_v2",
    maxInkCoverage: 220,
    minLineWeightPt: 0.3,
    minFontSizePt: 4,
    autoUnderbase: false,
    colorMode: "RGB",
    preferredFormat: "PNG",
    notes: [
      "Sublimation works only on light polyester",
      "No underbase needed — dye bonds directly to fabric",
      "Avoid black-heavy designs — use deep navy instead",
    ],
  },
  embroidery: {
    technique: "embroidery",
    dpi: 0,
    iccProfile: "none",
    maxInkCoverage: 0,
    minLineWeightPt: 2.0,
    minFontSizePt: 10,
    autoUnderbase: false,
    colorMode: "Spot",
    preferredFormat: "DST",
    notes: [
      "Output as DST/EMB stitch file (requires digitizing)",
      "Minimum readable text: 10pt at 10000 stitches/inch²",
      "Max 6-8 thread colors per design",
    ],
  },
  vinyl: {
    technique: "vinyl",
    dpi: 300,
    iccProfile: "none",
    maxInkCoverage: 0,
    minLineWeightPt: 1.5,
    minFontSizePt: 8,
    autoUnderbase: false,
    colorMode: "Spot",
    preferredFormat: "SVG",
    notes: [
      "Vector-only — each color becomes a cut layer",
      "Avoid gradients and raster effects",
      "Minimum detail: 1.5pt cutter blade radius",
    ],
  },
};

/**
 * Select a recommended output profile based on garment + technique.
 */
export function selectPrinterProfile(technique: PrintTechnique): PrinterOutputProfile {
  return PRINTER_PROFILES[technique];
}

/**
 * Validate a design against a printer output profile. Returns list of
 * issues (empty array = ready to ship).
 */
export function validateAgainstProfile(
  design: {
    dpi: number;
    minStrokeWidthPt: number;
    minFontSizePt: number;
    maxInkCoverage: number;
    colorMode: "CMYK" | "Spot" | "RGB" | "Mixed";
  },
  profile: PrinterOutputProfile,
): Array<{ severity: "error" | "warning"; message: string }> {
  const issues: Array<{ severity: "error" | "warning"; message: string }> = [];

  if (profile.dpi > 0 && design.dpi < profile.dpi) {
    issues.push({ severity: "error", message: `Design is ${design.dpi} DPI — ${profile.technique} requires ${profile.dpi} DPI.` });
  }
  if (design.minStrokeWidthPt < profile.minLineWeightPt) {
    issues.push({ severity: "warning", message: `Thin strokes (${design.minStrokeWidthPt.toFixed(2)}pt) may drop out — ${profile.technique} minimum is ${profile.minLineWeightPt}pt.` });
  }
  if (design.minFontSizePt < profile.minFontSizePt) {
    issues.push({ severity: "warning", message: `Text below ${profile.minFontSizePt}pt may be illegible.` });
  }
  if (profile.maxInkCoverage > 0 && design.maxInkCoverage > profile.maxInkCoverage) {
    issues.push({ severity: "warning", message: `Ink coverage ${design.maxInkCoverage}% exceeds ${profile.technique} limit of ${profile.maxInkCoverage}%.` });
  }
  if (profile.colorMode !== "Mixed" && design.colorMode !== profile.colorMode && profile.colorMode !== "RGB") {
    issues.push({ severity: "warning", message: `Design is ${design.colorMode} but ${profile.technique} expects ${profile.colorMode}.` });
  }

  return issues;
}

/**
 * Build export filename with profile suffix for clarity at the printer.
 */
export function buildProfileFilename(
  baseName: string,
  profile: PrinterOutputProfile,
  sku?: string,
): string {
  const parts = [baseName, profile.technique, `${profile.dpi}dpi`];
  if (sku) parts.splice(1, 0, sku);
  const extMap: Record<string, string> = {
    "PDF/X-4": "pdf", TIFF: "tif", PNG: "png", EPS: "eps", SVG: "svg", DST: "dst",
  };
  const ext = extMap[profile.preferredFormat] ?? "png";
  return `${parts.join("_")}.${ext}`;
}
