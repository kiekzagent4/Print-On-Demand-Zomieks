/* ------------------------------------------------------------------ *
 *  artboards — multi-page artboard data model + ops + export (#19)     *
 *                                                                      *
 *  professionalExport2.ts already exposes buildMultiPagePdf(pages),    *
 *  but the design tool has never had the data-model side: there's no  *
 *  concept of "this design has front + back + sleeve as separate     *
 *  artboards." This module adds that layer purely.                    *
 *                                                                      *
 *  Convention: the array order is the page order. The host owns the   *
 *  scene per artboard (we don't try to model it here — too coupled to  *
 *  CanvasEngine); each Artboard is just a labelled rectangle plus a   *
 *  stable id. The export orchestrator takes a host-supplied           *
 *  `renderArtboardToBlob(artboard)` callback and bundles the result   *
 *  into the existing multi-page PDF.                                  *
 *                                                                      *
 *  Pure module — no DOM, no canvas. Tests pin every helper.           *
 *  The exporter is async + browser-only because of the underlying PDF *
 *  builder; tests cover its orchestration via a fake renderToBlob.    *
 * ------------------------------------------------------------------ */

import { buildMultiPagePdf, type PdfPage } from "./professionalExport2";

/* ---- Public types ------------------------------------------------- */

export interface Artboard {
  id: string;
  name: string;
  /** Width in pixels at the design's reference DPI. */
  width: number;
  /** Height in pixels at the design's reference DPI. */
  height: number;
  /** Optional thumbnail (data URL or object URL) for the panel strip. */
  thumbnail?: string;
}

export type MoveDirection = "up" | "down" | "top" | "bottom";

export interface ArtboardTemplate {
  id: string;
  label: string;
  /** Width × height in pixels at the standard 300-DPI design canvas. */
  width: number;
  height: number;
}

/* ---- Curated templates ------------------------------------------- */

/**
 * Pre-built sizes for common POD products. Numbers are pixels at 300 DPI:
 *   T-shirt front/back: 12in × 16in print area = 3600 × 4800 (kept at the
 *   1200 × 1500 canvas the design tool already uses elsewhere — easier on
 *   browser memory + matches the existing CANVAS_W/H constants in templates).
 *   Hoodie sleeve: 4in × 14in = 1200 × 4200 (kept at 400 × 1400 working
 *   resolution to match).
 *   Business card: 3.5in × 2in = 1050 × 600 (88 × 51 mm).
 */
export const ARTBOARD_TEMPLATES: readonly ArtboardTemplate[] = [
  { id: "tshirt-front",  label: "T-shirt front",   width: 1200, height: 1500 },
  { id: "tshirt-back",   label: "T-shirt back",    width: 1200, height: 1500 },
  { id: "tshirt-sleeve", label: "T-shirt sleeve",  width: 400,  height: 1400 },
  { id: "hoodie-front",  label: "Hoodie front",    width: 1200, height: 1500 },
  { id: "hoodie-back",   label: "Hoodie back",     width: 1200, height: 1500 },
  { id: "hoodie-pocket", label: "Hoodie pocket",   width: 600,  height: 600 },
  { id: "tote-front",    label: "Tote bag front",  width: 1200, height: 1200 },
  { id: "card-front",    label: "Business card",   width: 1050, height: 600 },
];

/* ---- Factory + id minting --------------------------------------- */

let artboardSeq = 0;
function mintArtboardId(): string {
  artboardSeq = (artboardSeq + 1) & 0xffffff;
  return `ab_${Date.now().toString(36)}_${artboardSeq.toString(36)}`;
}

export function createArtboard(
  name: string,
  width: number,
  height: number,
  thumbnail?: string,
): Artboard {
  return {
    id: mintArtboardId(),
    name: name.trim() || "Untitled",
    width: Math.max(1, Math.floor(width)),
    height: Math.max(1, Math.floor(height)),
    thumbnail,
  };
}

/** Build an Artboard from a template — same dimensions, label-derived name. */
export function createArtboardFromTemplate(template: ArtboardTemplate): Artboard {
  return createArtboard(template.label, template.width, template.height);
}

/* ---- Pure CRUD + reorder ops ------------------------------------ */

export function addArtboard(
  artboards: Artboard[],
  artboard: Artboard,
): Artboard[] {
  return [...artboards, artboard];
}

export function removeArtboard(
  artboards: Artboard[],
  id: string,
): Artboard[] {
  if (!artboards.some((a) => a.id === id)) return artboards;
  return artboards.filter((a) => a.id !== id);
}

export function renameArtboard(
  artboards: Artboard[],
  id: string,
  nextName: string,
): Artboard[] {
  const idx = artboards.findIndex((a) => a.id === id);
  if (idx < 0) return artboards;
  const trimmed = nextName.trim();
  if (!trimmed || trimmed === artboards[idx].name) return artboards;
  const next = artboards.slice();
  next[idx] = { ...artboards[idx], name: trimmed };
  return next;
}

export function resizeArtboard(
  artboards: Artboard[],
  id: string,
  width: number,
  height: number,
): Artboard[] {
  const idx = artboards.findIndex((a) => a.id === id);
  if (idx < 0) return artboards;
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(height));
  if (w === artboards[idx].width && h === artboards[idx].height) return artboards;
  const next = artboards.slice();
  next[idx] = { ...artboards[idx], width: w, height: h };
  return next;
}

export function setArtboardThumbnail(
  artboards: Artboard[],
  id: string,
  thumbnail: string | undefined,
): Artboard[] {
  const idx = artboards.findIndex((a) => a.id === id);
  if (idx < 0) return artboards;
  if (thumbnail === artboards[idx].thumbnail) return artboards;
  const next = artboards.slice();
  next[idx] = { ...artboards[idx], thumbnail };
  return next;
}

export function moveArtboard(
  artboards: Artboard[],
  id: string,
  direction: MoveDirection,
): Artboard[] {
  const idx = artboards.findIndex((a) => a.id === id);
  if (idx < 0) return artboards;
  const target = direction === "up" ? idx - 1
    : direction === "down" ? idx + 1
    : direction === "top" ? 0
    : artboards.length - 1;
  if (target === idx || target < 0 || target >= artboards.length) return artboards;
  const next = artboards.slice();
  const [a] = next.splice(idx, 1);
  next.splice(target, 0, a);
  return next;
}

/**
 * Reorder by absolute indices — built for drag-and-drop callers that
 * already know "moving from row A to row B." Returns the same array
 * reference when from === to or either index is out of range.
 */
export function moveArtboardByIndex(
  artboards: Artboard[],
  fromIndex: number,
  toIndex: number,
): Artboard[] {
  if (fromIndex === toIndex) return artboards;
  if (fromIndex < 0 || fromIndex >= artboards.length) return artboards;
  if (toIndex < 0 || toIndex >= artboards.length) return artboards;
  const next = artboards.slice();
  const [a] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, a);
  return next;
}

export function duplicateArtboard(
  artboards: Artboard[],
  id: string,
): Artboard[] {
  const idx = artboards.findIndex((a) => a.id === id);
  if (idx < 0) return artboards;
  const original = artboards[idx];
  const dup: Artboard = {
    ...original,
    id: mintArtboardId(),
    name: nextDuplicateName(artboards, original.name),
  };
  const next = artboards.slice();
  next.splice(idx + 1, 0, dup);
  return next;
}

/** "Front" → "Front copy", "Front copy" → "Front copy 2", etc. */
function nextDuplicateName(artboards: Artboard[], baseName: string): string {
  const trimmed = baseName.replace(/\s+copy(\s+\d+)?$/i, "");
  const candidate = `${trimmed} copy`;
  if (!artboards.some((a) => a.name === candidate)) return candidate;
  let n = 2;
  while (artboards.some((a) => a.name === `${candidate} ${n}`)) n++;
  return `${candidate} ${n}`;
}

/* ---- Lookups ----------------------------------------------------- */

export function findArtboard(
  artboards: Artboard[],
  id: string,
): Artboard | undefined {
  return artboards.find((a) => a.id === id);
}

export function findArtboardIndex(
  artboards: Artboard[],
  id: string,
): number {
  return artboards.findIndex((a) => a.id === id);
}

/* ---- Multi-page PDF orchestrator (browser-only) ----------------- */

export interface ExportArtboardsOptions {
  /** Output DPI. Default 300 (matches buildMultiPagePdf default). */
  dpi?: number;
  /** Render trim/crop marks at the page edges. Default true. */
  cropMarks?: boolean;
}

/**
 * Render every artboard in order via the host's renderArtboardToBlob and
 * bundle them into a multi-page PDF using the existing buildMultiPagePdf
 * primitive. Resolves with the PDF blob — host decides whether to download
 * or upload.
 *
 * Throws when there are no artboards. Per-artboard render errors propagate
 * (we don't swallow them) so the caller can surface the failure properly.
 */
export async function exportArtboardsToPdf(
  artboards: Artboard[],
  renderArtboardToBlob: (artboard: Artboard, index: number) => Promise<Blob>,
  options: ExportArtboardsOptions = {},
): Promise<Blob> {
  if (artboards.length === 0) {
    throw new Error("No artboards to export");
  }
  const pages: PdfPage[] = [];
  for (let i = 0; i < artboards.length; i++) {
    const artboard = artboards[i];
    const blob = await renderArtboardToBlob(artboard, i);
    pages.push({ imageBlob: blob, title: artboard.name });
  }
  return buildMultiPagePdf(pages, options.dpi ?? 300, options.cropMarks !== false);
}
