/* ------------------------------------------------------------------ *
 *  textureManager — atlas + LOD upload coordinator with LRU prune (#3) *
 *                                                                      *
 *  performanceTools.ts already exposes:                               *
 *    • buildClipartAtlas → TextureAtlas (single canvas + entry map)   *
 *    • drawFromAtlas (paint by id)                                    *
 *    • MemoryPressureMonitor + getMemoryState (level changes)         *
 *  gpuRenderer.ts already exposes:                                    *
 *    • generateTextureLod → TextureLod (4-level mipmap pyramid)       *
 *    • selectLodLevel(lod, displayScale) (which level to draw)        *
 *                                                                      *
 *  What's been missing: a coordinator that tracks which textures have *
 *  been uploaded, surfaces them by id with LRU touch on every read,   *
 *  and prunes back to a byte budget when memory pressure escalates.   *
 *  This module ships that layer.                                      *
 *                                                                      *
 *  Pure module — no React. The MemoryPressureMonitor wiring is         *
 *  optional + injectable, so node tests run without timers + without  *
 *  a window.                                                           *
 * ------------------------------------------------------------------ */

import {
  type AtlasEntry,
  type MemoryPressureLevel,
  type MemoryState,
  type TextureAtlas,
  MemoryPressureMonitor,
} from "./performanceTools";
import {
  selectLodLevel,
  type TextureLod,
} from "./gpuRenderer";

/* ---- Public types ------------------------------------------------- */

export type TextureKind = "lod" | "atlas";

export interface TextureCacheEntry {
  /** Unique id within the manager (LOD: caller-supplied; atlas: AtlasEntry.id). */
  id: string;
  kind: TextureKind;
  /** Estimated bytes occupied (RGBA8 = w*h*4 summed across LOD levels / atlas size). */
  bytes: number;
  /** Monotonic counter — higher = more recent. */
  lastAccess: number;
  /** Populated when kind === "lod". */
  lod?: TextureLod;
  /** Populated when kind === "atlas" (shared across every entry from the same atlas). */
  atlas?: TextureAtlas;
  /** Populated when kind === "atlas". */
  atlasEntry?: AtlasEntry;
}

export interface TextureManagerOptions {
  /**
   * Soft byte budget. Reached when memory pressure goes "moderate" — we prune
   * to this size. Default ≈ 64 MB.
   */
  softBudgetBytes?: number;
  /**
   * Hard byte budget. Used on memory pressure "critical" — we prune to this.
   * Default ≈ 16 MB.
   */
  hardBudgetBytes?: number;
  /**
   * Inject a pre-existing MemoryPressureMonitor. The manager will subscribe
   * but NOT call .start() on it (caller controls lifecycle). When omitted,
   * the manager creates its own and starts it on construction.
   */
  memoryMonitor?: MemoryPressureMonitor;
  /**
   * Override the auto-poll interval for the manager-owned monitor (only
   * applies when memoryMonitor is omitted). Default 2000ms (matches the
   * monitor's own default).
   */
  monitorIntervalMs?: number;
}

export interface TextureManagerStats {
  entries: number;
  totalBytes: number;
  softBudgetBytes: number;
  hardBudgetBytes: number;
}

/* ---- Internal byte estimation ------------------------------------ */

const RGBA_BYTES_PER_PIXEL = 4;

function estimateLodBytes(lod: TextureLod): number {
  // L0 + L1 + L2 + L3 ≈ 1 + 1/4 + 1/16 + 1/64 = 1.328125 of the source.
  const sourcePixels = lod.sourceWidth * lod.sourceHeight;
  return Math.round(sourcePixels * RGBA_BYTES_PER_PIXEL * (1 + 1/4 + 1/16 + 1/64));
}

function estimateAtlasBytes(atlas: TextureAtlas): number {
  return atlas.canvas.width * atlas.canvas.height * RGBA_BYTES_PER_PIXEL;
}

/* ---- TextureManager --------------------------------------------- */

/**
 * Owns the LOD + atlas cache + drives LRU eviction in response to memory
 * pressure changes. Hosts ask for textures by id and get back a draw-ready
 * canvas/bitmap (LOD) or atlas + entry pair.
 */
export class TextureManager {
  /** Map preserves insertion order; we re-insert on access for LRU. */
  private cache = new Map<string, TextureCacheEntry>();
  private accessSeq = 0;
  private _totalBytes = 0;
  private monitor: MemoryPressureMonitor | null;
  private ownsMonitor: boolean;
  private disposed = false;
  readonly softBudgetBytes: number;
  readonly hardBudgetBytes: number;

  constructor(options: TextureManagerOptions = {}) {
    this.softBudgetBytes = options.softBudgetBytes ?? 64 * 1024 * 1024;
    this.hardBudgetBytes = options.hardBudgetBytes ?? 16 * 1024 * 1024;
    if (options.memoryMonitor) {
      this.monitor = options.memoryMonitor;
      this.ownsMonitor = false;
    } else if (typeof MemoryPressureMonitor !== "undefined") {
      this.monitor = new MemoryPressureMonitor();
      this.ownsMonitor = true;
      this.monitor.start(options.monitorIntervalMs ?? 2000);
    } else {
      this.monitor = null;
      this.ownsMonitor = false;
    }
    if (this.monitor) {
      this.monitor.onPressureChange((state) => this.handlePressure(state));
    }
  }

  /* ---- Storage ---------------------------------------------------- */

  /** Cache a generated LOD pyramid under `id`. Replaces any prior entry. */
  storeLod(id: string, lod: TextureLod): TextureCacheEntry {
    this.evict(id); // drop prior entry (and its bytes) if any
    const bytes = estimateLodBytes(lod);
    const entry: TextureCacheEntry = {
      id, kind: "lod", lod, bytes,
      lastAccess: ++this.accessSeq,
    };
    this.cache.set(id, entry);
    this._totalBytes += bytes;
    return entry;
  }

  /**
   * Cache an atlas + register every entry under its id. Atlas bytes are
   * counted once (every entry shares the same backing canvas) — the first
   * registered entry carries the full byte cost; the rest carry 0.
   * Returns the per-entry cache records.
   */
  storeAtlas(atlas: TextureAtlas): TextureCacheEntry[] {
    const totalBytes = estimateAtlasBytes(atlas);
    const out: TextureCacheEntry[] = [];
    let first = true;
    for (const [id, atlasEntry] of atlas.entries) {
      this.evict(id);
      const bytes = first ? totalBytes : 0;
      first = false;
      const entry: TextureCacheEntry = {
        id, kind: "atlas", atlas, atlasEntry, bytes,
        lastAccess: ++this.accessSeq,
      };
      this.cache.set(id, entry);
      this._totalBytes += bytes;
      out.push(entry);
    }
    return out;
  }

  /* ---- Reads (LRU-touching) -------------------------------------- */

  /** True iff `id` is cached. Doesn't touch the LRU. */
  has(id: string): boolean {
    return this.cache.has(id);
  }

  /** Get the right LOD level for the current display scale. Touches LRU. */
  getLod(id: string, displayScale: number): HTMLCanvasElement | ImageBitmap | null {
    const entry = this.touch(id);
    if (!entry || entry.kind !== "lod" || !entry.lod) return null;
    return selectLodLevel(entry.lod, displayScale);
  }

  /** Get the atlas + entry pair for `id`. Touches LRU. */
  getAtlasEntry(id: string): { atlas: TextureAtlas; entry: AtlasEntry } | null {
    const entry = this.touch(id);
    if (!entry || entry.kind !== "atlas" || !entry.atlas || !entry.atlasEntry) return null;
    return { atlas: entry.atlas, entry: entry.atlasEntry };
  }

  /** Get the raw cache record (LRU-touching). Useful for diagnostics. */
  getEntry(id: string): TextureCacheEntry | null {
    return this.touch(id);
  }

  /* ---- Mutation -------------------------------------------------- */

  /** Remove a single id. Returns the bytes freed. */
  evict(id: string): number {
    const entry = this.cache.get(id);
    if (!entry) return 0;
    this.cache.delete(id);
    this._totalBytes -= entry.bytes;
    if (this._totalBytes < 0) this._totalBytes = 0;
    return entry.bytes;
  }

  /**
   * Drop entries (oldest first) until totalBytes <= targetBytes.
   * Returns the number of entries evicted.
   *
   * Atlas-shared entries are coupled — if the byte-bearing entry is evicted
   * but other zero-byte siblings remain referencing the same atlas, those
   * siblings are also cleared so the underlying atlas can be GC'd.
   */
  pruneTo(targetBytes: number): number {
    if (this._totalBytes <= targetBytes) return 0;
    let evictedCount = 0;
    // Map iteration order = insertion order. We touched on access, so the
    // oldest entries are at the front.
    const ids = Array.from(this.cache.keys());
    let i = 0;
    while (this._totalBytes > targetBytes && i < ids.length) {
      const id = ids[i++];
      const entry = this.cache.get(id);
      if (!entry) continue;
      // When evicting a byte-bearing atlas entry, also drop sibling entries
      // that share the same backing atlas (they kept it alive at 0 bytes).
      if (entry.kind === "atlas" && entry.atlas) {
        const sharedAtlas = entry.atlas;
        for (const [otherId, otherEntry] of this.cache) {
          if (otherEntry.kind === "atlas" && otherEntry.atlas === sharedAtlas) {
            this.cache.delete(otherId);
            this._totalBytes -= otherEntry.bytes;
            evictedCount++;
          }
        }
      } else {
        this.cache.delete(id);
        this._totalBytes -= entry.bytes;
        evictedCount++;
      }
    }
    if (this._totalBytes < 0) this._totalBytes = 0;
    return evictedCount;
  }

  /** Drop every cached texture. Returns the count evicted. */
  evictAll(): number {
    const n = this.cache.size;
    this.cache.clear();
    this._totalBytes = 0;
    return n;
  }

  /* ---- Memory-pressure response ---------------------------------- */

  /** Public so hosts can simulate pressure (or trigger soft prune themselves). */
  handlePressure(state: MemoryState): void {
    if (this.disposed) return;
    if (state.level === "critical") {
      this.pruneTo(this.hardBudgetBytes);
    } else if (state.level === "moderate") {
      this.pruneTo(this.softBudgetBytes);
    }
    // "normal" → no-op; let the cache grow within budget.
  }

  /* ---- Diagnostics ----------------------------------------------- */

  get totalBytes(): number { return this._totalBytes; }
  get size(): number { return this.cache.size; }

  stats(): TextureManagerStats {
    return {
      entries: this.cache.size,
      totalBytes: this._totalBytes,
      softBudgetBytes: this.softBudgetBytes,
      hardBudgetBytes: this.hardBudgetBytes,
    };
  }

  /** Iterate every cached entry in LRU order (oldest → newest). */
  entries(): IterableIterator<TextureCacheEntry> {
    return this.cache.values();
  }

  /** Stop the manager-owned MemoryPressureMonitor (if any) + clear the cache. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.ownsMonitor && this.monitor) this.monitor.stop();
    this.evictAll();
  }

  /* ---- Internals ------------------------------------------------- */

  /** Move `id` to the end of the iteration order (most-recently used). */
  private touch(id: string): TextureCacheEntry | null {
    const entry = this.cache.get(id);
    if (!entry) return null;
    entry.lastAccess = ++this.accessSeq;
    // Re-insertion moves it to the end of insertion order.
    this.cache.delete(id);
    this.cache.set(id, entry);
    return entry;
  }

  /* ---- Pure helpers exposed for testing -------------------------- */

  static estimateLodBytes(lod: TextureLod): number {
    return estimateLodBytes(lod);
  }
  static estimateAtlasBytes(atlas: TextureAtlas): number {
    return estimateAtlasBytes(atlas);
  }
}

/* ---- Pressure-level → budget pure helper ------------------------- */

/**
 * Recommend a budget for a given pressure level + manager. Useful when hosts
 * want to drive their own prune (e.g. on user-initiated "free memory" actions).
 */
export function recommendedBudgetForPressure(
  manager: TextureManager,
  level: MemoryPressureLevel,
): number {
  if (level === "critical") return manager.hardBudgetBytes;
  if (level === "moderate") return manager.softBudgetBytes;
  return Number.POSITIVE_INFINITY; // no prune target at "normal"
}
