/* ------------------------------------------------------------------ *
 *  Performance Tools — Items 1-10                                      *
 *  OffscreenCanvas worker, Float32 pipeline, adaptive quality,        *
 *  extended pools, idle caching, font subset, prefetch, atlas,        *
 *  incremental rebuild, memory pressure                               *
 * ------------------------------------------------------------------ */

/* ================================================================== *
 *  ITEM 1: OffscreenCanvas Worker Rendering                           *
 * ================================================================== */

export interface OffscreenRenderRequest {
  kind: "render-scene";
  width: number;
  height: number;
  objects: unknown[]; // serialized scene objects
  transform?: { scaleX: number; scaleY: number; translateX: number; translateY: number };
}

export interface OffscreenRenderResponse {
  kind: "render-done";
  imageBitmap?: ImageBitmap;
  blob?: Blob;
  error?: string;
}

export interface OffscreenRenderWorkerHandle {
  worker: Worker | null;
  supported: boolean;
  /** Call when the worker is no longer needed — terminates it AND revokes the blob URL. */
  dispose?: () => void;
}

/**
 * Create a Worker that accepts OffscreenCanvas transfers and renders scenes.
 * The Worker handles all heavy rendering without blocking main thread.
 * Falls back gracefully if OffscreenCanvas isn't supported.
 *
 * The returned `dispose()` revokes the underlying blob URL — callers MUST
 * invoke it on unmount, otherwise the object URL leaks for the lifetime of
 * the document.
 */
export function createOffscreenRenderWorker(): OffscreenRenderWorkerHandle {
  try {
    if (typeof OffscreenCanvas === "undefined") return { worker: null, supported: false };

    // Inline worker source to avoid bundler config issues
    const workerCode = `
      self.onmessage = async (e) => {
        const { kind, canvas, objects, transform } = e.data;
        if (kind === "init") {
          self._canvas = canvas;
          self._ctx = canvas.getContext("2d");
          self._ctx.imageSmoothingEnabled = true;
          self._ctx.imageSmoothingQuality = "high";
          self.postMessage({ kind: "ready" });
        } else if (kind === "render") {
          const ctx = self._ctx;
          ctx.clearRect(0, 0, self._canvas.width, self._canvas.height);
          if (transform) {
            ctx.setTransform(transform.scaleX, 0, 0, transform.scaleY, transform.translateX, transform.translateY);
          }
          // Render objects (simplified — actual app would have full renderer)
          for (const obj of objects) {
            ctx.save();
            ctx.translate(obj.x || 0, obj.y || 0);
            ctx.rotate((obj.rotation || 0));
            if (obj.type === "rect") {
              ctx.fillStyle = obj.fill || "#000";
              ctx.fillRect(-obj.width / 2, -obj.height / 2, obj.width, obj.height);
            }
            ctx.restore();
          }
          self.postMessage({ kind: "render-done" });
        }
      };
    `;
    const blob = new Blob([workerCode], { type: "application/javascript" });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    let disposed = false;
    const dispose = () => {
      if (disposed) return;
      disposed = true;
      try { worker.terminate(); } catch { /* already gone */ }
      URL.revokeObjectURL(url);
    };
    return { worker, supported: true, dispose };
  } catch {
    return { worker: null, supported: false };
  }
}

/* ================================================================== *
 *  ITEM 2: Float32 Pixel Pipeline                                      *
 * ================================================================== */

/**
 * Convert ImageData to Float32Array (0-1 range) for precision chained filters.
 */
export function imageDataToFloat32(imgData: ImageData): Float32Array {
  const out = new Float32Array(imgData.data.length);
  for (let i = 0; i < imgData.data.length; i++) {
    out[i] = imgData.data[i] / 255;
  }
  return out;
}

/**
 * Convert Float32Array back to ImageData (clamped to 0-255).
 */
export function float32ToImageData(data: Float32Array, w: number, h: number): ImageData {
  const imgData = new ImageData(w, h);
  for (let i = 0; i < data.length; i++) {
    imgData.data[i] = Math.max(0, Math.min(255, Math.round(data[i] * 255)));
  }
  return imgData;
}

/**
 * Apply a chain of Float32 operations without intermediate 8-bit quantization.
 * Each op takes and returns Float32Array (length = w*h*4, RGBA in 0-1).
 */
export function chainFloat32Filters(
  src: ImageData,
  ops: Array<(data: Float32Array, w: number, h: number) => void>,
): ImageData {
  const w = src.width, h = src.height;
  const buffer = imageDataToFloat32(src);
  for (const op of ops) op(buffer, w, h);
  return float32ToImageData(buffer, w, h);
}

/** Float32 brightness (-1 to +1) */
export function float32Brightness(data: Float32Array, amount: number): void {
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.max(0, Math.min(1, data[i] + amount));
    data[i + 1] = Math.max(0, Math.min(1, data[i + 1] + amount));
    data[i + 2] = Math.max(0, Math.min(1, data[i + 2] + amount));
  }
}

/** Float32 contrast (0-2, 1=none) */
export function float32Contrast(data: Float32Array, amount: number): void {
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.max(0, Math.min(1, (data[i] - 0.5) * amount + 0.5));
    data[i + 1] = Math.max(0, Math.min(1, (data[i + 1] - 0.5) * amount + 0.5));
    data[i + 2] = Math.max(0, Math.min(1, (data[i + 2] - 0.5) * amount + 0.5));
  }
}

/* ================================================================== *
 *  ITEM 3: Adaptive Render Quality (FPS Budget)                        *
 * ================================================================== */

export class AdaptiveQualityController {
  private frameTimes: number[] = [];
  private currentScale: number = 1.0;
  private readonly targetMs: number = 16.6; // 60 FPS
  private readonly maxMs: number = 33; // 30 FPS floor
  private readonly minScale: number = 0.4;
  private readonly maxScale: number = 1.0;

  recordFrame(frameTimeMs: number): void {
    this.frameTimes.push(frameTimeMs);
    if (this.frameTimes.length > 10) this.frameTimes.shift();
  }

  /**
   * Get recommended render scale based on recent frame times.
   * Returns 1.0 for full quality, 0.4-0.9 for reduced.
   */
  getRenderScale(): number {
    if (this.frameTimes.length < 5) return 1.0;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;

    if (avg > this.maxMs) {
      // Stuttering — drop quality aggressively
      this.currentScale = Math.max(this.minScale, this.currentScale - 0.1);
    } else if (avg > this.targetMs) {
      // Close to limit — small reduction
      this.currentScale = Math.max(this.minScale + 0.2, this.currentScale - 0.05);
    } else if (avg < this.targetMs * 0.5) {
      // Plenty of headroom — restore quality
      this.currentScale = Math.min(this.maxScale, this.currentScale + 0.1);
    }
    return this.currentScale;
  }

  reset(): void {
    this.frameTimes = [];
    this.currentScale = 1.0;
  }
}

/* ================================================================== *
 *  ITEM 4: Extended Object Pooling by Size Class                       *
 * ================================================================== */

export class SizeClassCanvasPool {
  private pools: Map<string, HTMLCanvasElement[]> = new Map();
  private readonly maxPerClass: number = 8;

  private getSizeClass(w: number, h: number): string {
    const dim = Math.max(w, h);
    if (dim <= 256) return "tiny";
    if (dim <= 1024) return "small";
    if (dim <= 4096) return "medium";
    return "large";
  }

  acquire(w: number, h: number): HTMLCanvasElement {
    const cls = this.getSizeClass(w, h);
    const pool = this.pools.get(cls) || [];
    const canvas = pool.pop() || document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }

  release(canvas: HTMLCanvasElement): void {
    const cls = this.getSizeClass(canvas.width, canvas.height);
    const pool = this.pools.get(cls) || [];
    if (pool.length >= this.maxPerClass) return;
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    pool.push(canvas);
    this.pools.set(cls, pool);
  }

  clear(): void {
    this.pools.clear();
  }

  getStats(): Record<string, number> {
    const stats: Record<string, number> = {};
    for (const [cls, pool] of this.pools) stats[cls] = pool.length;
    return stats;
  }
}

/* ================================================================== *
 *  ITEM 5: Idle Cache Building                                         *
 * ================================================================== */

interface IdleTask {
  id: string;
  fn: () => void;
}

export class IdleCacheScheduler {
  private queue: IdleTask[] = [];
  private scheduled = false;

  schedule(id: string, fn: () => void): void {
    // Replace existing task with same ID
    const existing = this.queue.findIndex((t) => t.id === id);
    if (existing >= 0) this.queue[existing] = { id, fn };
    else this.queue.push({ id, fn });

    if (this.scheduled) return;
    this.scheduled = true;

    const run = (deadline: IdleDeadline) => {
      while (deadline.timeRemaining() > 5 && this.queue.length > 0) {
        const task = this.queue.shift();
        if (task) {
          try { task.fn(); } catch { /* noop */ }
        }
      }
      if (this.queue.length > 0) {
        if ("requestIdleCallback" in window) {
          (window as unknown as { requestIdleCallback: (cb: (d: IdleDeadline) => void) => void })
            .requestIdleCallback(run);
        } else {
          setTimeout(() => run({ timeRemaining: () => 50, didTimeout: false } as IdleDeadline), 50);
        }
      } else {
        this.scheduled = false;
      }
    };

    if ("requestIdleCallback" in window) {
      (window as unknown as { requestIdleCallback: (cb: (d: IdleDeadline) => void) => void })
        .requestIdleCallback(run);
    } else {
      setTimeout(() => run({ timeRemaining: () => 50, didTimeout: false } as IdleDeadline), 50);
    }
  }

  cancel(id: string): void {
    this.queue = this.queue.filter((t) => t.id !== id);
  }

  clear(): void {
    this.queue = [];
  }
}

/* ================================================================== *
 *  ITEM 6: Font Subsetting                                             *
 * ================================================================== */

/**
 * Extract unique glyphs used in a design.
 * Returns a map of font family → unique character set.
 */
export function extractUsedGlyphs(
  textObjects: Array<{ text: string; fontFamily: string }>,
): Map<string, Set<string>> {
  const glyphs = new Map<string, Set<string>>();
  for (const obj of textObjects) {
    const family = obj.fontFamily || "sans-serif";
    let set = glyphs.get(family);
    if (!set) {
      set = new Set();
      glyphs.set(family, set);
    }
    for (const ch of obj.text) set.add(ch);
  }
  return glyphs;
}

/**
 * Generate unicode-range CSS for a given character set.
 * Limits font loading to only the glyphs actually used.
 */
export function generateUnicodeRange(chars: Set<string>): string {
  const codepoints = [...chars].map((ch) => ch.codePointAt(0) || 0).sort((a, b) => a - b);
  const ranges: string[] = [];
  let rangeStart = codepoints[0];
  let rangeEnd = codepoints[0];

  for (let i = 1; i < codepoints.length; i++) {
    if (codepoints[i] === rangeEnd + 1) {
      rangeEnd = codepoints[i];
    } else {
      ranges.push(rangeStart === rangeEnd ? `U+${rangeStart.toString(16)}` : `U+${rangeStart.toString(16)}-${rangeEnd.toString(16)}`);
      rangeStart = codepoints[i];
      rangeEnd = codepoints[i];
    }
  }
  ranges.push(rangeStart === rangeEnd ? `U+${rangeStart.toString(16)}` : `U+${rangeStart.toString(16)}-${rangeEnd.toString(16)}`);
  return ranges.join(", ");
}

/**
 * Load a Google Font with only the specific characters needed (subset).
 * Uses the &text= parameter which returns a subset WOFF2.
 */
export async function loadFontSubset(family: string, chars: Set<string>): Promise<void> {
  const encodedText = encodeURIComponent([...chars].join(""));
  const url = `https://fonts.googleapis.com/css2?family=${family.replace(/\s+/g, "+")}&text=${encodedText}&display=swap`;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = url;
  document.head.appendChild(link);

  // Wait for font to be ready
  try {
    if (document.fonts && document.fonts.load) {
      await document.fonts.load(`400 16px "${family}"`);
    }
  } catch { /* noop */ }
}

/* ================================================================== *
 *  ITEM 7: Predictive Image Prefetch                                   *
 * ================================================================== */

export class PredictiveImagePrefetcher {
  private velocity = { x: 0, y: 0 };
  private lastPosition: { x: number; y: number } | null = null;
  private lastTime = 0;

  /**
   * Track pan/zoom position. Velocity is estimated from recent movement.
   */
  updatePosition(x: number, y: number): void {
    const now = performance.now();
    if (this.lastPosition && now - this.lastTime > 0) {
      const dt = (now - this.lastTime) / 1000;
      this.velocity.x = (x - this.lastPosition.x) / dt;
      this.velocity.y = (y - this.lastPosition.y) / dt;
    }
    this.lastPosition = { x, y };
    this.lastTime = now;
  }

  /**
   * Predict viewport position 500ms ahead.
   */
  getPredictedViewport(currentX: number, currentY: number, leadMs: number = 500): { x: number; y: number } {
    return {
      x: currentX + (this.velocity.x * leadMs) / 1000,
      y: currentY + (this.velocity.y * leadMs) / 1000,
    };
  }

  /**
   * Prefetch an image URL using browser's native mechanism.
   */
  async prefetch(url: string): Promise<void> {
    try {
      const link = document.createElement("link");
      link.rel = "prefetch";
      link.as = "image";
      link.href = url;
      document.head.appendChild(link);
    } catch { /* noop */ }
  }
}

/* ================================================================== *
 *  ITEM 8: SVG Clipart Texture Atlas                                   *
 * ================================================================== */

export interface AtlasEntry {
  id: string;
  x: number; y: number; w: number; h: number;
}

export interface TextureAtlas {
  canvas: HTMLCanvasElement;
  entries: Map<string, AtlasEntry>;
}

/**
 * Build a texture atlas from multiple SVG clipart items.
 * Uses simple shelf packing algorithm.
 */
export async function buildClipartAtlas(
  clipart: Array<{ id: string; svg: string }>,
  atlasSize: number = 2048,
): Promise<TextureAtlas> {
  const canvas = document.createElement("canvas");
  canvas.width = atlasSize;
  canvas.height = atlasSize;
  const ctx = canvas.getContext("2d")!;

  const entries = new Map<string, AtlasEntry>();
  const tileSize = 256;
  const cols = Math.floor(atlasSize / tileSize);

  for (let i = 0; i < clipart.length; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    if (row * tileSize >= atlasSize) break;

    const x = col * tileSize;
    const y = row * tileSize;

    // Render SVG to atlas
    try {
      const blob = new Blob([clipart[i].svg], { type: "image/svg+xml" });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject();
        img.src = url;
      });
      ctx.drawImage(img, x, y, tileSize, tileSize);
      URL.revokeObjectURL(url);
      entries.set(clipart[i].id, { id: clipart[i].id, x, y, w: tileSize, h: tileSize });
    } catch { /* skip failed items */ }
  }

  return { canvas, entries };
}

/**
 * Draw a clipart item from the atlas to a destination context.
 */
export function drawFromAtlas(
  ctx: CanvasRenderingContext2D,
  atlas: TextureAtlas,
  id: string,
  dx: number, dy: number, dw: number, dh: number,
): boolean {
  const entry = atlas.entries.get(id);
  if (!entry) return false;
  ctx.drawImage(atlas.canvas, entry.x, entry.y, entry.w, entry.h, dx, dy, dw, dh);
  return true;
}

/* ================================================================== *
 *  ITEM 9: Incremental Path Rebuild                                    *
 * ================================================================== */

export class PathDependencyTracker {
  private nodeToSegments: Map<number, Set<number>> = new Map();
  private dirtySegments: Set<number> = new Set();

  /**
   * Register which segments depend on which nodes.
   * Call this when path is constructed.
   */
  register(nodeIdx: number, segmentIdx: number): void {
    let set = this.nodeToSegments.get(nodeIdx);
    if (!set) {
      set = new Set();
      this.nodeToSegments.set(nodeIdx, set);
    }
    set.add(segmentIdx);
  }

  /** Mark node as changed → dirties its segments. */
  markNodeDirty(nodeIdx: number): void {
    const segs = this.nodeToSegments.get(nodeIdx);
    if (segs) for (const s of segs) this.dirtySegments.add(s);
  }

  getDirtySegments(): Set<number> {
    return new Set(this.dirtySegments);
  }

  clearDirty(): void {
    this.dirtySegments.clear();
  }

  reset(): void {
    this.nodeToSegments.clear();
    this.dirtySegments.clear();
  }
}

/* ================================================================== *
 *  ITEM 10: Memory Pressure API                                        *
 * ================================================================== */

export type MemoryPressureLevel = "normal" | "moderate" | "critical";

export interface MemoryState {
  level: MemoryPressureLevel;
  usedMB: number;
  totalMB: number;
  deviceMemoryGB: number;
}

export function getMemoryState(): MemoryState {
  const perf = performance as unknown as { memory?: { usedJSHeapSize: number; totalJSHeapSize: number } };
  const usedMB = perf.memory ? perf.memory.usedJSHeapSize / (1024 * 1024) : 0;
  const totalMB = perf.memory ? perf.memory.totalJSHeapSize / (1024 * 1024) : 0;
  const deviceMemoryGB = (navigator as unknown as { deviceMemory?: number }).deviceMemory || 4;

  // Thresholds adapt to device memory
  const criticalThreshold = deviceMemoryGB < 2 ? 200 : deviceMemoryGB < 4 ? 400 : 800;
  const moderateThreshold = criticalThreshold * 0.6;

  let level: MemoryPressureLevel = "normal";
  if (usedMB > criticalThreshold) level = "critical";
  else if (usedMB > moderateThreshold) level = "moderate";

  return { level, usedMB, totalMB, deviceMemoryGB };
}

export class MemoryPressureMonitor {
  private callbacks: Array<(state: MemoryState) => void> = [];
  private interval: ReturnType<typeof setInterval> | null = null;
  private lastLevel: MemoryPressureLevel = "normal";

  start(intervalMs: number = 2000): void {
    if (this.interval) return;
    this.interval = setInterval(() => {
      const state = getMemoryState();
      if (state.level !== this.lastLevel) {
        this.lastLevel = state.level;
        this.callbacks.forEach((cb) => {
          try { cb(state); } catch { /* noop */ }
        });
      }
    }, intervalMs);
  }

  stop(): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  onPressureChange(cb: (state: MemoryState) => void): void {
    this.callbacks.push(cb);
  }
}
