// @vitest-environment jsdom
/**
 * Hook tests for useTextureManager (#3). Covers stable manager identity,
 * stats refresh, evictAll wiring, and unmount auto-dispose.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useTextureManager } from "../hooks/useTextureManager";
import { MemoryPressureMonitor } from "../engine/performanceTools";
import type { TextureLod } from "../engine/gpuRenderer";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

function makeFakeCanvas(w: number, h: number): HTMLCanvasElement {
  return { width: w, height: h } as unknown as HTMLCanvasElement;
}
function makeFakeLod(w: number, h: number): TextureLod {
  return {
    sourceWidth: w, sourceHeight: h,
    level0: makeFakeCanvas(w, h),
    level1: makeFakeCanvas(Math.ceil(w / 2), Math.ceil(h / 2)),
    level2: makeFakeCanvas(Math.ceil(w / 4), Math.ceil(h / 4)),
    level3: makeFakeCanvas(Math.ceil(w / 8), Math.ceil(h / 8)),
  };
}

describe("useTextureManager", () => {
  it("provides a stable manager instance across renders", () => {
    const monitor = new MemoryPressureMonitor();
    const { result, rerender } = renderHook(() =>
      useTextureManager({ memoryMonitor: monitor }),
    );
    const first = result.current.manager;
    rerender();
    expect(result.current.manager).toBe(first);
  });

  it("initial stats reflect an empty cache", () => {
    const monitor = new MemoryPressureMonitor();
    const { result } = renderHook(() =>
      useTextureManager({ memoryMonitor: monitor, statsPollMs: 0 }),
    );
    expect(result.current.stats.entries).toBe(0);
    expect(result.current.stats.totalBytes).toBe(0);
  });

  it("refreshStats picks up cache mutations", () => {
    const monitor = new MemoryPressureMonitor();
    const { result } = renderHook(() =>
      useTextureManager({ memoryMonitor: monitor, statsPollMs: 0 }),
    );
    act(() => { result.current.manager.storeLod("a", makeFakeLod(128, 128)); });
    expect(result.current.stats.entries).toBe(0); // Not yet refreshed.
    act(() => { result.current.refreshStats(); });
    expect(result.current.stats.entries).toBe(1);
    expect(result.current.stats.totalBytes).toBeGreaterThan(0);
  });

  it("status poll auto-syncs stats at the configured interval", () => {
    const monitor = new MemoryPressureMonitor();
    const { result } = renderHook(() =>
      useTextureManager({ memoryMonitor: monitor, statsPollMs: 100 }),
    );
    act(() => { result.current.manager.storeLod("a", makeFakeLod(128, 128)); });
    expect(result.current.stats.entries).toBe(0); // Pre-poll snapshot.
    act(() => { vi.advanceTimersByTime(150); });
    expect(result.current.stats.entries).toBe(1);
  });

  it("statsPollMs=0 disables the auto-poll", () => {
    const monitor = new MemoryPressureMonitor();
    const { result } = renderHook(() =>
      useTextureManager({ memoryMonitor: monitor, statsPollMs: 0 }),
    );
    act(() => { result.current.manager.storeLod("a", makeFakeLod(128, 128)); });
    act(() => { vi.advanceTimersByTime(5000); });
    expect(result.current.stats.entries).toBe(0); // Still pre-mutation snapshot.
  });

  it("evictAll empties the cache + refreshes stats + returns the count", () => {
    const monitor = new MemoryPressureMonitor();
    const { result } = renderHook(() =>
      useTextureManager({ memoryMonitor: monitor, statsPollMs: 0 }),
    );
    act(() => {
      result.current.manager.storeLod("a", makeFakeLod(128, 128));
      result.current.manager.storeLod("b", makeFakeLod(128, 128));
    });
    let n = 0;
    act(() => { n = result.current.evictAll(); });
    expect(n).toBe(2);
    expect(result.current.stats.entries).toBe(0);
    expect(result.current.stats.totalBytes).toBe(0);
  });

  it("auto-disposes on unmount (manager-owned monitor stops; cache cleared)", () => {
    const monitor = new MemoryPressureMonitor();
    const stopSpy = vi.spyOn(monitor, "stop");
    const { result, unmount } = renderHook(() =>
      useTextureManager({ memoryMonitor: monitor }),
    );
    act(() => { result.current.manager.storeLod("a", makeFakeLod(128, 128)); });
    unmount();
    // Injected monitor is NOT owned, so the hook does not stop it.
    expect(stopSpy).not.toHaveBeenCalled();
    // But the cache should be cleared (dispose still runs evictAll internally).
    expect(result.current.manager.size).toBe(0);
  });
});
