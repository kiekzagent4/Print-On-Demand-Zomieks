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
      const data: AutoSaveData = {
        canvasJson,
        tshirtColor: deps.tshirtColor,
        markup: deps.markup,
        sellableColors: deps.sellableColors,
        previewColor: deps.previewColor,
      };
      try {
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(data));
      } catch { /* quota exceeded -- ignore */ }
      // Item 21: Also save to IndexedDB as backup for large designs
      saveToIDB(data).catch(() => {});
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
  // Item 21: Also clear IndexedDB backup
  clearIDBAutoSave().catch(() => {});
}

/* ---- Item 21: IndexedDB backup for large designs (>5MB) ---------- */

const IDB_NAME = "zomieks_design_autosave";
const IDB_STORE = "designs";

async function saveToIDB(data: AutoSaveData): Promise<void> {
  try {
    const db = await openAutoSaveDB();
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put({ ...data, timestamp: Date.now() }, "current");
    await new Promise<void>((r, j) => { tx.oncomplete = () => r(); tx.onerror = () => j(tx.error); });
    db.close();
  } catch { /* IDB unavailable */ }
}

async function loadFromIDB(): Promise<AutoSaveData | null> {
  try {
    const db = await openAutoSaveDB();
    const tx = db.transaction(IDB_STORE, "readonly");
    const result = await new Promise<AutoSaveData | null>((resolve) => {
      const req = tx.objectStore(IDB_STORE).get("current");
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    });
    db.close();
    return result;
  } catch { return null; }
}

async function clearIDBAutoSave(): Promise<void> {
  try {
    const db = await openAutoSaveDB();
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).delete("current");
    await new Promise<void>((r) => { tx.oncomplete = () => r(); });
    db.close();
  } catch { /* noop */ }
}

function openAutoSaveDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Item 21: Recover auto-save from IndexedDB when localStorage is empty.
 * Useful when localStorage was cleared but IDB persists (e.g., incognito exit).
 */
export async function recoverFromIDB(): Promise<AutoSaveData | null> {
  return loadFromIDB();
}
