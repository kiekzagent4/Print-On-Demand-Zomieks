/* ------------------------------------------------------------------ *
 *  swatchLinks — link & propagation runtime for global swatches (#27) *
 *                                                                      *
 *  Phase 1 (commit ca758fe) shipped the global-swatch CRUD store in   *
 *  proGrade.ts plus a SwatchesPanel UI. The GlobalColor type already  *
 *  carried a linkedObjects: string[] field, but nothing wrote to it   *
 *  and nothing propagated hex changes to the linked objects.          *
 *                                                                      *
 *  This module fills both gaps as a pure data layer:                  *
 *    • link / unlink helpers (idempotent, validated)                  *
 *    • reverse lookup (which swatches reference an object?)           *
 *    • propagateSwatchChange — recolour the swatch then fan the new  *
 *      hex out to a host-supplied applyColorToObject callback         *
 *                                                                      *
 *  Engine / canvas integration lives one layer up in                   *
 *  hooks/useSwatchPropagation, which wraps these helpers with React   *
 *  state. That keeps this file fully unit-testable in node and free   *
 *  of any DOM/canvas dependencies.                                    *
 * ------------------------------------------------------------------ */

import {
  loadGlobalColors,
  saveGlobalColor,
  type GlobalColor,
} from "./proGrade";

/** Stable hex normaliser shared with the panel. Returns null on bad input. */
const HEX_RE = /^#?[0-9a-fA-F]{6}$/;
export function normalizeSwatchHex(input: string): string | null {
  const trimmed = input.trim();
  if (!HEX_RE.test(trimmed)) return null;
  return (trimmed.startsWith("#") ? trimmed : `#${trimmed}`).toUpperCase();
}

/** Functional link mutator — pure, no I/O. Exported for testability. */
export function linkObjectToSwatchPure(
  swatch: GlobalColor,
  objectId: string,
): GlobalColor {
  if (!objectId) return swatch;
  if (swatch.linkedObjects.includes(objectId)) return swatch;
  return { ...swatch, linkedObjects: [...swatch.linkedObjects, objectId] };
}

/** Functional unlink mutator — pure, no I/O. */
export function unlinkObjectFromSwatchPure(
  swatch: GlobalColor,
  objectId: string,
): GlobalColor {
  if (!swatch.linkedObjects.includes(objectId)) return swatch;
  return {
    ...swatch,
    linkedObjects: swatch.linkedObjects.filter((id) => id !== objectId),
  };
}

/* ---- Persistent variants (read → mutate → save) -------------------- */

/** Link an object to a swatch by id. Idempotent. Returns the updated swatch (or null if not found). */
export function linkObjectToSwatch(
  swatchId: string,
  objectId: string,
): GlobalColor | null {
  const swatches = loadGlobalColors();
  const target = swatches.find((s) => s.id === swatchId);
  if (!target) return null;
  const next = linkObjectToSwatchPure(target, objectId);
  if (next !== target) saveGlobalColor(next);
  return next;
}

/** Unlink an object from a single swatch. Returns the updated swatch (or null if not found). */
export function unlinkObjectFromSwatch(
  swatchId: string,
  objectId: string,
): GlobalColor | null {
  const swatches = loadGlobalColors();
  const target = swatches.find((s) => s.id === swatchId);
  if (!target) return null;
  const next = unlinkObjectFromSwatchPure(target, objectId);
  if (next !== target) saveGlobalColor(next);
  return next;
}

/**
 * Remove an object id from every swatch that references it.
 * Call this when the host deletes an object so the swatch counts stay accurate.
 * Returns the number of swatches that were updated.
 */
export function unlinkObjectFromAllSwatches(objectId: string): number {
  const swatches = loadGlobalColors();
  let touched = 0;
  for (const s of swatches) {
    const next = unlinkObjectFromSwatchPure(s, objectId);
    if (next !== s) {
      saveGlobalColor(next);
      touched++;
    }
  }
  return touched;
}

/** Reverse lookup — which swatches reference this object id? */
export function findSwatchesLinkingObject(objectId: string): GlobalColor[] {
  return loadGlobalColors().filter((s) => s.linkedObjects.includes(objectId));
}

/** Read the linked-object list for a swatch. Returns [] when the swatch doesn't exist. */
export function getLinkedObjectIds(swatchId: string): string[] {
  const swatch = loadGlobalColors().find((s) => s.id === swatchId);
  return swatch ? [...swatch.linkedObjects] : [];
}

/* ---- Propagation primitive ---------------------------------------- */

export interface PropagateSwatchChangeResult {
  /** True when the swatch existed and was updated. */
  changed: boolean;
  /** Object ids the host's applyColorToObject was invoked for. */
  appliedTo: string[];
  /** The swatch after the update (null when not found / hex invalid). */
  swatch: GlobalColor | null;
}

/**
 * Recolour a swatch and fan the new hex out to every linked object via the
 * host-supplied callback. Returns a result describing what happened so the
 * caller can show a toast / update history / etc.
 *
 * Skips the persist + propagate step when:
 *   • the swatch doesn't exist
 *   • the new hex is malformed
 *   • the new hex is identical to the current one
 */
export function propagateSwatchChange(
  swatchId: string,
  nextHex: string,
  applyColorToObject: (objectId: string, hex: string) => void,
): PropagateSwatchChangeResult {
  const normalized = normalizeSwatchHex(nextHex);
  if (!normalized) return { changed: false, appliedTo: [], swatch: null };

  const swatches = loadGlobalColors();
  const target = swatches.find((s) => s.id === swatchId);
  if (!target) return { changed: false, appliedTo: [], swatch: null };

  if (target.hex.toUpperCase() === normalized) {
    // No-op — but still report the swatch so callers can use the result shape.
    return { changed: false, appliedTo: [], swatch: target };
  }

  const updated: GlobalColor = { ...target, hex: normalized };
  saveGlobalColor(updated);

  const appliedTo: string[] = [];
  for (const objectId of updated.linkedObjects) {
    try {
      applyColorToObject(objectId, normalized);
      appliedTo.push(objectId);
    } catch {
      // Don't let one object's failure stop the rest of the fan-out.
    }
  }

  return { changed: true, appliedTo, swatch: updated };
}
