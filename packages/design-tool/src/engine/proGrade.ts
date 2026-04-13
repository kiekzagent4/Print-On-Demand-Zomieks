/* ------------------------------------------------------------------ *
 *  Pro-Grade Features — Phases 3-6 (items 13-30)                     *
 *  Appearance, effects, distortion, precision, performance            *
 * ------------------------------------------------------------------ */

/* ================================================================== *
 *  PHASE 3: APPEARANCE SYSTEM                                         *
 * ================================================================== */

/* --- ITEM 13: Graphic Styles ---------------------------------------- */

export interface GraphicStyle {
  id: string;
  name: string;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  blendMode?: string;
  dropShadow?: { offsetX: number; offsetY: number; blur: number; color: string } | null;
  glowEffect?: { blur: number; color: string } | null;
  skewX?: number;
  skewY?: number;
}

const GRAPHIC_STYLES_KEY = "zomieks_graphic_styles";

export function loadGraphicStyles(): GraphicStyle[] {
  try { return JSON.parse(localStorage.getItem(GRAPHIC_STYLES_KEY) || "[]"); }
  catch { return []; }
}

export function saveGraphicStyle(style: GraphicStyle): void {
  const existing = loadGraphicStyles();
  const idx = existing.findIndex((s) => s.id === style.id);
  if (idx >= 0) existing[idx] = style;
  else existing.push(style);
  localStorage.setItem(GRAPHIC_STYLES_KEY, JSON.stringify(existing));
}

export function deleteGraphicStyle(id: string): void {
  const filtered = loadGraphicStyles().filter((s) => s.id !== id);
  localStorage.setItem(GRAPHIC_STYLES_KEY, JSON.stringify(filtered));
}

export function createGraphicStyle(name: string, appearance: Partial<GraphicStyle>): GraphicStyle {
  return {
    id: `gs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    ...appearance,
  };
}

/* --- ITEM 14: Multiple Fills/Strokes (Appearance Stack) ------------ */

export type AppearanceLayer =
  | { type: "fill"; value: string; opacity: number; blendMode?: string }
  | { type: "stroke"; value: string; width: number; opacity: number; blendMode?: string };

/* --- ITEM 15: Global Colors (named swatches) ----------------------- */

export interface GlobalColor {
  id: string;
  name: string;
  hex: string;
  /** Object IDs that reference this color */
  linkedObjects: string[];
}

const GLOBAL_COLORS_KEY = "zomieks_global_colors";

export function loadGlobalColors(): GlobalColor[] {
  try { return JSON.parse(localStorage.getItem(GLOBAL_COLORS_KEY) || "[]"); }
  catch { return []; }
}

export function saveGlobalColor(color: GlobalColor): void {
  const existing = loadGlobalColors();
  const idx = existing.findIndex((c) => c.id === color.id);
  if (idx >= 0) existing[idx] = color;
  else existing.push(color);
  localStorage.setItem(GLOBAL_COLORS_KEY, JSON.stringify(existing));
}

export function createGlobalColor(name: string, hex: string): GlobalColor {
  return {
    id: `gc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    hex,
    linkedObjects: [],
  };
}

export function deleteGlobalColor(id: string): void {
  const filtered = loadGlobalColors().filter((c) => c.id !== id);
  localStorage.setItem(GLOBAL_COLORS_KEY, JSON.stringify(filtered));
}

/* --- ITEM 16: Live Corners (per-corner radius) --------------------- */

export interface CornerRadii {
  tl: number; tr: number; br: number; bl: number;
}

/**
 * Draw a rectangle with independent corner radii.
 */
export function traceRectWithCorners(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  radii: CornerRadii,
): void {
  const { tl, tr, br, bl } = radii;
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  if (tr > 0) ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
  ctx.lineTo(x + w, y + h - br);
  if (br > 0) ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  ctx.lineTo(x + bl, y + h);
  if (bl > 0) ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
  ctx.lineTo(x, y + tl);
  if (tl > 0) ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}

/* --- ITEM 17: Object Compound (merge group paths) ------------------ */

export function markGroupAsCompound(
  objects: Array<{ id: string; groupId?: string }>,
  groupId: string,
  isCompound: boolean,
): void {
  for (const obj of objects) {
    if (obj.groupId === groupId) {
      (obj as Record<string, unknown>).compound = isCompound;
    }
  }
}

/* ================================================================== *
 *  PHASE 4: LIVE EFFECTS & DISTORTIONS                                *
 * ================================================================== */

/* --- ITEM 18: Non-Destructive Live Effects Chain ------------------- */

export type LiveEffect =
  | { type: "drop-shadow"; offsetX: number; offsetY: number; blur: number; color: string }
  | { type: "glow"; blur: number; color: string; intensity: number }
  | { type: "blur"; amount: number }
  | { type: "pixelate"; size: number }
  | { type: "outline"; color: string; width: number };

export interface LiveEffectsChain {
  effects: LiveEffect[];
  enabled: boolean;
}

/**
 * Apply a chain of live effects to a canvas.
 * All effects are re-computed from the source — never baked into the object.
 */
export function applyLiveEffects(
  sourceCanvas: HTMLCanvasElement,
  chain: LiveEffectsChain,
): HTMLCanvasElement {
  if (!chain.enabled || chain.effects.length === 0) return sourceCanvas;

  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d")!;

  // Apply effects in order, each reading from the previous result
  let current = sourceCanvas as HTMLCanvasElement;

  for (const effect of chain.effects) {
    const next = document.createElement("canvas");
    next.width = w;
    next.height = h;
    const nCtx = next.getContext("2d")!;

    switch (effect.type) {
      case "drop-shadow":
        nCtx.shadowOffsetX = effect.offsetX;
        nCtx.shadowOffsetY = effect.offsetY;
        nCtx.shadowBlur = effect.blur;
        nCtx.shadowColor = effect.color;
        nCtx.drawImage(current, 0, 0);
        break;
      case "glow":
        nCtx.shadowBlur = effect.blur;
        nCtx.shadowColor = effect.color;
        nCtx.globalAlpha = effect.intensity;
        for (let i = 0; i < 3; i++) nCtx.drawImage(current, 0, 0);
        nCtx.globalAlpha = 1;
        nCtx.drawImage(current, 0, 0);
        break;
      case "blur":
        nCtx.filter = `blur(${effect.amount}px)`;
        nCtx.drawImage(current, 0, 0);
        break;
      case "outline": {
        nCtx.strokeStyle = effect.color;
        nCtx.lineWidth = effect.width;
        // Simple outline: draw 8 offset copies then main
        for (let dy = -effect.width; dy <= effect.width; dy += effect.width) {
          for (let dx = -effect.width; dx <= effect.width; dx += effect.width) {
            if (dx === 0 && dy === 0) continue;
            nCtx.drawImage(current, dx, dy);
          }
        }
        nCtx.globalCompositeOperation = "source-in";
        nCtx.fillStyle = effect.color;
        nCtx.fillRect(0, 0, w, h);
        nCtx.globalCompositeOperation = "source-over";
        nCtx.drawImage(current, 0, 0);
        break;
      }
    }
    current = next;
  }

  ctx.drawImage(current, 0, 0);
  return out;
}

/* --- ITEM 19: Reshape Tool (push/pull paths) ----------------------- */

/**
 * Warp path nodes toward a target point with Gaussian falloff.
 * Nodes closer to the drag point move more, farther nodes move less.
 */
export function reshapePath(
  nodes: Array<{ x: number; y: number }>,
  dragStartX: number, dragStartY: number,
  dragEndX: number, dragEndY: number,
  radius: number,
): Array<{ x: number; y: number }> {
  const dx = dragEndX - dragStartX;
  const dy = dragEndY - dragStartY;
  const twoRadiusSq = 2 * radius * radius;

  return nodes.map((node) => {
    const distSq = (node.x - dragStartX) ** 2 + (node.y - dragStartY) ** 2;
    const falloff = Math.exp(-distSq / twoRadiusSq); // Gaussian
    return {
      x: node.x + dx * falloff,
      y: node.y + dy * falloff,
    };
  });
}

/* --- ITEM 20: Envelope Distort ------------------------------------- */

/**
 * Warp content to fit within a custom envelope shape.
 * Uses bilinear interpolation on a 4-control-point envelope.
 */
export function envelopeDistort(
  sourceCanvas: HTMLCanvasElement,
  envelope: { tl: [number, number]; tr: [number, number]; br: [number, number]; bl: [number, number] },
): HTMLCanvasElement {
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;

  // Output bounds from envelope corners
  const xs = [envelope.tl[0], envelope.tr[0], envelope.br[0], envelope.bl[0]];
  const ys = [envelope.tl[1], envelope.tr[1], envelope.br[1], envelope.bl[1]];
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const outW = Math.ceil(maxX - minX);
  const outH = Math.ceil(maxY - minY);

  const out = document.createElement("canvas");
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext("2d")!;

  // Subdivide source into tiles, map each to envelope with per-tile transform
  const tileSize = 20;
  const tilesX = Math.ceil(srcW / tileSize);
  const tilesY = Math.ceil(srcH / tileSize);

  for (let ty = 0; ty < tilesY; ty++) {
    for (let tx = 0; tx < tilesX; tx++) {
      const sx = tx * tileSize;
      const sy = ty * tileSize;
      const sw = Math.min(tileSize, srcW - sx);
      const sh = Math.min(tileSize, srcH - sy);

      // Normalized coordinates (0-1)
      const u0 = sx / srcW, u1 = (sx + sw) / srcW;
      const v0 = sy / srcH, v1 = (sy + sh) / srcH;

      // Bilinear interpolation on envelope for each corner
      const p00 = lerp2D(envelope.tl, envelope.tr, envelope.bl, envelope.br, u0, v0);
      const p10 = lerp2D(envelope.tl, envelope.tr, envelope.bl, envelope.br, u1, v0);
      const p01 = lerp2D(envelope.tl, envelope.tr, envelope.bl, envelope.br, u0, v1);
      const p11 = lerp2D(envelope.tl, envelope.tr, envelope.bl, envelope.br, u1, v1);

      // Draw tile as parallelogram via two triangles (simplified: use average)
      const centerX = (p00[0] + p10[0] + p01[0] + p11[0]) / 4 - minX;
      const centerY = (p00[1] + p10[1] + p01[1] + p11[1]) / 4 - minY;

      ctx.save();
      ctx.translate(centerX, centerY);
      // Approximate rotation from corner vectors
      const dx = p10[0] - p00[0];
      const dy = p10[1] - p00[1];
      const angle = Math.atan2(dy, dx);
      ctx.rotate(angle);
      const scale = Math.sqrt(dx * dx + dy * dy) / sw;
      ctx.scale(scale, scale);
      ctx.drawImage(sourceCanvas, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
      ctx.restore();
    }
  }

  return out;
}

function lerp2D(
  tl: [number, number], tr: [number, number],
  bl: [number, number], br: [number, number],
  u: number, v: number,
): [number, number] {
  const top = [tl[0] + (tr[0] - tl[0]) * u, tl[1] + (tr[1] - tl[1]) * u];
  const bot = [bl[0] + (br[0] - bl[0]) * u, bl[1] + (br[1] - bl[1]) * u];
  return [top[0] + (bot[0] - top[0]) * v, top[1] + (bot[1] - top[1]) * v];
}

/* --- ITEM 21: Perspective Distort ---------------------------------- */

/**
 * Apply perspective distortion with a vanishing point.
 * Scale diminishes with distance from the horizon.
 */
export function perspectiveDistort(
  sourceCanvas: HTMLCanvasElement,
  vanishingPoint: { x: number; y: number },
  intensity: number = 0.5, // 0-1
): HTMLCanvasElement {
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  const out = document.createElement("canvas");
  out.width = srcW;
  out.height = srcH;
  const ctx = out.getContext("2d")!;

  // Apply perspective transform using tile-based rendering
  const tileSize = 10;
  for (let y = 0; y < srcH; y += tileSize) {
    for (let x = 0; x < srcW; x += tileSize) {
      // Distance from vanishing point
      const dx = x - vanishingPoint.x;
      const dy = y - vanishingPoint.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const maxDist = Math.sqrt(srcW * srcW + srcH * srcH);
      const factor = 1 - (1 - dist / maxDist) * intensity;

      ctx.save();
      ctx.translate(vanishingPoint.x, vanishingPoint.y);
      ctx.scale(factor, factor);
      ctx.translate(-vanishingPoint.x, -vanishingPoint.y);
      ctx.drawImage(sourceCanvas, x, y, tileSize, tileSize, x, y, tileSize, tileSize);
      ctx.restore();
    }
  }

  return out;
}

/* ================================================================== *
 *  PHASE 5: PRECISION POLISH                                          *
 * ================================================================== */

/* --- ITEM 22: Smart Guides (live alignment hints) ------------------ */

export interface SmartGuide {
  axis: "x" | "y";
  position: number;
  refObjectId: string;
  type: "edge" | "center" | "midpoint";
}

/**
 * Find alignment hints while dragging (even without snapping).
 * Returns guides within visible range for on-drag display.
 */
export function findSmartGuides(
  movingBounds: { x: number; y: number; width: number; height: number },
  refObjects: Array<{ id: string; x: number; y: number; width: number; height: number; scaleX: number; scaleY: number }>,
  visibleThreshold: number = 3,
): SmartGuide[] {
  const guides: SmartGuide[] = [];
  const mvLeft = movingBounds.x;
  const mvRight = movingBounds.x + movingBounds.width;
  const mvTop = movingBounds.y;
  const mvBottom = movingBounds.y + movingBounds.height;
  const mvCenterX = (mvLeft + mvRight) / 2;
  const mvCenterY = (mvTop + mvBottom) / 2;

  for (const obj of refObjects) {
    const hw = (obj.width * obj.scaleX) / 2;
    const hh = (obj.height * obj.scaleY) / 2;
    const left = obj.x - hw, right = obj.x + hw;
    const top = obj.y - hh, bottom = obj.y + hh;

    // Check X-axis alignments
    for (const [pos, refType] of [[left, "edge"], [right, "edge"], [obj.x, "center"]] as const) {
      for (const mvPos of [mvLeft, mvRight, mvCenterX]) {
        if (Math.abs(pos - mvPos) < visibleThreshold) {
          guides.push({ axis: "x", position: pos, refObjectId: obj.id, type: refType });
        }
      }
    }
    // Check Y-axis alignments
    for (const [pos, refType] of [[top, "edge"], [bottom, "edge"], [obj.y, "center"]] as const) {
      for (const mvPos of [mvTop, mvBottom, mvCenterY]) {
        if (Math.abs(pos - mvPos) < visibleThreshold) {
          guides.push({ axis: "y", position: pos, refObjectId: obj.id, type: refType });
        }
      }
    }
  }

  return guides;
}

/* --- ITEM 23: Distribute with Equal Spacing ------------------------ */

/**
 * Distribute objects with equal GAPS between them (not center positions).
 * Objects are sorted by position then spaced so white space between them is equal.
 */
export function distributeEqualSpacing<T extends { x: number; y: number; width: number; height: number; scaleX: number; scaleY: number }>(
  objects: T[],
  axis: "horizontal" | "vertical",
): Array<{ id: unknown; newPos: number }> {
  if (objects.length < 3) return [];

  type Bounds = { obj: T; size: number; pos: number };
  const bounds: Bounds[] = objects.map((o) => ({
    obj: o,
    size: axis === "horizontal" ? o.width * o.scaleX : o.height * o.scaleY,
    pos: axis === "horizontal" ? o.x : o.y,
  }));

  // Sort by position
  bounds.sort((a, b) => a.pos - b.pos);

  const first = bounds[0];
  const last = bounds[bounds.length - 1];
  const totalSpan = (last.pos + last.size / 2) - (first.pos - first.size / 2);
  const totalSize = bounds.reduce((s, b) => s + b.size, 0);
  const gapCount = bounds.length - 1;
  const gap = (totalSpan - totalSize) / gapCount;

  // Place each object with equal gaps
  const result: Array<{ id: unknown; newPos: number }> = [];
  let currentEdge = first.pos - first.size / 2;
  for (const b of bounds) {
    const newPos = currentEdge + b.size / 2;
    result.push({ id: (b.obj as unknown as { id: unknown }).id, newPos });
    currentEdge += b.size + gap;
  }
  return result;
}

/* --- ITEM 24: Ruler with Custom Origin ----------------------------- */

export interface RulerOrigin {
  x: number;
  y: number;
}

const RULER_ORIGIN_KEY = "zomieks_ruler_origin";

export function getRulerOrigin(): RulerOrigin {
  try {
    return JSON.parse(localStorage.getItem(RULER_ORIGIN_KEY) || '{"x":0,"y":0}');
  } catch { return { x: 0, y: 0 }; }
}

export function setRulerOrigin(origin: RulerOrigin): void {
  localStorage.setItem(RULER_ORIGIN_KEY, JSON.stringify(origin));
}

/** Convert canvas coords to ruler coords (relative to origin). */
export function toRulerCoords(canvasX: number, canvasY: number, origin: RulerOrigin): { x: number; y: number } {
  return { x: canvasX - origin.x, y: canvasY - origin.y };
}

/* --- ITEM 25: Layer Group Lock ------------------------------------- */

export function lockGroup<T extends { groupId?: string; locked: boolean }>(
  objects: T[],
  groupId: string,
  locked: boolean,
): void {
  for (const obj of objects) {
    if (obj.groupId === groupId) {
      obj.locked = locked;
    }
  }
}

/* ================================================================== *
 *  PHASE 6: PERFORMANCE                                               *
 * ================================================================== */

/* --- ITEM 26: WebGL Detection ------------------------------------- */

/**
 * Check if WebGL is available and recommend renderer choice.
 */
export function detectWebGLSupport(): { supported: boolean; recommended: "canvas2d" | "webgl" } {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (gl) {
      // Check for key extensions
      const extensions = (gl as WebGLRenderingContext).getSupportedExtensions() || [];
      const hasFloat = extensions.includes("OES_texture_float");
      return {
        supported: true,
        recommended: hasFloat ? "webgl" : "canvas2d",
      };
    }
  } catch { /* noop */ }
  return { supported: false, recommended: "canvas2d" };
}

/* --- ITEM 27: Worker Pool for Parallel Filter Processing ---------- */

export interface WorkerPool {
  size: number;
  process: <T, R>(task: T, worker: (t: T) => Promise<R>) => Promise<R>;
  terminate: () => void;
}

/**
 * Create a simple round-robin worker pool for parallel processing.
 * Since Workers can't be created inline easily, this uses requestIdleCallback
 * to interleave tasks on the main thread while yielding.
 */
export function createWorkerPool(size: number = 4): WorkerPool {
  let current = 0;
  const queue: Array<() => Promise<unknown>> = [];
  let running = 0;

  async function runNext() {
    if (running >= size || queue.length === 0) return;
    const task = queue.shift();
    if (!task) return;
    running++;
    try { await task(); }
    finally {
      running--;
      runNext();
    }
  }

  return {
    size,
    process: <T, R>(task: T, worker: (t: T) => Promise<R>): Promise<R> => {
      return new Promise((resolve, reject) => {
        queue.push(async () => {
          try { resolve(await worker(task)); }
          catch (e) { reject(e); }
        });
        runNext();
        current = (current + 1) % size;
      });
    },
    terminate: () => { queue.length = 0; },
  };
}

/* --- ITEM 28: IndexedDB Tile Cache for Huge Images ---------------- */

const TILE_CACHE_DB = "zomieks_tile_cache";
const TILE_CACHE_STORE = "tiles";

async function openTileDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(TILE_CACHE_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(TILE_CACHE_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function cacheImageTile(imageHash: string, tileKey: string, tileBlob: Blob): Promise<void> {
  try {
    const db = await openTileDB();
    const tx = db.transaction(TILE_CACHE_STORE, "readwrite");
    tx.objectStore(TILE_CACHE_STORE).put(tileBlob, `${imageHash}/${tileKey}`);
    await new Promise<void>((r) => { tx.oncomplete = () => r(); });
    db.close();
  } catch { /* noop */ }
}

export async function getCachedTile(imageHash: string, tileKey: string): Promise<Blob | null> {
  try {
    const db = await openTileDB();
    const tx = db.transaction(TILE_CACHE_STORE, "readonly");
    const result = await new Promise<Blob | null>((resolve) => {
      const req = tx.objectStore(TILE_CACHE_STORE).get(`${imageHash}/${tileKey}`);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    });
    db.close();
    return result;
  } catch { return null; }
}

/* --- ITEM 29: Virtual Scrolling for Layers Panel ------------------ */

export interface VirtualScrollState {
  totalItems: number;
  itemHeight: number;
  viewportHeight: number;
  scrollTop: number;
}

export function computeVisibleRange(state: VirtualScrollState, buffer: number = 3): { startIdx: number; endIdx: number; offsetY: number } {
  const { totalItems, itemHeight, viewportHeight, scrollTop } = state;
  const startIdx = Math.max(0, Math.floor(scrollTop / itemHeight) - buffer);
  const visibleCount = Math.ceil(viewportHeight / itemHeight);
  const endIdx = Math.min(totalItems, startIdx + visibleCount + buffer * 2);
  const offsetY = startIdx * itemHeight;
  return { startIdx, endIdx, offsetY };
}

/* --- ITEM 30: Incremental Shape Rasterization --------------------- */

/**
 * Tile-based shape rasterization cache.
 * Only re-rasterizes tiles that have moved into the viewport.
 */
export class TileCache {
  private cache = new Map<string, HTMLCanvasElement>();
  private tileSize: number;

  constructor(tileSize: number = 256) {
    this.tileSize = tileSize;
  }

  /**
   * Get or compute a tile at the given coordinates.
   */
  getTile(
    objectId: string, tileX: number, tileY: number,
    renderFn: (ctx: CanvasRenderingContext2D, offsetX: number, offsetY: number) => void,
  ): HTMLCanvasElement {
    const key = `${objectId}/${tileX}/${tileY}`;
    const cached = this.cache.get(key);
    if (cached) return cached;

    const canvas = document.createElement("canvas");
    canvas.width = this.tileSize;
    canvas.height = this.tileSize;
    const ctx = canvas.getContext("2d")!;
    renderFn(ctx, tileX * this.tileSize, tileY * this.tileSize);

    this.cache.set(key, canvas);
    // Evict oldest tiles if cache too large (> 200 tiles)
    if (this.cache.size > 200) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey !== undefined) this.cache.delete(firstKey);
    }
    return canvas;
  }

  invalidate(objectId: string): void {
    for (const key of this.cache.keys()) {
      if (key.startsWith(`${objectId}/`)) this.cache.delete(key);
    }
  }

  clear(): void {
    this.cache.clear();
  }
}
