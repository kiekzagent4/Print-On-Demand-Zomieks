/* ------------------------------------------------------------------ *
 *  useDesignHistory — Undo/redo snapshot management hook               *
 * ------------------------------------------------------------------ */

import { useCallback, useRef, useState } from "react";
import type { HistorySnapshot } from "../controls/HistoryPanel";

const MAX_HISTORY = 40;
const HISTORY_DEBOUNCE_MS = 300;

type Snapshot = { json: string; tshirtColor: string };

export type DesignHistoryHandle = {
  /** Push a new snapshot (debounced). Requires a toJSON callback. */
  pushHistory: () => void;
  /** Undo one step. Returns the restored snapshot, or null if nothing to undo. */
  onUndo: () => Promise<Snapshot | null>;
  /** Redo one step. Returns the restored snapshot, or null if nothing to redo. */
  onRedo: () => Promise<Snapshot | null>;
  canUndo: boolean;
  canRedo: boolean;
  /** Visual history snapshots for the HistoryPanel. */
  historySnapshots: HistorySnapshot[];
  setHistorySnapshots: React.Dispatch<React.SetStateAction<HistorySnapshot[]>>;
  historyIndex: number;
  setHistoryIndex: React.Dispatch<React.SetStateAction<number>>;
  /** Direct access to refs for jump-to in HistoryPanel. */
  historyRef: React.MutableRefObject<Snapshot[]>;
  historyIdx: React.MutableRefObject<number>;
  /** Seed the initial snapshot once canvas is ready. */
  seedInitialSnapshot: (json: string, tshirtColor: string) => void;
  /** Force a re-render (needed after ref-based index changes). */
  forceRender: React.Dispatch<React.SetStateAction<number>>;
};

/**
 * Custom hook that encapsulates the full undo/redo history logic
 * for the design tool.
 *
 * @param getCanvasJSON - callback that returns the current canvas JSON string
 * @param tshirtColor   - current t-shirt color (included in each snapshot)
 */
export function useDesignHistory(
  getCanvasJSON: () => string | null,
  tshirtColor: string,
): DesignHistoryHandle {
  /* ---- Internal refs ------------------------------------------------ */
  const historyRef = useRef<Snapshot[]>([]);
  const historyIdx = useRef(-1);
  const [, forceRender] = useState(0);
  const historyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const historyIdRef = useRef(0);
  const initialSnapshotTaken = useRef(false);

  /* ---- Visual history (F13 HistoryPanel) ----------------------------- */
  const [historySnapshots, setHistorySnapshots] = useState<HistorySnapshot[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  /* ---- Push (debounced) --------------------------------------------- */
  const pushHistory = useCallback(() => {
    if (historyTimerRef.current) clearTimeout(historyTimerRef.current);
    historyTimerRef.current = setTimeout(() => {
      const json = getCanvasJSON();
      if (!json) return;
      const snap: Snapshot = { json, tshirtColor };

      // Trim future states
      historyRef.current = historyRef.current.slice(0, historyIdx.current + 1);
      historyRef.current.push(snap);
      if (historyRef.current.length > MAX_HISTORY) historyRef.current.shift();
      historyIdx.current = historyRef.current.length - 1;
      forceRender((n) => n + 1);

      // F13: Record visual history snapshot
      const newId = ++historyIdRef.current;
      const snapshot: HistorySnapshot = {
        id: newId, timestamp: Date.now(), thumbnail: null, starred: false,
      };
      setHistorySnapshots((prev) => {
        const trimmed = prev.slice(0, historyIdx.current);
        const next = [...trimmed, snapshot];
        if (next.length > 100) next.shift();
        return next;
      });
      setHistoryIndex(historyIdx.current);
    }, HISTORY_DEBOUNCE_MS);
  }, [tshirtColor, getCanvasJSON]);

  /* ---- Seed initial snapshot ---------------------------------------- */
  const seedInitialSnapshot = useCallback((json: string, color: string) => {
    if (initialSnapshotTaken.current) return;
    historyRef.current = [{ json, tshirtColor: color }];
    historyIdx.current = 0;
    initialSnapshotTaken.current = true;
    forceRender((n) => n + 1);
  }, []);

  /* ---- Undo / Redo -------------------------------------------------- */
  const onUndo = useCallback(async (): Promise<Snapshot | null> => {
    if (historyIdx.current <= 0) return null;
    historyIdx.current--;
    const snap = historyRef.current[historyIdx.current];
    forceRender((n) => n + 1);
    return snap;
  }, []);

  const onRedo = useCallback(async (): Promise<Snapshot | null> => {
    if (historyIdx.current >= historyRef.current.length - 1) return null;
    historyIdx.current++;
    const snap = historyRef.current[historyIdx.current];
    forceRender((n) => n + 1);
    return snap;
  }, []);

  /* ---- Derived ------------------------------------------------------ */
  const canUndo = historyIdx.current > 0;
  const canRedo = historyIdx.current < historyRef.current.length - 1;

  return {
    pushHistory,
    onUndo,
    onRedo,
    canUndo,
    canRedo,
    historySnapshots,
    setHistorySnapshots,
    historyIndex,
    setHistoryIndex,
    historyRef,
    historyIdx,
    seedInitialSnapshot,
    forceRender,
  };
}
