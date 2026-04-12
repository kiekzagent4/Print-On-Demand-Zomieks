/* ------------------------------------------------------------------ *
 *  useCmykSoftProofToggle — engine-flag wiring for CMYK soft-proof    *
 *                                                                      *
 *  Pairs with controls/CmykSoftProof's CSS shim. Hosts that own a     *
 *  CanvasEngine handle can wire this hook for an exact match with the *
 *  export pipeline (the engine's per-pixel applyCmykSoftProof). Hosts *
 *  without engine access can stick to <CmykSoftProofShield /> for a   *
 *  cheap GPU-only approximation.                                      *
 *                                                                      *
 *  The hook is intentionally tolerant of a null engine reference, so  *
 *  it can be mounted unconditionally and the wiring lights up only    *
 *  when the engine is actually ready.                                 *
 * ------------------------------------------------------------------ */

import { useCallback, useEffect, useState } from "react";

/**
 * Minimal engine surface this hook needs. Keeps the dependency
 * structural so any object exposing these two methods works
 * (including the real CanvasEngine and test mocks).
 */
export interface CmykSoftProofEngine {
  getCmykPreview(): boolean;
  setCmykPreview(enabled: boolean): void;
}

export interface CmykSoftProofState {
  /** Current value mirrored from the engine (or false when no engine). */
  enabled: boolean;
  /** Imperatively set the engine flag. No-op when engine is null. */
  setEnabled: (next: boolean) => void;
  /** Toggle helper. */
  toggle: () => void;
  /** True iff a usable engine handle is currently bound. */
  isReady: boolean;
}

export function useCmykSoftProofToggle(
  engine: CmykSoftProofEngine | null | undefined,
): CmykSoftProofState {
  const isReady = !!engine;
  const [enabled, setEnabledState] = useState<boolean>(() => engine?.getCmykPreview() ?? false);

  // Re-sync local state when the engine handle becomes available or changes.
  useEffect(() => {
    if (engine) {
      setEnabledState(engine.getCmykPreview());
    } else {
      setEnabledState(false);
    }
  }, [engine]);

  const setEnabled = useCallback(
    (next: boolean) => {
      if (!engine) return;
      engine.setCmykPreview(next);
      setEnabledState(next);
    },
    [engine],
  );

  const toggle = useCallback(() => {
    if (!engine) return;
    const next = !engine.getCmykPreview();
    engine.setCmykPreview(next);
    setEnabledState(next);
  }, [engine]);

  return { enabled, setEnabled, toggle, isReady };
}
