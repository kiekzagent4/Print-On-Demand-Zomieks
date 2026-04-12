/* ------------------------------------------------------------------ *
 *  useTextureManager — React lifecycle for the atlas/LOD cache (#3)    *
 *                                                                      *
 *  Owns a single TextureManager across the component lifetime.        *
 *  Auto-disposes on unmount (which stops the manager-owned memory     *
 *  monitor + clears the cache).                                       *
 *                                                                      *
 *  Stats are mirrored into React state at low frequency (~5 Hz max)   *
 *  so badges + diagnostics re-render without thrashing the cache's   *
 *  hot path.                                                          *
 * ------------------------------------------------------------------ */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  TextureManager,
  type TextureManagerOptions,
  type TextureManagerStats,
} from "../engine/textureManager";

export interface UseTextureManagerOptions extends TextureManagerOptions {
  /**
   * How often the hook re-reads manager.stats() into React state. Default
   * 200ms (~5 Hz). Set 0 to disable polling — callers can then push stats
   * via `refreshStats()` after their own mutations if desired.
   */
  statsPollMs?: number;
}

export interface UseTextureManagerApi {
  manager: TextureManager;
  stats: TextureManagerStats;
  /** Force-refresh stats into React state. */
  refreshStats: () => void;
  /** Convenience wrapper — evicts every entry + refreshes stats. */
  evictAll: () => number;
}

export function useTextureManager(
  options: UseTextureManagerOptions = {},
): UseTextureManagerApi {
  const { statsPollMs = 200, ...managerOptions } = options;

  // Stable instance for the component lifetime — never recreate, even when
  // managerOptions change (would orphan a still-running monitor + drop
  // the entire cache).
  const managerRef = useRef<TextureManager | null>(null);
  if (managerRef.current === null) {
    managerRef.current = new TextureManager(managerOptions);
  }

  const [stats, setStats] = useState<TextureManagerStats>(() =>
    managerRef.current!.stats(),
  );

  const refreshStats = useCallback(() => {
    const m = managerRef.current;
    if (!m) return;
    const next = m.stats();
    setStats((prev) => (
      prev.entries === next.entries
        && prev.totalBytes === next.totalBytes
        && prev.softBudgetBytes === next.softBudgetBytes
        && prev.hardBudgetBytes === next.hardBudgetBytes
        ? prev
        : next
    ));
  }, []);

  // Poll for stat changes — cheaper than instrumenting every cache mutation.
  useEffect(() => {
    if (statsPollMs <= 0) return;
    const id = setInterval(refreshStats, statsPollMs);
    return () => clearInterval(id);
  }, [statsPollMs, refreshStats]);

  const evictAll = useCallback(() => {
    const m = managerRef.current;
    if (!m) return 0;
    const n = m.evictAll();
    refreshStats();
    return n;
  }, [refreshStats]);

  // Auto-dispose on unmount (stops the monitor + clears cache).
  useEffect(() => () => { managerRef.current?.dispose(); }, []);

  return {
    manager: managerRef.current,
    stats,
    refreshStats,
    evictAll,
  };
}
