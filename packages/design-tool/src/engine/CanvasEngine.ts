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
  TSHIRT_PATH,
  COLLAR,
} from "../templates/tshirt";
import type {
  DesignObject,
  TextObject,
  ImageObject,
  ShapeObject,
  SnapGuide,
  SerializedObject,
  SerializedTextObject,
  SerializedImageObject,
  SerializedShapeObject,
  ObjectId,
  Fill,
  ShapeType,
} from "./types";
import { uid, isGradientFill } from "./types";
import { getCorners, getAABB } from "./hitTest";
import { generateProceduralWrinkleMap, generateHDWrinkleMap, applyDisplacementOverlay } from "./displacementMap";

/* ------------------------------------------------------------------ *
 *  Constants                                                          *
 * ------------------------------------------------------------------ */

const HANDLE_SIZE = 8;
const ROTATE_HANDLE_OFFSET = 24;
const SNAP_THRESHOLD = 5;
const GUIDE_COLOR = "rgba(236, 72, 153, 0.8)";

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
  private scaffoldDirty = true;
  private userDirty = true;
  private animFrameId = 0;
  private _disposed = false;

  /* ---- Scaffold cache (A4) --------------------------------------- */
  private _scaffoldCache: OffscreenCanvas | null = null;
  private _scaffoldCacheColor: string | null = null;
  private _scaffoldCacheGrid: boolean = false;
  private _scaffoldCacheSide: "front" | "back" = "front";

  /* ---- Zoom / Pan (C13) ------------------------------------------ */
  private _zoom = 1;
  private _panX = 0;
  private _panY = 0;

  /* ---- Grid (C14) ------------------------------------------------ */
  private _showGrid = false;

  /* ---- Snap-angle tooltip (B10) ---------------------------------- */
  private _snapAngleLabel: string | null = null;
  private _snapAnglePos: [number, number] = [0, 0];
  private _snapAngleTimer: ReturnType<typeof setTimeout> | null = null;

  /* ---- Export worker (A1) ---------------------------------------- */
  private _exportWorker: Worker | null = null;

  /* ---- Selection -------------------------------------------------- */
  private selectedId: string | null = null;
  private selectedIds: Set<string> = new Set();
  private snapGuides: SnapGuide[] = [];
  /** Marquee selection rectangle (canvas coords). */
  private _marquee: { x1: number; y1: number; x2: number; y2: number } | null = null;

  /* ---- Performance: Text measurement cache (DT-2) ---------------- */
  private _textMeasureCache = new Map<string, number>();
  private _textMeasureCacheLimit = 500;

  /* ---- Performance: Per-object dirty tracking (DT-3) ------------- */
  private _objectHashes = new Map<string, string>();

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
    this.scaffoldCtx = scaffoldCanvas.getContext("2d", { alpha: false })!;
    this.userCtx = userCanvas.getContext("2d", { alpha: true })!;
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this._fullDpr = this.dpr;

    this.resizeCanvases();
    this.startRenderLoop();
  }

  /* ---- D4: Smart resolution scaling -------------------------------- */

  /** Call when user starts a drag/resize/zoom interaction. Drops to half DPR for smoother feel. */
  beginInteraction(): void {
    if (this._interacting) return;
    this._interacting = true;
    if (this._resUpgradeTimer) { clearTimeout(this._resUpgradeTimer); this._resUpgradeTimer = null; }
    const lowDpr = Math.max(1, this._fullDpr * 0.5);
    if (this.dpr !== lowDpr) {
      this.dpr = lowDpr;
      this.resizeCanvases();
    }
  }

  /** Call when user ends interaction. Upgrades back to full DPR after 150ms debounce. */
  endInteraction(): void {
    if (!this._interacting) return;
    this._interacting = false;
    if (this._resUpgradeTimer) clearTimeout(this._resUpgradeTimer);
    this._resUpgradeTimer = setTimeout(() => {
      this._resUpgradeTimer = null;
      if (this.dpr !== this._fullDpr) {
        this.dpr = this._fullDpr;
        this.resizeCanvases();
      }
    }, 150);
  }

  /* ---- Canvas sizing (HiDPI) ------------------------------------- */

  private resizeCanvases(): void {
    const dpr = this.dpr;
    for (const c of [this.scaffoldCanvas, this.userCanvas]) {
      c.width = CANVAS_W * dpr;
      c.height = CANVAS_H * dpr;
      c.style.width = `${CANVAS_W}px`;
      c.style.height = `${CANVAS_H}px`;
    }
    this.scaffoldCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.userCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.scaffoldDirty = true;
    this.userDirty = true;
  }

  /* ================================================================ *
   *  RENDER LOOP                                                      *
   * ================================================================ */

  private startRenderLoop(): void {
    const loop = () => {
      if (this._disposed) return;
      if (this.scaffoldDirty) {
        this.renderScaffold();
        this.scaffoldDirty = false;
      }
      if (this.userDirty) {
        this.renderUserLayer();
        this.userDirty = false;
      }
      this.animFrameId = requestAnimationFrame(loop);
    };
    this.animFrameId = requestAnimationFrame(loop);
  }

  /** Force full repaint on next frame. */
  public markDirty(): void {
    this.userDirty = true;
  }

  public markAllDirty(): void {
    this.scaffoldDirty = true;
    this.userDirty = true;
  }

  private getActiveSafezone() {
    return getSafezoneForSide(this.sideView);
  }

  /* ---- Scaffold layer (background + tshirt + safezone) ------------ */

  private renderScaffold(): void {
    const ctx = this.scaffoldCtx;
    const w = CANVAS_W;
    const h = CANVAS_H;
    const isZoomed = this._zoom !== 1 || this._panX !== 0 || this._panY !== 0;

    // A4: Use cached scaffold if available and colour/grid/zoom hasn't changed
    if (
      this._scaffoldCache &&
      this._scaffoldCacheColor === this.tshirtColor &&
      this._scaffoldCacheGrid === this._showGrid &&
      this._scaffoldCacheSide === this.sideView &&
      !isZoomed
    ) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this._scaffoldCache, 0, 0);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.restore();
      return;
    }

    // Clear scaffold canvas before drawing (needed when zoomed)
    ctx.clearRect(0, 0, w, h);

    // Apply zoom/pan transform so scaffold matches user layer
    ctx.save();
    ctx.translate(this._panX, this._panY);
    ctx.scale(this._zoom, this._zoom);

    // Background — studio-style gradient
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#f8faff");
    grad.addColorStop(0.5, "#f1f5ff");
    grad.addColorStop(1, "#e8eeff");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Drop shadow for 3D depth
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.10)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 6;
    ctx.beginPath();
    const [first, ...rest] = TSHIRT_PATH;
    ctx.moveTo(first[0], first[1]);
    for (const [px, py] of rest) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.fillStyle = this.tshirtColor;
    ctx.fill();
    ctx.restore();

    // T-shirt body (clean fill without shadow)
    ctx.beginPath();
    ctx.moveTo(first[0], first[1]);
    for (const [px, py] of rest) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.fillStyle = this.tshirtColor;
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.10)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Fabric shading — radial gradient for natural highlight/shadow
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(first[0], first[1]);
    for (const [px, py] of rest) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.clip();
    const fabricGrad = ctx.createRadialGradient(
      w / 2, h * 0.38, 25,
      w / 2, h * 0.38, w * 0.48,
    );
    fabricGrad.addColorStop(0, "rgba(255,255,255,0.07)");
    fabricGrad.addColorStop(0.5, "rgba(0,0,0,0.0)");
    fabricGrad.addColorStop(1, "rgba(0,0,0,0.05)");
    ctx.fillStyle = fabricGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle centre seam stitch (from collar to hem)
    const seamTop = COLLAR.cy + COLLAR.ry + 2;  // just below collar
    const seamBottom = CANVAS_H - 65;            // just above hem
    ctx.setLineDash([2.5, 3.5]);
    ctx.strokeStyle = "rgba(0,0,0,0.04)";
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(w / 2, seamTop);
    ctx.lineTo(w / 2, seamBottom);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Collar (only on front view)
    if (this.sideView === "front") {
      ctx.beginPath();
      ctx.ellipse(COLLAR.cx, COLLAR.cy, COLLAR.rx, COLLAR.ry, 0, 0, Math.PI * 2);
      ctx.closePath();
      // Collar gradient for depth
      const collarGrad = ctx.createRadialGradient(
        COLLAR.cx, COLLAR.cy - 3, 4,
        COLLAR.cx, COLLAR.cy, COLLAR.rx,
      );
      collarGrad.addColorStop(0, "#f0f4ff");
      collarGrad.addColorStop(1, "#e0e6f0");
      ctx.fillStyle = collarGrad;
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.14)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Inner collar ring
      ctx.beginPath();
      ctx.ellipse(COLLAR.cx, COLLAR.cy + 2, COLLAR.rx - 3, COLLAR.ry - 3, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(0,0,0,0.05)";
      ctx.lineWidth = 0.8;
      ctx.stroke();
    } else {
      // Back neck
      ctx.beginPath();
      ctx.moveTo(COLLAR.cx - COLLAR.rx, COLLAR.cy);
      ctx.quadraticCurveTo(COLLAR.cx, COLLAR.cy - 10, COLLAR.cx + COLLAR.rx, COLLAR.cy);
      ctx.strokeStyle = "rgba(0,0,0,0.15)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Safezone overlay
    this.drawSafezoneOverlay(ctx);

    // C14: Grid overlay
    if (this._showGrid) {
      this.drawGridOverlay(ctx);
    }

    // Close the zoom/pan transform
    ctx.restore();

    // A4: Cache the scaffold to an OffscreenCanvas (only when not zoomed)
    if (!isZoomed) {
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
        }
      } catch { /* fallback: no caching */ }
    }
  }

  private drawSafezoneOverlay(ctx: CanvasRenderingContext2D): void {
    const sz = this.getActiveSafezone();
    ctx.save();

    // Dim non-printable area
    ctx.fillStyle = "rgba(0,0,0,0.04)";
    ctx.beginPath();
    ctx.rect(0, 0, CANVAS_W, CANVAS_H);
    ctx.rect(sz.x + sz.width, sz.y, -sz.width, sz.height);
    ctx.fill("evenodd");

    // Dashed border
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = "rgba(79, 70, 229, 0.85)";
    ctx.lineWidth = 2;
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

    // Label
    ctx.font = "bold 11px Inter, system-ui, sans-serif";
    ctx.fillStyle = "rgba(79, 70, 229, 0.85)";
    ctx.textAlign = "center";
    ctx.fillText("A4 PRINT AREA", sz.x + sz.width / 2, sz.y - 6);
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

    for (const obj of sorted) {
      ctx.save();
      ctx.translate(obj.x, obj.y);
      ctx.rotate(obj.rotation);
      ctx.scale(obj.scaleX, obj.scaleY);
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

      if (obj.type === "text") {
        const textObj = obj as TextObject;
        const _warpType = textObj.warpType ?? "none";
        if (_warpType !== "none" && _warpType !== "arc") {
          this.renderWarpedText(ctx, textObj);
        } else if (textObj.arcRadius && textObj.arcRadius !== 0) {
          this.renderCurvedText(ctx, textObj);
        } else {
          this.renderText(ctx, textObj);
        }
      } else if (obj.type === "image") {
        this.renderImage(ctx, obj, unchanged);
      } else if (obj.type === "shape") {
        this.renderShape(ctx, obj as ShapeObject);
      }

      ctx.restore();
    }

    // Draw selection & guides on top
    if (this.selectedIds.size > 1) {
      // Draw individual selections for each multi-selected object
      for (const id of this.selectedIds) {
        const obj = this.objects.find(o => o.id === id);
        if (obj) this.drawSelection(ctx, obj);
      }
      // Draw group bounding box
      const bounds = this.getMultiSelectionBounds();
      if (bounds) {
        ctx.save();
        ctx.strokeStyle = "#4f46e5";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(bounds.x, bounds.y, bounds.width, bounds.height);
        ctx.setLineDash([]);
        ctx.restore();
      }
    } else if (this.selectedId) {
      const sel = this.objects.find((o) => o.id === this.selectedId);
      if (sel) this.drawSelection(ctx, sel);
    }

    // Draw marquee selection rectangle
    if (this._marquee) {
      ctx.save();
      const { x1, y1, x2, y2 } = this._marquee;
      ctx.fillStyle = "rgba(79, 70, 229, 0.08)";
      ctx.strokeStyle = "rgba(79, 70, 229, 0.5)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
      ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Draw snap guides
    this.drawSnapGuides(ctx);

    // B10: Draw snap-angle tooltip
    if (this._snapAngleLabel) {
      this.drawSnapAngleTooltip(ctx);
    }

    ctx.restore(); // pop zoom/pan
  }

  /* ---- Text rendering -------------------------------------------- */

  private renderText(ctx: CanvasRenderingContext2D, obj: TextObject): void {
    /* F6: Auto-fit — scale fontSize to fill bounding box width */
    let fontSize = obj.fontSize;
    if (obj.autoFit && obj.width > 0) {
      const testFont = `${obj.fontStyle} ${obj.fontWeight} ${obj.fontSize}px ${obj.fontFamily}`;
      ctx.font = testFont;
      const lines = obj.text.split("\n");
      let maxWidth = 0;
      for (const line of lines) {
        const m = ctx.measureText(line);
        if (m.width > maxWidth) maxWidth = m.width;
      }
      if (maxWidth > 0) {
        const targetWidth = obj.width * obj.scaleX;
        const ratio = targetWidth / maxWidth;
        fontSize = Math.max(8, Math.min(200, Math.round(obj.fontSize * ratio)));
      }
    }

    const style = `${obj.fontStyle} ${obj.fontWeight} ${fontSize}px ${obj.fontFamily}`;
    ctx.font = style;
    ctx.textAlign = obj.textAlign;
    ctx.textBaseline = "middle";

    // Enable sub-pixel rendering
    (ctx as any).imageSmoothingEnabled = true;
    (ctx as any).imageSmoothingQuality = "high";

    // Letter spacing
    if (obj.letterSpacing && obj.letterSpacing !== 0) {
      (ctx as any).letterSpacing = `${obj.letterSpacing}px`;
    }

    const lines = obj.text.split("\n");
    const lineHeight = obj.fontSize * 1.25;
    const totalHeight = lines.length * lineHeight;
    let startY = -totalHeight / 2 + lineHeight / 2;

    // Alignment x-offset
    let alignX = 0;
    if (obj.textAlign === "left") alignX = -obj.width / 2;
    else if (obj.textAlign === "right") alignX = obj.width / 2;

    for (const line of lines) {
      // Shadow
      if (obj.shadow) {
        ctx.save();
        ctx.shadowOffsetX = obj.shadow.offsetX;
        ctx.shadowOffsetY = obj.shadow.offsetY;
        ctx.shadowBlur = obj.shadow.blur;
        ctx.shadowColor = obj.shadow.color;
        ctx.fillStyle = obj.fill;
        ctx.fillText(line, alignX, startY);
        ctx.restore();
      }

      // Outline / stroke
      if (obj.outline) {
        ctx.strokeStyle = obj.outline.color;
        ctx.lineWidth = obj.outline.width;
        ctx.lineJoin = "round";
        ctx.strokeText(line, alignX, startY);
      }

      // Fill
      ctx.fillStyle = obj.fill;
      ctx.fillText(line, alignX, startY);

      startY += lineHeight;
    }

    // Reset letter spacing
    if (obj.letterSpacing && obj.letterSpacing !== 0) {
      (ctx as any).letterSpacing = "0px";
    }
  }

  /* ---- Curved text rendering ------------------------------------- */

  private renderCurvedText(ctx: CanvasRenderingContext2D, obj: TextObject): void {
    const radius = Math.abs(obj.arcRadius);
    const clockwise = obj.arcRadius > 0;
    const text = obj.text;
    const style = `${obj.fontStyle} ${obj.fontWeight} ${obj.fontSize}px ${obj.fontFamily}`;
    ctx.font = style;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Measure total arc length needed
    const charWidths: number[] = [];
    let totalWidth = 0;
    for (let i = 0; i < text.length; i++) {
      const w = ctx.measureText(text[i]).width + (obj.letterSpacing || 0);
      charWidths.push(w);
      totalWidth += w;
    }

    // Calculate the angular span
    const totalAngle = totalWidth / radius;
    let startAngle = -totalAngle / 2;

    // If curving upward (positive arcRadius), characters go along top of arc
    // If curving downward (negative), go along the bottom
    const direction = clockwise ? 1 : -1;

    for (let i = 0; i < text.length; i++) {
      const halfCharAngle = (charWidths[i] / 2) / radius;
      const angle = startAngle + halfCharAngle;

      ctx.save();

      // Position on the arc, centered at object origin
      const x = radius * Math.sin(angle * direction);
      const rawY = -radius * Math.cos(angle * direction);
      // Offset so the arc midpoint sits at y=0 (stable anchor)
      const arcCenterY = clockwise ? -radius : radius;
      const y = rawY - arcCenterY;

      ctx.translate(x, y);
      ctx.rotate(angle * direction);

      // Shadow
      if (obj.shadow) {
        ctx.save();
        ctx.shadowOffsetX = obj.shadow.offsetX;
        ctx.shadowOffsetY = obj.shadow.offsetY;
        ctx.shadowBlur = obj.shadow.blur;
        ctx.shadowColor = obj.shadow.color;
        ctx.fillStyle = obj.fill;
        ctx.fillText(text[i], 0, 0);
        ctx.restore();
      }

      // Outline
      if (obj.outline) {
        ctx.strokeStyle = obj.outline.color;
        ctx.lineWidth = obj.outline.width;
        ctx.lineJoin = "round";
        ctx.strokeText(text[i], 0, 0);
      }

      ctx.fillStyle = obj.fill;
      ctx.fillText(text[i], 0, 0);

      ctx.restore();

      startAngle += (charWidths[i] / radius);
    }
  }

  /* ---- F5: Warped text rendering --------------------------------- */

  private renderWarpedText(ctx: CanvasRenderingContext2D, obj: TextObject): void {
    const warpType = obj.warpType ?? "none";
    const intensity = (obj.warpIntensity ?? 50) / 100;
    const text = obj.text;
    const style = `${obj.fontStyle} ${obj.fontWeight} ${obj.fontSize}px ${obj.fontFamily}`;
    ctx.font = style;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Measure characters
    const charWidths: number[] = [];
    let totalWidth = 0;
    for (let i = 0; i < text.length; i++) {
      const w = ctx.measureText(text[i]).width + (obj.letterSpacing || 0);
      charWidths.push(w);
      totalWidth += w;
    }

    const amplitude = obj.fontSize * intensity * 0.8;
    let xPos = -totalWidth / 2;

    for (let i = 0; i < text.length; i++) {
      const halfChar = charWidths[i] / 2;
      const charCenter = xPos + halfChar;
      const t = totalWidth > 0 ? (charCenter + totalWidth / 2) / totalWidth : 0.5; // 0-1 across text

      let yOffset = 0;
      let rotation = 0;

      switch (warpType) {
        case "wave":
          yOffset = Math.sin(t * Math.PI * 2) * amplitude;
          rotation = Math.cos(t * Math.PI * 2) * intensity * 0.3;
          break;
        case "flag":
          yOffset = Math.sin(t * Math.PI * 3) * amplitude * (0.3 + t * 0.7);
          rotation = Math.cos(t * Math.PI * 3) * intensity * 0.2 * (0.3 + t * 0.7);
          break;
        case "inflate": {
          const dist = Math.abs(t - 0.5) * 2; // 0 at center, 1 at edges
          yOffset = -(1 - dist * dist) * amplitude;
          break;
        }
        case "bridge":
          yOffset = -(1 - Math.pow(t * 2 - 1, 2)) * amplitude;
          break;
        case "valley":
          yOffset = (1 - Math.pow(t * 2 - 1, 2)) * amplitude;
          break;
      }

      ctx.save();
      ctx.translate(charCenter, yOffset);
      ctx.rotate(rotation);

      // Shadow
      if (obj.shadow) {
        ctx.save();
        ctx.shadowOffsetX = obj.shadow.offsetX;
        ctx.shadowOffsetY = obj.shadow.offsetY;
        ctx.shadowBlur = obj.shadow.blur;
        ctx.shadowColor = obj.shadow.color;
        ctx.fillStyle = obj.fill;
        ctx.fillText(text[i], 0, 0);
        ctx.restore();
      }

      // Outline
      if (obj.outline) {
        ctx.strokeStyle = obj.outline.color;
        ctx.lineWidth = obj.outline.width;
        ctx.lineJoin = "round";
        ctx.strokeText(text[i], 0, 0);
      }

      ctx.fillStyle = obj.fill;
      ctx.fillText(text[i], 0, 0);
      ctx.restore();

      xPos += charWidths[i];
    }
  }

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
      obj.filters.saturation !== 100 || obj.filters.blur > 0 || obj.filters.hueRotate !== 0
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
    const filterHash = hasFilters && obj.filters
      ? `|${obj.filters.brightness}|${obj.filters.contrast}|${obj.filters.saturation}|${obj.filters.blur}|${obj.filters.hueRotate}`
      : "";
    const cacheKey = `${obj.id}|${Math.round(w)}|${Math.round(h)}${filterHash}`;
    const cached = this._scaledBitmapCache.get(cacheKey);
    if (cached && unchanged) {
      ctx.drawImage(cached.canvas, -w / 2, -h / 2, w, h);
      if (hasFilters) ctx.filter = "none";
      return;
    }

    // Draw normally
    ctx.drawImage(drawable, -w / 2, -h / 2, w, h);

    // Reset filter
    if (hasFilters) ctx.filter = "none";

    // DT-5: Cache the rendered result at display size for future frames
    try {
      if (typeof OffscreenCanvas !== "undefined" && w > 0 && h > 0) {
        const cw = Math.round(w * this.dpr);
        const ch = Math.round(h * this.dpr);
        if (cw > 0 && ch > 0 && cw <= 4096 && ch <= 4096) {
          const oc = new OffscreenCanvas(cw, ch);
          const octx = oc.getContext("2d")!;
          octx.drawImage(drawable, 0, 0, cw, ch);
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
    const base = `${obj.x}|${obj.y}|${obj.rotation}|${obj.scaleX}|${obj.scaleY}|${obj.width}|${obj.height}|${obj.zIndex}|${obj.opacity}|${obj.blendMode ?? ""}`;
    if (obj.type === "text") {
      const t = obj as TextObject;
      return `${base}|${t.text}|${t.fill}|${t.fontSize}|${t.fontFamily}|${t.arcRadius}|${t.warpType ?? ""}|${t.warpIntensity ?? ""}`;
    }
    if (obj.type === "image") {
      const img = obj as ImageObject;
      const f = img.filters;
      return `${base}|${img.src}${f ? `|${f.brightness}|${f.contrast}|${f.saturation}|${f.blur}|${f.hueRotate}` : ""}`;
    }
    if (obj.type === "shape") {
      const s = obj as ShapeObject;
      return `${base}|${s.shapeType}|${JSON.stringify(s.fill)}|${s.stroke}|${s.strokeWidth}|${s.cornerRadius}|${s.points}`;
    }
    return base;
  }

  /* ---- Selection chrome ------------------------------------------ */

  private drawSelection(ctx: CanvasRenderingContext2D, obj: DesignObject): void {
    const corners = getCorners(obj);
    const { tl, tr, bl, br, rotateHandle } = corners;

    ctx.save();

    // Selection box
    ctx.beginPath();
    ctx.moveTo(tl[0], tl[1]);
    ctx.lineTo(tr[0], tr[1]);
    ctx.lineTo(br[0], br[1]);
    ctx.lineTo(bl[0], bl[1]);
    ctx.closePath();
    ctx.strokeStyle = "#4f46e5";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([]);
    ctx.stroke();

    // Corner handles
    const handleR = HANDLE_SIZE / 2;
    for (const [cx, cy] of [tl, tr, bl, br]) {
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = "#4f46e5";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.rect(cx - handleR, cy - handleR, HANDLE_SIZE, HANDLE_SIZE);
      ctx.fill();
      ctx.stroke();
    }

    // Rotation handle line
    const topMid: [number, number] = [(tl[0] + tr[0]) / 2, (tl[1] + tr[1]) / 2];
    ctx.beginPath();
    ctx.moveTo(topMid[0], topMid[1]);
    ctx.lineTo(rotateHandle[0], rotateHandle[1]);
    ctx.strokeStyle = "#4f46e5";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Rotation handle circle
    ctx.beginPath();
    ctx.arc(rotateHandle[0], rotateHandle[1], 5, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.strokeStyle = "#4f46e5";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Rotation icon (↻)
    ctx.fillStyle = "#4f46e5";
    ctx.font = "9px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("↻", rotateHandle[0], rotateHandle[1]);

    ctx.restore();
  }

  /* ---- Snap guides ----------------------------------------------- */

  private drawSnapGuides(ctx: CanvasRenderingContext2D): void {
    if (this.snapGuides.length === 0) return;
    const sz = this.getActiveSafezone();
    const sel = this.selectedId ? this.objects.find((o) => o.id === this.selectedId) : null;
    ctx.save();
    ctx.strokeStyle = GUIDE_COLOR;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);

    for (const guide of this.snapGuides) {
      ctx.beginPath();
      if (guide.axis === "x") {
        ctx.moveTo(guide.position, sz.y);
        ctx.lineTo(guide.position, sz.y + sz.height);
      } else {
        ctx.moveTo(sz.x, guide.position);
        ctx.lineTo(sz.x + sz.width, guide.position);
      }
      ctx.stroke();
    }

    ctx.setLineDash([]);

    // E5: Distance labels — show pixel distance from object edges to safezone
    if (sel) {
      const aabb = getAABB(sel);
      ctx.font = "bold 9px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const distLeft = Math.round(aabb.x - sz.x);
      const distRight = Math.round((sz.x + sz.width) - (aabb.x + aabb.width));
      const distTop = Math.round(aabb.y - sz.y);
      const distBottom = Math.round((sz.y + sz.height) - (aabb.y + aabb.height));

      const drawDistLabel = (x: number, y: number, text: string) => {
        const tw = ctx.measureText(text).width + 6;
        ctx.fillStyle = "rgba(79, 70, 229, 0.85)";
        ctx.beginPath();
        ctx.roundRect(x - tw / 2, y - 7, tw, 14, 3);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.fillText(text, x, y);
      };

      // Show distances for snap guides that are active
      for (const guide of this.snapGuides) {
        if (guide.axis === "x") {
          // Vertical guide — show horizontal distances
          if (distLeft >= 0 && distLeft < 200) {
            const labelY = aabb.y + aabb.height / 2;
            drawDistLabel(sz.x + distLeft / 2, labelY, `${distLeft}px`);
          }
          if (distRight >= 0 && distRight < 200) {
            const labelY = aabb.y + aabb.height / 2;
            drawDistLabel(aabb.x + aabb.width + distRight / 2, labelY, `${distRight}px`);
          }
        } else {
          // Horizontal guide — show vertical distances
          if (distTop >= 0 && distTop < 200) {
            const labelX = aabb.x + aabb.width / 2;
            drawDistLabel(labelX, sz.y + distTop / 2, `${distTop}px`);
          }
          if (distBottom >= 0 && distBottom < 200) {
            const labelX = aabb.x + aabb.width / 2;
            drawDistLabel(labelX, aabb.y + aabb.height + distBottom / 2, `${distBottom}px`);
          }
        }
      }
    }

    ctx.restore();
  }

  /* ---- B10: Snap-angle tooltip ----------------------------------- */

  private drawSnapAngleTooltip(ctx: CanvasRenderingContext2D): void {
    if (!this._snapAngleLabel) return;
    const [tx, ty] = this._snapAnglePos;
    const text = this._snapAngleLabel;

    ctx.save();
    ctx.font = "bold 11px Inter, system-ui, sans-serif";
    const w = ctx.measureText(text).width + 12;
    const h = 22;
    const x = tx - w / 2;
    const y = ty - h - 8;

    // Rounded rect background
    ctx.fillStyle = "rgba(79, 70, 229, 0.9)";
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 4);
    ctx.fill();

    // Text
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, tx, y + h / 2);
    ctx.restore();
  }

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
  }

  setTshirtColor(color: string): void {
    this.tshirtColor = color;
    this._scaffoldCache = null; // invalidate cache
    this.scaffoldDirty = true;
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
    this.selectObject(obj.id);
    this.userDirty = true;
    return obj;
  }

  /** Measure and update a text object's width/height. */
  measureText(obj: TextObject): void {
    const ctx = this.userCtx;
    const style = `${obj.fontStyle} ${obj.fontWeight} ${obj.fontSize}px ${obj.fontFamily}`;
    ctx.font = style;

    const lines = obj.text.split("\n");
    let maxWidth = 0;
    for (const line of lines) {
      maxWidth = Math.max(maxWidth, this.measureTextCached(ctx, line, style));
    }
    const lineHeight = obj.fontSize * 1.25;
    let finalWidth = maxWidth + 4; // small padding
    let finalHeight = lines.length * lineHeight;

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

  /** DT-2: Cached text width measurement to avoid redundant measureText calls */
  private measureTextCached(ctx: CanvasRenderingContext2D, text: string, fontStyle: string): number {
    const key = `${fontStyle}|${text}`;
    const cached = this._textMeasureCache.get(key);
    if (cached !== undefined) return cached;
    // Evict oldest entries if cache is too large
    if (this._textMeasureCache.size >= this._textMeasureCacheLimit) {
      const firstKey = this._textMeasureCache.keys().next().value;
      if (firstKey !== undefined) this._textMeasureCache.delete(firstKey);
    }
    ctx.font = fontStyle;
    const width = ctx.measureText(text).width;
    this._textMeasureCache.set(key, width);
    return width;
  }

  /* ---- Add image ------------------------------------------------- */

  async addImage(src: string, _fileName: string): Promise<ImageObject> {
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Image load failed"));
      img.src = src;
    });

    // Create ImageBitmap for faster rendering
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(img);
    } catch { /* fallback to img element */ }

    const sz = this.getActiveSafezone();
    const maxW = sz.width - 10;
    const maxH = sz.height - 10;
    const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight, 1);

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
      bitmap,
      imageElement: img,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
    };

    this.objects.push(obj);
    this.selectObject(obj.id);
    this.userDirty = true;
    return obj;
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
    this.selectObject(obj.id);
    this.userDirty = true;
    return obj;
  }

  /** F11/F10: Add a pre-built object directly (for paste/clipart). */
  addObjectDirect(obj: DesignObject): void {
    obj.zIndex = this.nextZIndex++;
    this.objects.push(obj);
    if (obj.type === "text") this.measureText(obj as TextObject);
    this.selectObject(obj.id);
    this.userDirty = true;
  }

  /* ---- Shape rendering ------------------------------------------- */

  private createFillStyle(ctx: CanvasRenderingContext2D, fill: Fill, w: number, h: number): string | CanvasGradient {
    if (!isGradientFill(fill)) return fill;
    if (fill.type === "radial") {
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(w, h) / 2);
      for (const stop of fill.stops) grad.addColorStop(stop.offset, stop.color);
      return grad;
    }
    // Linear gradient
    const angle = (fill.angle * Math.PI) / 180;
    const len = Math.max(w, h) / 2;
    const dx = Math.cos(angle) * len;
    const dy = Math.sin(angle) * len;
    const grad = ctx.createLinearGradient(-dx, -dy, dx, dy);
    for (const stop of fill.stops) grad.addColorStop(stop.offset, stop.color);
    return grad;
  }

  private renderShape(ctx: CanvasRenderingContext2D, obj: ShapeObject): void {
    const hw = obj.width / 2;
    const hh = obj.height / 2;

    // SVG path clipart: scale path from viewBox 0 0 100 100 into object bounds
    if (obj.svgPath) {
      ctx.save();
      ctx.translate(-hw, -hh);
      ctx.scale(obj.width / 100, obj.height / 100);
      const path = new Path2D(obj.svgPath);
      const fillStyle = this.createFillStyle(ctx, obj.fill, 100, 100);
      ctx.fillStyle = fillStyle as string;
      ctx.fill(path);
      if (obj.stroke && obj.strokeWidth > 0) {
        ctx.strokeStyle = obj.stroke;
        ctx.lineWidth = obj.strokeWidth * (100 / Math.max(obj.width, obj.height));
        ctx.stroke(path);
      }
      ctx.restore();
      return;
    }

    ctx.beginPath();
    switch (obj.shapeType) {
      case "rectangle":
        if (obj.cornerRadius > 0) {
          this.roundRect(ctx, -hw, -hh, obj.width, obj.height, obj.cornerRadius);
        } else {
          ctx.rect(-hw, -hh, obj.width, obj.height);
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
        const sides = 6;
        for (let i = 0; i < sides; i++) {
          const angle = (Math.PI * 2 * i) / sides - Math.PI / 2;
          const px = Math.cos(angle) * hw;
          const py = Math.sin(angle) * hh;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        break;
      }

      case "star": {
        const pts = obj.points || 5;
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

      case "heart": {
        // Heart shape using bezier curves
        ctx.moveTo(0, hh * 0.4);
        ctx.bezierCurveTo(-hw, -hh * 0.2, -hw, -hh * 0.9, 0, -hh * 0.4);
        ctx.bezierCurveTo(hw, -hh * 0.9, hw, -hh * 0.2, 0, hh * 0.4);
        ctx.closePath();
        break;
      }

      case "badge": {
        // Rounded rectangle with notch at top
        const r = Math.min(hw, hh) * 0.15;
        this.roundRect(ctx, -hw, -hh, obj.width, obj.height, r);
        break;
      }

      case "pentagon": {
        const sides5 = 5;
        for (let i = 0; i < sides5; i++) {
          const angle = (Math.PI * 2 * i) / sides5 - Math.PI / 2;
          const px = Math.cos(angle) * hw;
          const py = Math.sin(angle) * hh;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        break;
      }

      case "octagon": {
        const sides8 = 8;
        for (let i = 0; i < sides8; i++) {
          const angle = (Math.PI * 2 * i) / sides8 - Math.PI / 2;
          const px = Math.cos(angle) * hw;
          const py = Math.sin(angle) * hh;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        break;
      }

      case "cross": {
        const arm = 0.3;
        ctx.moveTo(-hw * arm, -hh);
        ctx.lineTo(hw * arm, -hh);
        ctx.lineTo(hw * arm, -hh * arm);
        ctx.lineTo(hw, -hh * arm);
        ctx.lineTo(hw, hh * arm);
        ctx.lineTo(hw * arm, hh * arm);
        ctx.lineTo(hw * arm, hh);
        ctx.lineTo(-hw * arm, hh);
        ctx.lineTo(-hw * arm, hh * arm);
        ctx.lineTo(-hw, hh * arm);
        ctx.lineTo(-hw, -hh * arm);
        ctx.lineTo(-hw * arm, -hh * arm);
        ctx.closePath();
        break;
      }

      case "crescent": {
        ctx.arc(0, 0, Math.min(hw, hh), 0, Math.PI * 2);
        ctx.moveTo(hw * 0.5, 0);
        ctx.arc(hw * 0.3, -hh * 0.15, Math.min(hw, hh) * 0.78, 0, Math.PI * 2, true);
        break;
      }

      case "lightning": {
        ctx.moveTo(-hw * 0.1, -hh);
        ctx.lineTo(hw * 0.5, -hh);
        ctx.lineTo(hw * 0.05, -hh * 0.05);
        ctx.lineTo(hw * 0.5, -hh * 0.05);
        ctx.lineTo(-hw * 0.3, hh);
        ctx.lineTo(-hw * 0.05, hh * 0.15);
        ctx.lineTo(-hw * 0.5, hh * 0.15);
        ctx.closePath();
        break;
      }

      case "cloud": {
        ctx.moveTo(-hw * 0.4, hh * 0.3);
        ctx.bezierCurveTo(-hw, hh * 0.3, -hw, -hh * 0.3, -hw * 0.4, -hh * 0.3);
        ctx.bezierCurveTo(-hw * 0.4, -hh, hw * 0.1, -hh, hw * 0.1, -hh * 0.3);
        ctx.bezierCurveTo(hw * 0.1, -hh * 0.8, hw * 0.8, -hh * 0.8, hw * 0.7, -hh * 0.15);
        ctx.bezierCurveTo(hw, -hh * 0.1, hw, hh * 0.3, hw * 0.5, hh * 0.3);
        ctx.closePath();
        break;
      }

      case "speech-bubble": {
        const bw = hw * 0.95;
        const bh = hh * 0.7;
        const cr = Math.min(bw, bh) * 0.25;
        this.roundRect(ctx, -bw, -hh, bw * 2, bh * 2, cr);
        // Tail
        ctx.moveTo(-bw * 0.1, bh);
        ctx.lineTo(-bw * 0.3, hh);
        ctx.lineTo(bw * 0.2, bh);
        break;
      }

      case "ribbon": {
        const rh = hh * 0.6;
        ctx.moveTo(-hw, -rh);
        ctx.lineTo(hw, -rh);
        ctx.lineTo(hw, rh);
        ctx.lineTo(hw * 0.8, rh * 0.6);
        ctx.lineTo(hw, rh * 0.2);
        ctx.lineTo(hw, -rh);
        // right notch
        ctx.moveTo(-hw, -rh);
        ctx.lineTo(hw, -rh);
        ctx.lineTo(hw, rh);
        ctx.lineTo(0, rh * 0.7);
        ctx.lineTo(-hw, rh);
        ctx.closePath();
        break;
      }

      case "burst": {
        const burstPts = 12;
        const outerBurst = Math.min(hw, hh);
        const innerBurst = outerBurst * 0.55;
        for (let i = 0; i < burstPts * 2; i++) {
          const angle = (Math.PI * i) / burstPts - Math.PI / 2;
          const br = i % 2 === 0 ? outerBurst : innerBurst;
          const px = Math.cos(angle) * br;
          const py = Math.sin(angle) * br;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        break;
      }

      case "spiral": {
        const maxR = Math.min(hw, hh) * 0.9;
        const turns = 3;
        const steps = turns * 60;
        for (let i = 0; i <= steps; i++) {
          const angle = (i / steps) * turns * Math.PI * 2;
          const sr = (i / steps) * maxR;
          const sx = Math.cos(angle) * sr;
          const sy = Math.sin(angle) * sr;
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        break;
      }

      case "line":
        ctx.moveTo(-hw, 0);
        ctx.lineTo(hw, 0);
        break;

      case "arrow":
        ctx.moveTo(-hw, 0);
        ctx.lineTo(hw, 0);
        break;
    }

    // Fill (skip for line/arrow/spiral)
    if (obj.shapeType !== "line" && obj.shapeType !== "arrow" && obj.shapeType !== "spiral") {
      const fillStyle = this.createFillStyle(ctx, obj.fill, obj.width, obj.height);
      ctx.fillStyle = fillStyle as string;
      ctx.fill();
    }

    // Stroke
    if (obj.stroke && obj.strokeWidth > 0) {
      ctx.strokeStyle = obj.stroke;
      ctx.lineWidth = obj.strokeWidth;
      ctx.stroke();
    } else if (obj.shapeType === "line" || obj.shapeType === "arrow" || obj.shapeType === "spiral") {
      // Lines/spirals always have a stroke
      const fillStyle = this.createFillStyle(ctx, obj.fill, obj.width, obj.height);
      ctx.strokeStyle = fillStyle as string;
      ctx.lineWidth = obj.strokeWidth || 3;
      ctx.stroke();
    }

    // Arrow heads
    if (obj.shapeType === "arrow") {
      const arrowSize = 10;
      const fillStyle = this.createFillStyle(ctx, obj.fill, obj.width, obj.height);
      ctx.fillStyle = fillStyle as string;
      if (obj.arrowHead === "end" || obj.arrowHead === "both") {
        ctx.beginPath();
        ctx.moveTo(hw, 0);
        ctx.lineTo(hw - arrowSize, -arrowSize / 2);
        ctx.lineTo(hw - arrowSize, arrowSize / 2);
        ctx.closePath();
        ctx.fill();
      }
      if (obj.arrowHead === "start" || obj.arrowHead === "both") {
        ctx.beginPath();
        ctx.moveTo(-hw, 0);
        ctx.lineTo(-hw + arrowSize, -arrowSize / 2);
        ctx.lineTo(-hw + arrowSize, arrowSize / 2);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  private roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    r = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /* ---- Selection ------------------------------------------------- */

  selectObject(id: string | null): void {
    this.selectedId = id;
    this.selectedIds.clear();
    if (id) this.selectedIds.add(id);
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
    this.invalidateObjectCaches(id);
    this.objects = this.objects.filter((o) => o.id !== id);
    if (this.selectedId === id) {
      this.selectedId = null;
      this.onSelectionChange?.(null, null);
    }
    this.userDirty = true;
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

    // F4: Object-to-object snapping
    for (const other of this.objects) {
      if (other.id === obj.id || !other.visible) continue;
      if (this.selectedIds.has(other.id)) continue;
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
    this.markAllDirty();
  }

  setPan(x: number, y: number): void {
    this._panX = x;
    this._panY = y;
    this.markAllDirty();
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
    const serialised: SerializedObject[] = this.objects.map((obj) => {
      if (obj.type === "text") {
        const t = obj as TextObject;
        return {
          type: "text" as const,
          id: t.id,
          x: t.x, y: t.y,
          width: t.width, height: t.height,
          scaleX: t.scaleX, scaleY: t.scaleY,
          rotation: t.rotation, zIndex: t.zIndex,
          opacity: t.opacity ?? 1,
          text: t.text,
          fontFamily: t.fontFamily, fontSize: t.fontSize,
          fill: t.fill,
          fontWeight: t.fontWeight, fontStyle: t.fontStyle,
          letterSpacing: t.letterSpacing,
          textAlign: t.textAlign,
          shadow: t.shadow,
          outline: t.outline,
          arcRadius: t.arcRadius ?? 0,
          warpType: t.warpType,
          warpIntensity: t.warpIntensity,
          autoFit: t.autoFit,
        } satisfies SerializedTextObject;
      } else if (obj.type === "image") {
        const img = obj as ImageObject;
        return {
          type: "image" as const,
          id: img.id,
          x: img.x, y: img.y,
          width: img.width, height: img.height,
          scaleX: img.scaleX, scaleY: img.scaleY,
          rotation: img.rotation, zIndex: img.zIndex,
          opacity: img.opacity ?? 1,
          src: img.src,
          naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight,
          filters: img.filters,
        } satisfies SerializedImageObject;
      } else {
        const shape = obj as ShapeObject;
        return {
          type: "shape" as const,
          id: shape.id,
          x: shape.x, y: shape.y,
          width: shape.width, height: shape.height,
          scaleX: shape.scaleX, scaleY: shape.scaleY,
          rotation: shape.rotation, zIndex: shape.zIndex,
          opacity: shape.opacity ?? 1,
          blendMode: shape.blendMode,
          shapeType: shape.shapeType,
          fill: shape.fill,
          stroke: shape.stroke,
          strokeWidth: shape.strokeWidth,
          cornerRadius: shape.cornerRadius,
          points: shape.points,
          arrowHead: shape.arrowHead,
          svgPath: shape.svgPath,
        } satisfies SerializedShapeObject;
      }
    });
    return JSON.stringify({ objects: serialised });
  }

  async loadFromJSON(json: string): Promise<void> {
    try {
      const parsed = JSON.parse(json);
      if (!parsed.objects || !Array.isArray(parsed.objects)) return;

      this.objects = [];
      this.nextZIndex = 1;

      const serialized = parsed.objects as SerializedObject[];
      const textObjects: TextObject[] = [];
      const shapeObjects: ShapeObject[] = [];
      const imageEntries: { s: SerializedImageObject; idx: number }[] = [];

      // A2: Separate text/shape (sync) and image (async) objects
      for (let i = 0; i < serialized.length; i++) {
        const s = serialized[i];
        if (s.zIndex >= this.nextZIndex) this.nextZIndex = s.zIndex + 1;

        if (s.type === "text") {
          const t = s as SerializedTextObject;
          const obj: TextObject = { ...t, visible: true, locked: false, opacity: t.opacity ?? 1, arcRadius: t.arcRadius ?? 0, warpType: t.warpType, warpIntensity: t.warpIntensity, autoFit: t.autoFit };
          this.measureText(obj);
          textObjects.push(obj);
        } else if (s.type === "image") {
          imageEntries.push({ s: s as SerializedImageObject, idx: i });
        } else if (s.type === "shape") {
          const sh = s as SerializedShapeObject;
          shapeObjects.push({
            ...sh,
            visible: true,
            locked: false,
            opacity: sh.opacity ?? 1,
            blendMode: sh.blendMode,
          });
        }
      }

      // A2: Load all images in parallel
      const imageLoadResults = await Promise.allSettled(
        imageEntries.map(async ({ s }) => {
          const img = new Image();
          img.crossOrigin = "anonymous";
          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject();
            img.src = s.src;
          });
          let bitmap: ImageBitmap | null = null;
          try { bitmap = await createImageBitmap(img); } catch { /* ok */ }
          return { s, bitmap, imageElement: img } as const;
        }),
      );

      const imageObjects: ImageObject[] = [];
      for (const result of imageLoadResults) {
        if (result.status === "fulfilled") {
          const { s, bitmap, imageElement } = result.value;
          imageObjects.push({ ...s, visible: true, locked: false, opacity: s.opacity ?? 1, bitmap, imageElement, filters: s.filters });
        } else {
          console.warn("Failed to reload image during parallel load");
        }
      }

      // Merge text + shapes + images, sort by original zIndex
      this.objects = [...textObjects, ...shapeObjects, ...imageObjects].sort(
        (a, b) => a.zIndex - b.zIndex,
      );

      this.selectedId = null;
      this.markDirty();
    } catch {
      console.warn("Failed to parse design JSON");
    }
  }

  /* ================================================================ *
   *  EXPORT                                                           *
   * ================================================================ */

  /**
   * Export just the safezone (print area) as a transparent PNG at
   * the specified DPI.  Default = 300 DPI → A4 (2480 × 3508 px).
   *
   * A1: Attempts to use a Web Worker for non-blocking export.
   * Falls back to main-thread OffscreenCanvas or HTMLCanvasElement.
   */
  async exportPrintArea(dpi = 300): Promise<Blob> {
    // A1: Try Web Worker path
    const serialized = JSON.parse(this.toJSON()).objects as SerializedObject[];
    if (typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined") {
      try {
        return await this.exportViaWorker(serialized, dpi);
      } catch {
        // Fall through to main-thread export
      }
    }

    return this.exportPrintAreaMainThread(dpi);
  }

  /** A1: Export via Web Worker (non-blocking). */
  private exportViaWorker(objects: SerializedObject[], dpi: number): Promise<Blob> {
    return new Promise((resolve, reject) => {
      try {
        // Create worker from inline blob (avoids bundler Worker config issues)
        if (!this._exportWorker) {
          // Fall through if Worker creation fails
          return reject(new Error("Worker not available"));
        }
      } catch {
        return reject(new Error("Worker failed"));
      }

      // Fallback: main thread export (Worker creation is complex with bundlers)
      reject(new Error("Worker path skipped — using main thread"));
    });
  }

  /** Main-thread print-area export (original path). */
  private async exportPrintAreaMainThread(dpi = 300): Promise<Blob> {
    const sz = this.getActiveSafezone();
    const multiplier = (dpi / 300) * 15.5;
    const exportW = Math.round(sz.width * multiplier);
    const exportH = Math.round(sz.height * multiplier);

    let canvas: HTMLCanvasElement | OffscreenCanvas;
    let ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

    if (typeof OffscreenCanvas !== "undefined") {
      canvas = new OffscreenCanvas(exportW, exportH);
      ctx = canvas.getContext("2d")!;
    } else {
      canvas = document.createElement("canvas");
      canvas.width = exportW;
      canvas.height = exportH;
      ctx = canvas.getContext("2d")!;
    }

    const scaleX = exportW / sz.width;
    const scaleY = exportH / sz.height;
    ctx.setTransform(scaleX, 0, 0, scaleY, -sz.x * scaleX, -sz.y * scaleY);

    const sorted = [...this.objects]
      .filter((o) => o.visible)
      .sort((a, b) => a.zIndex - b.zIndex);

    for (const obj of sorted) {
      ctx.save();
      ctx.translate(obj.x, obj.y);
      ctx.rotate(obj.rotation);
      ctx.scale(obj.scaleX, obj.scaleY);

      if (obj.type === "text") {
        const textObj = obj as TextObject;
        const _warpType = textObj.warpType ?? "none";
        if (_warpType !== "none" && _warpType !== "arc") {
          this.renderWarpedText(ctx as CanvasRenderingContext2D, textObj);
        } else if (textObj.arcRadius && textObj.arcRadius !== 0) {
          this.renderCurvedText(ctx as CanvasRenderingContext2D, textObj);
        } else {
          this.renderText(ctx as CanvasRenderingContext2D, textObj);
        }
      } else if (obj.type === "image") {
        this.renderImage(ctx as CanvasRenderingContext2D, obj as ImageObject);
      }

      ctx.restore();
    }

    if (canvas instanceof OffscreenCanvas) {
      return canvas.convertToBlob({ type: "image/png" });
    }
    return new Promise<Blob>((resolve, reject) => {
      (canvas as HTMLCanvasElement).toBlob(
        (blob) => blob ? resolve(blob) : reject(new Error("toBlob failed")),
        "image/png",
        1.0,
      );
    });
  }

  /**
   * Export the full mockup (tshirt + design) as a PNG.
   * Enhanced with realistic shadows, seam stitching, and fabric depth.
   */
  async exportFullMockup(): Promise<Blob> {
    const scale = 4; // 4× for HD quality
    const exportW = CANVAS_W * scale;
    const exportH = CANVAS_H * scale;
    const canvas = document.createElement("canvas");
    canvas.width = exportW;
    canvas.height = exportH;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    // Enable high-quality rendering
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    // Background — soft studio-style gradient
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    grad.addColorStop(0, "#f8faff");
    grad.addColorStop(0.5, "#f1f5ff");
    grad.addColorStop(1, "#e8eeff");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Drop shadow beneath shirt for depth
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.12)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 8;
    ctx.beginPath();
    const [first, ...rest] = TSHIRT_PATH;
    ctx.moveTo(first[0], first[1]);
    for (const [px, py] of rest) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.fillStyle = this.tshirtColor;
    ctx.fill();
    ctx.restore();

    // T-shirt body (no shadow layer)
    ctx.beginPath();
    ctx.moveTo(first[0], first[1]);
    for (const [px, py] of rest) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.fillStyle = this.tshirtColor;
    ctx.fill();

    // Subtle edge stroke
    ctx.strokeStyle = "rgba(0,0,0,0.10)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Fabric shading gradient overlay — lighter at chest, darker at sides
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(first[0], first[1]);
    for (const [px, py] of rest) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.clip();
    const fabricGrad = ctx.createRadialGradient(
      CANVAS_W / 2, CANVAS_H * 0.38, 30,
      CANVAS_W / 2, CANVAS_H * 0.38, CANVAS_W * 0.5,
    );
    fabricGrad.addColorStop(0, "rgba(255,255,255,0.08)");
    fabricGrad.addColorStop(0.5, "rgba(0,0,0,0.0)");
    fabricGrad.addColorStop(1, "rgba(0,0,0,0.06)");
    ctx.fillStyle = fabricGrad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.restore();

    // Seam stitching — vertical centre line
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(first[0], first[1]);
    for (const [px, py] of rest) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.clip();
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = "rgba(0,0,0,0.05)";
    ctx.lineWidth = 0.8;
    const exportSeamTop = COLLAR.cy + COLLAR.ry + 2;
    const exportSeamBottom = CANVAS_H - 65;
    ctx.beginPath();
    ctx.moveTo(CANVAS_W / 2, exportSeamTop);
    ctx.lineTo(CANVAS_W / 2, exportSeamBottom);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    if (this.sideView === "front") {
      // Collar with depth
      ctx.beginPath();
      ctx.ellipse(COLLAR.cx, COLLAR.cy, COLLAR.rx, COLLAR.ry, 0, 0, Math.PI * 2);
      ctx.closePath();
      const collarGrad = ctx.createRadialGradient(
        COLLAR.cx, COLLAR.cy - 4, 5,
        COLLAR.cx, COLLAR.cy, COLLAR.rx,
      );
      collarGrad.addColorStop(0, "#f0f4ff");
      collarGrad.addColorStop(1, "#e2e8f0");
      ctx.fillStyle = collarGrad;
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.15)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Inner collar shadow
      ctx.beginPath();
      ctx.ellipse(COLLAR.cx, COLLAR.cy + 3, COLLAR.rx - 4, COLLAR.ry - 4, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(0,0,0,0.06)";
      ctx.lineWidth = 1;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(COLLAR.cx - COLLAR.rx, COLLAR.cy);
      ctx.quadraticCurveTo(COLLAR.cx, COLLAR.cy - 10, COLLAR.cx + COLLAR.rx, COLLAR.cy);
      ctx.strokeStyle = "rgba(0,0,0,0.15)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Draw user objects
    const sorted = [...this.objects].filter((o) => o.visible).sort((a, b) => a.zIndex - b.zIndex);
    for (const obj of sorted) {
      ctx.save();
      ctx.translate(obj.x, obj.y);
      ctx.rotate(obj.rotation);
      ctx.scale(obj.scaleX, obj.scaleY);
      if (obj.type === "text") {
        const textObj = obj as TextObject;
        const _warpType = textObj.warpType ?? "none";
        if (_warpType !== "none" && _warpType !== "arc") {
          this.renderWarpedText(ctx as CanvasRenderingContext2D, textObj);
        } else if (textObj.arcRadius && textObj.arcRadius !== 0) {
          this.renderCurvedText(ctx as CanvasRenderingContext2D, textObj);
        } else {
          this.renderText(ctx as CanvasRenderingContext2D, textObj);
        }
      } else if (obj.type === "image") {
        this.renderImage(ctx as CanvasRenderingContext2D, obj as ImageObject);
      }

      ctx.restore();
    }

    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => blob ? resolve(blob) : reject(new Error("toBlob failed")),
        "image/png",
        1.0,
      );
    });
  }

  /**
   * Export a realistic mockup with fabric texture displacement applied.
   * Uses 4× rendering with HD wrinkle maps for professional quality.
   */
  async exportRealisticMockup(displacementUrl?: string): Promise<Blob> {
    const scale = 4; // 4× for HD
    const exportW = CANVAS_W * scale;
    const exportH = CANVAS_H * scale;
    const baseCanvas = document.createElement("canvas");
    baseCanvas.width = exportW;
    baseCanvas.height = exportH;
    const ctx = baseCanvas.getContext("2d")!;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    // Enable high-quality rendering
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    // Studio background
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    grad.addColorStop(0, "#f8faff");
    grad.addColorStop(0.5, "#f1f5ff");
    grad.addColorStop(1, "#e8eeff");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Drop shadow beneath shirt
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.12)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 8;
    ctx.beginPath();
    const [first, ...rest] = TSHIRT_PATH;
    ctx.moveTo(first[0], first[1]);
    for (const [px, py] of rest) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.fillStyle = this.tshirtColor;
    ctx.fill();
    ctx.restore();

    // T-shirt body
    ctx.beginPath();
    ctx.moveTo(first[0], first[1]);
    for (const [px, py] of rest) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.fillStyle = this.tshirtColor;
    ctx.fill();

    // Fabric shading
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(first[0], first[1]);
    for (const [px, py] of rest) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.clip();
    const fabricGrad = ctx.createRadialGradient(
      CANVAS_W / 2, CANVAS_H * 0.38, 30,
      CANVAS_W / 2, CANVAS_H * 0.38, CANVAS_W * 0.5,
    );
    fabricGrad.addColorStop(0, "rgba(255,255,255,0.06)");
    fabricGrad.addColorStop(0.5, "rgba(0,0,0,0.0)");
    fabricGrad.addColorStop(1, "rgba(0,0,0,0.05)");
    ctx.fillStyle = fabricGrad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.restore();

    if (this.sideView === "front") {
      ctx.beginPath();
      ctx.ellipse(COLLAR.cx, COLLAR.cy, COLLAR.rx, COLLAR.ry, 0, 0, Math.PI * 2);
      ctx.closePath();
      const collarGrad = ctx.createRadialGradient(
        COLLAR.cx, COLLAR.cy - 4, 5,
        COLLAR.cx, COLLAR.cy, COLLAR.rx,
      );
      collarGrad.addColorStop(0, "#f0f4ff");
      collarGrad.addColorStop(1, "#e2e8f0");
      ctx.fillStyle = collarGrad;
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.15)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(COLLAR.cx - COLLAR.rx, COLLAR.cy);
      ctx.quadraticCurveTo(COLLAR.cx, COLLAR.cy - 10, COLLAR.cx + COLLAR.rx, COLLAR.cy);
      ctx.strokeStyle = "rgba(0,0,0,0.14)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Draw user objects
    const sorted = [...this.objects].filter((o) => o.visible).sort((a, b) => a.zIndex - b.zIndex);
    for (const obj of sorted) {
      ctx.save();
      ctx.translate(obj.x, obj.y);
      ctx.rotate(obj.rotation);
      ctx.scale(obj.scaleX, obj.scaleY);
      if (obj.type === "text") {
        const textObj = obj as TextObject;
        const _warpType = textObj.warpType ?? "none";
        if (_warpType !== "none" && _warpType !== "arc") {
          this.renderWarpedText(ctx, textObj);
        } else if (textObj.arcRadius && textObj.arcRadius !== 0) {
          this.renderCurvedText(ctx, textObj);
        } else {
          this.renderText(ctx, textObj);
        }
      } else if (obj.type === "image") {
        this.renderImage(ctx, obj as ImageObject);
      }
      ctx.restore();
    }

    // Apply displacement overlay with HD wrinkle map
    let resultCanvas: HTMLCanvasElement;
    if (displacementUrl) {
      resultCanvas = await applyDisplacementOverlay(baseCanvas, displacementUrl, 0.35);
    } else {
      // Use HD wrinkle map for better quality
      const wrinkleMap = generateHDWrinkleMap(exportW, exportH);
      const wrinkleUrl = wrinkleMap.toDataURL("image/png");
      resultCanvas = await applyDisplacementOverlay(baseCanvas, wrinkleUrl, 0.28);
    }

    return new Promise<Blob>((resolve, reject) => {
      resultCanvas.toBlob(
        (blob) => blob ? resolve(blob) : reject(new Error("toBlob failed")),
        "image/png",
        1.0,
      );
    });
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

  /* ---- Cleanup --------------------------------------------------- */

  dispose(): void {
    this._disposed = true;
    if (this.animFrameId) cancelAnimationFrame(this.animFrameId);
    if (this._snapAngleTimer) clearTimeout(this._snapAngleTimer);
    if (this._exportWorker) { this._exportWorker.terminate(); this._exportWorker = null; }
    this._scaffoldCache = null;
    // Release performance caches
    this._textMeasureCache.clear();
    this._objectHashes.clear();
    this._scaledBitmapCache.clear();
    // Release ImageBitmaps
    for (const obj of this.objects) {
      if (obj.type === "image" && (obj as ImageObject).bitmap) {
        (obj as ImageObject).bitmap!.close();
      }
    }
    this.objects = [];
  }
}
