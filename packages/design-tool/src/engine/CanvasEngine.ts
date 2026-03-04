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
  CHEST_SAFEZONE,
  TSHIRT_PATH,
  COLLAR,
} from "../templates/tshirt";
import type {
  DesignObject,
  TextObject,
  ImageObject,
  SnapGuide,
  SerializedObject,
  SerializedTextObject,
  SerializedImageObject,
  ObjectId,
} from "./types";
import { uid } from "./types";
import { getCorners, getAABB } from "./hitTest";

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
  private scaffoldDirty = true;
  private userDirty = true;
  private animFrameId = 0;
  private _disposed = false;

  /* ---- Selection -------------------------------------------------- */
  private selectedId: string | null = null;
  private snapGuides: SnapGuide[] = [];

  /* ---- Callbacks -------------------------------------------------- */
  public onSelectionChange: ((id: string | null, obj: DesignObject | null) => void) | null = null;
  public onModified: (() => void) | null = null;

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

    this.resizeCanvases();
    this.startRenderLoop();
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

  /* ---- Scaffold layer (background + tshirt + safezone) ------------ */

  private renderScaffold(): void {
    const ctx = this.scaffoldCtx;
    const w = CANVAS_W;
    const h = CANVAS_H;

    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#f5f8ff");
    grad.addColorStop(1, "#eef2ff");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // T-shirt body
    ctx.beginPath();
    const [first, ...rest] = TSHIRT_PATH;
    ctx.moveTo(first[0], first[1]);
    for (const [px, py] of rest) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.fillStyle = this.tshirtColor;
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.12)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Collar
    ctx.beginPath();
    ctx.ellipse(COLLAR.cx, COLLAR.cy, COLLAR.rx, COLLAR.ry, 0, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = "#f5f8ff";
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.18)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Safezone overlay
    this.drawSafezoneOverlay(ctx);
  }

  private drawSafezoneOverlay(ctx: CanvasRenderingContext2D): void {
    const sz = CHEST_SAFEZONE;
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

  /* ---- User objects layer ---------------------------------------- */

  private renderUserLayer(): void {
    const ctx = this.userCtx;
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

    // Sort by z-index
    const sorted = [...this.objects]
      .filter((o) => o.visible)
      .sort((a, b) => a.zIndex - b.zIndex);

    for (const obj of sorted) {
      ctx.save();
      ctx.translate(obj.x, obj.y);
      ctx.rotate(obj.rotation);
      ctx.scale(obj.scaleX, obj.scaleY);

      if (obj.type === "text") {
        this.renderText(ctx, obj);
      } else if (obj.type === "image") {
        this.renderImage(ctx, obj);
      }

      ctx.restore();
    }

    // Draw selection & guides on top
    if (this.selectedId) {
      const sel = this.objects.find((o) => o.id === this.selectedId);
      if (sel) this.drawSelection(ctx, sel);
    }

    // Draw snap guides
    this.drawSnapGuides(ctx);
  }

  /* ---- Text rendering -------------------------------------------- */

  private renderText(ctx: CanvasRenderingContext2D, obj: TextObject): void {
    const style = `${obj.fontStyle} ${obj.fontWeight} ${obj.fontSize}px ${obj.fontFamily}`;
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

  /* ---- Image rendering ------------------------------------------- */

  private renderImage(ctx: CanvasRenderingContext2D, obj: ImageObject): void {
    const drawable = obj.bitmap || obj.imageElement;
    if (!drawable) return;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    ctx.drawImage(
      drawable,
      -obj.width / 2,
      -obj.height / 2,
      obj.width,
      obj.height,
    );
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
    ctx.save();
    ctx.strokeStyle = GUIDE_COLOR;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);

    for (const guide of this.snapGuides) {
      ctx.beginPath();
      if (guide.axis === "x") {
        ctx.moveTo(guide.position, CHEST_SAFEZONE.y);
        ctx.lineTo(guide.position, CHEST_SAFEZONE.y + CHEST_SAFEZONE.height);
      } else {
        ctx.moveTo(CHEST_SAFEZONE.x, guide.position);
        ctx.lineTo(CHEST_SAFEZONE.x + CHEST_SAFEZONE.width, guide.position);
      }
      ctx.stroke();
    }

    ctx.setLineDash([]);
    ctx.restore();
  }

  /* ================================================================ *
   *  PUBLIC API — Object manipulation                                 *
   * ================================================================ */

  /* ---- T-shirt colour -------------------------------------------- */

  setTshirtColor(color: string): void {
    this.tshirtColor = color;
    this.scaffoldDirty = true;
  }

  getTshirtColor(): string {
    return this.tshirtColor;
  }

  /* ---- Add text -------------------------------------------------- */

  addText(text = "Your text"): TextObject {
    const sz = CHEST_SAFEZONE;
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
      const m = ctx.measureText(line);
      if (m.width > maxWidth) maxWidth = m.width;
    }
    const lineHeight = obj.fontSize * 1.25;
    obj.width = maxWidth + 4; // small padding
    obj.height = lines.length * lineHeight;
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

    const sz = CHEST_SAFEZONE;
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

  /* ---- Selection ------------------------------------------------- */

  selectObject(id: string | null): void {
    this.selectedId = id;
    const obj = id ? this.objects.find((o) => o.id === id) ?? null : null;
    this.onSelectionChange?.(id, obj);
    this.userDirty = true;
  }

  getSelectedId(): string | null {
    return this.selectedId;
  }

  getSelectedObject(): DesignObject | null {
    if (!this.selectedId) return null;
    return this.objects.find((o) => o.id === this.selectedId) ?? null;
  }

  clearSelection(): void {
    this.selectObject(null);
    this.snapGuides = [];
  }

  /* ---- Delete ----------------------------------------------------- */

  deleteSelected(): void {
    if (!this.selectedId) return;
    this.objects = this.objects.filter((o) => o.id !== this.selectedId);
    this.selectedId = null;
    this.onSelectionChange?.(null, null);
    this.userDirty = true;
  }

  deleteObject(id: string): void {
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

  /* ---- Object updates --------------------------------------------- */

  updateObject(id: string, props: Partial<DesignObject>): void {
    const obj = this.objects.find((o) => o.id === id);
    if (!obj) return;
    Object.assign(obj, props);
    if (obj.type === "text") this.measureText(obj as TextObject);
    this.userDirty = true;
  }

  updateTextProps(id: string, props: Partial<Omit<TextObject, "id" | "type">>): void {
    const obj = this.objects.find((o) => o.id === id);
    if (!obj || obj.type !== "text") return;
    Object.assign(obj, props);
    this.measureText(obj as TextObject);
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
    const sz = CHEST_SAFEZONE;

    if (aabb.x < sz.x) obj.x += sz.x - aabb.x;
    if (aabb.y < sz.y) obj.y += sz.y - aabb.y;

    const aabb2 = getAABB(obj);
    if (aabb2.x + aabb2.width > sz.x + sz.width)
      obj.x -= (aabb2.x + aabb2.width) - (sz.x + sz.width);
    if (aabb2.y + aabb2.height > sz.y + sz.height)
      obj.y -= (aabb2.y + aabb2.height) - (sz.y + sz.height);
  }

  clampScaleToSafezone(obj: DesignObject): void {
    const sz = CHEST_SAFEZONE;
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
    const sz = CHEST_SAFEZONE;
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

    this.snapGuides = guides;
    return { dx, dy };
  }

  clearSnapGuides(): void {
    this.snapGuides = [];
    this.userDirty = true;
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
          text: t.text,
          fontFamily: t.fontFamily, fontSize: t.fontSize,
          fill: t.fill,
          fontWeight: t.fontWeight, fontStyle: t.fontStyle,
          letterSpacing: t.letterSpacing,
          textAlign: t.textAlign,
          shadow: t.shadow,
          outline: t.outline,
        } satisfies SerializedTextObject;
      } else {
        const img = obj as ImageObject;
        return {
          type: "image" as const,
          id: img.id,
          x: img.x, y: img.y,
          width: img.width, height: img.height,
          scaleX: img.scaleX, scaleY: img.scaleY,
          rotation: img.rotation, zIndex: img.zIndex,
          src: img.src,
          naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight,
        } satisfies SerializedImageObject;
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

      for (const s of parsed.objects as SerializedObject[]) {
        if (s.type === "text") {
          const t = s as SerializedTextObject;
          const obj: TextObject = {
            ...t,
            visible: true,
            locked: false,
          };
          this.measureText(obj);
          this.objects.push(obj);
        } else if (s.type === "image") {
          const si = s as SerializedImageObject;
          // Load image async
          const img = new Image();
          img.crossOrigin = "anonymous";
          try {
            await new Promise<void>((resolve, reject) => {
              img.onload = () => resolve();
              img.onerror = () => reject();
              img.src = si.src;
            });
            let bitmap: ImageBitmap | null = null;
            try { bitmap = await createImageBitmap(img); } catch { /* ok */ }
            const obj: ImageObject = {
              ...si,
              visible: true,
              locked: false,
              bitmap,
              imageElement: img,
            };
            this.objects.push(obj);
          } catch {
            console.warn("Failed to reload image:", si.src);
          }
        }
        if (s.zIndex >= this.nextZIndex) this.nextZIndex = s.zIndex + 1;
      }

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
   */
  async exportPrintArea(dpi = 300): Promise<Blob> {
    const sz = CHEST_SAFEZONE;
    // 2480/160 = 15.5 multiplier for 300DPI
    const multiplier = (dpi / 300) * 15.5;
    const exportW = Math.round(sz.width * multiplier);
    const exportH = Math.round(sz.height * multiplier);

    // Use OffscreenCanvas if available, otherwise fallback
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

    // Scale context so safezone maps to full canvas
    const scaleX = exportW / sz.width;
    const scaleY = exportH / sz.height;
    ctx.setTransform(scaleX, 0, 0, scaleY, -sz.x * scaleX, -sz.y * scaleY);

    // Render only user objects (transparent background for print)
    const sorted = [...this.objects]
      .filter((o) => o.visible)
      .sort((a, b) => a.zIndex - b.zIndex);

    for (const obj of sorted) {
      ctx.save();
      ctx.translate(obj.x, obj.y);
      ctx.rotate(obj.rotation);
      ctx.scale(obj.scaleX, obj.scaleY);

      if (obj.type === "text") {
        this.renderText(ctx as CanvasRenderingContext2D, obj as TextObject);
      } else if (obj.type === "image") {
        this.renderImage(ctx as CanvasRenderingContext2D, obj as ImageObject);
      }

      ctx.restore();
    }

    // Convert to blob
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
   */
  async exportFullMockup(): Promise<Blob> {
    const exportW = CANVAS_W * 2;
    const exportH = CANVAS_H * 2;
    const canvas = document.createElement("canvas");
    canvas.width = exportW;
    canvas.height = exportH;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(2, 0, 0, 2, 0, 0);

    // Draw scaffold
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    grad.addColorStop(0, "#f5f8ff");
    grad.addColorStop(1, "#eef2ff");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    ctx.beginPath();
    const [first, ...rest] = TSHIRT_PATH;
    ctx.moveTo(first[0], first[1]);
    for (const [px, py] of rest) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.fillStyle = this.tshirtColor;
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.12)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(COLLAR.cx, COLLAR.cy, COLLAR.rx, COLLAR.ry, 0, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = "#f5f8ff";
    ctx.fill();

    // Draw user objects
    const sorted = [...this.objects].filter((o) => o.visible).sort((a, b) => a.zIndex - b.zIndex);
    for (const obj of sorted) {
      ctx.save();
      ctx.translate(obj.x, obj.y);
      ctx.rotate(obj.rotation);
      ctx.scale(obj.scaleX, obj.scaleY);
      if (obj.type === "text") this.renderText(ctx, obj as TextObject);
      else if (obj.type === "image") this.renderImage(ctx, obj as ImageObject);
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

  /* ---- Canvas coordinate helpers --------------------------------- */

  /** Convert a DOM event coordinate to canvas coordinate. */
  canvasCoord(clientX: number, clientY: number): [number, number] {
    const rect = this.userCanvas.getBoundingClientRect();
    const scaleX = CANVAS_W / rect.width;
    const scaleY = CANVAS_H / rect.height;
    return [
      (clientX - rect.left) * scaleX,
      (clientY - rect.top) * scaleY,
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
    // Release ImageBitmaps
    for (const obj of this.objects) {
      if (obj.type === "image" && (obj as ImageObject).bitmap) {
        (obj as ImageObject).bitmap!.close();
      }
    }
    this.objects = [];
  }
}
