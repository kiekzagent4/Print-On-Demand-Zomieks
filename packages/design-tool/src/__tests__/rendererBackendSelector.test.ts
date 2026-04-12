/**
 * Unit tests for engine/rendererBackendSelector.ts (#2).
 * Pure preference + capability resolution. Node env, no DOM.
 */
import { describe, it, expect } from "vitest";
import {
  BACKEND_PRIORITY,
  backendAtLeast,
  compareBackends,
  describeBackend,
  formatRendererLabel,
  highestSupportedBackend,
  selectRendererBackend,
} from "../engine/rendererBackendSelector";
import type { RendererBackend, RendererCapabilities } from "../engine/gpuRenderer";

const CAPS = (backend: RendererBackend): RendererCapabilities => ({
  backend,
  maxTextureSize: 8192,
  supportsFloatTextures: backend !== "canvas2d",
  supportsCompressedTextures: backend === "webgpu" || backend === "webgl2",
  deviceName: `${backend} fixture`,
});

describe("BACKEND_PRIORITY", () => {
  it("orders webgpu > webgl2 > webgl > canvas2d", () => {
    expect(BACKEND_PRIORITY.webgpu).toBeGreaterThan(BACKEND_PRIORITY.webgl2);
    expect(BACKEND_PRIORITY.webgl2).toBeGreaterThan(BACKEND_PRIORITY.webgl);
    expect(BACKEND_PRIORITY.webgl).toBeGreaterThan(BACKEND_PRIORITY.canvas2d);
  });
});

describe("compareBackends", () => {
  it("returns positive when first arg is more capable, negative when less", () => {
    expect(compareBackends("webgpu", "canvas2d")).toBeGreaterThan(0);
    expect(compareBackends("canvas2d", "webgpu")).toBeLessThan(0);
    expect(compareBackends("webgl2", "webgl2")).toBe(0);
  });
});

describe("backendAtLeast", () => {
  it("true when target meets or exceeds minimum", () => {
    expect(backendAtLeast("webgpu", "webgl2")).toBe(true);
    expect(backendAtLeast("webgl2", "webgpu")).toBe(false);
    expect(backendAtLeast("webgpu", "webgpu")).toBe(true);
    expect(backendAtLeast("canvas2d", "webgl")).toBe(false);
  });
});

describe("formatRendererLabel + describeBackend", () => {
  it("returns a non-empty label for every backend", () => {
    for (const b of ["webgpu", "webgl2", "webgl", "canvas2d"] as RendererBackend[]) {
      expect(formatRendererLabel(b).length).toBeGreaterThan(0);
      expect(describeBackend(b).length).toBeGreaterThan(0);
    }
  });
  it("formats the documented strings", () => {
    expect(formatRendererLabel("webgpu")).toBe("WebGPU");
    expect(formatRendererLabel("webgl2")).toBe("WebGL 2");
    expect(formatRendererLabel("webgl")).toBe("WebGL");
    expect(formatRendererLabel("canvas2d")).toBe("Canvas 2D");
  });
});

describe("highestSupportedBackend", () => {
  it("mirrors capabilities.backend (it's already the detector's pick)", () => {
    expect(highestSupportedBackend(CAPS("webgpu"))).toBe("webgpu");
    expect(highestSupportedBackend(CAPS("canvas2d"))).toBe("canvas2d");
  });
});

describe("selectRendererBackend", () => {
  it("'auto' returns the detected backend, never degraded", () => {
    expect(selectRendererBackend(CAPS("webgpu"), "auto"))
      .toEqual({ backend: "webgpu", preference: "auto", degraded: false });
    expect(selectRendererBackend(CAPS("canvas2d"), "auto"))
      .toEqual({ backend: "canvas2d", preference: "auto", degraded: false });
  });

  it("'canvas2d' is always honoured (deliberate downgrade is not 'degraded')", () => {
    const result = selectRendererBackend(CAPS("webgpu"), "canvas2d");
    expect(result.backend).toBe("canvas2d");
    expect(result.degraded).toBe(false);
  });

  it("'webgpu' + webgpu detected → use webgpu, no degradation", () => {
    const result = selectRendererBackend(CAPS("webgpu"), "webgpu");
    expect(result).toEqual({ backend: "webgpu", preference: "webgpu", degraded: false });
  });

  it("'webgpu' + webgpu unavailable → fall back to detected, mark degraded with reason", () => {
    const result = selectRendererBackend(CAPS("webgl2"), "webgpu");
    expect(result.backend).toBe("webgl2");
    expect(result.preference).toBe("webgpu");
    expect(result.degraded).toBe(true);
    expect(result.reason).toMatch(/WebGPU not supported/i);
    expect(result.reason).toMatch(/WebGL 2/);
  });

  it("'webgpu' + canvas2d only → fall back, mark degraded", () => {
    const result = selectRendererBackend(CAPS("canvas2d"), "webgpu");
    expect(result.backend).toBe("canvas2d");
    expect(result.degraded).toBe(true);
    expect(result.reason).toMatch(/Canvas 2D/);
  });
});
