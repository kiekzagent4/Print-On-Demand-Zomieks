// @vitest-environment jsdom
/**
 * Tests for engine/backendRenderer.ts (#2).
 *
 * Covers:
 *   • Canvas2dBackendRenderer end-to-end (with stubbed getContext from
 *     the offscreenRenderClient.test approach — jsdom doesn't ship a
 *     2D canvas backend).
 *   • createBackendRenderer factory dispatch (canvas2d / webgl /
 *     webgl2 fall through to Canvas2D today; webgpu builds the WebGPU
 *     compositor when a device is injected).
 *   • isWebGpuRealmAvailable feature detection.
 *
 * The actual GPU pipeline is exercised in the browser; here we verify
 * the factory + wiring with a mock GPUDevice so the construction path
 * doesn't drift.
 */
import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import {
  Canvas2dBackendRenderer,
  WebGpuBackendRenderer,
  createBackendRenderer,
  isWebGpuRealmAvailable,
  type BackendRenderer,
} from "../engine/backendRenderer";
import type { Scene } from "../engine/sceneRenderer";

/* ---- jsdom stubs (same pattern as offscreenRenderClient.test) ---- */

interface RecordedCall { m: string; args?: unknown[]; }
let lastContextCalls: RecordedCall[] = [];

function makeContextStub(): unknown {
  const calls: RecordedCall[] = [];
  lastContextCalls = calls;
  const handler = {
    get(_t: object, prop: string) {
      if (["imageSmoothingEnabled", "imageSmoothingQuality", "fillStyle",
        "strokeStyle", "lineWidth", "globalAlpha", "globalCompositeOperation"].includes(prop)) {
        return undefined;
      }
      return (...args: unknown[]) => calls.push({ m: prop, args });
    },
    set() { return true; },
  };
  return new Proxy({}, handler);
}

beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = function (type: string): unknown {
    if (type === "2d") return makeContextStub();
    if (type === "webgpu") return makeWebGpuContextStub();
    return null;
  } as typeof HTMLCanvasElement.prototype.getContext;
});

/* ---- Mock GPUDevice / GPUCanvasContext ---------------------------- */

function makeMockGpuDevice(): GPUDevice {
  return {
    queue: {
      copyExternalImageToTexture: vi.fn(),
      submit: vi.fn(),
      writeTexture: vi.fn(),
    },
    createShaderModule: vi.fn(() => ({ label: "mock-shader" })),
    createRenderPipeline: vi.fn(() => ({
      getBindGroupLayout: vi.fn(() => ({ label: "mock-bgl" })),
    })),
    createSampler: vi.fn(() => ({ label: "mock-sampler" })),
    createTexture: vi.fn(() => ({
      createView: vi.fn(() => ({ label: "mock-view" })),
      destroy: vi.fn(),
    })),
    createBindGroup: vi.fn(() => ({ label: "mock-bg" })),
    createCommandEncoder: vi.fn(() => ({
      beginRenderPass: vi.fn(() => ({
        setPipeline: vi.fn(),
        setBindGroup: vi.fn(),
        draw: vi.fn(),
        end: vi.fn(),
      })),
      finish: vi.fn(() => ({ label: "mock-cmdbuf" })),
    })),
  } as unknown as GPUDevice;
}

function makeWebGpuContextStub(): unknown {
  return {
    configure: vi.fn(),
    getCurrentTexture: vi.fn(() => ({ createView: vi.fn(() => ({ label: "swap-view" })) })),
  };
}

beforeEach(() => {
  // Stub navigator.gpu for the WebGPU paths.
  (globalThis as Record<string, unknown>).navigator = (globalThis as Record<string, unknown>).navigator || {};
  (navigator as unknown as { gpu?: unknown }).gpu = {
    getPreferredCanvasFormat: () => "bgra8unorm",
    requestAdapter: vi.fn(),
  };
  // GPUTextureUsage flag bag (the renderer ORs these — the ints don't matter).
  (globalThis as Record<string, unknown>).GPUTextureUsage = {
    TEXTURE_BINDING: 4,
    COPY_DST: 8,
    RENDER_ATTACHMENT: 16,
  };
});

function makeCanvas(w = 100, h = 100): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

const FLAT_SCENE: Scene = {
  width: 100, height: 100,
  objects: [{ type: "rect", x: 0, y: 0, width: 50, height: 50, fill: "#000" }],
};

/* ---- isWebGpuRealmAvailable -------------------------------------- */

describe("isWebGpuRealmAvailable", () => {
  it("true when navigator.gpu is defined", () => {
    expect(isWebGpuRealmAvailable()).toBe(true);
  });
  it("false when navigator.gpu is missing", () => {
    const orig = (navigator as unknown as { gpu?: unknown }).gpu;
    (navigator as unknown as { gpu?: unknown }).gpu = undefined;
    try {
      expect(isWebGpuRealmAvailable()).toBe(false);
    } finally {
      (navigator as unknown as { gpu?: unknown }).gpu = orig;
    }
  });
});

/* ---- Canvas2dBackendRenderer ------------------------------------- */

describe("Canvas2dBackendRenderer", () => {
  it("constructs with the canvas's 2D context, backend = 'canvas2d'", () => {
    const r: BackendRenderer = new Canvas2dBackendRenderer(makeCanvas());
    expect(r.backend).toBe("canvas2d");
    expect(r.disposed).toBe(false);
  });

  it("render() calls the underlying scene renderer (recorded via stub ctx)", () => {
    const r = new Canvas2dBackendRenderer(makeCanvas(200, 100));
    r.render(FLAT_SCENE);
    // sceneRenderer always issues setTransform + clearRect at the start.
    expect(lastContextCalls.find((c) => c.m === "setTransform")).toBeDefined();
    expect(lastContextCalls.find((c) => c.m === "clearRect")).toBeDefined();
  });

  it("dispose() flips disposed; render() after dispose throws", () => {
    const r = new Canvas2dBackendRenderer(makeCanvas());
    r.dispose();
    expect(r.disposed).toBe(true);
    expect(() => r.render(FLAT_SCENE)).toThrow(/disposed/);
    // dispose is idempotent.
    expect(() => r.dispose()).not.toThrow();
  });

  it("throws when getContext('2d') returns null (defensive)", () => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
    try {
      expect(() => new Canvas2dBackendRenderer(makeCanvas())).toThrow(/getContext/);
    } finally {
      HTMLCanvasElement.prototype.getContext = orig;
    }
  });
});

/* ---- WebGpuBackendRenderer --------------------------------------- */

describe("WebGpuBackendRenderer", () => {
  it("constructs the pipeline + sampler + offscreen canvas", () => {
    const device = makeMockGpuDevice();
    const r = new WebGpuBackendRenderer(makeCanvas(64, 64), device);
    expect(r.backend).toBe("webgpu");
    expect(device.createShaderModule).toHaveBeenCalled();
    expect(device.createRenderPipeline).toHaveBeenCalled();
    expect(device.createSampler).toHaveBeenCalled();
  });

  it("render() uploads + draws + cleans up the per-frame texture", () => {
    const device = makeMockGpuDevice();
    const r = new WebGpuBackendRenderer(makeCanvas(50, 50), device);
    r.render(FLAT_SCENE);
    expect(device.createTexture).toHaveBeenCalled();
    expect(device.queue.copyExternalImageToTexture).toHaveBeenCalled();
    expect(device.createBindGroup).toHaveBeenCalled();
    expect(device.createCommandEncoder).toHaveBeenCalled();
    expect(device.queue.submit).toHaveBeenCalled();
    // The per-frame texture .destroy() is called.
    const lastTexture = (device.createTexture as ReturnType<typeof vi.fn>).mock.results.at(-1)?.value;
    expect(lastTexture?.destroy).toHaveBeenCalled();
  });

  it("render() resyncs the offscreen canvas when host resizes", () => {
    const device = makeMockGpuDevice();
    const canvas = makeCanvas(50, 50);
    const r = new WebGpuBackendRenderer(canvas, device);
    canvas.width = 200; canvas.height = 200;
    r.render(FLAT_SCENE);
    // copyExternalImageToTexture's third arg is [w, h, 1].
    const callArgs = (device.queue.copyExternalImageToTexture as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(callArgs[2]).toEqual([200, 200, 1]);
  });

  it("dispose() doesn't tear the device down (host owns it)", () => {
    const device = makeMockGpuDevice();
    const r = new WebGpuBackendRenderer(makeCanvas(), device);
    r.dispose();
    expect(r.disposed).toBe(true);
    // Nothing on the mock device should have been "destroyed" — confirm
    // by checking createTexture wasn't called as a side-effect of dispose.
    const initialCalls = (device.createTexture as ReturnType<typeof vi.fn>).mock.calls.length;
    r.dispose(); // idempotent
    expect((device.createTexture as ReturnType<typeof vi.fn>).mock.calls.length).toBe(initialCalls);
    // render() after dispose throws.
    expect(() => r.render(FLAT_SCENE)).toThrow(/disposed/);
  });
});

/* ---- createBackendRenderer factory ------------------------------- */

describe("createBackendRenderer", () => {
  it("backend='canvas2d' returns a Canvas2dBackendRenderer", async () => {
    const r = await createBackendRenderer(makeCanvas(), "canvas2d");
    expect(r).toBeInstanceOf(Canvas2dBackendRenderer);
  });

  it("backend='webgl' / 'webgl2' fall through to Canvas2dBackendRenderer for now", async () => {
    expect(await createBackendRenderer(makeCanvas(), "webgl"))
      .toBeInstanceOf(Canvas2dBackendRenderer);
    expect(await createBackendRenderer(makeCanvas(), "webgl2"))
      .toBeInstanceOf(Canvas2dBackendRenderer);
  });

  it("backend='webgpu' uses the injected device when supplied", async () => {
    const device = makeMockGpuDevice();
    const r = await createBackendRenderer(makeCanvas(), "webgpu", { device });
    expect(r).toBeInstanceOf(WebGpuBackendRenderer);
  });

  it("backend='webgpu' calls deviceFactory when no device injected", async () => {
    const device = makeMockGpuDevice();
    const factory = vi.fn(async () => ({ device, adapter: {} as GPUAdapter }));
    const r = await createBackendRenderer(makeCanvas(), "webgpu", { deviceFactory: factory });
    expect(factory).toHaveBeenCalled();
    expect(r).toBeInstanceOf(WebGpuBackendRenderer);
  });

  it("backend='webgpu' rejects when the deviceFactory returns null", async () => {
    const factory = vi.fn(async () => null);
    await expect(createBackendRenderer(makeCanvas(), "webgpu", { deviceFactory: factory }))
      .rejects.toThrow(/not available/i);
  });
});
