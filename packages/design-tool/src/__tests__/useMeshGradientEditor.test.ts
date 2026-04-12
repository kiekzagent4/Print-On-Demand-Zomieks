// @vitest-environment jsdom
/**
 * Hook tests for useMeshGradientEditor (#22).
 * Verifies drag lifecycle, colour patching, grid resize side-effects on
 * selection, presets + reset.
 */
import { describe, it, expect, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useMeshGradientEditor } from "../hooks/useMeshGradientEditor";
import { MESH_GRADIENT_PRESETS, getMeshIndex } from "../engine/meshGradientEditor";
import { createDefaultGradientMesh } from "../engine/fineDetail";

describe("useMeshGradientEditor", () => {
  it("hydrates from initial mesh", () => {
    const initial = createDefaultGradientMesh(50, 50, 4);
    const { result } = renderHook(() => useMeshGradientEditor({ initial }));
    expect(result.current.mesh.gridSize).toBe(4);
    expect(result.current.selectedIndex).toBe(-1);
    expect(result.current.isDragging).toBe(false);
  });

  it("creates a 3×3 default mesh when no initial supplied", () => {
    const { result } = renderHook(() => useMeshGradientEditor({ width: 100, height: 100 }));
    expect(result.current.mesh.gridSize).toBe(3);
    expect(result.current.mesh.points).toHaveLength(9);
    expect(result.current.mesh.width).toBe(100);
    expect(result.current.mesh.height).toBe(100);
  });

  it("hitTest returns the closest handle within radius", () => {
    const { result } = renderHook(() => useMeshGradientEditor({ width: 100, height: 100 }));
    const hit = result.current.hitTest(2, 2);
    expect(hit?.gx).toBe(0);
    expect(hit?.gy).toBe(0);
  });

  it("beginDrag selects the handle and flips isDragging on", () => {
    const { result } = renderHook(() => useMeshGradientEditor({ width: 100, height: 100 }));
    act(() => result.current.beginDrag(4));
    expect(result.current.selectedIndex).toBe(4);
    expect(result.current.isDragging).toBe(true);
  });

  it("dragTo updates the active handle's position, clamped to the mesh bounding box", () => {
    const onChange = vi.fn();
    const { result } = renderHook(() =>
      useMeshGradientEditor({ width: 100, height: 100, onChange }),
    );
    act(() => result.current.beginDrag(0)); // top-left handle
    act(() => result.current.dragTo(50, 50));
    const tl = result.current.mesh.points[0];
    expect(tl.x).toBe(50);
    expect(tl.y).toBe(50);
    expect(onChange).toHaveBeenCalled();

    // Now drag past the mesh edge — should clamp to (100, 100).
    act(() => result.current.dragTo(999, 999));
    const tlAfter = result.current.mesh.points[0];
    expect(tlAfter.x).toBe(100);
    expect(tlAfter.y).toBe(100);

    // And clamp at the lower bound.
    act(() => result.current.dragTo(-50, -50));
    const tlMin = result.current.mesh.points[0];
    expect(tlMin.x).toBe(0);
    expect(tlMin.y).toBe(0);
  });

  it("dragTo when not dragging is a no-op", () => {
    const { result } = renderHook(() => useMeshGradientEditor({ width: 100, height: 100 }));
    const before = result.current.mesh;
    act(() => result.current.dragTo(10, 10));
    expect(result.current.mesh).toBe(before);
  });

  it("endDrag preserves the mesh, clears isDragging", () => {
    const { result } = renderHook(() => useMeshGradientEditor({ width: 100, height: 100 }));
    act(() => result.current.beginDrag(0));
    act(() => result.current.dragTo(10, 10));
    const afterDrag = result.current.mesh;
    act(() => result.current.endDrag());
    expect(result.current.isDragging).toBe(false);
    expect(result.current.mesh).toBe(afterDrag);
  });

  it("setColor patches a handle by flat index", () => {
    const onChange = vi.fn();
    const { result } = renderHook(() =>
      useMeshGradientEditor({ width: 100, height: 100, onChange }),
    );
    act(() => result.current.setColor(4, "#ABCDEF"));
    const N = result.current.mesh.gridSize;
    expect(result.current.mesh.points[getMeshIndex(N, 1, 1)].color).toBe("#ABCDEF");
    expect(onChange).toHaveBeenCalled();
  });

  it("setGridSize reseeds the mesh and clears selection", () => {
    const { result } = renderHook(() => useMeshGradientEditor({ width: 100, height: 100 }));
    act(() => result.current.selectHandle(4));
    expect(result.current.selectedIndex).toBe(4);
    act(() => result.current.setGridSize(5));
    expect(result.current.mesh.gridSize).toBe(5);
    expect(result.current.mesh.points).toHaveLength(25);
    // Indices are stale across a resize — selection cleared.
    expect(result.current.selectedIndex).toBe(-1);
  });

  it("setGridSize is a no-op when size unchanged (selection preserved)", () => {
    const { result } = renderHook(() => useMeshGradientEditor({ width: 100, height: 100 }));
    act(() => result.current.selectHandle(4));
    act(() => result.current.setGridSize(3));
    expect(result.current.selectedIndex).toBe(4);
  });

  it("applyPreset reseeds with the preset's corner colours (case-insensitive — renderer normalises hex case)", () => {
    const { result } = renderHook(() => useMeshGradientEditor({ width: 100, height: 100 }));
    const preset = MESH_GRADIENT_PRESETS.find((p) => p.id === "neon")!;
    act(() => result.current.applyPreset(preset));
    const N = result.current.mesh.gridSize;
    const eq = (a: string, b: string) => expect(a.toUpperCase()).toBe(b.toUpperCase());
    eq(result.current.mesh.points[getMeshIndex(N, 0, 0)].color, preset.corners.tl);
    eq(result.current.mesh.points[getMeshIndex(N, N - 1, 0)].color, preset.corners.tr);
    eq(result.current.mesh.points[getMeshIndex(N, 0, N - 1)].color, preset.corners.bl);
    eq(result.current.mesh.points[getMeshIndex(N, N - 1, N - 1)].color, preset.corners.br);
  });

  it("reset returns to the default rainbow mesh + clears selection", () => {
    const onChange = vi.fn();
    const { result } = renderHook(() =>
      useMeshGradientEditor({ width: 100, height: 100, onChange }),
    );
    act(() => result.current.selectHandle(4));
    act(() => result.current.applyPreset(MESH_GRADIENT_PRESETS[0]));
    onChange.mockClear();
    act(() => result.current.reset());
    expect(result.current.mesh.gridSize).toBe(3);
    expect(result.current.selectedIndex).toBe(-1);
    expect(onChange).toHaveBeenCalled();
  });

  it("replace swaps the entire mesh + fires onChange", () => {
    const onChange = vi.fn();
    const { result } = renderHook(() =>
      useMeshGradientEditor({ width: 100, height: 100, onChange }),
    );
    const next = createDefaultGradientMesh(200, 200, 5);
    act(() => result.current.selectHandle(4));
    act(() => result.current.replace(next));
    expect(result.current.mesh).toBe(next);
    expect(result.current.selectedIndex).toBe(-1);
    expect(onChange).toHaveBeenCalledWith(next);
  });
});
