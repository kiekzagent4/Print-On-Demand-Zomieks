/* ------------------------------------------------------------------ *
 *  sceneRenderer — typed scene contract + pure renderScene (#1)        *
 *                                                                      *
 *  Single source of truth for what gets painted, used identically in   *
 *  both the worker (via Function.prototype.toString interpolated into  *
 *  the worker source) AND the main-thread fallback.                    *
 *                                                                      *
 *  CONSTRAINTS on `renderScene` because the worker stringifies it:    *
 *    • No closures / no captures from outer scope.                    *
 *    • No imports / no calls to other module-scoped helpers.          *
 *    • Plain inline arithmetic only.                                  *
 *  Tests run the same scene through both paths and assert identical   *
 *  recording-context output to catch drift.                           *
 * ------------------------------------------------------------------ */

/* ---- Public scene types ------------------------------------------- */

export interface SceneTransform {
  scaleX: number;
  scaleY: number;
  translateX: number;
  translateY: number;
}

export type SceneObject =
  | RectSceneObject
  | CircleSceneObject
  | LineSceneObject
  | PolygonSceneObject
  | ImageSceneObject;

export interface RectSceneObject {
  type: "rect";
  x: number; y: number; width: number; height: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  rotation?: number; // radians, around (x + w/2, y + h/2)
  opacity?: number;
}

export interface CircleSceneObject {
  type: "circle";
  cx: number; cy: number; r: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
}

export interface LineSceneObject {
  type: "line";
  x1: number; y1: number; x2: number; y2: number;
  stroke: string;
  strokeWidth?: number;
  opacity?: number;
}

export interface PolygonSceneObject {
  type: "polygon";
  points: Array<{ x: number; y: number }>;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  closed?: boolean;
  opacity?: number;
}

export interface ImageSceneObject {
  type: "image";
  x: number; y: number; width: number; height: number;
  /**
   * Worker-transferable image data. Pre-decoded ImageBitmap is safest;
   * HTMLImageElement works only in the main-thread fallback.
   */
  bitmap: ImageBitmap | HTMLImageElement;
  opacity?: number;
}

export interface Scene {
  width: number;
  height: number;
  background?: string;
  transform?: SceneTransform;
  objects: SceneObject[];
}

/**
 * The minimum 2D-context surface renderScene touches. Typed as an
 * interface so test recording mocks can substitute without `any` and
 * so the worker doesn't accidentally drift away from the main thread.
 */
export interface SceneRenderContext {
  save(): void;
  restore(): void;
  beginPath(): void;
  closePath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  rect(x: number, y: number, w: number, h: number): void;
  arc(cx: number, cy: number, r: number, start: number, end: number): void;
  fill(): void;
  stroke(): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  translate(x: number, y: number): void;
  rotate(angle: number): void;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  drawImage(image: CanvasImageSource, dx: number, dy: number, dw: number, dh: number): void;
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  globalAlpha: number;
}

/* ---- The pure renderer (KEEP THIS SELF-CONTAINED) ---------------- */

/**
 * Paint an entire scene onto a 2D-context-shaped target.
 *
 * MUST stay self-contained — the offscreen worker stringifies this
 * function. Any closure / external call will explode at runtime in the
 * worker. Tests pin parity between worker + main-thread paths.
 */
export function renderScene(ctx: SceneRenderContext, scene: Scene): void {
  // Reset transform + clear.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, scene.width, scene.height);

  // Optional opaque background (skipped when undefined to keep the
  // canvas transparent for compositing).
  if (scene.background) {
    ctx.fillStyle = scene.background;
    ctx.fillRect(0, 0, scene.width, scene.height);
  }

  // World transform.
  if (scene.transform) {
    ctx.setTransform(
      scene.transform.scaleX, 0, 0, scene.transform.scaleY,
      scene.transform.translateX, scene.transform.translateY,
    );
  }

  for (let i = 0; i < scene.objects.length; i++) {
    const obj = scene.objects[i];
    ctx.save();
    if (obj.type === "rect") {
      if (obj.opacity !== undefined) ctx.globalAlpha = obj.opacity;
      if (obj.rotation) {
        const cx = obj.x + obj.width / 2;
        const cy = obj.y + obj.height / 2;
        ctx.translate(cx, cy);
        ctx.rotate(obj.rotation);
        ctx.translate(-cx, -cy);
      }
      if (obj.fill) {
        ctx.fillStyle = obj.fill;
        ctx.fillRect(obj.x, obj.y, obj.width, obj.height);
      }
      if (obj.stroke) {
        ctx.strokeStyle = obj.stroke;
        ctx.lineWidth = obj.strokeWidth !== undefined ? obj.strokeWidth : 1;
        ctx.beginPath();
        ctx.rect(obj.x, obj.y, obj.width, obj.height);
        ctx.stroke();
      }
    } else if (obj.type === "circle") {
      if (obj.opacity !== undefined) ctx.globalAlpha = obj.opacity;
      ctx.beginPath();
      ctx.arc(obj.cx, obj.cy, obj.r, 0, Math.PI * 2);
      if (obj.fill) {
        ctx.fillStyle = obj.fill;
        ctx.fill();
      }
      if (obj.stroke) {
        ctx.strokeStyle = obj.stroke;
        ctx.lineWidth = obj.strokeWidth !== undefined ? obj.strokeWidth : 1;
        ctx.stroke();
      }
    } else if (obj.type === "line") {
      if (obj.opacity !== undefined) ctx.globalAlpha = obj.opacity;
      ctx.strokeStyle = obj.stroke;
      ctx.lineWidth = obj.strokeWidth !== undefined ? obj.strokeWidth : 1;
      ctx.beginPath();
      ctx.moveTo(obj.x1, obj.y1);
      ctx.lineTo(obj.x2, obj.y2);
      ctx.stroke();
    } else if (obj.type === "polygon") {
      if (obj.opacity !== undefined) ctx.globalAlpha = obj.opacity;
      if (obj.points.length > 0) {
        ctx.beginPath();
        ctx.moveTo(obj.points[0].x, obj.points[0].y);
        for (let p = 1; p < obj.points.length; p++) {
          ctx.lineTo(obj.points[p].x, obj.points[p].y);
        }
        if (obj.closed) ctx.closePath();
        if (obj.fill) {
          ctx.fillStyle = obj.fill;
          ctx.fill();
        }
        if (obj.stroke) {
          ctx.strokeStyle = obj.stroke;
          ctx.lineWidth = obj.strokeWidth !== undefined ? obj.strokeWidth : 1;
          ctx.stroke();
        }
      }
    } else if (obj.type === "image") {
      if (obj.opacity !== undefined) ctx.globalAlpha = obj.opacity;
      ctx.drawImage(obj.bitmap as CanvasImageSource, obj.x, obj.y, obj.width, obj.height);
    }
    ctx.restore();
  }
}

/**
 * The renderScene source as a string — used by the worker source builder
 * to inline the renderer into the worker context. Exported for testing.
 */
export function getRenderSceneSource(): string {
  return renderScene.toString();
}
