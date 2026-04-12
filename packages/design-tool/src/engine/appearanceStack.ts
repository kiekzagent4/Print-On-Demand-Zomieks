/* ------------------------------------------------------------------ *
 *  appearanceStack — multi-fill / multi-stroke per-object layers (#26) *
 *                                                                      *
 *  proGrade.ts already exposes the AppearanceLayer union (fill or      *
 *  stroke + opacity + blendMode), but nothing manages a stack of them  *
 *  per object and nothing renders them. This module fills both gaps.   *
 *                                                                      *
 *  Convention: array index 0 = bottom of the stack (renders first).   *
 *  The panel UI reverses for display so the visual top matches Photo- *
 *  shop / Illustrator (top of UI list = top of paint order).          *
 *                                                                      *
 *  Rendering contract: caller supplies a drawPath(ctx) callback that  *
 *  builds a single path (beginPath + commands; no fill/stroke). The   *
 *  renderer iterates the stack, sets per-layer state, then calls      *
 *  drawPath followed by ctx.fill() or ctx.stroke() depending on the   *
 *  layer type. Lets a single shape carry many fills / strokes without *
 *  duplicating the path-building logic.                               *
 * ------------------------------------------------------------------ */

import type { AppearanceLayer } from "./proGrade";

/* ---- Public types ------------------------------------------------- */

/**
 * The UI-friendly extension of AppearanceLayer. Adds a stable id (so React
 * keys + reorder ops are clean) and a visibility toggle (skipping a layer
 * during render without removing it from the stack).
 */
export type AppearanceStackLayer = AppearanceLayer & {
  id: string;
  visible: boolean;
};

/** The valid set of CanvasRenderingContext2D blend modes we accept. */
export const APPEARANCE_BLEND_MODES = [
  "source-over", "multiply", "screen", "overlay", "darken", "lighten",
  "color-dodge", "color-burn", "hard-light", "soft-light", "difference",
  "exclusion", "hue", "saturation", "color", "luminosity",
] as const;
export type AppearanceBlendMode = (typeof APPEARANCE_BLEND_MODES)[number];

export type MoveDirection = "up" | "down" | "top" | "bottom";

/* ---- Factory helpers --------------------------------------------- */

let layerSeq = 0;
function mintLayerId(): string {
  layerSeq = (layerSeq + 1) & 0xffffff;
  return `al_${Date.now().toString(36)}_${layerSeq.toString(36)}`;
}

export interface CreateFillLayerOptions {
  opacity?: number;
  blendMode?: AppearanceBlendMode;
  visible?: boolean;
}

export interface CreateStrokeLayerOptions extends CreateFillLayerOptions {
  width?: number;
}

export function createFillLayer(
  value: string,
  options: CreateFillLayerOptions = {},
): AppearanceStackLayer {
  return {
    type: "fill",
    value,
    opacity: clamp01(options.opacity ?? 1),
    blendMode: options.blendMode,
    visible: options.visible !== false,
    id: mintLayerId(),
  };
}

export function createStrokeLayer(
  value: string,
  width: number,
  options: CreateStrokeLayerOptions = {},
): AppearanceStackLayer {
  return {
    type: "stroke",
    value,
    width: Math.max(0, width),
    opacity: clamp01(options.opacity ?? 1),
    blendMode: options.blendMode,
    visible: options.visible !== false,
    id: mintLayerId(),
  };
}

/* ---- Pure stack ops (immutable, return new arrays) --------------- */

export function addLayerToStack(
  stack: AppearanceStackLayer[],
  layer: AppearanceStackLayer,
): AppearanceStackLayer[] {
  return [...stack, layer];
}

export function removeLayerFromStack(
  stack: AppearanceStackLayer[],
  id: string,
): AppearanceStackLayer[] {
  if (!stack.some((l) => l.id === id)) return stack;
  return stack.filter((l) => l.id !== id);
}

export function moveLayerInStack(
  stack: AppearanceStackLayer[],
  id: string,
  direction: MoveDirection,
): AppearanceStackLayer[] {
  const idx = stack.findIndex((l) => l.id === id);
  if (idx < 0) return stack;
  const target = direction === "up" ? idx + 1
    : direction === "down" ? idx - 1
    : direction === "top" ? stack.length - 1
    : 0;
  if (target === idx || target < 0 || target >= stack.length) return stack;
  const next = stack.slice();
  const [layer] = next.splice(idx, 1);
  next.splice(target, 0, layer);
  return next;
}

/**
 * Reorder by absolute indices — built for drag-and-drop callers that
 * already know "moving from row A to row B." Returns the same array
 * reference when from === to or either index is out of range.
 */
export function moveLayerByIndex(
  stack: AppearanceStackLayer[],
  fromIndex: number,
  toIndex: number,
): AppearanceStackLayer[] {
  if (fromIndex === toIndex) return stack;
  if (fromIndex < 0 || fromIndex >= stack.length) return stack;
  if (toIndex < 0 || toIndex >= stack.length) return stack;
  const next = stack.slice();
  const [layer] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, layer);
  return next;
}

/**
 * Patch a layer's mutable fields. Type-narrowed at runtime so a stroke-only
 * field (width) doesn't accidentally land on a fill layer.
 */
export function updateLayerInStack(
  stack: AppearanceStackLayer[],
  id: string,
  patch: Partial<Omit<AppearanceStackLayer, "id" | "type">>,
): AppearanceStackLayer[] {
  const idx = stack.findIndex((l) => l.id === id);
  if (idx < 0) return stack;
  const current = stack[idx];
  const next = stack.slice();
  next[idx] = sanitisePatch(current, patch);
  return next;
}

export function duplicateLayerInStack(
  stack: AppearanceStackLayer[],
  id: string,
): AppearanceStackLayer[] {
  const idx = stack.findIndex((l) => l.id === id);
  if (idx < 0) return stack;
  const original = stack[idx];
  const dup: AppearanceStackLayer = { ...original, id: mintLayerId() };
  const next = stack.slice();
  next.splice(idx + 1, 0, dup);
  return next;
}

export function toggleLayerVisibility(
  stack: AppearanceStackLayer[],
  id: string,
): AppearanceStackLayer[] {
  return updateLayerInStack(stack, id, { visible: !findLayer(stack, id)?.visible });
}

export function findLayer(
  stack: AppearanceStackLayer[],
  id: string,
): AppearanceStackLayer | undefined {
  return stack.find((l) => l.id === id);
}

/* ---- Renderer (browser-only; tested via a recording mock ctx) ---- */

/**
 * The minimum 2D-context surface this renderer touches. Typed as an
 * interface so a recording mock can substitute without `any`.
 */
export interface AppearanceRenderContext {
  save(): void;
  restore(): void;
  fill(): void;
  stroke(): void;
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  globalAlpha: number;
  globalCompositeOperation: string;
}

/**
 * Iterate the stack bottom-to-top, set per-layer state, call drawPath(ctx)
 * to build the shape's path, then fill or stroke depending on layer type.
 * Skips invisible layers without consuming a save/restore.
 */
export function renderAppearanceStack(
  ctx: AppearanceRenderContext,
  drawPath: (ctx: AppearanceRenderContext) => void,
  stack: AppearanceStackLayer[],
): void {
  for (const layer of stack) {
    if (!layer.visible) continue;
    ctx.save();
    if (layer.blendMode) ctx.globalCompositeOperation = layer.blendMode;
    ctx.globalAlpha = layer.opacity;
    drawPath(ctx);
    if (layer.type === "fill") {
      ctx.fillStyle = layer.value;
      ctx.fill();
    } else {
      ctx.strokeStyle = layer.value;
      ctx.lineWidth = layer.width;
      ctx.stroke();
    }
    ctx.restore();
  }
}

/* ---- Helpers ----------------------------------------------------- */

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 1;
  if (n < 0) return 0;
  if (n > 1) return 1;
  return n;
}

function sanitisePatch(
  current: AppearanceStackLayer,
  patch: Partial<Omit<AppearanceStackLayer, "id" | "type">>,
): AppearanceStackLayer {
  // We use a discriminated-union switch so TS narrows the result per branch.
  if (current.type === "fill") {
    const next: AppearanceStackLayer = {
      ...current,
      value: patch.value ?? current.value,
      opacity: patch.opacity !== undefined ? clamp01(patch.opacity) : current.opacity,
      blendMode: "blendMode" in patch ? patch.blendMode : current.blendMode,
      visible: patch.visible !== undefined ? patch.visible : current.visible,
    };
    return next;
  }
  // stroke
  const next: AppearanceStackLayer = {
    ...current,
    value: patch.value ?? current.value,
    width: "width" in patch && typeof patch.width === "number"
      ? Math.max(0, patch.width)
      : current.width,
    opacity: patch.opacity !== undefined ? clamp01(patch.opacity) : current.opacity,
    blendMode: "blendMode" in patch ? patch.blendMode : current.blendMode,
    visible: patch.visible !== undefined ? patch.visible : current.visible,
  };
  return next;
}
