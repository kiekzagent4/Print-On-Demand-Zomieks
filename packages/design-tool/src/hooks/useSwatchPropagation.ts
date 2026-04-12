/* ------------------------------------------------------------------ *
 *  useSwatchPropagation — React-shaped wrapper around swatchLinks      *
 *                                                                      *
 *  Pairs the data-layer helpers in engine/swatchLinks with React state *
 *  so a host can:                                                      *
 *    • show a live, sorted list of swatches                            *
 *    • recolour a swatch and have every linked object update via the  *
 *      host's applyColorToObject callback                              *
 *    • link / unlink the currently-selected object                     *
 *    • be notified of cleanup when an object is deleted                *
 *                                                                      *
 *  All persistence flows through proGrade.ts's localStorage store, so  *
 *  multiple tabs / panels stay in sync via the existing storage event *
 *  (the hook listens for it and refreshes automatically).             *
 * ------------------------------------------------------------------ */

import { useCallback, useEffect, useState } from "react";
import {
  loadGlobalColors,
  type GlobalColor,
} from "../engine/proGrade";
import {
  linkObjectToSwatch,
  unlinkObjectFromSwatch,
  unlinkObjectFromAllSwatches,
  propagateSwatchChange,
  type PropagateSwatchChangeResult,
} from "../engine/swatchLinks";

export interface UseSwatchPropagationOptions {
  /**
   * Called once for every linked object id whenever a swatch is recoloured
   * via this hook. The host applies the colour to its scene graph here.
   */
  applyColorToObject: (objectId: string, hex: string) => void;
  /**
   * Optional callback fired after a propagation completes. Useful for
   * toasts ("Updated 4 objects") or undo-history bookkeeping.
   */
  onPropagated?: (result: PropagateSwatchChangeResult) => void;
}

export interface UseSwatchPropagationApi {
  /** Live snapshot of all swatches. */
  swatches: GlobalColor[];
  /** Force a reload from localStorage. Rarely needed — the hook refreshes itself. */
  refresh: () => void;
  /** Recolour a swatch and propagate the new hex to every linked object. */
  recolor: (swatchId: string, nextHex: string) => PropagateSwatchChangeResult;
  /** Attach an object id to a swatch so future recolours hit it. Idempotent. */
  link: (swatchId: string, objectId: string) => void;
  /** Detach an object id from a swatch. */
  unlink: (swatchId: string, objectId: string) => void;
  /** Detach an object id from every swatch — call when the host deletes an object. */
  unlinkObject: (objectId: string) => number;
}

/**
 * The hook is intentionally thin: it owns React state + the storage-event
 * listener, and delegates all mutation logic to engine/swatchLinks. That
 * keeps the data-layer testable in node and the React surface testable in
 * jsdom without overlap.
 */
export function useSwatchPropagation(
  options: UseSwatchPropagationOptions,
): UseSwatchPropagationApi {
  const { applyColorToObject, onPropagated } = options;
  const [swatches, setSwatches] = useState<GlobalColor[]>(() => safeLoad());

  const refresh = useCallback(() => {
    setSwatches(safeLoad());
  }, []);

  // Cross-tab / cross-panel sync via the standard storage event.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handler = (e: StorageEvent) => {
      if (e.key === null || e.key === "zomieks_global_colors") refresh();
    };
    window.addEventListener("storage", handler);
    return () => window.removeEventListener("storage", handler);
  }, [refresh]);

  const recolor = useCallback(
    (swatchId: string, nextHex: string): PropagateSwatchChangeResult => {
      const result = propagateSwatchChange(swatchId, nextHex, applyColorToObject);
      if (result.changed) {
        refresh();
        onPropagated?.(result);
      }
      return result;
    },
    [applyColorToObject, onPropagated, refresh],
  );

  const link = useCallback(
    (swatchId: string, objectId: string) => {
      linkObjectToSwatch(swatchId, objectId);
      refresh();
    },
    [refresh],
  );

  const unlink = useCallback(
    (swatchId: string, objectId: string) => {
      unlinkObjectFromSwatch(swatchId, objectId);
      refresh();
    },
    [refresh],
  );

  const unlinkObject = useCallback(
    (objectId: string): number => {
      const touched = unlinkObjectFromAllSwatches(objectId);
      if (touched > 0) refresh();
      return touched;
    },
    [refresh],
  );

  return { swatches, refresh, recolor, link, unlink, unlinkObject };
}

function safeLoad(): GlobalColor[] {
  try { return loadGlobalColors(); }
  catch { return []; }
}
