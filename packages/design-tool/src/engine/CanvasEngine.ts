/* ------------------------------------------------------------------ *
 *  CanvasEngine — native Canvas 2D rendering engine                   *
 *                                                                      *
 *  Replaces Fabric.js completely.  Features:                          *
 *   - HiDPI rendering (devicePixelRatio aware)                        *
 *   - Dual-layer canvases (static scaffold + dynamic user objects)    *
 *   - Dirty-rect rendering (only redraws changed regions)             *
 *   - Object model with text, image support                          *
 *   - Snap-to-centre alignment guides                                 *
 *   - Safezone overlay                                                *
 *   - Serialisation / deserialisation                                 *
 * ------------------------------------------------------------------ */

import {
  CANVAS_W,
  CANVAS_H,
  getSafezoneForSide,
  type Rect,
} from "../templates/tshirt";
import type {
  DesignObject,
  TextObject,
  ImageObject,
  ShapeObject,
  SnapGuide,
  SerializedObject,
  ShapeType,
  DesignComment,
  RulerGuide,
} from "./types";
import { uid } from "./types";
import { getAABB, invalidateSpatialCache } from "./hitTest";
import { QuadTree } from "./SpatialIndex";
import {
  renderTextObject as _renderTextObject,
  measureTextCached as _measureTextCached,
} from "./TextRenderer";
import { applyPixelFilters } from "./imageFilters";
import { renderLockIndicator as renderLockIcon } from "./proTools";
import { renderNodeHandles as renderNodeHandlesFn } from "./nodeEditor";
import { renderPivotIndicator as renderPivotIndicatorFn } from "./corelDrawParity";

/** Point-in-polygon test using ray casting algorithm. */
function pointInPolygon(px: number, py: number, polygon: Array<{ x: number; y: number }>): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x, yi = polygon[i].y;
    const xj = polygon[j].x, yj = polygon[j].y;
    if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}
import { renderShape as _renderShape } from "./ShapeRenderer";
import {
  drawSelection as _drawSelection,
  drawSnapGuides as _drawSnapGuides,
  drawSnapAngleTooltip as _drawSnapAngleTooltip,
  drawMarquee as _drawMarquee,
  drawGroupBounds as _drawGroupBounds,
} from "./SelectionRenderer";
import {
  serializeObjects,
  deserializeObjects,
  exportPrintAreaMainThread as _exportPrintAreaMainThread,
  exportFullMockup as _exportFullMockup,
  exportRealisticMockup as _exportRealisticMockup,
  exportTransparentMockup as _exportTransparentMockup,
} from "./ExportManager";

/* ------------------------------------------------------------------ *
 *  Constants                                                          *
 * ------------------------------------------------------------------ */

const SNAP_THRESHOLD_BASE = 5;
// Item 11: Zoom-adaptive snap — always snaps at same visual distance
function getSnapThreshold(zoom: number): number {
  return Math.max(2, SNAP_THRESHOLD_BASE / Math.max(0.1, zoom));
}

/* ---- P6: Canvas pool for offscreen reuse ------------------------- */

const _canvasPool: HTMLCanvasElement[] = [];
const CANVAS_POOL_MAX = 8;

/** Get a reusable offscreen canvas from the pool. */
function acquireCanvas(w: number, h: number): HTMLCanvasElement {
  let canvas = _canvasPool.pop();
  if (!canvas) {
    canvas = document.createElement("canvas");
  }
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

/** Return an offscreen canvas to the pool for reuse. */
function releaseCanvas(canvas: HTMLCanvasElement): void {
  // Clear the canvas to free memory for the pixel data
  const ctx = canvas.getContext("2d");
  if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (_canvasPool.length < CANVAS_POOL_MAX) {
    _canvasPool.push(canvas);
  }
}

/**
 * Multi-step downscale for sharp image reduction (items 11+12).
 * When a source image is reduced by more than 2x, a single drawImage call
 * uses bilinear interpolation which blurs the result. Stepping down in
 * halves (Mipmap-style) preserves much more detail — equivalent to
 * Lanczos quality for most practical cases.
 *
 * @returns An OffscreenCanvas with the downscaled image.
 */
function multiStepDownscale(
  source: CanvasImageSource,
  srcW: number, srcH: number,
  dstW: number, dstH: number,
  sx = 0, sy = 0, sw?: number, sh?: number,
): OffscreenCanvas {
  sw = sw ?? srcW;
  sh = sh ?? srcH;

  // If downscale ratio <= 2x in both dimensions, single step is fine
  if (dstW >= sw / 2 && dstH >= sh / 2) {
    const out = new OffscreenCanvas(dstW, dstH);
    const ctx = out.getContext("2d")!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, dstW, dstH);
    return out;
  }

  // Step down in halves until we're within 2x of target
  let curW = sw;
  let curH = sh;
  let curCanvas: OffscreenCanvas;

  // First step: draw source region to an intermediate canvas
  curCanvas = new OffscreenCanvas(curW, curH);
  const firstCtx = curCanvas.getContext("2d")!;
  firstCtx.imageSmoothingEnabled = true;
  firstCtx.imageSmoothingQuality = "high";
  firstCtx.drawImage(source, sx, sy, sw, sh, 0, 0, curW, curH);

  // Halve repeatedly
  while (curW / 2 > dstW && curH / 2 > dstH) {
    const nextW = Math.max(Math.ceil(curW / 2), dstW);
    const nextH = Math.max(Math.ceil(curH / 2), dstH);
    const next = new OffscreenCanvas(nextW, nextH);
    const nCtx = next.getContext("2d")!;
    nCtx.imageSmoothingEnabled = true;
    nCtx.imageSmoothingQuality = "high";
    nCtx.drawImage(curCanvas, 0, 0, curW, curH, 0, 0, nextW, nextH);
    curCanvas = next;
    curW = nextW;
    curH = nextH;
  }

  // Final step to exact target size
  if (curW !== dstW || curH !== dstH) {
    const final = new OffscreenCanvas(dstW, dstH);
    const fCtx = final.getContext("2d")!;
    fCtx.imageSmoothingEnabled = true;
    fCtx.imageSmoothingQuality = "high";
    fCtx.drawImage(curCanvas, 0, 0, curW, curH, 0, 0, dstW, dstH);
    return final;
  }

  return curCanvas;
}

/**
 * Lightweight unsharp mask for cached bitmaps — restores perceived sharpness
 * after downscale. Uses a 3×3 Laplacian approximation for speed (~1-2ms for 1024×1024).
 * @param data - RGBA pixel data (modified in-place)
 * @param w - Image width
 * @param h - Image height
 * @param amount - Sharpening strength (0.0 – 1.0, recommended 0.2–0.4)
 */
function applyUnsharpMask(data: Uint8ClampedArray, w: number, h: number, amount: number): void {
  const len = data.length;
  const copy = new Uint8ClampedArray(len);
  copy.set(data);
  const stride = w * 4;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        // 3×3 Laplacian: center*5 - top - bottom - left - right
        const center = copy[idx + c] * 5;
        const neighbors = copy[idx - stride + c] + copy[idx + stride + c]
          + copy[idx - 4 + c] + copy[idx + 4 + c];
        const sharp = center - neighbors;
        data[idx + c] = Math.max(0, Math.min(255, copy[idx + c] + sharp * amount));
      }
    }
  }
}

/* ------------------------------------------------------------------ *
 *  CanvasEngine                                                       *
 * ------------------------------------------------------------------ */

export class CanvasEngine {
  /* ---- DOM elements ----------------------------------------------- */
  private scaffoldCanvas: HTMLCanvasElement;
  private userCanvas: HTMLCanvasElement;
  private scaffoldCtx: CanvasRenderingContext2D;
  private userCtx: CanvasRenderingContext2D;
  private dpr: number;

  /* ---- State ------------------------------------------------------ */
  private objects: DesignObject[] = [];
  private nextZIndex = 1;
  private tshirtColor = "#FFFFFF";
  private sideView: "front" | "back" = "front";
  private _customSafezones: Record<string, Rect> | null = null;
  /** Mockup image URLs keyed by "viewName|#hexcolor" */
  private _mockupImages: Record<string, string> | null = null;
  /** Loaded mockup bitmaps keyed by URL */
  private _loadedMockups = new Map<string, HTMLImageElement | ImageBitmap>();
  /** URLs currently being loaded */
  private _loadingMockups = new Set<string>();
  private scaffoldDirty = true;
  private userDirty = true;
  private animFrameId = 0;
  /**
   * True while the RAF loop is actively scheduled. When nothing is dirty we
   * park the loop and set this false; markDirty/markAllDirty wake it back up.
   * Previously the loop re-queued every frame even at idle, burning CPU for
   * no benefit.
   */
  private _loopActive = false;
  private _disposed = false;

  /* ---- Scaffold cache (A4) --------------------------------------- */
  private _scaffoldCache: OffscreenCanvas | null = null;
  private _scaffoldCacheColor: string | null = null;
  private _scaffoldCacheGrid: boolean = false;
  private _scaffoldCacheSide: "front" | "back" = "front";
  private _scaffoldCacheMockup: boolean = false;

  /* ---- Zoom / Pan (C13) ------------------------------------------ */
  private _zoom = 1;
  private _panX = 0;
  private _panY = 0;

  /* ---- CMYK Preview Mode ----------------------------------------- */
  private _cmykPreview = false;

  /* ---- Grid (C14) ------------------------------------------------ */
  private _showGrid = false;

  /* ---- Snap-angle tooltip (B10) ---------------------------------- */
  private _snapAngleLabel: string | null = null;
  private _snapAnglePos: [number, number] = [0, 0];
  private _snapAngleTimer: ReturnType<typeof setTimeout> | null = null;

  /* ---- Export worker (A1) ---------------------------------------- */
  private _exportWorker: Worker | null = null;

  /* ---- P5: Memory-budget LRU bitmap cache ------------------------- */
  private _bitmapCache = new Map<string, { bitmap: ImageBitmap; byteSize: number; lastUsed: number }>();
  private _bitmapCacheBudget = 128 * 1024 * 1024; // 128 MB

  /* ---- Ruler guides (#8) ------------------------------------------ */
  private _rulerGuides: RulerGuide[] = [];

  /* ---- Comment pins (#19) ---------------------------------------- */
  private _comments: DesignComment[] = [];

  /* ---- Freehand draw mode (#13) ----------------------------------- */
  private _toolMode: "select" | "draw" | "pen" | "eyedropper" | "eraser" | "lasso" = "select";
  private _drawingPoints: { x: number; y: number }[] = [];
  private _isDrawing = false;
  private _drawColor = "#000000";
  private _drawStrokeWidth = 2;

  /* ---- C2: Bezier pen tool state ---------------------------------- */
  private _penPoints: Array<{ x: number; y: number; cx?: number; cy?: number }> = [];
  private _penClosed = false;

  /* ---- Selection -------------------------------------------------- */
  private selectedId: string | null = null;
  private selectedIds: Set<string> = new Set();
  private snapGuides: SnapGuide[] = [];
  /** Marquee selection rectangle (canvas coords). */
  private _marquee: { x1: number; y1: number; x2: number; y2: number } | null = null;

  /* ---- Performance: Text measurement cache (DT-2) ---------------- */
  private _textMeasureCache = new Map<string, number>();
  private _textMeasureCacheLimit = 500;

  /* ---- Performance: Per-object dirty tracking (DT-3 + P8) --------- */
  private _objectHashes = new Map<string, string>();
  private _objectRenderCache = new Map<string, { hash: string; canvas: OffscreenCanvas }>();
  private _renderCacheEnabled = true;

  /* ---- Performance: Scaled bitmap cache (DT-5) ------------------- */
  private _scaledBitmapCache = new Map<string, { canvas: OffscreenCanvas; w: number; h: number }>();

  /* ---- Performance: Snap guide throttle (DT-1) ------------------- */
  private _lastSnapTime = 0;
  private _snapThrottleMs = 8; // ~120fps cap on snap calc
  private _lastSnapResult: { dx: number; dy: number } = { dx: 0, dy: 0 };

  /* ---- D4: Smart resolution scaling -------------------------------- */
  private _interacting = false;
  private _fullDpr: number = 0;
  private _resUpgradeTimer: ReturnType<typeof setTimeout> | null = null;

  /* ---- Display scale: CSS display width / CANVAS_W ---------------- */
  private _displayScale = 1;

  /* ---- Callbacks -------------------------------------------------- */
  public onSelectionChange: ((id: string | null, obj: DesignObject | null) => void) | null = null;
  public onModified: (() => void) | null = null;
  public onSnapAngle: ((angle: string | null) => void) | null = null;

  /* ---- Constructor ------------------------------------------------ */

  constructor(
    scaffoldCanvas: HTMLCanvasElement,
    userCanvas: HTMLCanvasElement,
  ) {
    this.scaffoldCanvas = scaffoldCanvas;
    this.userCanvas = userCanvas;
    const sCtx = scaffoldCanvas.getContext("2d", { alpha: false });
    const uCtx = userCanvas.getContext("2d", { alpha: true });
    if (!sCtx || !uCtx) throw new Error("Failed to get 2D canvas context — browser may have too many active canvases");
    this.scaffoldCtx = sCtx;
    this.userCtx = uCtx;
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this._fullDpr = this.dpr;

    this.resizeCanvases();
    this.startRenderLoop();

    // Context loss recovery
    this.userCanvas.addEventListener("contextlost", this._handleContextLost);
    this.userCanvas.addEventListener("contextrestored", this._handleContextRestored);
    this.scaffoldCanvas.addEventListener("contextlost", this._handleContextLost);
    this.scaffoldCanvas.addEventListener("contextrestored", this._handleContextRestored);
  }

  private _handleContextLost = (e: Event) => {
    e.preventDefault();
    console.warn("CanvasEngine: canvas context lost, pausing render loop.");
    cancelAnimationFrame(this.animFrameId);
  };

  private _handleContextRestored = () => {
    console.info("CanvasEngine: canvas context restored, resuming.");
    this.scaffoldCtx = this.scaffoldCanvas.getContext("2d", { alpha: false })!;
    this.userCtx = this.userCanvas.getContext("2d", { alpha: true })!;
    this.resizeCanvases();
    this._scaffoldCache = null;
    this.scaffoldDirty = true;
    this.userDirty = true;
    this.startRenderLoop();
  };

  /* ---- Display scale: match buffer to CSS display size ------------- */

  /**
   * Update the display scale factor. This is CSS display width / CANVAS_W.
   * When the canvas is displayed at e.g. 800 CSS px but CANVAS_W is 500,
   * displayScale = 1.6 so the buffer becomes 800 * devicePixelRatio pixels
   * instead of 500 * devicePixelRatio — preventing browser upscaling blur.
   */
  setDisplayScale(scale: number): void {
    const clamped = Math.max(0.5, Math.min(scale, 6));
    if (Math.abs(clamped - this._displayScale) < 0.01) return;
    this._displayScale = clamped;
    this._scaffoldCache = null;
    this.resizeCanvases();
  }

  /* ---- D4: Smart resolution scaling -------------------------------- */

  /** Call when user starts a drag/resize/zoom interaction.
   * Item 12: Skips expensive operations (unsharp mask, CMYK preview, render cache)
   * during drag for smoother 60fps. DPR stays the same (no coordinate misalignment).
   */
  beginInteraction(): void {
    if (this._interacting) return;
    this._interacting = true;
    if (this._resUpgradeTimer) { clearTimeout(this._resUpgradeTimer); this._resUpgradeTimer = null; }
    // Item 12: Disable render cache updates during interaction (saves CPU)
    this._renderCacheEnabled = false;
  }

  /** Call when user ends interaction. Re-enables expensive rendering after 150ms. */
  endInteraction(): void {
    if (!this._interacting) return;
    this._interacting = false;
    // Item 12: Re-enable render cache after interaction ends
    this._resUpgradeTimer = setTimeout(() => {
      this._renderCacheEnabled = true;
      this.userDirty = true; // force full-quality re-render
    }, 150);
  }

  /** Item 13: Check if canvas buffer exceeds safe GPU memory limits. */
  getCanvasMemoryWarning(): string | null {
    const effectiveW = CANVAS_W * this.dpr * this._displayScale * this._zoom;
    const effectiveH = CANVAS_H * this.dpr * this._displayScale * this._zoom;
    const megapixels = (effectiveW * effectiveH) / 1_000_000;
    if (megapixels > 67) return `Canvas buffer is ${Math.round(megapixels)}MP — may crash on low-end devices. Reduce zoom.`;
    if (effectiveW > 8192 || effectiveH > 8192) return `Canvas dimension exceeds 8192px — some GPUs will fail. Reduce zoom.`;
    return null;
  }

  /** Warn in the console once per threshold-crossing, so the engine surfaces
   * the memory ceiling to the developer even if no UI consumer is subscribed.
   * Called from `markDirty` / `markAllDirty` at the zoom/resize edges where
   * the effective buffer size can change — those are the only inputs to the
   * warning's result. */
  private _lastMemoryWarning: string | null = null;
  private maybeEmitMemoryWarning(): void {
    const current = this.getCanvasMemoryWarning();
    if (current !== this._lastMemoryWarning) {
      this._lastMemoryWarning = current;
      if (current) console.warn("[CanvasEngine]", current);
    }
  }

  /* ---- Canvas sizing (HiDPI) ------------------------------------- */

  private resizeCanvases(): void {
    // Effective DPR accounts for CSS upscaling: if the canvas is displayed
    // larger than CANVAS_W logical pixels, we need more buffer pixels.
    const effectiveDpr = this.dpr * this._displayScale;
    for (const c of [this.scaffoldCanvas, this.userCanvas]) {
      c.width = Math.round(CANVAS_W * effectiveDpr);
      c.height = Math.round(CANVAS_H * effectiveDpr);
      // Do NOT set c.style.width / c.style.height here — React controls
      // the CSS sizing (width:100%, height:auto) for responsive layout.
      // Overriding it caused canvas jumps during drag interactions and
      // clipped the bottom in mockup view.
    }
    this.scaffoldCtx.setTransform(effectiveDpr, 0, 0, effectiveDpr, 0, 0);
    this.userCtx.setTransform(effectiveDpr, 0, 0, effectiveDpr, 0, 0);
    // Clear bitmap cache — cached bitmaps are sized for the previous DPR
    this._scaledBitmapCache.clear();
    this.scaffoldDirty = true;
    this.userDirty = true;
  }

  /* ================================================================ *
   *  RENDER LOOP                                                      *
   * ================================================================ */

  private startRenderLoop(): void {
    const loop = () => {
      if (this._disposed) {
        this._loopActive = false;
        return;
      }
      if (this.scaffoldDirty) {
        this.renderScaffold();
        this.scaffoldDirty = false;
      }
      if (this.userDirty) {
        this.renderUserLayer();
        this.userDirty = false;
      }
      // Park the loop when nothing needs repainting. markDirty()/markAllDirty()
      // will restart it. This keeps the main thread idle when the editor is
      // sitting still, instead of firing at display refresh indefinitely.
      if (!this.scaffoldDirty && !this.userDirty) {
        this._loopActive = false;
        return;
      }
      this.animFrameId = requestAnimationFrame(loop);
    };
    this._loopActive = true;
    this.animFrameId = requestAnimationFrame(loop);
  }

  /** Wake the render loop if it parked itself after the last idle frame. */
  private wakeLoop(): void {
    if (this._disposed || this._loopActive) return;
    this._loopActive = true;
    this.animFrameId = requestAnimationFrame(() => {
      // Re-enter via the same loop function. Keep logic in one place.
      this._loopActive = false; // startRenderLoop will flip it back
      this.startRenderLoop();
    });
  }

  /** Force full repaint on next frame. */
  public markDirty(): void {
    this.userDirty = true;
    this.wakeLoop();
  }

  public markAllDirty(): void {
    this.scaffoldDirty = true;
    this.userDirty = true;
    this.wakeLoop();
  }

  private getActiveSafezone() {
    if (this._customSafezones?.[this.sideView]) return this._customSafezones[this.sideView];
    return getSafezoneForSide(this.sideView);
  }

  setCustomSafezones(safezones: Record<string, Rect> | null): void {
    this._customSafezones = safezones;
    this._scaffoldCache = null;
    this.scaffoldDirty = true;
    this.markDirty();
  }

  setMockupImages(images: Record<string, string> | null): void {
    this._mockupImages = images;
    this._scaffoldCache = null;
    this.scaffoldDirty = true;
    if (!images) return;

    // P9: Load current view + other side for same color in parallel (instant view switching)
    const color = this.tshirtColor.toLowerCase();
    const currentKey = `${this.sideView}|${color}`;
    const otherSide = this.sideView === "front" ? "back" : "front";
    const otherSideKey = `${otherSide}|${color}`;
    const priorityUrls = new Set<string>();
    if (images[currentKey]) priorityUrls.add(images[currentKey]);
    if (images[otherSideKey]) priorityUrls.add(images[otherSideKey]);

    // Load both sides of current color in parallel (no delay)
    for (const url of priorityUrls) this.loadMockupImage(url);

    // Lazy-load the rest (other colors) after priority loads finish
    const otherUrls = new Set<string>();
    for (const [key, url] of Object.entries(images)) {
      if (priorityUrls.has(url)) continue;
      otherUrls.add(url);
    }
    if (otherUrls.size > 0) {
      const loadRest = () => { for (const url of otherUrls) this.loadMockupImage(url); };
      if ("requestIdleCallback" in window) {
        (window as Window).requestIdleCallback(loadRest, { timeout: 3000 });
      } else {
        setTimeout(loadRest, 500);
      }
    }
  }

  private loadMockupImage(url: string, attempt = 0): void {
    if (this._loadedMockups.has(url)) return;
    if (attempt === 0 && this._loadingMockups.has(url)) return;
    this._loadingMockups.add(url);

    // Use fetch + blob for faster loading with proper caching headers
    const loadViaFetch = async () => {
      try {
        const res = await fetch(url, { mode: "cors", credentials: "omit" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        // Create ImageBitmap directly from blob (fastest path, avoids decode on main thread)
        if (typeof createImageBitmap === "function") {
          const bitmap = await createImageBitmap(blob);
          this._loadingMockups.delete(url);
          this._loadedMockups.set(url, bitmap);
          this._scaffoldCache = null;
          this.scaffoldDirty = true;
          this.markDirty();
          return;
        }
        // Fallback: blob URL → Image
        const objUrl = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          this._loadingMockups.delete(url);
          this._loadedMockups.set(url, img);
          this._scaffoldCache = null;
          this.scaffoldDirty = true;
          this.markDirty();
          URL.revokeObjectURL(objUrl);
        };
        img.onerror = () => { URL.revokeObjectURL(objUrl); throw new Error("img decode failed"); };
        img.src = objUrl;
      } catch {
        // Fallback to classic Image loading
        this.loadMockupImageClassic(url, attempt);
      }
    };

    // For data: URIs, use classic path (no fetch needed)
    if (url.startsWith("data:")) {
      this.loadMockupImageClassic(url, attempt);
    } else {
      loadViaFetch().catch(() => { this.loadMockupImageClassic(url, attempt); });
    }
  }

  /** Classic Image() loader as fallback */
  private loadMockupImageClassic(url: string, attempt: number): void {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => {
      this._loadingMockups.delete(url);
      this._loadedMockups.set(url, img);
      this._scaffoldCache = null;
      this.scaffoldDirty = true;
      this.markDirty();
      // Upgrade to ImageBitmap in the background for subsequent renders
      if (typeof createImageBitmap === "function") {
        createImageBitmap(img).then((bitmap) => {
          this._loadedMockups.set(url, bitmap);
          this._scaffoldCache = null;
          this.scaffoldDirty = true;
          this.markDirty();
        }).catch(() => { /* already stored as img above */ });
      }
    };
    img.onerror = () => {
      this._loadingMockups.delete(url);
      // Retry up to 2 times with a small delay
      if (attempt < 2) {
        setTimeout(() => this.loadMockupImage(url, attempt + 1), 300 * (attempt + 1));
      } else {
        // Try without crossOrigin as last resort (some R2 configs don't support it)
        const fallbackImg = new Image();
        fallbackImg.onload = () => {
          this._loadingMockups.delete(url);
          this._loadedMockups.set(url, fallbackImg);
          this._scaffoldCache = null;
          this.scaffoldDirty = true;
          this.markDirty();
        };
        fallbackImg.onerror = () => { this._loadingMockups.delete(url); /* give up silently */ };
        fallbackImg.src = url;
      }
    };
    img.src = url;
  }

  /** Get the loaded mockup for the current view + color, or null. */
  private getCurrentMockup(): HTMLImageElement | ImageBitmap | null {
    if (!this._mockupImages) return null;
    const key = `${this.sideView}|${this.tshirtColor.toLowerCase()}`;
    const url = this._mockupImages[key];
    if (!url) return null;
    return this._loadedMockups.get(url) ?? null;
  }

  /* ---- Scaffold layer (background + tshirt + safezone) ------------ */

  private renderScaffold(): void {
    const ctx = this.scaffoldCtx;
    const w = CANVAS_W;
    const h = CANVAS_H;
    const isZoomed = this._zoom !== 1 || this._panX !== 0 || this._panY !== 0;

    // A4: Use cached scaffold if available and colour/grid/zoom/mockup hasn't changed
    const currentMockupUrl = this._mockupImages?.[`${this.sideView}|${this.tshirtColor.toLowerCase()}`] ?? null;
    const hasMockupReady = currentMockupUrl ? this._loadedMockups.has(currentMockupUrl) : false;
    const mockupStillLoading = currentMockupUrl ? this._loadingMockups.has(currentMockupUrl) : false;
    if (
      this._scaffoldCache &&
      this._scaffoldCacheColor === this.tshirtColor &&
      this._scaffoldCacheGrid === this._showGrid &&
      this._scaffoldCacheSide === this.sideView &&
      this._scaffoldCacheMockup === hasMockupReady &&
      !mockupStillLoading &&
      !isZoomed
    ) {
      const eDpr = this.dpr * this._displayScale;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this._scaffoldCache, 0, 0);
      ctx.setTransform(eDpr, 0, 0, eDpr, 0, 0);
      ctx.restore();
      return;
    }

    // Clear scaffold canvas before drawing (needed when zoomed)
    ctx.clearRect(0, 0, w, h);

    // Check for uploaded mockup image for this view+color
    const mockupDrawable = this.getCurrentMockup();

    // Fill background at full canvas size BEFORE zoom transform (prevents black edges when zoomed out)
    ctx.fillStyle = "#edeff1";
    ctx.fillRect(0, 0, w, h);

    // Apply zoom/pan transform so scaffold matches user layer
    ctx.save();
    ctx.translate(this._panX, this._panY);
    ctx.scale(this._zoom, this._zoom);

    if (mockupDrawable) {
      // Draw mockup image stretched to fill canvas exactly (500×600).
      // This ensures coordinate alignment between mockup, safezone, and objects.
      // The mockup may be a different resolution (e.g. 1024×1024 from AI generation)
      // but must fill the reference canvas dimensions to keep everything aligned.
      ctx.drawImage(mockupDrawable, 0, 0, w, h);
    } else {
      // No admin mockup loaded (yet) — show a clean solid color fill
      // instead of nothing. The admin mockup image loads async and will
      // replace this on the next render frame.
      ctx.fillStyle = this.tshirtColor;
      ctx.fillRect(0, 0, w, h);
    }

    // Safezone overlay
    this.drawSafezoneOverlay(ctx);

    // C14: Grid overlay
    if (this._showGrid) {
      this.drawGridOverlay(ctx);
    }

    // Close the zoom/pan transform
    ctx.restore();

    // A4: Cache the scaffold to an OffscreenCanvas (only when not zoomed and not still loading)
    if (!isZoomed && !mockupStillLoading) {
      try {
        if (typeof OffscreenCanvas !== "undefined") {
          const cache = new OffscreenCanvas(
            this.scaffoldCanvas.width,
            this.scaffoldCanvas.height,
          );
          const cacheCtx = cache.getContext("2d")!;
          cacheCtx.drawImage(this.scaffoldCanvas, 0, 0);
          this._scaffoldCache = cache;
          this._scaffoldCacheColor = this.tshirtColor;
          this._scaffoldCacheGrid = this._showGrid;
          this._scaffoldCacheSide = this.sideView;
          this._scaffoldCacheMockup = hasMockupReady;
        }
      } catch { /* fallback: no caching */ }
    }
  }

  private drawSafezoneOverlay(ctx: CanvasRenderingContext2D): void {
    const sz = this.getActiveSafezone();
    ctx.save();

    // #9: Bleed area — 15px outside the safezone, light red translucent overlay
    const bleed = 15;
    ctx.fillStyle = "rgba(255, 0, 0, 0.05)";
    // Top bleed strip
    ctx.fillRect(sz.x - bleed, sz.y - bleed, sz.width + bleed * 2, bleed);
    // Bottom bleed strip
    ctx.fillRect(sz.x - bleed, sz.y + sz.height, sz.width + bleed * 2, bleed);
    // Left bleed strip
    ctx.fillRect(sz.x - bleed, sz.y, bleed, sz.height);
    // Right bleed strip
    ctx.fillRect(sz.x + sz.width, sz.y, bleed, sz.height);
    // Bleed outline
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = "rgba(255, 0, 0, 0.2)";
    ctx.lineWidth = 0.75;
    ctx.strokeRect(sz.x - bleed, sz.y - bleed, sz.width + bleed * 2, sz.height + bleed * 2);
    ctx.setLineDash([]);

    // Dashed border — guideline only, no background fill
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = "rgba(79, 70, 229, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sz.x, sz.y, sz.width, sz.height);
    ctx.setLineDash([]);

    // Corner brackets
    const m = 10;
    ctx.strokeStyle = "rgba(79, 70, 229, 0.9)";
    ctx.lineWidth = 2.5;
    const brackets: [number, number, number, number, number, number][] = [
      [sz.x, sz.y + m, sz.x, sz.y, sz.x + m, sz.y],
      [sz.x + sz.width - m, sz.y, sz.x + sz.width, sz.y, sz.x + sz.width, sz.y + m],
      [sz.x, sz.y + sz.height - m, sz.x, sz.y + sz.height, sz.x + m, sz.y + sz.height],
      [sz.x + sz.width - m, sz.y + sz.height, sz.x + sz.width, sz.y + sz.height, sz.x + sz.width, sz.y + sz.height - m],
    ];
    for (const [x1, y1, x2, y2, x3, y3] of brackets) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.stroke();
    }

    // Label — title
    ctx.font = "bold 11px Inter, system-ui, sans-serif";
    ctx.fillStyle = "rgba(79, 70, 229, 0.85)";
    ctx.textAlign = "center";
    ctx.fillText("A4 PRINT AREA", sz.x + sz.width / 2, sz.y - 16);

    // Label — dimensions (so users know what to design off-platform)
    ctx.font = "500 9px Inter, system-ui, sans-serif";
    ctx.fillStyle = "rgba(79, 70, 229, 0.6)";
    ctx.fillText("2480 × 3508 px  ·  210 × 297 mm  ·  300 DPI", sz.x + sz.width / 2, sz.y - 5);
    ctx.restore();
  }

  /* ---- C14: Grid overlay ----------------------------------------- */

  private drawGridOverlay(ctx: CanvasRenderingContext2D): void {
    const sz = this.getActiveSafezone();
    const step = 10;
    ctx.save();
    ctx.strokeStyle = "rgba(79, 70, 229, 0.10)";
    ctx.lineWidth = 0.5;
    ctx.setLineDash([2, 2]);

    for (let x = sz.x; x <= sz.x + sz.width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, sz.y);
      ctx.lineTo(x, sz.y + sz.height);
      ctx.stroke();
    }
    for (let y = sz.y; y <= sz.y + sz.height; y += step) {
      ctx.beginPath();
      ctx.moveTo(sz.x, y);
      ctx.lineTo(sz.x + sz.width, y);
      ctx.stroke();
    }

    ctx.setLineDash([]);
    ctx.restore();
  }

  /* ---- User objects layer ---------------------------------------- */

  private renderUserLayer(): void {
    const ctx = this.userCtx;
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

    // C13: Apply zoom/pan view transform
    ctx.save();
    ctx.translate(this._panX, this._panY);
    ctx.scale(this._zoom, this._zoom);

    // Sort by z-index
    const sorted = [...this.objects]
      .filter((o) => o.visible)
      .sort((a, b) => a.zIndex - b.zIndex);

    // P2: Compute visible viewport for render culling (skip off-screen objects when zoomed)
    const vpX = -this._panX / this._zoom;
    const vpY = -this._panY / this._zoom;
    const vpW = CANVAS_W / this._zoom;
    const vpH = CANVAS_H / this._zoom;

    // Clip design objects to safezone so content beyond the print area is hidden
    const sz = this.getActiveSafezone();
    ctx.save();
    ctx.beginPath();
    ctx.rect(sz.x, sz.y, sz.width, sz.height);
    ctx.clip();

    for (const obj of sorted) {
      // P2: Viewport culling — skip objects entirely outside visible area
      if (this._zoom > 1.1) {
        const hw = (obj.width * obj.scaleX) / 2;
        const hh = (obj.height * obj.scaleY) / 2;
        const pad = Math.max(hw, hh) * 1.42; // √2 for rotation
        if (obj.x + pad < vpX || obj.x - pad > vpX + vpW ||
            obj.y + pad < vpY || obj.y - pad > vpY + vpH) {
          continue;
        }
      }
      ctx.save();
      // Item 16: Apply rotation with custom pivot point if set
      const hasPivot = (obj.pivotX ?? 0) !== 0 || (obj.pivotY ?? 0) !== 0;
      if (hasPivot) {
        const px = obj.x + (obj.pivotX ?? 0);
        const py = obj.y + (obj.pivotY ?? 0);
        ctx.translate(px, py);
        ctx.rotate(obj.rotation);
        ctx.translate(-(obj.pivotX ?? 0), -(obj.pivotY ?? 0));
        ctx.scale(obj.scaleX, obj.scaleY);
      } else {
        ctx.translate(obj.x, obj.y);
        ctx.rotate(obj.rotation);
        ctx.scale(obj.scaleX, obj.scaleY);
      }
      // C6: Apply skew/perspective distortion
      if (obj.skewX || obj.skewY) {
        const skx = Math.tan((obj.skewX ?? 0) * Math.PI / 180);
        const sky = Math.tan((obj.skewY ?? 0) * Math.PI / 180);
        ctx.transform(1, sky, skx, 1, 0, 0);
      }
      // E3: Apply per-object opacity
      if (obj.opacity !== undefined && obj.opacity < 1) {
        ctx.globalAlpha = Math.max(0, Math.min(1, obj.opacity));
      }

      // DT-3: Compute hash to detect unchanged objects (skip expensive filters/effects)
      const objHash = this.computeObjectHash(obj);
      const prevHash = this._objectHashes.get(obj.id);
      const unchanged = objHash === prevHash;
      this._objectHashes.set(obj.id, objHash);

      // Apply blend mode
      if (obj.blendMode && obj.blendMode !== "normal") {
        ctx.globalCompositeOperation = obj.blendMode;
      }

      // #4 Glow effect: apply BEFORE rendering so glow appears behind the object
      if (obj.glowEffect) {
        ctx.shadowBlur = obj.glowEffect.blur;
        ctx.shadowColor = obj.glowEffect.color;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        if (obj.glowEffect.opacity !== undefined && obj.glowEffect.opacity < 1) {
          // Approximate opacity via multiple passes or color alpha
          const c = obj.glowEffect.color;
          const alpha = obj.glowEffect.opacity;
          // Adjust shadow color alpha
          if (c.startsWith("#")) {
            ctx.shadowColor = `${c}${Math.round(alpha * 255).toString(16).padStart(2, "0")}`;
          } else {
            ctx.shadowColor = c.replace(/[\d.]+\)$/, `${alpha})`);
          }
        }
      }

      // F16: Apply drop shadow on all element types (only if no glow already set)
      if (obj.dropShadow && !obj.glowEffect) {
        ctx.shadowOffsetX = obj.dropShadow.offsetX;
        ctx.shadowOffsetY = obj.dropShadow.offsetY;
        ctx.shadowBlur = obj.dropShadow.blur;
        ctx.shadowColor = obj.dropShadow.color;
      }

      // #6 Clipping Mask: if image has clipMaskId, clip to the shape's path
      if (obj.type === "image" && (obj as ImageObject).clipMaskId) {
        const clipShape = this.objects.find(o => o.id === (obj as ImageObject).clipMaskId && o.type === "shape") as ShapeObject | undefined;
        if (clipShape) {
          // Undo current object transform and apply clip shape transform
          ctx.restore(); // pop obj transform
          ctx.save();
          ctx.translate(clipShape.x, clipShape.y);
          ctx.rotate(clipShape.rotation);
          ctx.scale(clipShape.scaleX, clipShape.scaleY);
          // Build shape clip path
          this.buildShapeClipPath(ctx, clipShape);
          ctx.clip();
          // Re-apply image transform for drawing
          ctx.translate(obj.x - clipShape.x, obj.y - clipShape.y);
          // Undo clip shape scale/rotation, apply image's
          ctx.rotate(-clipShape.rotation + obj.rotation);
          const invSX = obj.scaleX / clipShape.scaleX;
          const invSY = obj.scaleY / clipShape.scaleY;
          ctx.scale(invSX, invSY);
          if (obj.opacity !== undefined && obj.opacity < 1) {
            ctx.globalAlpha = Math.max(0, Math.min(1, obj.opacity));
          }
          this.renderImage(ctx, obj as ImageObject, unchanged);
          ctx.restore();
          continue; // skip normal rendering flow
        }
      }

      // P8: Use per-object render cache for unchanged shapes (NOT text — bitmap
      // caching degrades text quality due to DPR/zoom transform mismatch)
      const hasEffects = obj.dropShadow || obj.glowEffect || obj.innerShadow ||
        (obj.blendMode && obj.blendMode !== "normal");
      if (this._renderCacheEnabled && unchanged && !hasEffects && obj.type === "shape") {
        const cached = this._objectRenderCache.get(obj.id);
        if (cached && cached.hash === objHash) {
          ctx.drawImage(cached.canvas, -obj.width / 2, -obj.height / 2);
          ctx.restore();
          continue;
        }
      }

      if (obj.type === "text") {
        // Always render text directly — never from bitmap cache (subpixel rendering)
        _renderTextObject(ctx, obj as TextObject);
      } else if (obj.type === "image") {
        this.renderImage(ctx, obj as ImageObject, unchanged);
      } else if (obj.type === "shape") {
        _renderShape(ctx, obj as ShapeObject);
      }

      // F16: Reset shadow after rendering
      if (obj.dropShadow || obj.glowEffect) {
        ctx.shadowColor = "transparent";
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        ctx.shadowBlur = 0;
      }

      // #4 Inner shadow: draw after rendering, clip to object bounds, draw shadow from outside
      if (obj.innerShadow) {
        ctx.save();
        ctx.beginPath();
        const hw = obj.width / 2;
        const hh = obj.height / 2;
        ctx.rect(-hw, -hh, obj.width, obj.height);
        ctx.clip();
        // Draw a large rect outside the bounds with shadow pointing inward
        ctx.shadowOffsetX = -obj.innerShadow.offsetX;
        ctx.shadowOffsetY = -obj.innerShadow.offsetY;
        ctx.shadowBlur = obj.innerShadow.blur;
        ctx.shadowColor = obj.innerShadow.color;
        ctx.fillStyle = "rgba(0,0,0,0)";
        // Draw a rect that is outside the clip area so only the shadow bleeds in
        const pad = Math.max(obj.innerShadow.blur, 20) + Math.max(Math.abs(obj.innerShadow.offsetX), Math.abs(obj.innerShadow.offsetY)) + 100;
        ctx.beginPath();
        // Outer rect (big) with a hole cut out for the object
        ctx.rect(-hw - pad, -hh - pad, obj.width + pad * 2, obj.height + pad * 2);
        ctx.rect(-hw, -hh, obj.width, obj.height);
        // Use evenodd to create a frame shape
        ctx.fillStyle = obj.innerShadow.color;
        ctx.globalCompositeOperation = "source-atop";
        ctx.fill("evenodd");
        ctx.globalCompositeOperation = "source-over";
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        ctx.restore();
      }

      ctx.restore();
    }

    // End safezone clipping — selection handles & guides draw outside clip
    ctx.restore();

    // Draw selection & guides on top
    if (this.selectedIds.size > 1) {
      // Draw individual selections for each multi-selected object
      for (const id of this.selectedIds) {
        const obj = this.objects.find(o => o.id === id);
        if (obj) _drawSelection(ctx, obj);
      }
      // Draw group bounding box
      const bounds = this.getMultiSelectionBounds();
      if (bounds) {
        _drawGroupBounds(ctx, bounds);
      }
    } else if (this.selectedId) {
      const sel = this.objects.find((o) => o.id === this.selectedId);
      if (sel) _drawSelection(ctx, sel);
    }

    // Draw marquee selection rectangle
    if (this._marquee) {
      _drawMarquee(ctx, this._marquee);
    }

    // Item 29: Render lock indicators on locked objects
    for (const obj of this.objects) {
      if (!obj.visible || !obj.locked) continue;
      renderLockIcon(ctx, obj.x, obj.y, obj.width, obj.height, obj.scaleX, obj.scaleY);
    }

    // Draw snap guides
    const selectedObj = this.selectedId ? this.objects.find((o) => o.id === this.selectedId) ?? null : null;
    _drawSnapGuides(ctx, this.snapGuides, this.getActiveSafezone(), selectedObj);

    // B10: Draw snap-angle tooltip
    if (this._snapAngleLabel) {
      _drawSnapAngleTooltip(ctx, this._snapAngleLabel, this._snapAnglePos);
    }

    // #8: Render ruler guide lines
    this.renderRulerGuides(ctx);

    // #19: Render comment pins
    this.renderCommentPins(ctx);

    // #13: Render freehand drawing stroke in progress
    this.renderDrawingStroke(ctx);

    // C2: Render pen path preview
    this.renderPenPreview(ctx);

    // Items 1-4: Render bezier node handles when in node edit mode
    if (this._nodeEditMode && this.selectedId) {
      const sel = this.objects.find((o) => o.id === this.selectedId);
      if (sel && sel.type === "shape") {
        const shape = sel as ShapeObject;
        if (shape.pathNodes && shape.pathNodes.length > 0) {
          renderNodeHandlesFn(
            ctx, shape.pathNodes,
            shape.x, shape.y, shape.rotation,
            shape.scaleX, shape.scaleY,
            this._nodeEditIdx,
          );
        }
      }
    }

    // Item 16: Render rotation pivot indicator for selected object (when non-center)
    if (this.selectedId) {
      const sel = this.objects.find((o) => o.id === this.selectedId);
      if (sel && ((sel.pivotX ?? 0) !== 0 || (sel.pivotY ?? 0) !== 0)) {
        renderPivotIndicatorFn(ctx, sel.x, sel.y, sel.pivotX ?? 0, sel.pivotY ?? 0);
      }
    }

    ctx.restore(); // pop zoom/pan

    // E5: Apply CMYK soft-proof post-processing
    if (this._cmykPreview) {
      const imgData = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
      this.applyCmykSoftProof(imgData);
      ctx.putImageData(imgData, 0, 0);
    }
  }

  /* ---- Text rendering (delegated to TextRenderer) ---------------- */
  /* ---- Shape rendering (delegated to ShapeRenderer) -------------- */

  /* ---- Image rendering ------------------------------------------- */

  private renderImage(ctx: CanvasRenderingContext2D, obj: ImageObject, unchanged?: boolean): void {
    const drawable = obj.bitmap || obj.imageElement;
    if (!drawable) return;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    const w = obj.width;
    const h = obj.height;

    // F8: Apply image filters via CSS filter string
    const hasFilters = obj.filters && (
      obj.filters.brightness !== 100 || obj.filters.contrast !== 100 ||
      obj.filters.saturation !== 100 || obj.filters.blur > 0 || obj.filters.hueRotate !== 0 ||
      (obj.filters.pixelate ?? 0) > 0 || (obj.filters.posterize ?? 0) > 0 ||
      obj.filters.invert || (obj.filters.noise ?? 0) > 0 || (obj.filters.emboss ?? 0) > 0
    );
    if (hasFilters && obj.filters) {
      const f = obj.filters;
      ctx.filter = [
        f.brightness !== 100 ? `brightness(${f.brightness}%)` : "",
        f.contrast !== 100 ? `contrast(${f.contrast}%)` : "",
        f.saturation !== 100 ? `saturate(${f.saturation}%)` : "",
        f.blur > 0 ? `blur(${f.blur}px)` : "",
        f.hueRotate !== 0 ? `hue-rotate(${f.hueRotate}deg)` : "",
      ].filter(Boolean).join(" ");
    }

    // DT-5: Use pre-scaled bitmap cache for display-resolution rendering
    // Include zoom and DPR in cache key so zoomed/HiDPI views get sharp bitmaps
    const f = obj.filters;
    const filterHash = hasFilters && f
      ? `|${f.brightness}|${f.contrast}|${f.saturation}|${f.blur}|${f.hueRotate}|${f.pixelate ?? 0}|${f.posterize ?? 0}|${f.invert ?? false}|${f.noise ?? 0}|${f.emboss ?? 0}`
      : "";
    const effectiveZoom = Math.round(this._zoom * 10) / 10;
    const eDpr = this.dpr * this._displayScale;
    const cropHash = obj.cropRect ? `|crop${obj.cropRect.x}|${obj.cropRect.y}|${obj.cropRect.width}|${obj.cropRect.height}` : "";
    const cacheKey = `${obj.id}|${Math.round(w)}|${Math.round(h)}|${eDpr}|${effectiveZoom}${filterHash}${cropHash}`;
    const cached = this._scaledBitmapCache.get(cacheKey);
    if (cached && unchanged) {
      ctx.drawImage(cached.canvas, -w / 2, -h / 2, w, h);
      if (hasFilters) ctx.filter = "none";
      return;
    }

    // Draw normally from original high-res source (with optional crop)
    if (obj.cropRect) {
      const nw = obj.naturalWidth || (drawable instanceof HTMLImageElement ? drawable.naturalWidth : w);
      const nh = obj.naturalHeight || (drawable instanceof HTMLImageElement ? drawable.naturalHeight : h);
      const sx = obj.cropRect.x * nw;
      const sy = obj.cropRect.y * nh;
      const sw = obj.cropRect.width * nw;
      const sh = obj.cropRect.height * nh;
      ctx.drawImage(drawable, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
    } else {
      ctx.drawImage(drawable, -w / 2, -h / 2, w, h);
    }

    // Reset filter
    if (hasFilters) ctx.filter = "none";

    // Image stroke border
    if (obj.stroke && obj.strokeWidth && obj.strokeWidth > 0) {
      ctx.strokeStyle = obj.stroke;
      ctx.lineWidth = obj.strokeWidth;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
    }

    // DT-5: Cache the rendered result at zoom-aware resolution for future frames
    // Items 11+12: Use multi-step downscale for sharp image reduction
    try {
      if (typeof OffscreenCanvas !== "undefined" && w > 0 && h > 0) {
        const cw = Math.min(Math.round(w * eDpr * this._zoom), 8192);
        const ch = Math.min(Math.round(h * eDpr * this._zoom), 8192);
        if (cw > 0 && ch > 0 && cw <= 8192 && ch <= 8192) {
          const srcW = drawable instanceof HTMLImageElement ? drawable.naturalWidth : (drawable as ImageBitmap).width;
          const srcH = drawable instanceof HTMLImageElement ? drawable.naturalHeight : (drawable as ImageBitmap).height;

          let oc: OffscreenCanvas;
          if (obj.cropRect) {
            const cnw = obj.naturalWidth || srcW;
            const cnh = obj.naturalHeight || srcH;
            oc = multiStepDownscale(
              drawable, srcW, srcH, cw, ch,
              obj.cropRect.x * cnw, obj.cropRect.y * cnh,
              obj.cropRect.width * cnw, obj.cropRect.height * cnh,
            );
          } else {
            oc = multiStepDownscale(drawable, srcW, srcH, cw, ch);
          }

          const octx = oc.getContext("2d")!;
          // P10: Conditional unsharp mask — only when significantly downscaled
          // Skip near-1:1 ratio (waste of CPU) and during interactions (lag-free dragging)
          const srcArea = (drawable instanceof HTMLImageElement ? drawable.naturalWidth * drawable.naturalHeight : w * h);
          const dstArea = cw * ch;
          const scaleRatio = dstArea / srcArea;
          if (scaleRatio < 0.4 && cw <= 2048 && ch <= 2048 && !this._interacting) {
            try {
              // Adaptive amount: stronger sharpening for more aggressive downscales
              const amount = scaleRatio < 0.15 ? 0.4 : scaleRatio < 0.25 ? 0.3 : 0.2;
              const imgData = octx.getImageData(0, 0, cw, ch);
              applyUnsharpMask(imgData.data, cw, ch, amount);
              octx.putImageData(imgData, 0, 0);
            } catch { /* security or perf — skip sharpening */ }
          }
          // Apply pixel-level filters (pixelate, posterize, invert, emboss, noise)
          if (obj.filters) {
            applyPixelFilters(octx as unknown as CanvasRenderingContext2D, cw, ch, obj.filters);
          }
          this._scaledBitmapCache.set(cacheKey, { canvas: oc, w: cw, h: ch });
          // Evict oldest entries if cache too large (max 20 images)
          if (this._scaledBitmapCache.size > 20) {
            const first = this._scaledBitmapCache.keys().next().value;
            if (first !== undefined) this._scaledBitmapCache.delete(first);
          }
        }
      }
    } catch { /* OffscreenCanvas not available */ }
  }

  /* ---- DT-3: Object hash for dirty tracking ---------------------- */

  private computeObjectHash(obj: DesignObject): string {
    // Fast hash based on transform + visual properties that affect rendering
    const base = `${obj.x}|${obj.y}|${obj.rotation}|${obj.scaleX}|${obj.scaleY}|${obj.width}|${obj.height}|${obj.zIndex}|${obj.opacity}|${obj.blendMode ?? ""}|${obj.skewX ?? 0}|${obj.skewY ?? 0}`;
    if (obj.type === "text") {
      const t = obj as TextObject;
      return `${base}|${t.text}|${t.fill}|${t.fontSize}|${t.fontFamily}|${t.arcRadius}|${t.warpType ?? ""}|${t.warpIntensity ?? ""}|${t.pathType ?? ""}|${t.pathAmplitude ?? ""}|${t.pathFrequency ?? ""}|${t.customPath ?? ""}`;
    }
    if (obj.type === "image") {
      const img = obj as ImageObject;
      const f = img.filters;
      const cr = img.cropRect;
      return `${base}|${img.src}${f ? `|${f.brightness}|${f.contrast}|${f.saturation}|${f.blur}|${f.hueRotate}` : ""}${cr ? `|crop${cr.x}|${cr.y}|${cr.width}|${cr.height}` : ""}|${img.stroke ?? ""}|${img.strokeWidth ?? 0}`;
    }
    if (obj.type === "shape") {
      const s = obj as ShapeObject;
      return `${base}|${s.shapeType}|${JSON.stringify(s.fill)}|${s.stroke}|${s.strokeWidth}|${s.cornerRadius}|${s.points}`;
    }
    return base;
  }

  /* ---- Selection chrome (delegated to SelectionRenderer) ---------- */
  /* ---- Snap guides (delegated to SelectionRenderer) -------------- */
  /* ---- B10: Snap-angle tooltip (delegated to SelectionRenderer) -- */

  /** Called by pointer interaction when rotation snaps to a cardinal angle. */
  showSnapAngle(label: string, pos: [number, number]): void {
    this._snapAngleLabel = label;
    this._snapAnglePos = pos;
    this.userDirty = true;

    if (this._snapAngleTimer) clearTimeout(this._snapAngleTimer);
    this._snapAngleTimer = setTimeout(() => {
      this._snapAngleLabel = null;
      this.userDirty = true;
      this._snapAngleTimer = null;
    }, 600);
  }

  clearSnapAngle(): void {
    this._snapAngleLabel = null;
    if (this._snapAngleTimer) {
      clearTimeout(this._snapAngleTimer);
      this._snapAngleTimer = null;
    }
  }

  /* ================================================================ *
   *  PUBLIC API — Object manipulation                                 *
   * ================================================================ */

  /* ---- T-shirt colour / side ------------------------------------- */

  setSideView(side: "front" | "back"): void {
    if (this.sideView === side) return;
    this.sideView = side;
    this._scaffoldCache = null;
    this.scaffoldDirty = true;
    this.markDirty();
    // Preload mockup for new side view if available
    if (this._mockupImages) {
      const url = this._mockupImages[`${side}|${this.tshirtColor.toLowerCase()}`];
      if (url) this.loadMockupImage(url);
    }
  }

  setTshirtColor(color: string): void {
    this.tshirtColor = color;
    this._scaffoldCache = null; // invalidate cache
    this.scaffoldDirty = true;
    // Preload mockup for the new color if available
    if (this._mockupImages) {
      const url = this._mockupImages[`${this.sideView}|${color.toLowerCase()}`];
      if (url) this.loadMockupImage(url);
    }
  }

  getTshirtColor(): string {
    return this.tshirtColor;
  }

  /* ---- Add text -------------------------------------------------- */

  addText(text = "Your text"): TextObject {
    const sz = this.getActiveSafezone();
    const fontSize = 24;
    const obj: TextObject = {
      id: uid(),
      type: "text",
      x: sz.x + sz.width / 2,
      y: sz.y + sz.height / 2,
      width: 0,  // will be measured
      height: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      zIndex: this.nextZIndex++,
      visible: true,
      locked: false,
      opacity: 1,
      text,
      fontFamily: "Inter, system-ui, sans-serif",
      fontSize,
      fill: "#1a1a1a",
      fontWeight: "normal",
      fontStyle: "normal",
      letterSpacing: 0,
      shadow: null,
      outline: null,
      textAlign: "center",
      arcRadius: 0,
    };

    // Measure text to set width/height
    this.measureText(obj);
    this.objects.push(obj);
    invalidateSpatialCache();
    this.selectObject(obj.id);
    this.userDirty = true;
    return obj;
  }

  /** Measure and update a text object's width/height. */
  measureText(obj: TextObject): void {
    const ctx = this.userCtx;
    const style = `${obj.fontStyle} ${obj.fontWeight} ${obj.fontSize}px ${obj.fontFamily}`;
    ctx.font = style;

    // Apply letter spacing for accurate measurement (must match rendering)
    const prevLetterSpacing = (ctx as any).letterSpacing;
    if (obj.letterSpacing && obj.letterSpacing !== 0) {
      (ctx as any).letterSpacing = `${obj.letterSpacing}px`;
    } else {
      (ctx as any).letterSpacing = "0px";
    }

    // Apply text transform before measuring so bounding box matches rendered text
    let displayText = obj.text;
    if (obj.textTransform && obj.textTransform !== "none") {
      switch (obj.textTransform) {
        case "uppercase": displayText = displayText.toUpperCase(); break;
        case "lowercase": displayText = displayText.toLowerCase(); break;
        case "capitalize": displayText = displayText.replace(/\b\w/g, (c) => c.toUpperCase()); break;
      }
    }

    const lines = displayText.split("\n");
    let maxWidth = 0;
    let maxAscent = 0;
    let maxDescent = 0;
    // Include letter spacing in cache key so different spacings don't collide
    const cacheStyle = obj.letterSpacing ? `${style}|ls${obj.letterSpacing}` : style;
    for (const line of lines) {
      const m = ctx.measureText(line);
      const w = this.measureTextCached(ctx, line, cacheStyle);
      maxWidth = Math.max(maxWidth, w);
      // Item 4: Use actualBoundingBox for precise ascender/descender measurement
      // This prevents clipping of characters like g, y, p, j, Q
      if (m.actualBoundingBoxAscent !== undefined) {
        maxAscent = Math.max(maxAscent, m.actualBoundingBoxAscent);
        maxDescent = Math.max(maxDescent, m.actualBoundingBoxDescent);
      }
    }

    // Restore previous letter spacing
    (ctx as any).letterSpacing = prevLetterSpacing ?? "0px";

    const lineHeight = obj.fontSize * (obj.lineHeight ?? 1.25);
    // Item 4: Add ascent/descent padding so descenders aren't clipped
    const verticalPad = maxAscent > 0 ? Math.max(0, (maxAscent + maxDescent) - obj.fontSize) : 0;
    let finalWidth = maxWidth + 4; // small padding
    let finalHeight = lines.length * lineHeight + verticalPad;

    // Expand bounding box for curved text
    if (obj.arcRadius && obj.arcRadius !== 0) {
      const radius = Math.abs(obj.arcRadius);
      const totalAngle = maxWidth / radius;
      // Arc chord width
      const arcWidth = 2 * radius * Math.sin(Math.min(totalAngle / 2, Math.PI));
      // Arc sagitta height
      const arcHeight = radius * (1 - Math.cos(Math.min(totalAngle / 2, Math.PI)));
      finalWidth = Math.max(finalWidth, arcWidth + 4);
      finalHeight = Math.max(finalHeight, arcHeight + obj.fontSize);
    }

    obj.width = finalWidth;
    obj.height = finalHeight;
  }

  /** DT-2: Cached text width measurement (delegated to TextRenderer) */
  private measureTextCached(ctx: CanvasRenderingContext2D, text: string, fontStyle: string): number {
    return _measureTextCached(ctx, text, fontStyle, this._textMeasureCache, this._textMeasureCacheLimit);
  }

  /* ---- Add image ------------------------------------------------- */

  /** P5: Get or create a cached ImageBitmap, evicting oldest when over budget. */
  private cacheBitmap(src: string, bitmap: ImageBitmap): void {
    const byteSize = bitmap.width * bitmap.height * 4; // RGBA estimate
    this._bitmapCache.set(src, { bitmap, byteSize, lastUsed: performance.now() });
    this.evictBitmapCache();
  }

  private getCachedBitmap(src: string): ImageBitmap | null {
    const entry = this._bitmapCache.get(src);
    if (!entry) return null;
    entry.lastUsed = performance.now();
    return entry.bitmap;
  }

  private evictBitmapCache(): void {
    let total = 0;
    for (const e of this._bitmapCache.values()) total += e.byteSize;
    if (total <= this._bitmapCacheBudget) return;

    // Sort by lastUsed ascending (oldest first) and evict
    const sorted = [...this._bitmapCache.entries()].sort((a, b) => a[1].lastUsed - b[1].lastUsed);
    for (const [key, entry] of sorted) {
      if (total <= this._bitmapCacheBudget) break;
      entry.bitmap.close();
      this._bitmapCache.delete(key);
      total -= entry.byteSize;
    }
  }

  async addImage(src: string, _fileName: string): Promise<ImageObject> {
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Image load failed"));
      img.src = src;
    });

    const sz = this.getActiveSafezone();
    const maxW = sz.width - 10;
    const maxH = sz.height - 10;
    const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight, 1);

    // P5: Check LRU bitmap cache first
    const cachedBitmap = this.getCachedBitmap(src);

    // P4: Add object immediately with imageElement (renders fine without bitmap)
    const obj: ImageObject = {
      id: uid(),
      type: "image",
      x: sz.x + sz.width / 2,
      y: sz.y + sz.height / 2,
      width: img.naturalWidth * scale,
      height: img.naturalHeight * scale,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      zIndex: this.nextZIndex++,
      visible: true,
      locked: false,
      opacity: 1,
      src,
      bitmap: cachedBitmap,
      imageElement: img,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
    };

    this.objects.push(obj);
    invalidateSpatialCache();
    this.selectObject(obj.id);
    this.userDirty = true;

    // P4+P5: Async bitmap upgrade with LRU cache
    if (!cachedBitmap) {
      createImageBitmap(img).then((bitmap) => {
        obj.bitmap = bitmap;
        this.cacheBitmap(src, bitmap);
        this.userDirty = true;
      }).catch(() => { /* imageElement fallback already in place */ });
    }

    return obj;
  }

  /* ---- C8: Background removal ------------------------------------- */

  /**
   * Remove background from selected image using chroma/luma keying.
   * Samples the corner pixels to detect background color, then makes
   * similar pixels transparent with edge feathering.
   *
   * @param tolerance - Color distance threshold (0-100). Default 30.
   * @param feather   - Edge feather radius in pixels. Default 2.
   */
  async removeBackground(tolerance = 30, feather = 2): Promise<void> {
    const sel = this.getSelectedObject();
    if (!sel || sel.type !== "image") return;
    const imgObj = sel as ImageObject;
    const imgEl = imgObj.imageElement;
    if (!imgEl) return;

    const w = imgObj.naturalWidth;
    const h = imgObj.naturalHeight;

    // P6: Use pooled canvas
    const canvas = acquireCanvas(w, h);
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(imgEl, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    // Sample background color from corners (average of 4 corner 5x5 patches)
    const sample = (sx: number, sy: number) => {
      let r = 0, g = 0, b = 0, count = 0;
      for (let dy = 0; dy < 5; dy++) {
        for (let dx = 0; dx < 5; dx++) {
          const px = Math.min(w - 1, Math.max(0, sx + dx));
          const py = Math.min(h - 1, Math.max(0, sy + dy));
          const i = (py * w + px) * 4;
          r += d[i]; g += d[i + 1]; b += d[i + 2]; count++;
        }
      }
      return [r / count, g / count, b / count];
    };

    const corners = [sample(0, 0), sample(w - 5, 0), sample(0, h - 5), sample(w - 5, h - 5)];
    const bgR = corners.reduce((s, c) => s + c[0], 0) / 4;
    const bgG = corners.reduce((s, c) => s + c[1], 0) / 4;
    const bgB = corners.reduce((s, c) => s + c[2], 0) / 4;

    const tolSq = (tolerance * 2.55) * (tolerance * 2.55); // scale to 0-255 range

    // First pass: compute alpha based on color distance from background
    const alphaMap = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const pi = i * 4;
      const dr = d[pi] - bgR;
      const dg = d[pi + 1] - bgG;
      const db = d[pi + 2] - bgB;
      const distSq = dr * dr + dg * dg + db * db;
      alphaMap[i] = distSq < tolSq ? 0 : distSq < tolSq * 2 ? (distSq - tolSq) / tolSq : 1;
    }

    // Second pass: edge feathering (box blur on alpha)
    if (feather > 0) {
      const blurred = new Float32Array(alphaMap);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let sum = 0, count = 0;
          for (let fy = -feather; fy <= feather; fy++) {
            for (let fx = -feather; fx <= feather; fx++) {
              const nx = x + fx, ny = y + fy;
              if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
                sum += alphaMap[ny * w + nx];
                count++;
              }
            }
          }
          blurred[y * w + x] = sum / count;
        }
      }
      alphaMap.set(blurred);
    }

    // Apply alpha
    for (let i = 0; i < w * h; i++) {
      d[i * 4 + 3] = Math.round(alphaMap[i] * 255);
    }

    ctx.putImageData(imgData, 0, 0);
    const blob = await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b!), "image/png")
    );
    const dataUrl = canvas.toDataURL("image/png");
    releaseCanvas(canvas); // P6: return to pool

    // Update the image object with transparent version
    const newImg = new Image();
    newImg.crossOrigin = "anonymous";
    await new Promise<void>((resolve) => {
      newImg.onload = () => resolve();
      newImg.src = dataUrl;
    });

    imgObj.src = dataUrl;
    imgObj.imageElement = newImg;
    imgObj.bitmap = null;

    // Async bitmap upgrade
    createImageBitmap(newImg).then((bmp) => {
      imgObj.bitmap = bmp;
      this.cacheBitmap(dataUrl, bmp);
      this.userDirty = true;
    }).catch(() => {});

    this.userDirty = true;
    this.onModified?.();
  }

  /* ---- C10: Text-to-path (rasterize text to image) ---------------- */

  /**
   * Convert selected text object to a rasterized image.
   * This allows applying image filters, clipping masks, and boolean ops to text.
   * The original text is replaced with a high-resolution PNG image object.
   */
  async textToPath(): Promise<void> {
    const sel = this.getSelectedObject();
    if (!sel || sel.type !== "text") return;
    const textObj = sel as TextObject;

    // Render text to offscreen canvas at 4x resolution for quality
    const scale = 4;
    const cw = Math.ceil(textObj.width * textObj.scaleX * scale) + 8;
    const ch = Math.ceil(textObj.height * textObj.scaleY * scale) + 8;
    if (cw <= 0 || ch <= 0) return;

    const canvas = acquireCanvas(cw, ch);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(scale, scale);
    ctx.translate(cw / (2 * scale), ch / (2 * scale));
    ctx.scale(textObj.scaleX, textObj.scaleY);
    _renderTextObject(ctx, textObj);

    const dataUrl = canvas.toDataURL("image/png");
    releaseCanvas(canvas);

    // Create image object at same position
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.src = dataUrl;
    });

    const imgObj: ImageObject = {
      id: uid(),
      type: "image",
      x: textObj.x,
      y: textObj.y,
      width: textObj.width * textObj.scaleX,
      height: textObj.height * textObj.scaleY,
      scaleX: 1,
      scaleY: 1,
      rotation: textObj.rotation,
      zIndex: textObj.zIndex,
      visible: true,
      locked: false,
      opacity: textObj.opacity,
      src: dataUrl,
      bitmap: null,
      imageElement: img,
      naturalWidth: cw,
      naturalHeight: ch,
      skewX: textObj.skewX,
      skewY: textObj.skewY,
    };

    // Async bitmap
    createImageBitmap(img).then((bmp) => {
      imgObj.bitmap = bmp;
      this.cacheBitmap(dataUrl, bmp);
      this.userDirty = true;
    }).catch(() => {});

    // Replace text with image
    this.objects = this.objects.filter((o) => o.id !== textObj.id);
    this.objects.push(imgObj);
    invalidateSpatialCache();
    this.selectObject(imgObj.id);
    this.userDirty = true;
    this.onModified?.();
  }

  /* ---- Add shape ------------------------------------------------- */

  addShape(shapeType: ShapeType, options?: Partial<Pick<ShapeObject, "fill" | "stroke" | "strokeWidth" | "cornerRadius" | "width" | "height" | "svgPath">>): ShapeObject {
    const sz = this.getActiveSafezone();
    const defaultSize = shapeType === "line" || shapeType === "arrow" ? { w: 150, h: 4 } : { w: 100, h: 100 };
    const obj: ShapeObject = {
      id: uid(),
      type: "shape",
      x: sz.x + sz.width / 2,
      y: sz.y + sz.height / 2,
      width: options?.width ?? defaultSize.w,
      height: options?.height ?? defaultSize.h,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      zIndex: this.nextZIndex++,
      visible: true,
      locked: false,
      opacity: 1,
      shapeType,
      fill: options?.fill ?? "#4f46e5",
      stroke: options?.stroke ?? "",
      strokeWidth: options?.strokeWidth ?? 0,
      cornerRadius: options?.cornerRadius ?? 0,
      points: 5,
      arrowHead: shapeType === "arrow" ? "end" : "none",
      svgPath: options?.svgPath,
    };
    this.objects.push(obj);
    invalidateSpatialCache();
    this.selectObject(obj.id);
    this.userDirty = true;
    return obj;
  }

  /** F11/F10: Add a pre-built object directly (for paste/clipart). */
  addObjectDirect(obj: DesignObject): void {
    obj.zIndex = this.nextZIndex++;
    this.objects.push(obj);
    invalidateSpatialCache();
    if (obj.type === "text") this.measureText(obj as TextObject);
    this.selectObject(obj.id);
    this.userDirty = true;
  }

  /* ---- Selection ------------------------------------------------- */

  selectObject(id: string | null): void {
    this.selectedId = id;
    this.selectedIds.clear();
    if (id) {
      this.selectedIds.add(id);
      // Auto-select all objects in the same group
      const obj = this.objects.find((o) => o.id === id);
      if (obj?.groupId) {
        for (const o of this.objects) {
          if (o.groupId === obj.groupId) this.selectedIds.add(o.id);
        }
      }
    }
    const obj = id ? this.objects.find((o) => o.id === id) ?? null : null;
    this.onSelectionChange?.(id, obj);
    this.userDirty = true;
  }

  /** Toggle an object in the multi-selection (Shift+Click). */
  toggleSelection(id: string): void {
    if (this.selectedIds.has(id)) {
      this.selectedIds.delete(id);
    } else {
      this.selectedIds.add(id);
    }
    // Primary selectedId = first item or null
    if (this.selectedIds.size === 0) {
      this.selectedId = null;
      this.onSelectionChange?.(null, null);
    } else if (this.selectedIds.size === 1) {
      const singleId = [...this.selectedIds][0];
      this.selectedId = singleId;
      this.onSelectionChange?.(singleId, this.objects.find(o => o.id === singleId) ?? null);
    } else {
      this.selectedId = [...this.selectedIds][0];
      // For multi-select, report primary object
      this.onSelectionChange?.(this.selectedId, this.objects.find(o => o.id === this.selectedId) ?? null);
    }
    this.userDirty = true;
  }

  /** Select all visible, unlocked objects. */
  selectAll(): void {
    this.selectedIds.clear();
    for (const obj of this.objects) {
      if (obj.visible && !obj.locked) this.selectedIds.add(obj.id);
    }
    if (this.selectedIds.size > 0) {
      this.selectedId = [...this.selectedIds][0];
      this.onSelectionChange?.(this.selectedId, this.objects.find(o => o.id === this.selectedId) ?? null);
    }
    this.userDirty = true;
  }

  getSelectedId(): string | null {
    return this.selectedId;
  }

  getSelectedIds(): Set<string> {
    return this.selectedIds;
  }

  getSelectedObjects(): DesignObject[] {
    return this.objects.filter(o => this.selectedIds.has(o.id));
  }

  isMultiSelected(): boolean {
    return this.selectedIds.size > 1;
  }

  getSelectedObject(): DesignObject | null {
    if (!this.selectedId) return null;
    return this.objects.find((o) => o.id === this.selectedId) ?? null;
  }

  clearSelection(): void {
    this.selectObject(null);
    this.snapGuides = [];
    this._marquee = null;
  }

  /* ---- Marquee selection ----------------------------------------- */

  setMarquee(x1: number, y1: number, x2: number, y2: number): void {
    this._marquee = { x1, y1, x2, y2 };
    this.userDirty = true;
  }

  commitMarquee(): void {
    if (!this._marquee) return;
    const { x1, y1, x2, y2 } = this._marquee;
    const left = Math.min(x1, x2);
    const right = Math.max(x1, x2);
    const top = Math.min(y1, y2);
    const bottom = Math.max(y1, y2);

    this.selectedIds.clear();
    for (const obj of this.objects) {
      if (!obj.visible || obj.locked) continue;
      // Check if object center is within marquee
      if (obj.x >= left && obj.x <= right && obj.y >= top && obj.y <= bottom) {
        this.selectedIds.add(obj.id);
      }
    }
    if (this.selectedIds.size > 0) {
      this.selectedId = [...this.selectedIds][0];
      this.onSelectionChange?.(this.selectedId, this.objects.find(o => o.id === this.selectedId) ?? null);
    } else {
      this.selectedId = null;
      this.onSelectionChange?.(null, null);
    }
    this._marquee = null;
    this.userDirty = true;
  }

  /** Move all selected objects by delta. */
  moveSelectedObjects(dx: number, dy: number): void {
    for (const id of this.selectedIds) {
      const obj = this.objects.find(o => o.id === id);
      if (obj) {
        obj.x += dx;
        obj.y += dy;
      }
    }
    this.userDirty = true;
  }

  /** Group selected objects: record a group id on each. */
  groupSelected(): string | null {
    if (this.selectedIds.size < 2) return null;
    const groupId = uid();
    for (const id of this.selectedIds) {
      const obj = this.objects.find(o => o.id === id);
      if (obj) (obj as any).groupId = groupId;
    }
    this.userDirty = true;
    return groupId;
  }

  /** Ungroup: remove groupId from ALL objects sharing the same group as any selected object. */
  ungroupSelected(): void {
    // Collect all groupIds from selected objects
    const groupIds = new Set<string>();
    for (const id of this.selectedIds) {
      const obj = this.objects.find(o => o.id === id);
      if (obj?.groupId) groupIds.add(obj.groupId);
    }
    // Also check primary selection
    if (this.selectedId) {
      const obj = this.objects.find(o => o.id === this.selectedId);
      if (obj?.groupId) groupIds.add(obj.groupId);
    }
    // Clear groupId on ALL objects that belong to any of these groups
    if (groupIds.size > 0) {
      for (const obj of this.objects) {
        if (obj.groupId && groupIds.has(obj.groupId)) {
          delete (obj as any).groupId;
        }
      }
    }
    this.userDirty = true;
  }

  /** Select all objects in the same group as the given object. */
  selectGroup(objectId: string): void {
    const obj = this.objects.find(o => o.id === objectId);
    if (!obj || !(obj as any).groupId) return;
    const gid = (obj as any).groupId;
    this.selectedIds.clear();
    for (const o of this.objects) {
      if ((o as any).groupId === gid) this.selectedIds.add(o.id);
    }
    this.selectedId = objectId;
    this.onSelectionChange?.(objectId, obj);
    this.userDirty = true;
  }

  /** Get the active safezone rectangle (public API for validation). */
  getSafezone(): Rect {
    return this.getActiveSafezone();
  }

  /** Delete all selected objects. */
  deleteAllSelected(): void {
    if (this.selectedIds.size === 0) return;
    for (const id of this.selectedIds) {
      this.invalidateObjectCaches(id);
    }
    this.objects = this.objects.filter(o => !this.selectedIds.has(o.id));
    this.selectedIds.clear();
    this.selectedId = null;
    this.onSelectionChange?.(null, null);
    this.userDirty = true;
  }

  /** Compute the bounding box of all selected objects. */
  getMultiSelectionBounds(): { x: number; y: number; width: number; height: number } | null {
    const selected = this.getSelectedObjects();
    if (selected.length === 0) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const obj of selected) {
      const hw = (obj.width * obj.scaleX) / 2;
      const hh = (obj.height * obj.scaleY) / 2;
      minX = Math.min(minX, obj.x - hw);
      maxX = Math.max(maxX, obj.x + hw);
      minY = Math.min(minY, obj.y - hh);
      maxY = Math.max(maxY, obj.y + hh);
    }
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
  }

  /* ---- Delete ----------------------------------------------------- */

  deleteSelected(): void {
    if (this.selectedIds.size > 1) {
      this.deleteAllSelected();
      return;
    }
    if (!this.selectedId) return;
    this.invalidateObjectCaches(this.selectedId);
    this.objects = this.objects.filter((o) => o.id !== this.selectedId);
    this.selectedId = null;
    this.selectedIds.clear();
    this.onSelectionChange?.(null, null);
    this.userDirty = true;
  }

  deleteObject(id: string): void {
    // Item 25: Close ImageBitmap to free GPU memory before removing
    const obj = this.objects.find((o) => o.id === id);
    if (obj?.type === "image") {
      const imgObj = obj as ImageObject;
      if (imgObj.bitmap) { imgObj.bitmap.close(); imgObj.bitmap = null; }
    }
    this._objectRenderCache.delete(id);
    this._objectHashes.delete(id);
    this.invalidateObjectCaches(id);
    this.objects = this.objects.filter((o) => o.id !== id);
    if (this.selectedId === id) {
      this.selectedId = null;
      this.onSelectionChange?.(null, null);
    }
    this.userDirty = true;
  }

  /* ---- C5: Clipping mask management -------------------------------- */

  /** Set a shape as clipping mask for an image. */
  setClipMask(imageId: string, shapeId: string): void {
    const img = this.objects.find((o) => o.id === imageId && o.type === "image") as ImageObject | undefined;
    const shape = this.objects.find((o) => o.id === shapeId && o.type === "shape");
    if (!img || !shape) return;
    img.clipMaskId = shapeId;
    this.userDirty = true;
  }

  /** Remove clipping mask from an image. */
  removeClipMask(imageId: string): void {
    const img = this.objects.find((o) => o.id === imageId && o.type === "image") as ImageObject | undefined;
    if (!img) return;
    img.clipMaskId = undefined;
    this.userDirty = true;
  }

  /** Get available shapes that can be used as clip masks. */
  getAvailableClipShapes(): Array<{ id: string; type: string; shapeType?: string }> {
    return this.objects
      .filter((o) => o.type === "shape" && o.visible)
      .map((o) => ({ id: o.id, type: o.type, shapeType: (o as ShapeObject).shapeType }));
  }

  /* ---- Layer ordering --------------------------------------------- */

  bringForward(): void {
    const sel = this.getSelectedObject();
    if (!sel) return;
    const sorted = [...this.objects].sort((a, b) => a.zIndex - b.zIndex);
    const idx = sorted.findIndex((o) => o.id === sel.id);
    if (idx < sorted.length - 1) {
      const above = sorted[idx + 1];
      const tmp = sel.zIndex;
      sel.zIndex = above.zIndex;
      above.zIndex = tmp;
      if (sel.zIndex === above.zIndex) sel.zIndex++;
    }
    this.userDirty = true;
  }

  sendBackward(): void {
    const sel = this.getSelectedObject();
    if (!sel) return;
    const sorted = [...this.objects].sort((a, b) => a.zIndex - b.zIndex);
    const idx = sorted.findIndex((o) => o.id === sel.id);
    if (idx > 0) {
      const below = sorted[idx - 1];
      const tmp = sel.zIndex;
      sel.zIndex = below.zIndex;
      below.zIndex = tmp;
      if (sel.zIndex === below.zIndex) sel.zIndex--;
    }
    this.userDirty = true;
  }

  bringToFront(): void {
    const sel = this.getSelectedObject();
    if (!sel) return;
    const maxZ = Math.max(...this.objects.map((o) => o.zIndex));
    sel.zIndex = maxZ + 1;
    this.userDirty = true;
  }

  sendToBack(): void {
    const sel = this.getSelectedObject();
    if (!sel) return;
    const minZ = Math.min(...this.objects.map((o) => o.zIndex));
    sel.zIndex = minZ - 1;
    this.userDirty = true;
  }

  toggleVisibility(id: string): void {
    const obj = this.objects.find((o) => o.id === id);
    if (obj) {
      obj.visible = !obj.visible;
      this.userDirty = true;
    }
  }

  deleteById(id: string): void {
    this.invalidateObjectCaches(id);
    this.objects = this.objects.filter((o) => o.id !== id);
    if (this.selectedId === id) {
      this.selectedId = null;
      this.onSelectionChange?.(null, null);
    }
    this.userDirty = true;
  }

  /** DT-3/DT-5: Invalidate per-object caches when an object is removed or changed */
  private invalidateObjectCaches(id: string): void {
    this._objectHashes.delete(id);
    // Clear any scaled bitmap cache entries for this object
    for (const key of this._scaledBitmapCache.keys()) {
      if (key.startsWith(`${id}|`)) {
        this._scaledBitmapCache.delete(key);
      }
    }
    // Invalidate spatial index so hit-testing finds updated/new objects
    invalidateSpatialCache();
  }

  /* ---- Object updates --------------------------------------------- */

  updateObject(id: string, props: Partial<DesignObject>): void {
    const obj = this.objects.find((o) => o.id === id);
    if (!obj) return;
    Object.assign(obj, props);
    if (obj.type === "text") this.measureText(obj as TextObject);
    this.userDirty = true;
  }

  /** Dimensional text props that require re-measurement. */
  private static readonly TEXT_MEASURE_KEYS: ReadonlySet<string> = new Set([
    "text", "fontFamily", "fontSize", "fontWeight", "fontStyle", "letterSpacing", "arcRadius",
    "pathType", "pathAmplitude", "pathFrequency", "customPath",
  ]);

  updateTextProps(id: string, props: Partial<Omit<TextObject, "id" | "type">>): void {
    const obj = this.objects.find((o) => o.id === id);
    if (!obj || obj.type !== "text") return;

    // A5: Only re-measure if a dimensional property changed
    const needsMeasure = Object.keys(props).some((k) =>
      CanvasEngine.TEXT_MEASURE_KEYS.has(k),
    );

    Object.assign(obj, props);
    if (needsMeasure) this.measureText(obj as TextObject);
    this.userDirty = true;
  }

  getObject(id: string): DesignObject | undefined {
    return this.objects.find((o) => o.id === id);
  }

  getObjects(): DesignObject[] {
    return this.objects;
  }

  /* ---- Move / resize / rotate ------------------------------------- */

  moveObject(id: string, x: number, y: number): void {
    const obj = this.objects.find((o) => o.id === id);
    if (!obj) return;
    obj.x = x;
    obj.y = y;
    this.userDirty = true;
  }

  resizeObject(id: string, scaleX: number, scaleY: number): void {
    const obj = this.objects.find((o) => o.id === id);
    if (!obj) return;
    obj.scaleX = Math.max(0.05, scaleX);
    obj.scaleY = Math.max(0.05, scaleY);
    // DT-5: Invalidate scaled bitmap cache on resize
    this.invalidateObjectCaches(id);
    this.userDirty = true;
  }

  rotateObject(id: string, rotation: number): void {
    const obj = this.objects.find((o) => o.id === id);
    if (!obj) return;
    obj.rotation = rotation;
    this.userDirty = true;
  }

  /* ---- Safezone clamping ----------------------------------------- */

  clampToSafezone(obj: DesignObject): void {
    const aabb = getAABB(obj);
    const sz = this.getActiveSafezone();

    if (aabb.x < sz.x) obj.x += sz.x - aabb.x;
    if (aabb.y < sz.y) obj.y += sz.y - aabb.y;

    const aabb2 = getAABB(obj);
    if (aabb2.x + aabb2.width > sz.x + sz.width)
      obj.x -= (aabb2.x + aabb2.width) - (sz.x + sz.width);
    if (aabb2.y + aabb2.height > sz.y + sz.height)
      obj.y -= (aabb2.y + aabb2.height) - (sz.y + sz.height);
  }

  clampScaleToSafezone(obj: DesignObject): void {
    const sz = this.getActiveSafezone();
    const aabb = getAABB(obj);

    if (
      aabb.width > sz.width || aabb.height > sz.height ||
      aabb.x < sz.x || aabb.y < sz.y ||
      aabb.x + aabb.width > sz.x + sz.width ||
      aabb.y + aabb.height > sz.y + sz.height
    ) {
      const maxSx = sz.width / obj.width;
      const maxSy = sz.height / obj.height;
      const maxScale = Math.min(maxSx, maxSy);
      if (obj.scaleX > maxScale) obj.scaleX = maxScale;
      if (obj.scaleY > maxScale) obj.scaleY = maxScale;
      this.clampToSafezone(obj);
    }
  }

  /* ---- Snap guides ----------------------------------------------- */

  computeSnapGuides(obj: DesignObject): { dx: number; dy: number } {
    // DT-1: Throttle snap guide calculations for performance during rapid pointer moves
    const now = performance.now();
    if (now - this._lastSnapTime < this._snapThrottleMs && this.snapGuides.length > 0) {
      // Return last computed snap deltas instead of recomputing
      return this._lastSnapResult;
    }
    this._lastSnapTime = now;

    // Item 11: Zoom-adaptive snap threshold
    const SNAP_THRESHOLD = getSnapThreshold(this._zoom);
    const sz = this.getActiveSafezone();
    const centerX = sz.x + sz.width / 2;
    const centerY = sz.y + sz.height / 2;
    const guides: SnapGuide[] = [];
    let dx = 0;
    let dy = 0;

    // Snap to horizontal centre
    if (Math.abs(obj.x - centerX) < SNAP_THRESHOLD) {
      guides.push({ axis: "x", position: centerX });
      dx = centerX - obj.x;
    }

    // Snap to vertical centre
    if (Math.abs(obj.y - centerY) < SNAP_THRESHOLD) {
      guides.push({ axis: "y", position: centerY });
      dy = centerY - obj.y;
    }

    // Snap to safezone edges
    const aabb = getAABB(obj);
    if (Math.abs(aabb.x - sz.x) < SNAP_THRESHOLD) {
      guides.push({ axis: "x", position: sz.x });
      dx = sz.x - aabb.x;
    }
    if (Math.abs(aabb.x + aabb.width - (sz.x + sz.width)) < SNAP_THRESHOLD) {
      guides.push({ axis: "x", position: sz.x + sz.width });
      dx = (sz.x + sz.width) - (aabb.x + aabb.width);
    }
    if (Math.abs(aabb.y - sz.y) < SNAP_THRESHOLD) {
      guides.push({ axis: "y", position: sz.y });
      dy = sz.y - aabb.y;
    }
    if (Math.abs(aabb.y + aabb.height - (sz.y + sz.height)) < SNAP_THRESHOLD) {
      guides.push({ axis: "y", position: sz.y + sz.height });
      dy = (sz.y + sz.height) - (aabb.y + aabb.height);
    }

    // #8: Snap to ruler guides
    for (const guide of this._rulerGuides) {
      if (guide.axis === "x" && !dx) {
        if (Math.abs(obj.x - guide.position) < SNAP_THRESHOLD) {
          guides.push({ axis: "x", position: guide.position });
          dx = guide.position - obj.x;
        } else if (Math.abs(aabb.x - guide.position) < SNAP_THRESHOLD) {
          guides.push({ axis: "x", position: guide.position });
          dx = guide.position - aabb.x;
        } else if (Math.abs(aabb.x + aabb.width - guide.position) < SNAP_THRESHOLD) {
          guides.push({ axis: "x", position: guide.position });
          dx = guide.position - (aabb.x + aabb.width);
        }
      }
      if (guide.axis === "y" && !dy) {
        if (Math.abs(obj.y - guide.position) < SNAP_THRESHOLD) {
          guides.push({ axis: "y", position: guide.position });
          dy = guide.position - obj.y;
        } else if (Math.abs(aabb.y - guide.position) < SNAP_THRESHOLD) {
          guides.push({ axis: "y", position: guide.position });
          dy = guide.position - aabb.y;
        } else if (Math.abs(aabb.y + aabb.height - guide.position) < SNAP_THRESHOLD) {
          guides.push({ axis: "y", position: guide.position });
          dy = guide.position - (aabb.y + aabb.height);
        }
      }
    }

    // F4: Object-to-object snapping (P3: spatial query for nearby objects only)
    const snapRange = 200;
    const snapTree = new QuadTree<DesignObject>({ x: -500, y: -500, w: 1500, h: 1700 });
    for (const o of this.objects) {
      if (o.id === obj.id || !o.visible || this.selectedIds.has(o.id)) continue;
      const b = getAABB(o);
      snapTree.insert(o, { x: b.x, y: b.y, w: b.width, h: b.height });
    }
    const nearby = snapTree.query({
      x: aabb.x - snapRange, y: aabb.y - snapRange,
      w: aabb.width + snapRange * 2, h: aabb.height + snapRange * 2,
    });

    for (const other of nearby) {
      const otherAabb = getAABB(other);

      // Snap to other object's center
      if (!dx && Math.abs(obj.x - other.x) < SNAP_THRESHOLD) {
        guides.push({ axis: "x", position: other.x });
        dx = other.x - obj.x;
      }
      if (!dy && Math.abs(obj.y - other.y) < SNAP_THRESHOLD) {
        guides.push({ axis: "y", position: other.y });
        dy = other.y - obj.y;
      }

      // Snap to other object's edges
      const objLeft = aabb.x + dx;
      const objRight = aabb.x + aabb.width + dx;
      const objTop = aabb.y + dy;
      const objBottom = aabb.y + aabb.height + dy;
      const otherLeft = otherAabb.x;
      const otherRight = otherAabb.x + otherAabb.width;
      const otherTop = otherAabb.y;
      const otherBottom = otherAabb.y + otherAabb.height;

      // Left edge to right edge / left to left / right to right
      if (!dx) {
        if (Math.abs(objLeft - otherRight) < SNAP_THRESHOLD) {
          guides.push({ axis: "x", position: otherRight });
          dx = otherRight - aabb.x;
        } else if (Math.abs(objLeft - otherLeft) < SNAP_THRESHOLD) {
          guides.push({ axis: "x", position: otherLeft });
          dx = otherLeft - aabb.x;
        } else if (Math.abs(objRight - otherRight) < SNAP_THRESHOLD) {
          guides.push({ axis: "x", position: otherRight });
          dx = otherRight - (aabb.x + aabb.width);
        } else if (Math.abs(objRight - otherLeft) < SNAP_THRESHOLD) {
          guides.push({ axis: "x", position: otherLeft });
          dx = otherLeft - (aabb.x + aabb.width);
        }
      }

      // Top edge to bottom edge / top to top / bottom to bottom
      if (!dy) {
        if (Math.abs(objTop - otherBottom) < SNAP_THRESHOLD) {
          guides.push({ axis: "y", position: otherBottom });
          dy = otherBottom - aabb.y;
        } else if (Math.abs(objTop - otherTop) < SNAP_THRESHOLD) {
          guides.push({ axis: "y", position: otherTop });
          dy = otherTop - aabb.y;
        } else if (Math.abs(objBottom - otherBottom) < SNAP_THRESHOLD) {
          guides.push({ axis: "y", position: otherBottom });
          dy = otherBottom - (aabb.y + aabb.height);
        } else if (Math.abs(objBottom - otherTop) < SNAP_THRESHOLD) {
          guides.push({ axis: "y", position: otherTop });
          dy = otherTop - (aabb.y + aabb.height);
        }
      }
    }

    // Equal-spacing detection: when dragged object sits between two others with equal gaps, show distance labels
    // P3: Reuse nearby spatial query results instead of scanning all objects
    const finalAabb = { x: aabb.x + dx, y: aabb.y + dy, width: aabb.width, height: aabb.height };
    const others = nearby.map((o) => ({ obj: o, aabb: getAABB(o) }));

    // Check horizontal equal spacing (objects arranged left-to-right)
    for (let i = 0; i < others.length; i++) {
      const a = others[i];
      // Gap between a's right edge and dragged object's left edge
      const gapLeft = finalAabb.x - (a.aabb.x + a.aabb.width);
      if (gapLeft < 0 || gapLeft > 200) continue;
      for (let j = 0; j < others.length; j++) {
        if (j === i) continue;
        const b = others[j];
        // Gap between dragged object's right edge and b's left edge
        const gapRight = b.aabb.x - (finalAabb.x + finalAabb.width);
        if (gapRight < 0 || gapRight > 200) continue;
        if (Math.abs(gapLeft - gapRight) < SNAP_THRESHOLD) {
          const midY = finalAabb.y + finalAabb.height / 2;
          guides.push({
            axis: "x",
            position: a.aabb.x + a.aabb.width + gapLeft / 2,
            distanceLabel: { text: `${Math.round(gapLeft)}px`, x: a.aabb.x + a.aabb.width + gapLeft / 2, y: midY },
          });
          guides.push({
            axis: "x",
            position: finalAabb.x + finalAabb.width + gapRight / 2,
            distanceLabel: { text: `${Math.round(gapRight)}px`, x: finalAabb.x + finalAabb.width + gapRight / 2, y: midY },
          });
        }
      }
    }

    // Check vertical equal spacing (objects arranged top-to-bottom)
    for (let i = 0; i < others.length; i++) {
      const a = others[i];
      const gapTop = finalAabb.y - (a.aabb.y + a.aabb.height);
      if (gapTop < 0 || gapTop > 200) continue;
      for (let j = 0; j < others.length; j++) {
        if (j === i) continue;
        const b = others[j];
        const gapBottom = b.aabb.y - (finalAabb.y + finalAabb.height);
        if (gapBottom < 0 || gapBottom > 200) continue;
        if (Math.abs(gapTop - gapBottom) < SNAP_THRESHOLD) {
          const midX = finalAabb.x + finalAabb.width / 2;
          guides.push({
            axis: "y",
            position: a.aabb.y + a.aabb.height + gapTop / 2,
            distanceLabel: { text: `${Math.round(gapTop)}px`, x: midX, y: a.aabb.y + a.aabb.height + gapTop / 2 },
          });
          guides.push({
            axis: "y",
            position: finalAabb.y + finalAabb.height + gapBottom / 2,
            distanceLabel: { text: `${Math.round(gapBottom)}px`, x: midX, y: finalAabb.y + finalAabb.height + gapBottom / 2 },
          });
        }
      }
    }

    this.snapGuides = guides;
    this._lastSnapResult = { dx, dy };
    return { dx, dy };
  }

  clearSnapGuides(): void {
    this.snapGuides = [];
    this.userDirty = true;
  }

  /* ================================================================ *
   *  C11: ALIGNMENT HELPERS                                           *
   * ================================================================ */

  alignObject(alignment: "left" | "centerH" | "right" | "top" | "centerV" | "bottom"): void {
    const obj = this.getSelectedObject();
    if (!obj) return;
    const sz = this.getActiveSafezone();
    const aabb = getAABB(obj);

    switch (alignment) {
      case "left":
        obj.x += sz.x - aabb.x;
        break;
      case "centerH":
        obj.x = sz.x + sz.width / 2;
        break;
      case "right":
        obj.x += (sz.x + sz.width) - (aabb.x + aabb.width);
        break;
      case "top":
        obj.y += sz.y - aabb.y;
        break;
      case "centerV":
        obj.y = sz.y + sz.height / 2;
        break;
      case "bottom":
        obj.y += (sz.y + sz.height) - (aabb.y + aabb.height);
        break;
    }

    this.userDirty = true;
    this.onModified?.();
  }

  /* ---- F4: Distribute evenly ------------------------------------- */

  /** Distribute selected objects evenly along an axis. */
  distributeObjects(axis: "horizontal" | "vertical"): void {
    const selected = this.getSelectedObjects();
    if (selected.length < 3) return;

    if (axis === "horizontal") {
      const sorted = [...selected].sort((a, b) => a.x - b.x);
      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      const totalSpan = last.x - first.x;
      const step = totalSpan / (sorted.length - 1);
      for (let i = 1; i < sorted.length - 1; i++) {
        sorted[i].x = first.x + step * i;
      }
    } else {
      const sorted = [...selected].sort((a, b) => a.y - b.y);
      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      const totalSpan = last.y - first.y;
      const step = totalSpan / (sorted.length - 1);
      for (let i = 1; i < sorted.length - 1; i++) {
        sorted[i].y = first.y + step * i;
      }
    }
    this.userDirty = true;
    this.onModified?.();
  }

  /* ================================================================ *
   *  C3: BOOLEAN PATH OPERATIONS                                       *
   * ================================================================ */

  /**
   * Combine two selected shapes using boolean operations.
   * Uses offscreen canvas compositing to produce a rasterized result shape.
   * @param operation - "union" | "subtract" | "intersect"
   */
  booleanOperation(operation: "union" | "subtract" | "intersect"): void {
    const selected = this.getSelectedObjects();
    const shapes = selected.filter((o): o is ShapeObject => o.type === "shape");
    if (shapes.length !== 2) return;

    const [shapeA, shapeB] = shapes;

    // Compute combined bounding box
    const aabbA = getAABB(shapeA);
    const aabbB = getAABB(shapeB);
    const minX = Math.min(aabbA.x, aabbB.x);
    const minY = Math.min(aabbA.y, aabbB.y);
    const maxX = Math.max(aabbA.x + aabbA.width, aabbB.x + aabbB.width);
    const maxY = Math.max(aabbA.y + aabbA.height, aabbB.y + aabbB.height);
    const bw = Math.ceil(maxX - minX);
    const bh = Math.ceil(maxY - minY);

    // P6: Rasterize shapes on pooled offscreen canvas
    const canvas = acquireCanvas(bw, bh);
    const ctx = canvas.getContext("2d")!;
    ctx.translate(-minX, -minY);

    // Draw shape A
    ctx.save();
    ctx.translate(shapeA.x, shapeA.y);
    ctx.rotate(shapeA.rotation);
    ctx.scale(shapeA.scaleX, shapeA.scaleY);
    this.buildShapeClipPath(ctx, shapeA);
    ctx.fillStyle = "#000";
    ctx.fill();
    ctx.restore();

    // Apply composite operation for shape B
    if (operation === "union") {
      ctx.globalCompositeOperation = "source-over";
    } else if (operation === "subtract") {
      ctx.globalCompositeOperation = "destination-out";
    } else {
      ctx.globalCompositeOperation = "destination-in";
    }

    ctx.save();
    ctx.translate(shapeB.x, shapeB.y);
    ctx.rotate(shapeB.rotation);
    ctx.scale(shapeB.scaleX, shapeB.scaleY);
    this.buildShapeClipPath(ctx, shapeB);
    ctx.fillStyle = "#000";
    ctx.fill();
    ctx.restore();

    // Convert result to a PNG data URL and create as an image object
    const dataUrl = canvas.toDataURL("image/png");
    releaseCanvas(canvas); // P6: return to pool

    // Create result as an image (rasterized boolean result)
    const resultObj: ImageObject = {
      id: uid(),
      type: "image",
      x: minX + bw / 2,
      y: minY + bh / 2,
      width: bw,
      height: bh,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      zIndex: Math.max(shapeA.zIndex, shapeB.zIndex),
      visible: true,
      locked: false,
      opacity: 1,
      src: dataUrl,
      bitmap: null,
      imageElement: null as unknown as HTMLImageElement,
      naturalWidth: bw,
      naturalHeight: bh,
    };

    // Load the image element async
    const img = new Image();
    img.src = dataUrl;
    img.onload = () => {
      resultObj.imageElement = img;
      createImageBitmap(img).then((bmp) => {
        resultObj.bitmap = bmp;
        this.cacheBitmap(dataUrl, bmp);
        this.userDirty = true;
      }).catch(() => {});
    };

    // Remove originals, add result
    this.objects = this.objects.filter((o) => o.id !== shapeA.id && o.id !== shapeB.id);
    this.objects.push(resultObj);
    invalidateSpatialCache();
    this.selectObject(resultObj.id);
    this.userDirty = true;
    this.onModified?.();
  }

  /* ================================================================ *
   *  C12: DUPLICATE                                                    *
   * ================================================================ */

  duplicateSelected(): DesignObject | null {
    const sel = this.getSelectedObject();
    if (!sel) return null;

    const json = this.toJSON();
    const parsed = JSON.parse(json);
    const serialized = (parsed.objects as SerializedObject[]).find(
      (o) => o.id === sel.id,
    );
    if (!serialized) return null;

    const newId = uid();
    const cloned = { ...serialized, id: newId, x: serialized.x + 15, y: serialized.y + 15, zIndex: this.nextZIndex++ };

    if (cloned.type === "text") {
      const tObj: TextObject = {
        ...(cloned as any),
        visible: true,
        locked: false,
      };
      this.measureText(tObj);
      this.objects.push(tObj);
      invalidateSpatialCache();
      this.selectObject(newId);
      this.userDirty = true;
      return tObj;
    } else if (cloned.type === "image") {
      // Start async image load but return immediately
      const imgObj: ImageObject = {
        ...(cloned as any),
        visible: true,
        locked: false,
        bitmap: (sel as ImageObject).bitmap,
        imageElement: (sel as ImageObject).imageElement,
      };
      this.objects.push(imgObj);
      invalidateSpatialCache();
      this.selectObject(newId);
      this.userDirty = true;
      return imgObj;
    } else if (cloned.type === "shape") {
      const shapeObj: ShapeObject = {
        ...(cloned as any),
        visible: true,
        locked: false,
      };
      this.objects.push(shapeObj);
      invalidateSpatialCache();
      this.selectObject(newId);
      this.userDirty = true;
      return shapeObj;
    }

    return null;
  }

  /* ================================================================ *
   *  C13: ZOOM & PAN                                                  *
   * ================================================================ */

  getZoom(): number { return this._zoom; }
  getPan(): { x: number; y: number } { return { x: this._panX, y: this._panY }; }

  setZoom(zoom: number, pivotX = CANVAS_W / 2, pivotY = CANVAS_H / 2): void {
    const clamped = Math.max(0.5, Math.min(3, zoom));
    // Adjust pan so the pivot point stays in place
    const ratio = clamped / this._zoom;
    this._panX = pivotX - ratio * (pivotX - this._panX);
    this._panY = pivotY - ratio * (pivotY - this._panY);
    this._zoom = clamped;
    // Clear bitmap cache — cached bitmaps are sized for the previous zoom level
    this._scaledBitmapCache.clear();
    // At zoom=1, always reset pan to origin (no panning in normal view)
    if (clamped <= 1) {
      this._panX = 0;
      this._panY = 0;
    } else {
      this.clampPan();
    }
    // Surface a console warning when the new zoom crosses the GPU memory
    // ceiling (67 MP / 8192 px) so developers see the "may crash on
    // low-end devices" hint without having to wire up a UI consumer.
    this.maybeEmitMemoryWarning();
    this.markAllDirty();
  }

  setPan(x: number, y: number): void {
    this._panX = x;
    this._panY = y;
    // At zoom=1, pan is locked to origin
    if (this._zoom <= 1) {
      this._panX = 0;
      this._panY = 0;
    } else {
      this.clampPan();
    }
    this.markAllDirty();
  }

  /** Clamp pan so the canvas content stays at least partially visible. */
  private clampPan(): void {
    const maxPan = CANVAS_W * (this._zoom - 1) * 0.5;
    this._panX = Math.max(-maxPan, Math.min(maxPan, this._panX));
    this._panY = Math.max(-maxPan, Math.min(maxPan, this._panY));
  }

  resetView(): void {
    this._zoom = 1;
    this._panX = 0;
    this._panY = 0;
    this.markAllDirty();
  }

  /** Convert DOM event coordinates to canvas coordinates, accounting for zoom/pan. */
  canvasCoordZoom(clientX: number, clientY: number): [number, number] {
    const rect = this.userCanvas.getBoundingClientRect();
    const cssScaleX = CANVAS_W / rect.width;
    const cssScaleY = CANVAS_H / rect.height;
    const viewX = (clientX - rect.left) * cssScaleX;
    const viewY = (clientY - rect.top) * cssScaleY;
    return [
      (viewX - this._panX) / this._zoom,
      (viewY - this._panY) / this._zoom,
    ];
  }

  /* ================================================================ *
   *  C14: GRID TOGGLE                                                 *
   * ================================================================ */

  getShowGrid(): boolean { return this._showGrid; }

  setShowGrid(show: boolean): void {
    this._showGrid = show;
    this._scaffoldCache = null; // invalidate cache
    this.scaffoldDirty = true;
  }

  getCmykPreview(): boolean { return this._cmykPreview; }

  setCmykPreview(enabled: boolean): void {
    this._cmykPreview = enabled;
    // E5: Enhanced CMYK soft-proof — applies per-pixel RGB→CMYK→RGB gamut mapping
    // on the user canvas after each render, giving accurate color shift preview.
    // Falls back to CSS filter approximation for performance on mobile.
    this.userDirty = true;
    this.scaffoldDirty = true;
  }

  /**
   * E5: Apply CMYK soft-proof to an ImageData in-place.
   * Simulates the gamut compression that occurs when RGB is converted to CMYK
   * for offset/DTG printing. Neon greens, bright blues, and saturated purples
   * shift the most — exactly what designers need to preview.
   */
  applyCmykSoftProof(imageData: ImageData): void {
    const d = imageData.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i] / 255;
      const g = d[i + 1] / 255;
      const b = d[i + 2] / 255;

      // RGB → CMYK
      const k = 1 - Math.max(r, g, b);
      if (k >= 1) continue; // pure black, no change
      const invK = 1 / (1 - k);
      const c = (1 - r - k) * invK;
      const m = (1 - g - k) * invK;
      const y = (1 - b - k) * invK;

      // CMYK → RGB (with gamut compression: slight desaturation + warm shift)
      const kk = k * 1.02; // blacks slightly deeper in print
      d[i]     = Math.round(255 * (1 - Math.min(1, c * 0.95)) * (1 - kk)); // R
      d[i + 1] = Math.round(255 * (1 - Math.min(1, m * 0.97)) * (1 - kk)); // G
      d[i + 2] = Math.round(255 * (1 - Math.min(1, y * 0.93)) * (1 - kk)); // B
    }
  }

  /** Snap a position to the nearest grid point (10px intervals within safezone). */
  snapToGrid(x: number, y: number): { x: number; y: number } {
    if (!this._showGrid) return { x, y };
    const step = 10;
    return {
      x: Math.round(x / step) * step,
      y: Math.round(y / step) * step,
    };
  }

  /* ================================================================ *
   *  SERIALISATION                                                    *
   * ================================================================ */

  toJSON(): string {
    return serializeObjects(this.objects);
  }

  async loadFromJSON(json: string): Promise<void> {
    try {
      const result = await deserializeObjects(json, (obj) => this.measureText(obj));
      this.objects = result.objects;
      this.nextZIndex = result.nextZIndex;
      this.selectedId = null;
      this.selectedIds.clear();
      invalidateSpatialCache();
      this.markDirty();
    } catch {
      console.warn("Failed to parse design JSON");
    }
  }

  /** Re-measure all text objects (e.g. after fonts finish loading). */
  remeasureAllText(): void {
    for (const obj of this.objects) {
      if (obj.type === "text") {
        this.measureText(obj as TextObject);
      }
    }
    this.userDirty = true;
  }

  /* ================================================================ *
   *  EXPORT                                                           *
   * ================================================================ */

  /**
   * Export just the safezone (print area) as a transparent PNG at
   * the specified DPI.  Default = 300 DPI -> A4 (2480 x 3508 px).
   *
   * A1: Attempts to use a Web Worker for non-blocking export.
   * Falls back to main-thread OffscreenCanvas or HTMLCanvasElement.
   */
  async exportPrintArea(dpi = 300, options?: { skipTrimMarks?: boolean }): Promise<Blob> {
    // Always use main-thread export — the Web Worker path cannot render
    // image objects (no DOM access for HTMLImageElement/ImageBitmap loading),
    // which causes images to silently disappear from exports.
    return _exportPrintAreaMainThread(
      this.objects,
      this.getActiveSafezone(),
      (ctx, obj) => this.renderImage(ctx, obj),
      dpi,
      // Skip trim marks by default — only include for dedicated print file downloads
      { skipTrimMarks: options?.skipTrimMarks ?? true },
    );
  }

  /** A1: Export via Web Worker (non-blocking). E7: Fixed to actually create and use the worker. */
  private exportViaWorker(objects: SerializedObject[], dpi: number): Promise<Blob> {
    return new Promise((resolve, reject) => {
      try {
        // E7: Create worker using Vite-compatible URL import
        if (!this._exportWorker) {
          try {
            this._exportWorker = new Worker(
              new URL("./exportWorker.ts", import.meta.url),
              { type: "module" }
            );
          } catch {
            return reject(new Error("Worker creation failed"));
          }
        }

        const worker = this._exportWorker;
        const timeout = setTimeout(() => {
          reject(new Error("Worker export timed out (30s)"));
        }, 30000);

        worker.onmessage = (e: MessageEvent) => {
          clearTimeout(timeout);
          if (e.data.kind === "export-done") {
            resolve(e.data.blob);
          } else if (e.data.kind === "export-error") {
            reject(new Error(e.data.message || "Worker export failed"));
          }
        };

        worker.onerror = (err) => {
          clearTimeout(timeout);
          reject(new Error(`Worker error: ${err.message}`));
        };

        worker.postMessage({ kind: "export-print-area", objects, dpi });
      } catch (err) {
        reject(err instanceof Error ? err : new Error("Worker failed"));
      }
    });
  }

  /**
   * Export the full mockup (tshirt + design) as a PNG.
   * Enhanced with realistic shadows, seam stitching, and fabric depth.
   */
  async exportFullMockup(): Promise<Blob> {
    return _exportFullMockup(
      this.objects,
      this.tshirtColor,
      this.sideView,
      (ctx, obj) => this.renderImage(ctx, obj),
      this.getCurrentMockup(),
    );
  }

  /** E9: Export design on transparent background (PNG with alpha). */
  async exportTransparentMockup(scale = 4): Promise<Blob> {
    return _exportTransparentMockup(
      this.objects,
      this.getActiveSafezone(),
      (ctx, obj) => this.renderImage(ctx, obj),
      scale,
    );
  }

  /**
   * Item 28: Batch export mockups for multiple color variants.
   * Generates one mockup per color, reusing the same design objects.
   */
  async exportColorVariants(
    colors: Array<{ hex: string; name: string }>,
  ): Promise<Array<{ color: string; name: string; blob: Blob }>> {
    const originalColor = this.tshirtColor;
    const results: Array<{ color: string; name: string; blob: Blob }> = [];

    for (const color of colors) {
      this.tshirtColor = color.hex;
      this.scaffoldDirty = true;
      const blob = await this.exportFullMockup();
      results.push({ color: color.hex, name: color.name, blob });
    }

    // Restore original color
    this.tshirtColor = originalColor;
    this.scaffoldDirty = true;
    return results;
  }

  /**
   * Export a realistic mockup with fabric texture displacement applied.
   * Uses 4x rendering with HD wrinkle maps for professional quality.
   */
  async exportRealisticMockup(displacementUrl?: string): Promise<Blob> {
    return _exportRealisticMockup(
      this.objects,
      this.tshirtColor,
      this.sideView,
      (ctx, obj) => this.renderImage(ctx, obj),
      displacementUrl,
    );
  }

  /* ---- Canvas coordinate helpers --------------------------------- */

  /** Convert a DOM event coordinate to canvas coordinate (accounts for zoom/pan). */
  canvasCoord(clientX: number, clientY: number): [number, number] {
    const rect = this.userCanvas.getBoundingClientRect();
    const scaleX = CANVAS_W / rect.width;
    const scaleY = CANVAS_H / rect.height;
    const viewX = (clientX - rect.left) * scaleX;
    const viewY = (clientY - rect.top) * scaleY;
    // C13: Inverse zoom/pan transform
    return [
      (viewX - this._panX) / this._zoom,
      (viewY - this._panY) / this._zoom,
    ];
  }

  /** Get the DPR this engine is using. */
  getDpr(): number {
    return this.dpr;
  }

  /* ================================================================ *
   *  #6: CLIPPING MASK — build shape clip path                        *
   * ================================================================ */

  /** Build a clipping path for a shape object (used by clip mask rendering). */
  private buildShapeClipPath(ctx: CanvasRenderingContext2D, shape: ShapeObject): void {
    const hw = shape.width / 2;
    const hh = shape.height / 2;

    ctx.beginPath();

    if (shape.svgPath) {
      // SVG path: scale from viewBox 0 0 100 100
      const path = new Path2D(shape.svgPath);
      ctx.save();
      ctx.translate(-hw, -hh);
      ctx.scale(shape.width / 100, shape.height / 100);
      // We need to trace the path onto the context for clip
      // Path2D can't be used directly with ctx.clip() after transform in all browsers
      // so we use a workaround: create a region
      ctx.restore();
      // Fallback: use rect for SVG paths (clip uses Path2D)
      ctx.rect(-hw, -hh, shape.width, shape.height);
      return;
    }

    switch (shape.shapeType) {
      case "rectangle":
        if (shape.cornerRadius > 0) {
          const r = Math.min(shape.cornerRadius, hw, hh);
          ctx.moveTo(-hw + r, -hh);
          ctx.lineTo(hw - r, -hh);
          ctx.quadraticCurveTo(hw, -hh, hw, -hh + r);
          ctx.lineTo(hw, hh - r);
          ctx.quadraticCurveTo(hw, hh, hw - r, hh);
          ctx.lineTo(-hw + r, hh);
          ctx.quadraticCurveTo(-hw, hh, -hw, hh - r);
          ctx.lineTo(-hw, -hh + r);
          ctx.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
          ctx.closePath();
        } else {
          ctx.rect(-hw, -hh, shape.width, shape.height);
        }
        break;
      case "circle":
        ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
        break;
      case "triangle":
        ctx.moveTo(0, -hh);
        ctx.lineTo(hw, hh);
        ctx.lineTo(-hw, hh);
        ctx.closePath();
        break;
      case "diamond":
        ctx.moveTo(0, -hh);
        ctx.lineTo(hw, 0);
        ctx.lineTo(0, hh);
        ctx.lineTo(-hw, 0);
        ctx.closePath();
        break;
      case "hexagon": {
        for (let i = 0; i < 6; i++) {
          const angle = (Math.PI * 2 * i) / 6 - Math.PI / 2;
          const px = Math.cos(angle) * hw;
          const py = Math.sin(angle) * hh;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        break;
      }
      case "star": {
        const pts = shape.points || 5;
        const outerR = Math.min(hw, hh);
        const innerR = outerR * 0.4;
        for (let i = 0; i < pts * 2; i++) {
          const angle = (Math.PI * i) / pts - Math.PI / 2;
          const r = i % 2 === 0 ? outerR : innerR;
          const px = Math.cos(angle) * r;
          const py = Math.sin(angle) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        break;
      }
      case "heart":
        ctx.moveTo(0, hh * 0.4);
        ctx.bezierCurveTo(-hw, -hh * 0.2, -hw, -hh * 0.9, 0, -hh * 0.4);
        ctx.bezierCurveTo(hw, -hh * 0.9, hw, -hh * 0.2, 0, hh * 0.4);
        ctx.closePath();
        break;
      case "pentagon": {
        for (let i = 0; i < 5; i++) {
          const angle = (Math.PI * 2 * i) / 5 - Math.PI / 2;
          const px = Math.cos(angle) * hw;
          const py = Math.sin(angle) * hh;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        break;
      }
      case "octagon": {
        for (let i = 0; i < 8; i++) {
          const angle = (Math.PI * 2 * i) / 8 - Math.PI / 2;
          const px = Math.cos(angle) * hw;
          const py = Math.sin(angle) * hh;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        break;
      }
      default:
        // Fallback: rectangle
        ctx.rect(-hw, -hh, shape.width, shape.height);
        break;
    }
  }

  /* ================================================================ *
   *  #8: RULER GUIDES                                                 *
   * ================================================================ */

  setRulerGuides(guides: RulerGuide[]): void {
    this._rulerGuides = guides;
    this.userDirty = true;
  }

  getRulerGuides(): RulerGuide[] {
    return this._rulerGuides;
  }

  /* ================================================================ *
   *  #19: COMMENT PINS                                                *
   * ================================================================ */

  setComments(comments: DesignComment[]): void {
    this._comments = comments;
    this.userDirty = true;
  }

  getComments(): DesignComment[] {
    return this._comments;
  }

  /** Render comment pin markers on the canvas. */
  private renderCommentPins(ctx: CanvasRenderingContext2D): void {
    if (this._comments.length === 0) return;
    const unresolvedComments = this._comments.filter(c => !c.resolved);
    for (let i = 0; i < unresolvedComments.length; i++) {
      const comment = unresolvedComments[i];
      const radius = 12;
      ctx.save();
      // Yellow circle
      ctx.beginPath();
      ctx.arc(comment.x, comment.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(250, 204, 21, 0.9)";
      ctx.fill();
      ctx.strokeStyle = "rgba(0, 0, 0, 0.3)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Number label
      ctx.fillStyle = "#1e293b";
      ctx.font = "bold 10px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${i + 1}`, comment.x, comment.y);
      ctx.restore();
    }
  }

  /** Render ruler guide lines across the canvas. */
  private renderRulerGuides(ctx: CanvasRenderingContext2D): void {
    if (this._rulerGuides.length === 0) return;
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = "rgba(236, 72, 153, 0.6)";
    ctx.lineWidth = 1;
    for (const guide of this._rulerGuides) {
      ctx.beginPath();
      if (guide.axis === "x") {
        ctx.moveTo(guide.position, 0);
        ctx.lineTo(guide.position, CANVAS_H);
      } else {
        ctx.moveTo(0, guide.position);
        ctx.lineTo(CANVAS_W, guide.position);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  /* ================================================================ *
   *  #13: FREEHAND DRAW MODE                                          *
   * ================================================================ */

  getToolMode(): "select" | "draw" | "pen" | "eyedropper" | "eraser" | "lasso" { return this._toolMode; }

  setToolMode(mode: "select" | "draw" | "pen" | "eraser" | "lasso" | "eyedropper"): void {
    this._toolMode = mode;
    if (mode === "draw" || mode === "eraser") {
      this._drawingPoints = [];
      this._isDrawing = false;
    }
    if (mode === "pen") {
      this._penPoints = [];
      this._penClosed = false;
    }
  }

  /* ---- C2: Bezier pen tool methods -------------------------------- */

  /** Add a point to the pen path. If ctrl/shift is held, add curve handle. */
  penAddPoint(x: number, y: number, curveHandle?: { cx: number; cy: number }): void {
    if (this._toolMode !== "pen") return;
    const point: { x: number; y: number; cx?: number; cy?: number } = { x, y };
    if (curveHandle) {
      point.cx = curveHandle.cx;
      point.cy = curveHandle.cy;
    }
    this._penPoints.push(point);
    this.userDirty = true;
  }

  /** Close the pen path and create a shape object from it. */
  penClosePath(): ShapeObject | null {
    if (this._penPoints.length < 2) return null;
    this._penClosed = true;

    // Build SVG path from pen points (scaled to 100x100 viewBox)
    const pts = this._penPoints;
    const xs = pts.map(p => p.x);
    const ys = pts.map(p => p.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const maxX = Math.max(...xs);
    const maxY = Math.max(...ys);
    const bw = maxX - minX || 1;
    const bh = maxY - minY || 1;

    // Scale points to 0-100 range for svgPath
    const scale = (v: number, min: number, range: number) => ((v - min) / range) * 100;

    let d = `M ${scale(pts[0].x, minX, bw)} ${scale(pts[0].y, minY, bh)}`;
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      if (p.cx !== undefined && p.cy !== undefined) {
        d += ` Q ${scale(p.cx, minX, bw)} ${scale(p.cy, minY, bh)} ${scale(p.x, minX, bw)} ${scale(p.y, minY, bh)}`;
      } else {
        d += ` L ${scale(p.x, minX, bw)} ${scale(p.y, minY, bh)}`;
      }
    }
    d += " Z";

    const shape = this.addShape("rectangle", {
      svgPath: d,
      width: bw,
      height: bh,
      fill: this._drawColor,
      stroke: "#000000",
      strokeWidth: 1,
    });

    // Position at center of bounding box
    shape.x = minX + bw / 2;
    shape.y = minY + bh / 2;

    this._penPoints = [];
    this._penClosed = false;
    this.userDirty = true;
    this.onModified?.();
    return shape;
  }

  /** Get current pen points for rendering preview. */
  getPenPoints(): ReadonlyArray<{ x: number; y: number; cx?: number; cy?: number }> {
    return this._penPoints;
  }

  /** Render pen path preview on canvas. */
  renderPenPreview(ctx: CanvasRenderingContext2D): void {
    if (this._toolMode !== "pen" || this._penPoints.length === 0) return;
    const pts = this._penPoints;

    ctx.save();
    ctx.strokeStyle = "#7b2cbf";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      if (p.cx !== undefined && p.cy !== undefined) {
        ctx.quadraticCurveTo(p.cx, p.cy, p.x, p.y);
      } else {
        ctx.lineTo(p.x, p.y);
      }
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw control points
    for (const p of pts) {
      ctx.fillStyle = "#7b2cbf";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1;
      ctx.stroke();

      if (p.cx !== undefined && p.cy !== undefined) {
        ctx.strokeStyle = "rgba(123,44,191,0.5)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.cx, p.cy);
        ctx.stroke();
        ctx.fillStyle = "#6366f1";
        ctx.beginPath();
        ctx.arc(p.cx, p.cy, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  setDrawColor(color: string): void { this._drawColor = color; }
  getDrawColor(): string { return this._drawColor; }
  setDrawStrokeWidth(w: number): void { this._drawStrokeWidth = w; }
  getDrawStrokeWidth(): number { return this._drawStrokeWidth; }

  /* ---- Item 11: Eyedropper color sampling ------------------------ */

  /**
   * Sample the color at a canvas coordinate from the user layer.
   * Returns hex color string (e.g., "#ff6600").
   */
  sampleColorAt(canvasX: number, canvasY: number): string {
    try {
      // Convert canvas coords to pixel coords accounting for zoom/pan
      const px = Math.round(canvasX * this.dpr * this._displayScale);
      const py = Math.round(canvasY * this.dpr * this._displayScale);
      const pixel = this.userCtx.getImageData(px, py, 1, 1).data;
      const r = pixel[0].toString(16).padStart(2, "0");
      const g = pixel[1].toString(16).padStart(2, "0");
      const b = pixel[2].toString(16).padStart(2, "0");
      return `#${r}${g}${b}`;
    } catch {
      return "#000000";
    }
  }

  /* ---- Item 16: Rotation pivot management ------------------------ */

  /**
   * Set a custom rotation pivot offset for the selected object.
   * @param offsetX - Offset from center X (canvas px, 0 = center)
   * @param offsetY - Offset from center Y (canvas px, 0 = center)
   */
  setRotationPivot(offsetX: number, offsetY: number): void {
    const sel = this.getSelectedObject();
    if (!sel) return;
    sel.pivotX = offsetX;
    sel.pivotY = offsetY;
    this.userDirty = true;
  }

  /** Reset rotation pivot to object center. */
  resetRotationPivot(): void {
    const sel = this.getSelectedObject();
    if (!sel) return;
    sel.pivotX = 0;
    sel.pivotY = 0;
    this.userDirty = true;
  }

  /* ---- Items 1-4: Bezier Node Editing ----------------------------- */

  private _nodeEditIdx: number = -1;
  private _nodeEditMode = false;

  /**
   * Item 4: Convert the selected shape to editable bezier curves.
   * Populates pathNodes based on the shape's primitive type.
   */
  convertShapeToCurves(): void {
    const sel = this.getSelectedObject();
    if (!sel || sel.type !== "shape") return;
    const shape = sel as ShapeObject;
    if (shape.pathNodes && shape.pathNodes.length > 0) return; // already converted

    // Import lazily to avoid circular dependency issues
    // (using dynamic import at use site — here we just populate based on shapeType)
    import("./nodeEditor").then(({ convertShapeToPath }) => {
      shape.pathNodes = convertShapeToPath(shape);
      shape.pathClosed = true;
      this.userDirty = true;
      this.onModified?.();
    }).catch(() => {});
  }

  /** Item 1: Enter node edit mode for the selected shape. */
  enterNodeEditMode(): void {
    const sel = this.getSelectedObject();
    if (!sel || sel.type !== "shape") return;
    const shape = sel as ShapeObject;
    if (!shape.pathNodes) {
      this.convertShapeToCurves();
    }
    this._nodeEditMode = true;
    this._nodeEditIdx = -1;
    this.userDirty = true;
  }

  /** Exit node edit mode. */
  exitNodeEditMode(): void {
    this._nodeEditMode = false;
    this._nodeEditIdx = -1;
    this.userDirty = true;
  }

  isInNodeEditMode(): boolean { return this._nodeEditMode; }

  /** Item 2: Insert a node on a path segment. */
  insertPathNode(segmentIdx: number): void {
    const sel = this.getSelectedObject();
    if (!sel || sel.type !== "shape") return;
    const shape = sel as ShapeObject;
    if (!shape.pathNodes) return;
    import("./nodeEditor").then(({ insertNodeOnSegment }) => {
      shape.pathNodes = insertNodeOnSegment(shape.pathNodes!, segmentIdx);
      this.userDirty = true;
      this.onModified?.();
    }).catch(() => {});
  }

  /** Item 2: Delete the selected node. */
  deletePathNode(nodeIdx: number): void {
    const sel = this.getSelectedObject();
    if (!sel || sel.type !== "shape") return;
    const shape = sel as ShapeObject;
    if (!shape.pathNodes) return;
    if (shape.pathNodes.length <= 2) return;
    shape.pathNodes = shape.pathNodes.filter((_, i) => i !== nodeIdx);
    if (this._nodeEditIdx === nodeIdx) this._nodeEditIdx = -1;
    this.userDirty = true;
    this.onModified?.();
  }

  /** Item 3: Change a node's type (smooth, cusp, symmetric). */
  setPathNodeType(nodeIdx: number, nodeType: "smooth" | "cusp" | "symmetric"): void {
    const sel = this.getSelectedObject();
    if (!sel || sel.type !== "shape") return;
    const shape = sel as ShapeObject;
    if (!shape.pathNodes || !shape.pathNodes[nodeIdx]) return;
    import("./nodeEditor").then(({ setNodeType }) => {
      shape.pathNodes![nodeIdx] = setNodeType(shape.pathNodes![nodeIdx], nodeType);
      this.userDirty = true;
      this.onModified?.();
    }).catch(() => {});
  }

  getSelectedPathNodeIdx(): number { return this._nodeEditIdx; }
  setSelectedPathNodeIdx(idx: number): void {
    this._nodeEditIdx = idx;
    this.userDirty = true;
  }

  /* ---- Item 19: Step and Repeat ---------------------------------- */

  /**
   * Clone the selected object N times with configurable offset per copy.
   */
  stepAndRepeat(copies: number, offsetX: number, offsetY: number, rotationStepDeg = 0): void {
    const sel = this.getSelectedObject();
    if (!sel) return;
    const newIds: string[] = [];

    for (let i = 1; i <= copies; i++) {
      const clone: DesignObject = JSON.parse(JSON.stringify(sel));
      clone.id = uid();
      clone.x = sel.x + offsetX * i;
      clone.y = sel.y + offsetY * i;
      clone.rotation = sel.rotation + (rotationStepDeg * i * Math.PI / 180);
      clone.zIndex = this.nextZIndex++;
      this.objects.push(clone);
      newIds.push(clone.id);
    }

    invalidateSpatialCache();
    this.userDirty = true;
    this.onModified?.();
  }

  /* ---- Item 28: Zoom to Fit ------------------------------------- */

  /**
   * Zoom and pan so all objects fit within the canvas viewport.
   */
  zoomToFitAll(padding = 0.1): void {
    if (this.objects.length === 0) {
      this.setZoom(1);
      return;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const o of this.objects) {
      if (!o.visible) continue;
      const hw = (o.width * o.scaleX) / 2;
      const hh = (o.height * o.scaleY) / 2;
      minX = Math.min(minX, o.x - hw);
      maxX = Math.max(maxX, o.x + hw);
      minY = Math.min(minY, o.y - hh);
      maxY = Math.max(maxY, o.y + hh);
    }
    if (!isFinite(minX)) return;
    const bw = (maxX - minX) * (1 + padding);
    const bh = (maxY - minY) * (1 + padding);
    const zoomX = CANVAS_W / bw;
    const zoomY = CANVAS_H / bh;
    const targetZoom = Math.min(3, Math.min(zoomX, zoomY));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    this.setZoom(targetZoom, cx, cy);
  }

  /**
   * Zoom and pan so the current selection fits within the viewport.
   */
  zoomToFitSelection(padding = 0.15): void {
    const selected = this.getSelectedObjects();
    if (selected.length === 0) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const o of selected) {
      const hw = (o.width * o.scaleX) / 2;
      const hh = (o.height * o.scaleY) / 2;
      minX = Math.min(minX, o.x - hw);
      maxX = Math.max(maxX, o.x + hw);
      minY = Math.min(minY, o.y - hh);
      maxY = Math.max(maxY, o.y + hh);
    }
    const bw = (maxX - minX) * (1 + padding);
    const bh = (maxY - minY) * (1 + padding);
    const zoomX = CANVAS_W / bw;
    const zoomY = CANVAS_H / bh;
    const targetZoom = Math.min(3, Math.min(zoomX, zoomY));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    this.setZoom(targetZoom, cx, cy);
  }

  /* ---- Item 1: Eraser tool --------------------------------------- */

  /**
   * Erase pixels from the selected image at the given canvas coordinates.
   * Uses destination-out compositing on an offscreen copy of the image.
   */
  async eraseAt(canvasX: number, canvasY: number, radius = 10): Promise<void> {
    const sel = this.getSelectedObject();
    if (!sel || sel.type !== "image") return;
    const imgObj = sel as ImageObject;
    const imgEl = imgObj.imageElement;
    if (!imgEl) return;

    const w = imgObj.naturalWidth;
    const h = imgObj.naturalHeight;
    const canvas = acquireCanvas(w, h);
    const ctx = canvas.getContext("2d")!;

    // Draw current image
    if (imgObj.bitmap) ctx.drawImage(imgObj.bitmap, 0, 0, w, h);
    else ctx.drawImage(imgEl, 0, 0, w, h);

    // Convert canvas coords to image-local coords
    const scaleX = w / (imgObj.width * imgObj.scaleX);
    const scaleY = h / (imgObj.height * imgObj.scaleY);
    const localX = (canvasX - imgObj.x + (imgObj.width * imgObj.scaleX) / 2) * scaleX;
    const localY = (canvasY - imgObj.y + (imgObj.height * imgObj.scaleY) / 2) * scaleY;
    const localRadius = radius * scaleX;

    // Erase by painting transparent
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(localX, localY, localRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";

    // Update the image
    const dataUrl = canvas.toDataURL("image/png");
    releaseCanvas(canvas);

    const newImg = new Image();
    newImg.crossOrigin = "anonymous";
    await new Promise<void>((r) => { newImg.onload = () => r(); newImg.src = dataUrl; });
    imgObj.src = dataUrl;
    imgObj.imageElement = newImg;
    imgObj.bitmap = null;
    createImageBitmap(newImg).then((bmp) => { imgObj.bitmap = bmp; this.userDirty = true; }).catch(() => {});
    this.userDirty = true;
  }

  /* ---- Item 3: Lasso selection ----------------------------------- */

  private _lassoPoints: Array<{ x: number; y: number }> = [];

  lassoAddPoint(x: number, y: number): void {
    this._lassoPoints.push({ x, y });
    this.userDirty = true;
  }

  lassoComplete(): string[] {
    const pts = this._lassoPoints;
    if (pts.length < 3) { this._lassoPoints = []; return []; }

    // Point-in-polygon test for each object center
    const selected: string[] = [];
    for (const obj of this.objects) {
      if (!obj.visible || obj.locked) continue;
      if (pointInPolygon(obj.x, obj.y, pts)) {
        selected.push(obj.id);
      }
    }

    this._lassoPoints = [];
    if (selected.length > 0) {
      this.selectedIds = new Set(selected);
      this.selectedId = selected[0];
    }
    this.userDirty = true;
    return selected;
  }

  getLassoPoints(): ReadonlyArray<{ x: number; y: number }> { return this._lassoPoints; }

  /* ---- Item 4: Magic wand (flood-fill selection on images) ------- */

  /**
   * Select connected pixels of similar color in the selected image.
   * Makes non-selected pixels transparent (isolates the clicked region).
   */
  async magicWandSelect(canvasX: number, canvasY: number, tolerance = 30): Promise<void> {
    const sel = this.getSelectedObject();
    if (!sel || sel.type !== "image") return;
    const imgObj = sel as ImageObject;
    const imgEl = imgObj.imageElement;
    if (!imgEl) return;

    const w = imgObj.naturalWidth;
    const h = imgObj.naturalHeight;
    const canvas = acquireCanvas(w, h);
    const ctx = canvas.getContext("2d")!;
    if (imgObj.bitmap) ctx.drawImage(imgObj.bitmap, 0, 0, w, h);
    else ctx.drawImage(imgEl, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    // Convert coords to image space
    const scaleX = w / (imgObj.width * imgObj.scaleX);
    const scaleY = h / (imgObj.height * imgObj.scaleY);
    const startX = Math.round((canvasX - imgObj.x + (imgObj.width * imgObj.scaleX) / 2) * scaleX);
    const startY = Math.round((canvasY - imgObj.y + (imgObj.height * imgObj.scaleY) / 2) * scaleY);

    if (startX < 0 || startX >= w || startY < 0 || startY >= h) { releaseCanvas(canvas); return; }

    // Sample the clicked pixel color
    const si = (startY * w + startX) * 4;
    const targetR = d[si], targetG = d[si + 1], targetB = d[si + 2];
    const tolSq = (tolerance * 2.55) * (tolerance * 2.55);

    // Flood fill to find connected region
    const visited = new Uint8Array(w * h);
    const mask = new Uint8Array(w * h); // 1 = selected
    const stack: number[] = [startY * w + startX];
    visited[startY * w + startX] = 1;

    while (stack.length > 0) {
      const idx = stack.pop()!;
      const pi = idx * 4;
      const dr = d[pi] - targetR;
      const dg = d[pi + 1] - targetG;
      const db = d[pi + 2] - targetB;
      if (dr * dr + dg * dg + db * db > tolSq) continue;

      mask[idx] = 1;
      const x = idx % w, y = (idx - x) / w;
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
          const ni = ny * w + nx;
          if (!visited[ni]) { visited[ni] = 1; stack.push(ni); }
        }
      }
    }

    // Make non-selected pixels transparent
    for (let i = 0; i < w * h; i++) {
      if (!mask[i]) d[i * 4 + 3] = 0;
    }
    ctx.putImageData(imgData, 0, 0);

    const dataUrl = canvas.toDataURL("image/png");
    releaseCanvas(canvas);

    const newImg = new Image();
    newImg.crossOrigin = "anonymous";
    await new Promise<void>((r) => { newImg.onload = () => r(); newImg.src = dataUrl; });
    imgObj.src = dataUrl;
    imgObj.imageElement = newImg;
    imgObj.bitmap = null;
    createImageBitmap(newImg).then((bmp) => { imgObj.bitmap = bmp; this.userDirty = true; }).catch(() => {});
    this.userDirty = true;
    this.onModified?.();
  }

  /* ---- Item 27: Layer mask methods ------------------------------- */

  /**
   * Create a layer mask for the selected object (starts fully visible — white).
   */
  createLayerMask(): void {
    const sel = this.getSelectedObject();
    if (!sel) return;
    const w = Math.ceil(sel.width * sel.scaleX);
    const h = Math.ceil(sel.height * sel.scaleY);
    if (w <= 0 || h <= 0) return;

    const canvas = acquireCanvas(w, h);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    sel.layerMask = canvas.toDataURL("image/png");
    releaseCanvas(canvas);
    this.userDirty = true;
    this.onModified?.();
  }

  /** Remove the layer mask from the selected object. */
  removeLayerMask(): void {
    const sel = this.getSelectedObject();
    if (!sel) return;
    sel.layerMask = undefined;
    this.userDirty = true;
    this.onModified?.();
  }

  /**
   * Paint on the selected object's layer mask.
   * @param x - Canvas X coordinate
   * @param y - Canvas Y coordinate
   * @param radius - Brush radius
   * @param reveal - true = paint white (reveal), false = paint black (hide)
   */
  async paintLayerMask(x: number, y: number, radius: number, reveal: boolean): Promise<void> {
    const sel = this.getSelectedObject();
    if (!sel || !sel.layerMask) return;

    const w = Math.ceil(sel.width * sel.scaleX);
    const h = Math.ceil(sel.height * sel.scaleY);
    const canvas = acquireCanvas(w, h);
    const ctx = canvas.getContext("2d")!;

    // Load existing mask
    const maskImg = new Image();
    await new Promise<void>((r) => { maskImg.onload = () => r(); maskImg.src = sel.layerMask!; });
    ctx.drawImage(maskImg, 0, 0, w, h);

    // Paint on mask (local coords)
    const localX = x - sel.x + w / 2;
    const localY = y - sel.y + h / 2;
    ctx.beginPath();
    ctx.arc(localX, localY, radius, 0, Math.PI * 2);
    ctx.fillStyle = reveal ? "#ffffff" : "#000000";
    ctx.fill();

    sel.layerMask = canvas.toDataURL("image/png");
    releaseCanvas(canvas);
    this.userDirty = true;
  }

  isDrawing(): boolean { return this._isDrawing; }

  startDraw(x: number, y: number): void {
    this._isDrawing = true;
    this._drawingPoints = [{ x, y }];
    this.userDirty = true;
  }

  continueDraw(x: number, y: number): void {
    if (!this._isDrawing) return;
    this._drawingPoints.push({ x, y });
    this.userDirty = true;
  }

  endDraw(): ShapeObject | null {
    if (!this._isDrawing || this._drawingPoints.length < 2) {
      this._isDrawing = false;
      this._drawingPoints = [];
      return null;
    }
    this._isDrawing = false;

    // Simplify points using Douglas-Peucker algorithm
    const simplified = this.douglasPeucker(this._drawingPoints, 2);

    // Convert to SVG path
    const pathParts: string[] = [];
    for (let i = 0; i < simplified.length; i++) {
      const p = simplified[i];
      if (i === 0) pathParts.push(`M ${p.x} ${p.y}`);
      else pathParts.push(`L ${p.x} ${p.y}`);
    }
    const rawPath = pathParts.join(" ");

    // Compute bounding box
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of simplified) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    const bw = Math.max(maxX - minX, 1);
    const bh = Math.max(maxY - minY, 1);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    // Normalize path to 0-100 viewBox
    const normalizedParts: string[] = [];
    for (let i = 0; i < simplified.length; i++) {
      const p = simplified[i];
      const nx = ((p.x - minX) / bw) * 100;
      const ny = ((p.y - minY) / bh) * 100;
      if (i === 0) normalizedParts.push(`M ${nx.toFixed(1)} ${ny.toFixed(1)}`);
      else normalizedParts.push(`L ${nx.toFixed(1)} ${ny.toFixed(1)}`);
    }
    const svgPath = normalizedParts.join(" ");

    this._drawingPoints = [];

    const obj = this.addShape("freehand", {
      fill: "transparent",
      stroke: this._drawColor,
      strokeWidth: this._drawStrokeWidth,
      width: bw,
      height: bh,
      svgPath,
    });
    // Position at the center of the drawn area
    obj.x = cx;
    obj.y = cy;
    this.userDirty = true;
    return obj;
  }

  /** Douglas-Peucker line simplification. */
  private douglasPeucker(points: { x: number; y: number }[], epsilon: number): { x: number; y: number }[] {
    if (points.length <= 2) return points;

    let maxDist = 0;
    let maxIdx = 0;
    const start = points[0];
    const end = points[points.length - 1];

    for (let i = 1; i < points.length - 1; i++) {
      const d = this.perpendicularDist(points[i], start, end);
      if (d > maxDist) {
        maxDist = d;
        maxIdx = i;
      }
    }

    if (maxDist > epsilon) {
      const left = this.douglasPeucker(points.slice(0, maxIdx + 1), epsilon);
      const right = this.douglasPeucker(points.slice(maxIdx), epsilon);
      return [...left.slice(0, -1), ...right];
    }

    return [start, end];
  }

  /** Perpendicular distance from point to line segment. */
  private perpendicularDist(point: { x: number; y: number }, start: { x: number; y: number }, end: { x: number; y: number }): number {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(point.x - start.x, point.y - start.y);
    return Math.abs(dy * point.x - dx * point.y + end.x * start.y - end.y * start.x) / Math.sqrt(lenSq);
  }

  /** Render the current freehand drawing stroke in progress. */
  private renderDrawingStroke(ctx: CanvasRenderingContext2D): void {
    if (!this._isDrawing || this._drawingPoints.length < 2) return;
    ctx.save();
    ctx.strokeStyle = this._drawColor;
    ctx.lineWidth = this._drawStrokeWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(this._drawingPoints[0].x, this._drawingPoints[0].y);
    for (let i = 1; i < this._drawingPoints.length; i++) {
      ctx.lineTo(this._drawingPoints[i].x, this._drawingPoints[i].y);
    }
    ctx.stroke();
    ctx.restore();
  }

  /* ================================================================ *
   *  #15: SMART OBJECTS (REUSABLE SYMBOLS)                             *
   * ================================================================ */

  /**
   * Create a symbol from a single object. Marks it as the master.
   * Returns the generated symbolId.
   */
  createSymbol(objectId: string): string | null {
    const obj = this.objects.find((o) => o.id === objectId);
    if (!obj) return null;
    // Already a symbol? Don't overwrite.
    if (obj.symbolId) return obj.symbolId;
    const sid = uid();
    obj.symbolId = sid;
    obj.isSymbolMaster = true;
    this.userDirty = true;
    this.onModified?.();
    return sid;
  }

  /**
   * Create an instance (clone) of a symbol master.
   * The instance shares the symbolId but is not a master.
   * Offset position by 20px right and 20px down.
   */
  createInstance(symbolId: string): DesignObject | null {
    const master = this.objects.find((o) => o.symbolId === symbolId && o.isSymbolMaster);
    if (!master) return null;

    // Deep clone via serialization round-trip
    const json = this.toJSON();
    const parsed = JSON.parse(json);
    const serialized = (parsed.objects as SerializedObject[]).find((o) => o.id === master.id);
    if (!serialized) return null;

    const newId = uid();
    const cloned = { ...serialized, id: newId, x: serialized.x + 20, y: serialized.y + 20, zIndex: this.nextZIndex++ };
    // Mark as instance, not master
    cloned.symbolId = symbolId;
    cloned.isSymbolMaster = false;

    if (cloned.type === "text") {
      const tObj: TextObject = {
        ...(cloned as any),
        visible: true,
        locked: false,
      };
      this.measureText(tObj);
      this.objects.push(tObj);
      invalidateSpatialCache();
      this.selectObject(newId);
      this.userDirty = true;
      this.onModified?.();
      return tObj;
    } else if (cloned.type === "image") {
      const imgObj: ImageObject = {
        ...(cloned as any),
        visible: true,
        locked: false,
        bitmap: (master as ImageObject).bitmap ?? null,
        imageElement: (master as ImageObject).imageElement ?? null,
      };
      this.objects.push(imgObj);
      invalidateSpatialCache();
      this.selectObject(newId);
      this.userDirty = true;
      this.onModified?.();
      return imgObj;
    } else if (cloned.type === "shape") {
      const shapeObj: ShapeObject = {
        ...(cloned as any),
        visible: true,
        locked: false,
      };
      this.objects.push(shapeObj);
      invalidateSpatialCache();
      this.selectObject(newId);
      this.userDirty = true;
      this.onModified?.();
      return shapeObj;
    }
    return null;
  }

  /**
   * Propagate visual properties from a symbol master to all its instances.
   * Keeps each instance's position, rotation, and scale (so they stay where placed).
   */
  updateSymbolInstances(masterId: string): void {
    const master = this.objects.find((o) => o.id === masterId);
    if (!master || !master.symbolId || !master.isSymbolMaster) return;

    const instances = this.objects.filter(
      (o) => o.symbolId === master.symbolId && o.id !== masterId,
    );
    if (instances.length === 0) return;

    // Properties to preserve on instances (position/transform)
    const keepKeys = new Set(["id", "x", "y", "rotation", "scaleX", "scaleY", "zIndex", "isSymbolMaster"]);

    for (const inst of instances) {
      // Copy all properties from master except position/transform/id
      for (const key of Object.keys(master) as (keyof DesignObject)[]) {
        if (keepKeys.has(key)) continue;
        (inst as any)[key] = (master as any)[key];
      }
      // Ensure instance keeps its own identity
      inst.isSymbolMaster = false;
      // Re-measure text if needed
      if (inst.type === "text") this.measureText(inst as TextObject);
    }
    this.userDirty = true;
  }

  /* ---- Cleanup --------------------------------------------------- */

  dispose(): void {
    this._disposed = true;
    this._loopActive = false;
    if (this.animFrameId) cancelAnimationFrame(this.animFrameId);
    if (this._snapAngleTimer) clearTimeout(this._snapAngleTimer);
    if (this._exportWorker) { this._exportWorker.terminate(); this._exportWorker = null; }
    this.userCanvas.removeEventListener("contextlost", this._handleContextLost);
    this.userCanvas.removeEventListener("contextrestored", this._handleContextRestored);
    this.scaffoldCanvas.removeEventListener("contextlost", this._handleContextLost);
    this.scaffoldCanvas.removeEventListener("contextrestored", this._handleContextRestored);
    this._scaffoldCache = null;
    // Release performance caches
    this._textMeasureCache.clear();
    this._objectHashes.clear();
    this._scaledBitmapCache.clear();
    // Release the LRU bitmap cache — each entry holds an ImageBitmap backed by
    // GPU memory. Without this, unmounting the editor kept GPU resources alive
    // until GC ran the document — often never.
    for (const entry of this._bitmapCache.values()) {
      try { entry.bitmap.close(); } catch { /* already closed */ }
    }
    this._bitmapCache.clear();
    // Release the per-object render cache (OffscreenCanvases). Each canvas
    // retains its backing pixels until explicitly detached.
    for (const entry of this._objectRenderCache.values()) {
      try {
        entry.canvas.width = 0;
        entry.canvas.height = 0;
      } catch { /* already detached */ }
    }
    this._objectRenderCache.clear();
    // Release mockup ImageBitmaps and maps
    for (const entry of this._loadedMockups.values()) {
      if ("close" in entry) try { (entry as ImageBitmap).close(); } catch { /* already closed */ }
    }
    this._loadedMockups.clear();
    this._loadingMockups.clear();
    this._mockupImages = null;
    // Release object ImageBitmaps
    for (const obj of this.objects) {
      if (obj.type === "image" && (obj as ImageObject).bitmap) {
        (obj as ImageObject).bitmap!.close();
      }
    }
    this.objects = [];
  }
}
