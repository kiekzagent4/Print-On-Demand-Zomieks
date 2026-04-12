/**
 * Unit tests for engine/textureManager.ts (#3).
 *
 * Pure cache + LRU + prune + memory-pressure wiring. Node env. Doesn't
 * touch real LOD generation / atlas building (those have their own engine
 * code paths) — we feed minimal canvas-shaped fixtures so the manager
 * can compute byte estimates and store/retrieve.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  TextureManager,
  recommendedBudgetForPressure,
  type TextureCacheEntry,
} from "../engine/textureManager";
import {
  MemoryPressureMonitor,
  type AtlasEntry,
  type MemoryState,
  type TextureAtlas,
} from "../engine/performanceTools";
import type { TextureLod } from "../engine/gpuRenderer";

/* ---- Test fixtures ----------------------------------------------- */

function makeFakeCanvas(w: number, h: number): HTMLCanvasElement {
  // Plain object that satisfies the {width, height} shape the byte
  // estimators read. The manager never calls a context method on these
  // fixtures because the tests don't exercise selectLodLevel beyond
  // "returns one of the levels".
  return { width: w, height: h } as unknown as HTMLCanvasElement;
}

function makeFakeLod(sourceWidth: number, sourceHeight: number): TextureLod {
  return {
    sourceWidth, sourceHeight,
    level0: makeFakeCanvas(sourceWidth, sourceHeight),
    level1: makeFakeCanvas(Math.ceil(sourceWidth / 2), Math.ceil(sourceHeight / 2)),
    level2: makeFakeCanvas(Math.ceil(sourceWidth / 4), Math.ceil(sourceHeight / 4)),
    level3: makeFakeCanvas(Math.ceil(sourceWidth / 8), Math.ceil(sourceHeight / 8)),
  };
}

function makeFakeAtlas(canvasSize: number, ids: string[]): TextureAtlas {
  const entries = new Map<string, AtlasEntry>();
  for (let i = 0; i < ids.length; i++) {
    entries.set(ids[i], { id: ids[i], x: i * 64, y: 0, w: 64, h: 64 });
  }
  return {
    canvas: makeFakeCanvas(canvasSize, canvasSize),
    entries,
  };
}

describe("byte estimators", () => {
  it("estimateLodBytes ≈ source pixels × 4 × (1 + 1/4 + 1/16 + 1/64)", () => {
    const lod = makeFakeLod(256, 256);
    const expected = Math.round(256 * 256 * 4 * (1 + 1/4 + 1/16 + 1/64));
    expect(TextureManager.estimateLodBytes(lod)).toBe(expected);
  });
  it("estimateAtlasBytes = canvas.w * canvas.h * 4", () => {
    const atlas = makeFakeAtlas(2048, ["a", "b"]);
    expect(TextureManager.estimateAtlasBytes(atlas)).toBe(2048 * 2048 * 4);
  });
});

describe("TextureManager — storage + retrieval", () => {
  let manager: TextureManager;

  beforeEach(() => {
    // Don't auto-attach a monitor — keeps tests free of timer noise.
    manager = new TextureManager({
      memoryMonitor: new MemoryPressureMonitor(),
      softBudgetBytes: 1_000_000,
      hardBudgetBytes: 100_000,
    });
  });

  it("storeLod tracks bytes + makes the entry retrievable", () => {
    const lod = makeFakeLod(256, 256);
    manager.storeLod("img-1", lod);
    expect(manager.size).toBe(1);
    expect(manager.totalBytes).toBe(TextureManager.estimateLodBytes(lod));
    expect(manager.has("img-1")).toBe(true);
    expect(manager.getLod("img-1", 1.0)).toBe(lod.level0);
  });

  it("storeLod replacing an existing id frees the prior bytes", () => {
    const a = makeFakeLod(256, 256);
    const b = makeFakeLod(128, 128);
    manager.storeLod("img-1", a);
    manager.storeLod("img-1", b);
    expect(manager.size).toBe(1);
    expect(manager.totalBytes).toBe(TextureManager.estimateLodBytes(b));
  });

  it("getLod picks the right level for the given display scale", () => {
    const lod = makeFakeLod(800, 800);
    manager.storeLod("img-1", lod);
    expect(manager.getLod("img-1", 1.0)).toBe(lod.level0);
    expect(manager.getLod("img-1", 0.4)).toBe(lod.level1);
    expect(manager.getLod("img-1", 0.2)).toBe(lod.level2);
    expect(manager.getLod("img-1", 0.05)).toBe(lod.level3);
  });

  it("getLod returns null when id not in cache", () => {
    expect(manager.getLod("nope", 1.0)).toBeNull();
  });

  it("storeAtlas registers each entry, charges full bytes only once", () => {
    const atlas = makeFakeAtlas(1024, ["a", "b", "c"]);
    const stored = manager.storeAtlas(atlas);
    expect(stored).toHaveLength(3);
    expect(manager.size).toBe(3);
    // Only the first entry carries the byte cost; the rest carry 0.
    expect(manager.totalBytes).toBe(TextureManager.estimateAtlasBytes(atlas));
    const got = manager.getAtlasEntry("b");
    expect(got?.atlas).toBe(atlas);
    expect(got?.entry.id).toBe("b");
  });

  it("getAtlasEntry on a non-atlas id returns null", () => {
    manager.storeLod("img-1", makeFakeLod(64, 64));
    expect(manager.getAtlasEntry("img-1")).toBeNull();
  });
});

describe("TextureManager — LRU touch", () => {
  let manager: TextureManager;
  beforeEach(() => {
    manager = new TextureManager({ memoryMonitor: new MemoryPressureMonitor() });
  });

  it("get/has order: access reorders insertion so the oldest is the eviction candidate", () => {
    manager.storeLod("a", makeFakeLod(64, 64));
    manager.storeLod("b", makeFakeLod(64, 64));
    manager.storeLod("c", makeFakeLod(64, 64));
    // Touch "a" (oldest by insertion) → should move to end.
    manager.getLod("a", 1.0);
    const order = Array.from(manager.entries()).map((e) => e.id);
    expect(order).toEqual(["b", "c", "a"]);
  });

  it("has() does NOT touch the LRU (lookup-only)", () => {
    manager.storeLod("a", makeFakeLod(64, 64));
    manager.storeLod("b", makeFakeLod(64, 64));
    expect(manager.has("a")).toBe(true);
    const order = Array.from(manager.entries()).map((e) => e.id);
    expect(order).toEqual(["a", "b"]);
  });

  it("getEntry touches LRU and returns the cache record", () => {
    manager.storeLod("a", makeFakeLod(64, 64));
    manager.storeLod("b", makeFakeLod(64, 64));
    const e: TextureCacheEntry | null = manager.getEntry("a");
    expect(e?.id).toBe("a");
    const order = Array.from(manager.entries()).map((x) => x.id);
    expect(order).toEqual(["b", "a"]);
  });
});

describe("TextureManager — pruneTo + evict", () => {
  let manager: TextureManager;
  beforeEach(() => {
    manager = new TextureManager({ memoryMonitor: new MemoryPressureMonitor() });
  });

  it("evict(id) returns bytes freed and removes the entry", () => {
    const lod = makeFakeLod(256, 256);
    manager.storeLod("a", lod);
    const freed = manager.evict("a");
    expect(freed).toBe(TextureManager.estimateLodBytes(lod));
    expect(manager.size).toBe(0);
    expect(manager.totalBytes).toBe(0);
  });

  it("evict(missing) returns 0 + no state change", () => {
    expect(manager.evict("nope")).toBe(0);
  });

  it("pruneTo evicts oldest-first until totalBytes <= target", () => {
    // Each LOD ≈ 256*256*4*1.328 ≈ 348160 bytes.
    manager.storeLod("a", makeFakeLod(256, 256));
    manager.storeLod("b", makeFakeLod(256, 256));
    manager.storeLod("c", makeFakeLod(256, 256));
    // Touch "a" so the new oldest is "b".
    manager.getLod("a", 1.0);
    const before = manager.totalBytes;
    expect(before).toBeGreaterThan(700_000);
    const evicted = manager.pruneTo(400_000);
    expect(evicted).toBeGreaterThan(0);
    expect(manager.totalBytes).toBeLessThanOrEqual(400_000);
    // "a" was the most-recently-touched, so it should survive.
    expect(manager.has("a")).toBe(true);
    expect(manager.has("b")).toBe(false);
  });

  it("pruneTo is a no-op when already under the target", () => {
    manager.storeLod("a", makeFakeLod(64, 64));
    expect(manager.pruneTo(Number.MAX_SAFE_INTEGER)).toBe(0);
  });

  it("pruneTo on an atlas evicts every entry sharing the same atlas", () => {
    const atlas = makeFakeAtlas(1024, ["a", "b", "c"]);
    manager.storeAtlas(atlas);
    expect(manager.size).toBe(3);
    const evicted = manager.pruneTo(0);
    expect(evicted).toBe(3);
    expect(manager.size).toBe(0);
    expect(manager.totalBytes).toBe(0);
  });

  it("evictAll clears every entry + returns the count", () => {
    manager.storeLod("a", makeFakeLod(64, 64));
    manager.storeLod("b", makeFakeLod(64, 64));
    expect(manager.evictAll()).toBe(2);
    expect(manager.size).toBe(0);
  });
});

describe("TextureManager — memory-pressure response", () => {
  it("'critical' prunes to hardBudget; 'moderate' to softBudget; 'normal' is a no-op", () => {
    const manager = new TextureManager({
      memoryMonitor: new MemoryPressureMonitor(),
      softBudgetBytes: 500_000,
      hardBudgetBytes: 100_000,
    });
    // ~348 KB each → 4 entries ≈ 1.4 MB, well above both budgets.
    manager.storeLod("a", makeFakeLod(256, 256));
    manager.storeLod("b", makeFakeLod(256, 256));
    manager.storeLod("c", makeFakeLod(256, 256));
    manager.storeLod("d", makeFakeLod(256, 256));
    const aboveHard = manager.totalBytes;
    expect(aboveHard).toBeGreaterThan(500_000);

    const moderate: MemoryState = { level: "moderate", usedMB: 0, totalMB: 0, deviceMemoryGB: 4 };
    manager.handlePressure(moderate);
    expect(manager.totalBytes).toBeLessThanOrEqual(500_000);

    // Refill, then trigger critical.
    manager.storeLod("e", makeFakeLod(256, 256));
    manager.storeLod("f", makeFakeLod(256, 256));
    const critical: MemoryState = { level: "critical", usedMB: 0, totalMB: 0, deviceMemoryGB: 4 };
    manager.handlePressure(critical);
    expect(manager.totalBytes).toBeLessThanOrEqual(100_000);

    // Normal: no further evictions.
    const sizeNow = manager.size;
    const normal: MemoryState = { level: "normal", usedMB: 0, totalMB: 0, deviceMemoryGB: 4 };
    manager.handlePressure(normal);
    expect(manager.size).toBe(sizeNow);
  });

  it("subscribes to an injected MemoryPressureMonitor + reacts on pressure change", () => {
    const monitor = new MemoryPressureMonitor();
    const cbs: Array<(s: MemoryState) => void> = [];
    vi.spyOn(monitor, "onPressureChange").mockImplementation((cb) => { cbs.push(cb); });
    const manager = new TextureManager({
      memoryMonitor: monitor,
      softBudgetBytes: 500_000,
      hardBudgetBytes: 100_000,
    });
    manager.storeLod("a", makeFakeLod(256, 256));
    manager.storeLod("b", makeFakeLod(256, 256));
    expect(cbs.length).toBeGreaterThan(0);
    cbs[0]({ level: "critical", usedMB: 0, totalMB: 0, deviceMemoryGB: 4 });
    expect(manager.totalBytes).toBeLessThanOrEqual(100_000);
  });

  it("dispose() stops the manager-owned monitor + clears the cache", () => {
    const manager = new TextureManager({ memoryMonitor: new MemoryPressureMonitor() });
    manager.storeLod("a", makeFakeLod(64, 64));
    manager.dispose();
    expect(manager.size).toBe(0);
    // Calling dispose again is safe.
    expect(() => manager.dispose()).not.toThrow();
  });
});

describe("recommendedBudgetForPressure", () => {
  it("maps level → budget; normal returns +Infinity", () => {
    const manager = new TextureManager({
      memoryMonitor: new MemoryPressureMonitor(),
      softBudgetBytes: 500_000,
      hardBudgetBytes: 100_000,
    });
    expect(recommendedBudgetForPressure(manager, "critical")).toBe(100_000);
    expect(recommendedBudgetForPressure(manager, "moderate")).toBe(500_000);
    expect(recommendedBudgetForPressure(manager, "normal")).toBe(Number.POSITIVE_INFINITY);
  });
});
