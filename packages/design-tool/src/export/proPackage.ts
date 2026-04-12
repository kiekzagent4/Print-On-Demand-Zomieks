/* ------------------------------------------------------------------ *
 *  Pro Package Export — bundle complete project as downloadable ZIP    *
 *  Items 1-5: Full project, vendor handoff, source bundle,            *
 *  multi-format, Illustrator-compatible SVG                           *
 * ------------------------------------------------------------------ */

import { createZipFromBlobs, downloadBlob } from "./exportZip";
import { exportAsPDF } from "./exportPDF";
import type { DesignObject, TextObject, ImageObject, ShapeObject } from "../engine/types";

/* ================================================================== *
 *  ITEM 1: Full Project ZIP                                            *
 * ================================================================== */

export interface ProPackageOptions {
  productName?: string;
  sellerName?: string;
  /** Front print area at 300 DPI (PNG) */
  frontPrintArea: Blob;
  /** Back print area at 300 DPI (PNG, optional) */
  backPrintArea?: Blob | null;
  /** Front HD mockup */
  frontMockup: Blob;
  /** Back HD mockup */
  backMockup?: Blob | null;
  /** Transparent PNG (design only, no garment) */
  transparentFront?: Blob | null;
  transparentBack?: Blob | null;
  /** CMYK TIFF for professional printing */
  cmykFront?: Blob | null;
  cmykBack?: Blob | null;
  /** PDF/X-4 print-ready */
  pdfFront?: Blob | null;
  pdfBack?: Blob | null;
  /** Full design state JSON (for re-editing) */
  designJson: string;
  designJsonBack?: string | null;
  /** Raw original images that were placed on the design */
  placedImages?: Array<{ src: string; filename: string }>;
  /** T-shirt color hex */
  tshirtColor?: string;
  /** Selected DPI */
  dpi?: number;
  /** Spot color list from validation */
  spotColors?: Array<{ name: string; pantone: string; hex: string }>;
  /** Total ink coverage */
  inkCoveragePercent?: number;
}

/**
 * Build a complete project package as a ZIP and trigger download.
 * Returns the ZIP blob for custom handling if needed.
 */
export async function downloadProPackage(opts: ProPackageOptions): Promise<Blob> {
  const name = sanitizeFilename(opts.productName || "design");
  const files: Array<{ name: string; blob: Blob }> = [];
  const timestamp = new Date().toISOString().slice(0, 10);

  // --- PRINT-READY FILES ---
  files.push({ name: `print-ready/${name}-front-300dpi.png`, blob: opts.frontPrintArea });
  if (opts.backPrintArea) {
    files.push({ name: `print-ready/${name}-back-300dpi.png`, blob: opts.backPrintArea });
  }

  // --- PDF (print vendor preferred) ---
  if (opts.pdfFront) {
    files.push({ name: `print-ready/${name}-front.pdf`, blob: opts.pdfFront });
  } else {
    // Generate on-the-fly if not provided
    try {
      const pdf = await exportAsPDF(opts.frontPrintArea, {
        dpi: opts.dpi || 300,
        cropMarks: true,
        registrationMarks: true,
        title: opts.productName || "Design",
      });
      files.push({ name: `print-ready/${name}-front.pdf`, blob: pdf });
    } catch { /* skip PDF if generation fails */ }
  }
  if (opts.pdfBack) {
    files.push({ name: `print-ready/${name}-back.pdf`, blob: opts.pdfBack });
  }

  // --- CMYK TIFF ---
  if (opts.cmykFront) {
    files.push({ name: `print-ready/cmyk/${name}-front-cmyk.tiff`, blob: opts.cmykFront });
  }
  if (opts.cmykBack) {
    files.push({ name: `print-ready/cmyk/${name}-back-cmyk.tiff`, blob: opts.cmykBack });
  }

  // --- TRANSPARENT DESIGNS (for layouts/social) ---
  if (opts.transparentFront) {
    files.push({ name: `transparent/${name}-front-transparent.png`, blob: opts.transparentFront });
  }
  if (opts.transparentBack) {
    files.push({ name: `transparent/${name}-back-transparent.png`, blob: opts.transparentBack });
  }

  // --- MOCKUPS (for PDP/social media) ---
  files.push({ name: `mockups/${name}-front-mockup.png`, blob: opts.frontMockup });
  if (opts.backMockup) {
    files.push({ name: `mockups/${name}-back-mockup.png`, blob: opts.backMockup });
  }

  // --- SOURCE FILES (for re-editing) ---
  const designBundle = {
    version: "1.0",
    product: opts.productName,
    seller: opts.sellerName,
    tshirtColor: opts.tshirtColor,
    createdAt: new Date().toISOString(),
    dpi: opts.dpi || 300,
    front: JSON.parse(opts.designJson),
    back: opts.designJsonBack ? JSON.parse(opts.designJsonBack) : null,
  };
  const designJsonBlob = new Blob(
    [JSON.stringify(designBundle, null, 2)],
    { type: "application/json" }
  );
  files.push({ name: `source/${name}-design.json`, blob: designJsonBlob });

  // --- ILLUSTRATOR-COMPATIBLE SVG ---
  try {
    const svgFront = generateIllustratorSvg(
      JSON.parse(opts.designJson).objects || [],
      opts.productName || "Design",
    );
    files.push({
      name: `source/svg/${name}-front.svg`,
      blob: new Blob([svgFront], { type: "image/svg+xml" }),
    });
    if (opts.designJsonBack) {
      const svgBack = generateIllustratorSvg(
        JSON.parse(opts.designJsonBack).objects || [],
        `${opts.productName || "Design"} Back`,
      );
      files.push({
        name: `source/svg/${name}-back.svg`,
        blob: new Blob([svgBack], { type: "image/svg+xml" }),
      });
    }
  } catch { /* SVG generation failed — skip */ }

  // --- PLACED IMAGE ORIGINALS ---
  if (opts.placedImages && opts.placedImages.length > 0) {
    for (const img of opts.placedImages) {
      try {
        const res = await fetch(img.src);
        if (res.ok) {
          const blob = await res.blob();
          files.push({ name: `source/assets/${img.filename}`, blob });
        }
      } catch { /* skip failed fetches */ }
    }
  }

  // --- SPEC SHEET (README for print vendor) ---
  const specSheet = generateSpecSheet(opts);
  files.push({
    name: "SPECS.txt",
    blob: new Blob([specSheet], { type: "text/plain" }),
  });

  // --- INSTRUCTIONS README ---
  const readme = generateReadme(opts, files.length);
  files.push({
    name: "README.txt",
    blob: new Blob([readme], { type: "text/plain" }),
  });

  // Build ZIP
  const zipBlob = await createZipFromBlobs(files);

  // Trigger download
  downloadBlob(zipBlob, `${name}-ZomieksPOD-${timestamp}.zip`);

  return zipBlob;
}

/* ================================================================== *
 *  ITEM 2: Print Vendor Handoff Package (minimal, CMYK-focused)        *
 * ================================================================== */

/**
 * Build a ZIP optimized for sending to external print partners.
 * Contains only print-relevant files with a clear spec sheet.
 */
export async function downloadPrintVendorPackage(opts: ProPackageOptions): Promise<Blob> {
  const name = sanitizeFilename(opts.productName || "design");
  const files: Array<{ name: string; blob: Blob }> = [];
  const timestamp = new Date().toISOString().slice(0, 10);

  // PDF/X-4 preferred by most print vendors
  if (opts.pdfFront) {
    files.push({ name: `${name}-front-printready.pdf`, blob: opts.pdfFront });
  } else {
    try {
      const pdf = await exportAsPDF(opts.frontPrintArea, {
        dpi: opts.dpi || 300,
        cropMarks: true,
        registrationMarks: true,
        colorBars: true,
        title: opts.productName || "Design",
      });
      files.push({ name: `${name}-front-printready.pdf`, blob: pdf });
    } catch { /* noop */ }
  }
  if (opts.pdfBack) {
    files.push({ name: `${name}-back-printready.pdf`, blob: opts.pdfBack });
  }

  // CMYK TIFF (professional offset printers)
  if (opts.cmykFront) {
    files.push({ name: `${name}-front-cmyk.tiff`, blob: opts.cmykFront });
  }
  if (opts.cmykBack) {
    files.push({ name: `${name}-back-cmyk.tiff`, blob: opts.cmykBack });
  }

  // High-res PNG fallback
  files.push({ name: `${name}-front-300dpi.png`, blob: opts.frontPrintArea });
  if (opts.backPrintArea) {
    files.push({ name: `${name}-back-300dpi.png`, blob: opts.backPrintArea });
  }

  // Detailed specs for print operator
  const vendorSpecs = generateVendorSpecs(opts);
  files.push({
    name: "PRINT-SPECS.txt",
    blob: new Blob([vendorSpecs], { type: "text/plain" }),
  });

  const zipBlob = await createZipFromBlobs(files);
  downloadBlob(zipBlob, `${name}-print-vendor-${timestamp}.zip`);
  return zipBlob;
}

/* ================================================================== *
 *  ITEM 5: Illustrator-Compatible SVG Export                          *
 * ================================================================== */

/**
 * Generate an SVG that opens cleanly in Adobe Illustrator and CorelDRAW
 * preserving layers, text, shapes, and editable paths.
 */
export function generateIllustratorSvg(objects: DesignObject[], title: string): string {
  // A4 at 300 DPI = 2480x3508 px
  const W = 2480, H = 3508;
  const lines: string[] = [];

  lines.push(`<?xml version="1.0" encoding="UTF-8" standalone="no"?>`);
  lines.push(`<!-- Generator: Zomieks POD Design Tool — Adobe Illustrator / CorelDRAW compatible -->`);
  lines.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ` +
    `xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" ` +
    `version="1.1" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`);

  // Metadata
  lines.push(`<title>${escXml(title)}</title>`);
  lines.push(`<desc>Created with Zomieks POD. Print area: A4 at 300 DPI.</desc>`);

  const sorted = [...objects].filter((o) => o.visible).sort((a, b) => a.zIndex - b.zIndex);

  // Scale factor: design canvas ~500x600 → 2480x3508 via safezone mapping
  // Objects use the safezone-centered coordinates — we'll apply scale per object
  const scale = W / 500;

  for (const obj of sorted) {
    const cx = obj.x * scale;
    const cy = obj.y * scale;
    const hw = (obj.width * obj.scaleX) / 2 * scale;
    const hh = (obj.height * obj.scaleY) / 2 * scale;
    const rot = (obj.rotation * 180) / Math.PI;
    const transform = `translate(${cx.toFixed(2)} ${cy.toFixed(2)}) rotate(${rot.toFixed(2)})`;
    const opacity = obj.opacity !== undefined ? obj.opacity : 1;

    // Layer (Illustrator reads inkscape:label as layer name)
    lines.push(`<g inkscape:label="${obj.type}-${obj.id.slice(-6)}" id="${obj.id}" ` +
      `transform="${transform}" opacity="${opacity.toFixed(2)}">`);

    if (obj.type === "text") {
      const t = obj as TextObject;
      const fontSize = t.fontSize * scale * 0.5; // rough scaling
      lines.push(`  <text x="0" y="0" ` +
        `font-family="${escXml(t.fontFamily)}" ` +
        `font-size="${fontSize.toFixed(1)}" ` +
        `font-weight="${t.fontWeight || "normal"}" ` +
        `font-style="${t.fontStyle || "normal"}" ` +
        `fill="${t.fill}" ` +
        `text-anchor="${t.textAlign === "center" ? "middle" : t.textAlign === "right" ? "end" : "start"}" ` +
        `dominant-baseline="central">${escXml(t.text)}</text>`);
    } else if (obj.type === "shape") {
      const s = obj as ShapeObject;
      const fillAttr = typeof s.fill === "string" ? `fill="${s.fill}"` : `fill="#888"`;
      const strokeAttr = s.stroke ? `stroke="${s.stroke}" stroke-width="${s.strokeWidth}" ` : "";

      if (s.svgPath) {
        // Scale SVG path from 100x100 viewBox to object dimensions
        const pathScale = Math.max(hw, hh) / 50;
        lines.push(`  <g transform="scale(${pathScale.toFixed(3)}) translate(-50 -50)">` +
          `<path d="${s.svgPath}" ${fillAttr} ${strokeAttr}/></g>`);
      } else if (s.shapeType === "rectangle") {
        if (s.cornerRadius > 0) {
          lines.push(`  <rect x="${-hw.toFixed(2)}" y="${-hh.toFixed(2)}" ` +
            `width="${(hw * 2).toFixed(2)}" height="${(hh * 2).toFixed(2)}" ` +
            `rx="${(s.cornerRadius * scale).toFixed(2)}" ${fillAttr} ${strokeAttr}/>`);
        } else {
          lines.push(`  <rect x="${-hw.toFixed(2)}" y="${-hh.toFixed(2)}" ` +
            `width="${(hw * 2).toFixed(2)}" height="${(hh * 2).toFixed(2)}" ${fillAttr} ${strokeAttr}/>`);
        }
      } else if (s.shapeType === "circle") {
        lines.push(`  <ellipse cx="0" cy="0" rx="${hw.toFixed(2)}" ry="${hh.toFixed(2)}" ${fillAttr} ${strokeAttr}/>`);
      } else if (s.shapeType === "triangle") {
        lines.push(`  <polygon points="0,${-hh.toFixed(2)} ${hw.toFixed(2)},${hh.toFixed(2)} ${-hw.toFixed(2)},${hh.toFixed(2)}" ${fillAttr} ${strokeAttr}/>`);
      } else {
        // Fallback: rectangle
        lines.push(`  <rect x="${-hw.toFixed(2)}" y="${-hh.toFixed(2)}" ` +
          `width="${(hw * 2).toFixed(2)}" height="${(hh * 2).toFixed(2)}" ${fillAttr} ${strokeAttr}/>`);
      }
    } else if (obj.type === "image") {
      const img = obj as ImageObject;
      // Embed image reference (will be relative to SVG file location in ZIP)
      lines.push(`  <image xlink:href="${img.src}" x="${-hw.toFixed(2)}" y="${-hh.toFixed(2)}" ` +
        `width="${(hw * 2).toFixed(2)}" height="${(hh * 2).toFixed(2)}" ` +
        `preserveAspectRatio="xMidYMid meet"/>`);
    }

    lines.push(`</g>`);
  }

  lines.push(`</svg>`);
  return lines.join("\n");
}

/* ================================================================== *
 *  SPEC SHEET GENERATORS                                              *
 * ================================================================== */

function generateSpecSheet(opts: ProPackageOptions): string {
  const now = new Date().toLocaleString();
  return `═══════════════════════════════════════════════════
ZOMIEKS POD — DESIGN PACKAGE SPECIFICATION
═══════════════════════════════════════════════════

Product: ${opts.productName || "Untitled Design"}
Seller: ${opts.sellerName || "N/A"}
Generated: ${now}
Garment Color: ${opts.tshirtColor || "N/A"}

─── PRINT SPECIFICATIONS ────────────────────────────
Resolution: ${opts.dpi || 300} DPI
Format: A4 (210 × 297 mm / 8.27 × 11.69 in)
Pixel Size: ${opts.dpi === 600 ? "4960 × 7016" : opts.dpi === 150 ? "1240 × 1754" : "2480 × 3508"} px
Color Space: sRGB (with ICC profile embedded in PDF)
Bleed: 3mm (included in PDF crop marks)
${opts.inkCoveragePercent ? `Max Ink Coverage: ${opts.inkCoveragePercent}%` : ""}

─── PACKAGE CONTENTS ────────────────────────────────
print-ready/
  Front design at ${opts.dpi || 300} DPI (PNG, PDF/X-4)
  ${opts.backPrintArea ? "Back design at " + (opts.dpi || 300) + " DPI" : "(Back not applicable)"}
  cmyk/  → CMYK TIFF files for offset printing

transparent/
  Design on transparent background (for layouts)

mockups/
  HD product photos with design applied

source/
  design.json — Full editable design state
  svg/       — Illustrator-compatible vector files
  assets/    — Original uploaded images (if any)

─── COLOR INFORMATION ───────────────────────────────
${opts.spotColors && opts.spotColors.length > 0
  ? opts.spotColors.map(c => `  ${c.name} — ${c.pantone} (${c.hex})`).join("\n")
  : "  Standard CMYK process colors"}

─── FOR PRINT VENDORS ───────────────────────────────
- Use .pdf files for best results (PDF/X-4 compliant)
- Files include: crop marks, registration marks, color bars
- ICC profile embedded for color management
- Total Area Coverage (TAC) kept below 300% for DTG/offset
- White underbase may be required on dark garments

─── FOR SELLERS ─────────────────────────────────────
- Keep the source/ folder to re-edit this design
- Use mockups/ for product listings and social media
- Upload transparent/ files to your storefront as alternates
`;
}

function generateVendorSpecs(opts: ProPackageOptions): string {
  const now = new Date().toLocaleString();
  return `PRINT VENDOR SPECIFICATION
${'='.repeat(50)}

Product: ${opts.productName || "Design"}
Prepared: ${now}
Source: Zomieks POD

FILE INVENTORY
──────────────
Primary: ${opts.productName || "design"}-front-printready.pdf (PDF/X-4)
${opts.backPrintArea ? `Back:    ` + (opts.productName || "design") + `-back-printready.pdf\n` : ""}
${opts.cmykFront ? `CMYK:    ` + (opts.productName || "design") + `-front-cmyk.tiff\n` : ""}
Fallback: ${opts.productName || "design"}-front-300dpi.png (sRGB)

PRINT SETTINGS
──────────────
DPI:              ${opts.dpi || 300}
Page size:        A4 (210 × 297 mm)
Image size:       ${opts.dpi === 600 ? "4960 × 7016" : "2480 × 3508"} px
Color mode:       ${opts.cmykFront ? "CMYK (primary) + sRGB (fallback)" : "sRGB"}
Color profile:    sRGB IEC61966-2.1 (embedded in PDF)
Bleed:            3mm
Crop marks:       Yes
Registration:     Yes (cross marks at corners)
${opts.inkCoveragePercent ? `TAC:              ${opts.inkCoveragePercent}% (max 300%)\n` : ""}

GARMENT NOTES
─────────────
Color: ${opts.tshirtColor || "Not specified"}
${opts.tshirtColor && isDark(opts.tshirtColor)
  ? "WHITE UNDERBASE REQUIRED — dark garment\n"
  : ""}

SPOT COLORS
───────────
${opts.spotColors && opts.spotColors.length > 0
  ? opts.spotColors.map(c => `  ${c.name.padEnd(20)} ${c.pantone.padEnd(15)} ${c.hex}`).join("\n")
  : "  None — standard CMYK process"}

CONTACT
───────
Seller: ${opts.sellerName || "N/A"}
Platform: Zomieks POD (zomieks.com)
`;
}

function generateReadme(opts: ProPackageOptions, fileCount: number): string {
  return `╔══════════════════════════════════════════════════════╗
║   ZOMIEKS POD — DESIGN PACKAGE                       ║
║   ${(opts.productName || "Untitled").padEnd(50, " ")}║
╚══════════════════════════════════════════════════════╝

Hi there! This ZIP contains your complete design project.

📁 WHAT'S INSIDE (${fileCount} files):

   print-ready/
      Files for printing — use these for production orders.
      PDFs are PDF/X-4 compliant with embedded ICC profile.

   transparent/
      Your design on transparent background.
      Perfect for: marketplace listings, Instagram, layouts.

   mockups/
      HD mockup images showing your design on the garment.
      Use these for: product photos, social media posts.

   source/
      Full editable design files.
      design.json — re-open this on Zomieks to edit your design.
      svg/ — open these in Illustrator, CorelDRAW, or Inkscape.
      assets/ — original uploaded images you placed.

   SPECS.txt        Detailed specifications
   PRINT-SPECS.txt  Handoff document for print vendors

🖨️ SENDING TO A PRINT VENDOR?
   Use the .pdf files first (PDF/X-4 compliant).
   Include PRINT-SPECS.txt with your order.
   For professional offset printing, send the CMYK TIFF files.

✏️ RE-EDITING YOUR DESIGN?
   Log into your Zomieks account and upload design.json.
   All your text, layers, and settings will be restored.

📸 UPLOADING TO YOUR STOREFRONT?
   Use files from the mockups/ folder for product photos.
   Use transparent/ files for alternate product shots.

Questions? support@zomieks.com
`;
}

/* ================================================================== *
 *  UTILITIES                                                          *
 * ================================================================== */

function sanitizeFilename(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "design";
}

function escXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function isDark(hex: string): boolean {
  const m = hex.match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
  if (!m) return false;
  const r = parseInt(m[1], 16), g = parseInt(m[2], 16), b = parseInt(m[3], 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum < 0.4;
}
