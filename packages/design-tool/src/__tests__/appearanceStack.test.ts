/**
 * Unit tests for engine/appearanceStack.ts (#26).
 *
 * Pure ops + renderer (via a recording mock context). Node env — no DOM.
 * Hook tests live in useAppearanceStack.test.ts (jsdom).
 */
import { describe, it, expect } from "vitest";
import {
  APPEARANCE_BLEND_MODES,
  addLayerToStack,
  createFillLayer,
  createStrokeLayer,
  duplicateLayerInStack,
  findLayer,
  moveLayerInStack,
  removeLayerFromStack,
  renderAppearanceStack,
  toggleLayerVisibility,
  updateLayerInStack,
  type AppearanceRenderContext,
  type AppearanceStackLayer,
} from "../engine/appearanceStack";

/* ---- Recording mock 2D context for renderer tests ---------------- */

interface CtxCall {
  kind: "save" | "restore" | "fill" | "stroke" | "drawPath";
  state?: Partial<{
    fillStyle: string; strokeStyle: string; lineWidth: number;
    globalAlpha: number; globalCompositeOperation: string;
  }>;
}

function makeRecordingCtx(): AppearanceRenderContext & { calls: CtxCall[] } {
  const calls: CtxCall[] = [];
  let fillStyle = "#000";
  let strokeStyle = "#000";
  let lineWidth = 1;
  let globalAlpha = 1;
  let globalCompositeOperation = "source-over";
  const snapshot = () => ({
    fillStyle, strokeStyle, lineWidth, globalAlpha, globalCompositeOperation,
  });
  return {
    save() { calls.push({ kind: "save", state: snapshot() }); },
    restore() { calls.push({ kind: "restore" }); },
    fill() { calls.push({ kind: "fill", state: snapshot() }); },
    stroke() { calls.push({ kind: "stroke", state: snapshot() }); },
    get fillStyle() { return fillStyle; },
    set fillStyle(v) { fillStyle = String(v); },
    get strokeStyle() { return strokeStyle; },
    set strokeStyle(v) { strokeStyle = String(v); },
    get lineWidth() { return lineWidth; },
    set lineWidth(v) { lineWidth = v; },
    get globalAlpha() { return globalAlpha; },
    set globalAlpha(v) { globalAlpha = v; },
    get globalCompositeOperation() { return globalCompositeOperation; },
    set globalCompositeOperation(v) { globalCompositeOperation = v; },
    calls,
  };
}

/* ---- Factory helpers --------------------------------------------- */

describe("createFillLayer / createStrokeLayer", () => {
  it("fill defaults: opacity 1, visible true, mints unique id", () => {
    const a = createFillLayer("#FF0000");
    const b = createFillLayer("#FF0000");
    expect(a.type).toBe("fill");
    expect(a.opacity).toBe(1);
    expect(a.visible).toBe(true);
    expect(a.value).toBe("#FF0000");
    expect(a.id).not.toBe(b.id);
    expect(a.id.startsWith("al_")).toBe(true);
  });

  it("fill clamps opacity to [0, 1] and accepts blendMode", () => {
    expect(createFillLayer("#000", { opacity: 1.5 }).opacity).toBe(1);
    expect(createFillLayer("#000", { opacity: -0.5 }).opacity).toBe(0);
    expect(createFillLayer("#000", { opacity: NaN }).opacity).toBe(1);
    expect(createFillLayer("#000", { blendMode: "multiply" }).blendMode).toBe("multiply");
    expect(createFillLayer("#000", { visible: false }).visible).toBe(false);
  });

  it("stroke clamps width to >= 0 and stores opacity defaults", () => {
    expect(createStrokeLayer("#000", -1).width).toBe(0);
    const s = createStrokeLayer("#000", 4, { opacity: 0.5 });
    expect(s.type).toBe("stroke");
    expect(s.width).toBe(4);
    expect(s.opacity).toBe(0.5);
  });
});

/* ---- Stack ops --------------------------------------------------- */

describe("stack mutators (immutable, ref-equal short-circuit)", () => {
  const seed = (): AppearanceStackLayer[] => [
    createFillLayer("#111111"),
    createStrokeLayer("#222222", 2),
    createFillLayer("#333333"),
  ];

  it("addLayerToStack appends and returns a new array", () => {
    const s = seed();
    const layer = createFillLayer("#FFFFFF");
    const next = addLayerToStack(s, layer);
    expect(next).not.toBe(s);
    expect(next).toHaveLength(4);
    expect(next[3]).toBe(layer);
  });

  it("removeLayerFromStack returns same ref when id not found", () => {
    const s = seed();
    expect(removeLayerFromStack(s, "missing")).toBe(s);
  });

  it("removeLayerFromStack drops only the matching layer", () => {
    const s = seed();
    const next = removeLayerFromStack(s, s[1].id);
    expect(next).toHaveLength(2);
    expect(next.map((l) => l.id)).toEqual([s[0].id, s[2].id]);
  });

  it("moveLayerInStack: up shifts toward last index, down toward first", () => {
    const s = seed();
    const upMid = moveLayerInStack(s, s[1].id, "up");
    expect(upMid.map((l) => l.id)).toEqual([s[0].id, s[2].id, s[1].id]);
    const downMid = moveLayerInStack(s, s[1].id, "down");
    expect(downMid.map((l) => l.id)).toEqual([s[1].id, s[0].id, s[2].id]);
  });

  it("moveLayerInStack: top / bottom jumps to the extreme", () => {
    const s = seed();
    expect(moveLayerInStack(s, s[0].id, "top").map((l) => l.id))
      .toEqual([s[1].id, s[2].id, s[0].id]);
    expect(moveLayerInStack(s, s[2].id, "bottom").map((l) => l.id))
      .toEqual([s[2].id, s[0].id, s[1].id]);
  });

  it("moveLayerInStack: clamps at edges with same-ref short-circuit", () => {
    const s = seed();
    expect(moveLayerInStack(s, s[0].id, "down")).toBe(s);
    expect(moveLayerInStack(s, s[2].id, "up")).toBe(s);
    expect(moveLayerInStack(s, "missing", "up")).toBe(s);
  });

  it("updateLayerInStack patches fields, clamps opacity, ignores type/id", () => {
    const s = seed();
    const next = updateLayerInStack(s, s[0].id, { value: "#AAAAAA", opacity: 2 });
    expect(next[0].value).toBe("#AAAAAA");
    expect(next[0].opacity).toBe(1);
    expect(next[0].id).toBe(s[0].id);
    expect(next[0].type).toBe("fill");
  });

  it("updateLayerInStack: width on a fill layer is dropped silently", () => {
    const s = seed();
    const next = updateLayerInStack(s, s[0].id, { width: 99 });
    // Fill layers don't carry a width field — ensure the returned layer is still a valid fill.
    expect(next[0].type).toBe("fill");
    expect((next[0] as { width?: number }).width).toBeUndefined();
  });

  it("updateLayerInStack: width on a stroke layer is clamped to >= 0", () => {
    const s = seed();
    const strokeId = s[1].id;
    expect(updateLayerInStack(s, strokeId, { width: -3 }).find((l) => l.id === strokeId)?.type).toBe("stroke");
    const next = updateLayerInStack(s, strokeId, { width: -3 });
    const updated = next.find((l) => l.id === strokeId);
    expect(updated?.type).toBe("stroke");
    expect((updated as Extract<AppearanceStackLayer, { type: "stroke" }>).width).toBe(0);
  });

  it("duplicateLayerInStack inserts a copy with a fresh id directly above the original", () => {
    const s = seed();
    const next = duplicateLayerInStack(s, s[1].id);
    expect(next).toHaveLength(4);
    expect(next[1].id).toBe(s[1].id);
    expect(next[2].id).not.toBe(s[1].id);
    expect(next[2]).toMatchObject({ type: s[1].type, value: s[1].value });
  });

  it("toggleLayerVisibility flips visible flag", () => {
    const s = seed();
    expect(s[0].visible).toBe(true);
    const next = toggleLayerVisibility(s, s[0].id);
    expect(next[0].visible).toBe(false);
    const next2 = toggleLayerVisibility(next, s[0].id);
    expect(next2[0].visible).toBe(true);
  });

  it("findLayer returns the requested layer or undefined", () => {
    const s = seed();
    expect(findLayer(s, s[1].id)?.id).toBe(s[1].id);
    expect(findLayer(s, "nope")).toBeUndefined();
  });
});

/* ---- Renderer ---------------------------------------------------- */

describe("renderAppearanceStack", () => {
  it("iterates bottom-to-top, fills + strokes per layer, wraps every layer in save/restore", () => {
    const ctx = makeRecordingCtx();
    const stack: AppearanceStackLayer[] = [
      createFillLayer("#FF0000", { opacity: 0.5 }),
      createStrokeLayer("#00FF00", 3, { opacity: 0.8, blendMode: "multiply" }),
    ];
    const drawPath = (c: AppearanceRenderContext) => { ctx.calls.push({ kind: "drawPath", state: undefined }); void c; };
    renderAppearanceStack(ctx, drawPath, stack);

    const kinds = ctx.calls.map((c) => c.kind);
    expect(kinds).toEqual([
      "save", "drawPath", "fill", "restore",
      "save", "drawPath", "stroke", "restore",
    ]);
    // First layer painted with red fill at α 0.5, default composite.
    const fillCall = ctx.calls.find((c) => c.kind === "fill")!;
    expect(fillCall.state?.fillStyle).toBe("#FF0000");
    expect(fillCall.state?.globalAlpha).toBe(0.5);
    expect(fillCall.state?.globalCompositeOperation).toBe("source-over");
    // Second layer painted with green stroke + width 3 + multiply.
    const strokeCall = ctx.calls.find((c) => c.kind === "stroke")!;
    expect(strokeCall.state?.strokeStyle).toBe("#00FF00");
    expect(strokeCall.state?.lineWidth).toBe(3);
    expect(strokeCall.state?.globalAlpha).toBe(0.8);
    expect(strokeCall.state?.globalCompositeOperation).toBe("multiply");
  });

  it("skips invisible layers without consuming a save/restore", () => {
    const ctx = makeRecordingCtx();
    const stack: AppearanceStackLayer[] = [
      createFillLayer("#111111", { visible: false }),
      createFillLayer("#222222"),
    ];
    renderAppearanceStack(ctx, () => {}, stack);
    const saves = ctx.calls.filter((c) => c.kind === "save").length;
    const restores = ctx.calls.filter((c) => c.kind === "restore").length;
    const fills = ctx.calls.filter((c) => c.kind === "fill").length;
    expect(saves).toBe(1);
    expect(restores).toBe(1);
    expect(fills).toBe(1);
  });

  it("empty stack draws nothing", () => {
    const ctx = makeRecordingCtx();
    renderAppearanceStack(ctx, () => { throw new Error("should not be called"); }, []);
    expect(ctx.calls).toEqual([]);
  });
});

/* ---- Constants --------------------------------------------------- */

describe("APPEARANCE_BLEND_MODES", () => {
  it("includes the 16 standard CanvasRenderingContext2D modes", () => {
    expect(APPEARANCE_BLEND_MODES).toContain("source-over");
    expect(APPEARANCE_BLEND_MODES).toContain("multiply");
    expect(APPEARANCE_BLEND_MODES).toContain("luminosity");
    expect(APPEARANCE_BLEND_MODES).toHaveLength(16);
  });
});
