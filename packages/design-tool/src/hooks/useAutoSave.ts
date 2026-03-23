/* ------------------------------------------------------------------ *
 *  useAutoSave — localStorage auto-save and restore hook               *
 * ------------------------------------------------------------------ */

import { useCallback, useEffect, useState } from "react";

const AUTOSAVE_KEY = "zomieks-design-autosave";

export type AutoSaveData = {
  canvasJson: string;
  tshirtColor: string;
  markup: number;
  sellableColors: string[];
  previewColor: string;
};

export type AutoSaveHandle = {
  /** Whether the restore banner should be shown. */
  showRestore: boolean;
  /** Restore the saved design from localStorage. Returns the parsed data, or null. */
  restoreAutosave: () => AutoSaveData | null;
  /** Dismiss the restore banner and clear saved data. */
  dismissAutosave: () => void;
};

/**
 * Custom hook for auto-saving design state to localStorage and
 * offering restore on mount.
 *
 * @param getCanvasJSON   - callback that returns the current canvas JSON string (or null)
 * @param deps            - reactive values to include in each auto-save snapshot
 * @param hasInitialState - if true, don't offer restore (user loaded an existing design)
 * @param intervalMs      - auto-save interval in milliseconds (default 30000 = 30s)
 */
export function useAutoSave(
  getCanvasJSON: () => string | null,
  deps: { tshirtColor: string; markup: number; sellableColors: string[]; previewColor: string },
  hasInitialState: boolean,
  intervalMs = 30_000,
): AutoSaveHandle {
  const [showRestore, setShowRestore] = useState(false);

  // Check for autosave on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(AUTOSAVE_KEY);
      if (saved && !hasInitialState) setShowRestore(true);
    } catch { /* ignore */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-save every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      const canvasJson = getCanvasJSON();
      if (!canvasJson) return;
      try {
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({
          canvasJson,
          tshirtColor: deps.tshirtColor,
          markup: deps.markup,
          sellableColors: deps.sellableColors,
          previewColor: deps.previewColor,
        }));
      } catch { /* quota exceeded -- ignore */ }
    }, intervalMs);
    return () => clearInterval(interval);
  }, [getCanvasJSON, deps.tshirtColor, deps.markup, deps.sellableColors, deps.previewColor, intervalMs]);

  const restoreAutosave = useCallback((): AutoSaveData | null => {
    try {
      const saved = localStorage.getItem(AUTOSAVE_KEY);
      if (!saved) return null;
      const data = JSON.parse(saved) as AutoSaveData;
      setShowRestore(false);
      return data;
    } catch {
      setShowRestore(false);
      return null;
    }
  }, []);

  const dismissAutosave = useCallback(() => {
    setShowRestore(false);
    try { localStorage.removeItem(AUTOSAVE_KEY); } catch { /* ignore */ }
  }, []);

  return { showRestore, restoreAutosave, dismissAutosave };
}

/** Clear the autosave entry (e.g. after successful export). */
export function clearAutoSave(): void {
  try { localStorage.removeItem(AUTOSAVE_KEY); } catch { /* ignore */ }
}
