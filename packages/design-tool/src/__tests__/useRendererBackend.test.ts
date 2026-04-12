// @vitest-environment jsdom
/**
 * Hook tests for useRendererBackend (#2). Verifies preference state +
 * detection lifecycle + selection derivation + attach/detach plumbing.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useRendererBackend } from "../hooks/useRendererBackend";
import type { RendererCapabilities } from "../engine/gpuRenderer";

const CAPS = (backend: RendererCapabilities["backend"]): RendererCapabilities => ({
  backend,
  maxTextureSize: 4096,
  supportsFloatTextures: backend !== "canvas2d",
  supportsCompressedTextures: backend === "webgpu" || backend === "webgl2",
  deviceName: `${backend} fixture`,
});

beforeEach(() => {
  // Stub HTMLCanvasElement.prototype.getContext for the Canvas2D fallback.
  HTMLCanvasElement.prototype.getContext = function () {
    return new Proxy({}, { get: () => () => undefined, set: () => true }) as unknown as CanvasRenderingContext2D;
  } as typeof HTMLCanvasElement.prototype.getContext;
});

function makeCanvas(): HTMLCanvasElement {
  return document.createElement("canvas");
}

describe("useRendererBackend", () => {
  it("hydrates synchronously from injected capabilities (no detecting flag)", () => {
    const { result } = renderHook(() =>
      useRendererBackend({ capabilities: CAPS("webgpu") }),
    );
    expect(result.current.detecting).toBe(false);
    expect(result.current.capabilities?.backend).toBe("webgpu");
    expect(result.current.preference).toBe("auto");
    expect(result.current.selection?.backend).toBe("webgpu");
  });

  it("runs detect() on mount when capabilities not injected", async () => {
    const detect = vi.fn(async () => CAPS("canvas2d"));
    const { result } = renderHook(() => useRendererBackend({ detect }));
    expect(result.current.detecting).toBe(true);
    await waitFor(() => expect(result.current.detecting).toBe(false));
    expect(detect).toHaveBeenCalledTimes(1);
    expect(result.current.capabilities?.backend).toBe("canvas2d");
  });

  it("selection updates when preference changes", async () => {
    const { result } = renderHook(() =>
      useRendererBackend({ capabilities: CAPS("webgpu"), initialPreference: "auto" }),
    );
    expect(result.current.selection?.backend).toBe("webgpu");
    act(() => result.current.setPreference("canvas2d"));
    expect(result.current.selection?.backend).toBe("canvas2d");
    expect(result.current.selection?.degraded).toBe(false);
  });

  it("preference 'webgpu' on a webgl2-only realm marks selection as degraded", () => {
    const { result } = renderHook(() =>
      useRendererBackend({ capabilities: CAPS("webgl2"), initialPreference: "webgpu" }),
    );
    expect(result.current.selection?.backend).toBe("webgl2");
    expect(result.current.selection?.degraded).toBe(true);
    expect(result.current.selection?.reason).toMatch(/WebGPU/);
  });

  it("attach() builds + binds a canvas2d renderer when preference is canvas2d", async () => {
    const onAttach = vi.fn();
    const { result } = renderHook(() =>
      useRendererBackend({
        capabilities: CAPS("canvas2d"),
        initialPreference: "canvas2d",
        onAttach,
      }),
    );
    let renderer: Awaited<ReturnType<typeof result.current.attach>> | null = null;
    await act(async () => { renderer = await result.current.attach(makeCanvas()); });
    expect(renderer?.backend).toBe("canvas2d");
    expect(onAttach).toHaveBeenCalledWith(renderer);
    expect(result.current.renderer).toBe(renderer);
  });

  it("attach() before detection completes throws", async () => {
    const detect = vi.fn(() => new Promise<RendererCapabilities>(() => { /* never resolves */ }));
    const { result } = renderHook(() => useRendererBackend({ detect }));
    expect(result.current.detecting).toBe(true);
    await expect(result.current.attach(makeCanvas())).rejects.toThrow(/detection not yet complete/);
  });

  it("setPreference detaches the live renderer (forces re-attach with new backend)", async () => {
    const { result } = renderHook(() =>
      useRendererBackend({ capabilities: CAPS("canvas2d"), initialPreference: "auto" }),
    );
    await act(async () => { await result.current.attach(makeCanvas()); });
    expect(result.current.renderer).not.toBeNull();
    act(() => result.current.setPreference("canvas2d"));
    expect(result.current.renderer).toBeNull();
  });

  it("setPreference no-ops when preference is unchanged", async () => {
    const { result } = renderHook(() =>
      useRendererBackend({ capabilities: CAPS("canvas2d"), initialPreference: "auto" }),
    );
    await act(async () => { await result.current.attach(makeCanvas()); });
    const before = result.current.renderer;
    act(() => result.current.setPreference("auto"));
    expect(result.current.renderer).toBe(before); // not detached
  });

  it("detach() releases the renderer", async () => {
    const { result } = renderHook(() =>
      useRendererBackend({ capabilities: CAPS("canvas2d") }),
    );
    await act(async () => { await result.current.attach(makeCanvas()); });
    const r = result.current.renderer;
    expect(r).not.toBeNull();
    act(() => result.current.detach());
    expect(result.current.renderer).toBeNull();
    expect(r?.disposed).toBe(true);
  });

  it("auto-detaches the renderer on unmount", async () => {
    const { result, unmount } = renderHook(() =>
      useRendererBackend({ capabilities: CAPS("canvas2d") }),
    );
    await act(async () => { await result.current.attach(makeCanvas()); });
    const r = result.current.renderer;
    unmount();
    expect(r?.disposed).toBe(true);
  });

  it("falls back to canvas2d capabilities when detect() rejects", async () => {
    const detect = vi.fn(async () => { throw new Error("no GPU"); });
    const { result } = renderHook(() => useRendererBackend({ detect }));
    await waitFor(() => expect(result.current.detecting).toBe(false));
    expect(result.current.capabilities?.backend).toBe("canvas2d");
    expect(result.current.capabilities?.deviceName).toMatch(/detection failed/i);
  });
});
