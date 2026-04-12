/**
 * Unit tests for engine/sceneRenderer.ts (#1).
 *
 * Pure renderer + scene contract. Recording mock context covers the
 * call sequence so the worker (which stringifies renderScene) and the
 * main-thread fallback can be tested with the same fixture.
 */
import { describe, it, expect } from "vitest";
import {
  getRenderSceneSource,
  renderScene,
  type Scene,
  type SceneRenderContext,
} from "../engine/sceneRenderer";

interface CtxCall {
  m: string;
  args?: unknown[];
  state?: { fillStyle?: string; strokeStyle?: string; lineWidth?: number; globalAlpha?: number };
}

function makeRecordingCtx(): SceneRenderContext & { calls: CtxCall[] } {
  const calls: CtxCall[] = [];
  let fillStyle = "#000";
  let strokeStyle = "#000";
  let lineWidth = 1;
  let globalAlpha = 1;
  const snap = () => ({ fillStyle, strokeStyle, lineWidth, globalAlpha });
  return {
    save() { calls.push({ m: "save" }); },
    restore() { calls.push({ m: "restore" }); },
    beginPath() { calls.push({ m: "beginPath" }); },
    closePath() { calls.push({ m: "closePath" }); },
    moveTo(x, y) { calls.push({ m: "moveTo", args: [x, y] }); },
    lineTo(x, y) { calls.push({ m: "lineTo", args: [x, y] }); },
    rect(x, y, w, h) { calls.push({ m: "rect", args: [x, y, w, h] }); },
    arc(cx, cy, r, s, e) { calls.push({ m: "arc", args: [cx, cy, r, s, e] }); },
    fill() { calls.push({ m: "fill", state: snap() }); },
    stroke() { calls.push({ m: "stroke", state: snap() }); },
    fillRect(x, y, w, h) { calls.push({ m: "fillRect", args: [x, y, w, h], state: snap() }); },
    clearRect(x, y, w, h) { calls.push({ m: "clearRect", args: [x, y, w, h] }); },
    translate(x, y) { calls.push({ m: "translate", args: [x, y] }); },
    rotate(a) { calls.push({ m: "rotate", args: [a] }); },
    setTransform(a, b, c, d, e, f) { calls.push({ m: "setTransform", args: [a, b, c, d, e, f] }); },
    drawImage(img, dx, dy, dw, dh) { calls.push({ m: "drawImage", args: [(img as { _id?: string })._id ?? "img", dx, dy, dw, dh] }); },
    get fillStyle() { return fillStyle; }, set fillStyle(v) { fillStyle = String(v); },
    get strokeStyle() { return strokeStyle; }, set strokeStyle(v) { strokeStyle = String(v); },
    get lineWidth() { return lineWidth; }, set lineWidth(v) { lineWidth = v; },
    get globalAlpha() { return globalAlpha; }, set globalAlpha(v) { globalAlpha = v; },
    calls,
  };
}

describe("renderScene — header sequence", () => {
  it("resets transform and clears the whole canvas before drawing", () => {
    const ctx = makeRecordingCtx();
    renderScene(ctx, { width: 100, height: 50, objects: [] });
    expect(ctx.calls[0].m).toBe("setTransform");
    expect(ctx.calls[0].args).toEqual([1, 0, 0, 1, 0, 0]);
    expect(ctx.calls[1].m).toBe("clearRect");
    expect(ctx.calls[1].args).toEqual([0, 0, 100, 50]);
  });

  it("paints the optional background as a fill rect", () => {
    const ctx = makeRecordingCtx();
    renderScene(ctx, { width: 10, height: 10, background: "#ABCDEF", objects: [] });
    const fillRect = ctx.calls.find((c) => c.m === "fillRect");
    expect(fillRect?.state?.fillStyle).toBe("#ABCDEF");
    expect(fillRect?.args).toEqual([0, 0, 10, 10]);
  });

  it("applies the world transform via setTransform when present", () => {
    const ctx = makeRecordingCtx();
    renderScene(ctx, {
      width: 10, height: 10,
      transform: { scaleX: 2, scaleY: 3, translateX: 5, translateY: -7 },
      objects: [],
    });
    const lastSetTransform = [...ctx.calls].reverse().find((c) => c.m === "setTransform");
    expect(lastSetTransform?.args).toEqual([2, 0, 0, 3, 5, -7]);
  });
});

describe("renderScene — per-object dispatch", () => {
  const baseScene = (obj: Scene["objects"][number]): Scene => ({
    width: 100, height: 100, objects: [obj],
  });

  it("rect: fills + strokes, applies rotation around the centre", () => {
    const ctx = makeRecordingCtx();
    renderScene(ctx, baseScene({
      type: "rect", x: 10, y: 20, width: 40, height: 60,
      fill: "#FF0000", stroke: "#00FF00", strokeWidth: 2, rotation: Math.PI / 4,
    }));
    const fillRect = ctx.calls.find((c) => c.m === "fillRect");
    expect(fillRect?.args).toEqual([10, 20, 40, 60]);
    expect(fillRect?.state?.fillStyle).toBe("#FF0000");
    // Rotation: translate(cx,cy) → rotate → translate(-cx,-cy)
    const translates = ctx.calls.filter((c) => c.m === "translate").map((c) => c.args);
    expect(translates).toEqual([[30, 50], [-30, -50]]);
    expect(ctx.calls.some((c) => c.m === "rotate" && c.args?.[0] === Math.PI / 4)).toBe(true);
    const stroke = ctx.calls.find((c) => c.m === "stroke");
    expect(stroke?.state?.strokeStyle).toBe("#00FF00");
    expect(stroke?.state?.lineWidth).toBe(2);
  });

  it("rect: skips rotation when not specified", () => {
    const ctx = makeRecordingCtx();
    renderScene(ctx, baseScene({
      type: "rect", x: 0, y: 0, width: 10, height: 10, fill: "#000",
    }));
    expect(ctx.calls.find((c) => c.m === "rotate")).toBeUndefined();
  });

  it("circle: arc + fill + stroke when both styles supplied", () => {
    const ctx = makeRecordingCtx();
    renderScene(ctx, baseScene({
      type: "circle", cx: 50, cy: 50, r: 25,
      fill: "#FF0000", stroke: "#0000FF", strokeWidth: 3,
    }));
    const arc = ctx.calls.find((c) => c.m === "arc");
    expect(arc?.args).toEqual([50, 50, 25, 0, Math.PI * 2]);
    const fill = ctx.calls.find((c) => c.m === "fill");
    expect(fill?.state?.fillStyle).toBe("#FF0000");
    const stroke = ctx.calls.find((c) => c.m === "stroke");
    expect(stroke?.state?.strokeStyle).toBe("#0000FF");
    expect(stroke?.state?.lineWidth).toBe(3);
  });

  it("line: stroke only, default lineWidth 1", () => {
    const ctx = makeRecordingCtx();
    renderScene(ctx, baseScene({
      type: "line", x1: 0, y1: 0, x2: 10, y2: 10, stroke: "#AAAAAA",
    }));
    const moveTo = ctx.calls.find((c) => c.m === "moveTo");
    const lineTo = ctx.calls.find((c) => c.m === "lineTo");
    const stroke = ctx.calls.find((c) => c.m === "stroke");
    expect(moveTo?.args).toEqual([0, 0]);
    expect(lineTo?.args).toEqual([10, 10]);
    expect(stroke?.state?.lineWidth).toBe(1);
    expect(stroke?.state?.strokeStyle).toBe("#AAAAAA");
  });

  it("polygon: moveTo first, lineTo for the rest, closePath when closed", () => {
    const ctx = makeRecordingCtx();
    renderScene(ctx, baseScene({
      type: "polygon",
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 10 }],
      closed: true,
      fill: "#123456",
    }));
    expect(ctx.calls.find((c) => c.m === "moveTo")?.args).toEqual([0, 0]);
    const lineTos = ctx.calls.filter((c) => c.m === "lineTo").map((c) => c.args);
    expect(lineTos).toEqual([[10, 0], [5, 10]]);
    expect(ctx.calls.find((c) => c.m === "closePath")).toBeDefined();
  });

  it("polygon: empty points list draws nothing inside the save/restore", () => {
    const ctx = makeRecordingCtx();
    renderScene(ctx, baseScene({
      type: "polygon", points: [], fill: "#000",
    }));
    expect(ctx.calls.find((c) => c.m === "beginPath")).toBeUndefined();
    expect(ctx.calls.find((c) => c.m === "fill")).toBeUndefined();
  });

  it("image: drawImage with x/y/w/h", () => {
    const ctx = makeRecordingCtx();
    const bitmap = { _id: "test-bitmap" } as unknown as ImageBitmap;
    renderScene(ctx, baseScene({
      type: "image", x: 5, y: 7, width: 50, height: 40, bitmap, opacity: 0.5,
    }));
    const drawImage = ctx.calls.find((c) => c.m === "drawImage");
    expect(drawImage?.args).toEqual(["test-bitmap", 5, 7, 50, 40]);
    expect(drawImage?.state).toBeUndefined(); // we don't record state on drawImage
  });

  it("opacity: applies globalAlpha for the layer (visible on subsequent fill/stroke)", () => {
    const ctx = makeRecordingCtx();
    renderScene(ctx, baseScene({
      type: "rect", x: 0, y: 0, width: 10, height: 10, fill: "#000", opacity: 0.3,
    }));
    const fillRect = ctx.calls.find((c) => c.m === "fillRect");
    expect(fillRect?.state?.globalAlpha).toBeCloseTo(0.3, 5);
  });

  it("each object is wrapped in save/restore (state isolation)", () => {
    const ctx = makeRecordingCtx();
    renderScene(ctx, {
      width: 10, height: 10,
      objects: [
        { type: "rect", x: 0, y: 0, width: 1, height: 1, fill: "#000" },
        { type: "circle", cx: 5, cy: 5, r: 2, fill: "#FFF" },
      ],
    });
    const saves = ctx.calls.filter((c) => c.m === "save").length;
    const restores = ctx.calls.filter((c) => c.m === "restore").length;
    expect(saves).toBe(2);
    expect(restores).toBe(2);
  });
});

describe("getRenderSceneSource — worker stringification contract", () => {
  it("returns the renderScene function as a self-contained string", () => {
    const src = getRenderSceneSource();
    expect(src).toContain("function renderScene");
    // Sanity: the source must NOT reference any module-scoped helpers.
    // (If we ever introduce one, the worker will explode at runtime; this
    // test is a tripwire that fails at build time instead.)
    expect(src).not.toMatch(/\bimport\s/);
    expect(src).not.toMatch(/\brequire\s*\(/);
  });

  it("includes branches for every supported object type", () => {
    const src = getRenderSceneSource();
    for (const type of ["rect", "circle", "line", "polygon", "image"]) {
      expect(src).toContain(`"${type}"`);
    }
  });
});
