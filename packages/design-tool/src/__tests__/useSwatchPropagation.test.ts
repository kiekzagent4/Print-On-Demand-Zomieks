// @vitest-environment jsdom
/**
 * Hook tests for useSwatchPropagation (#27 follow-up).
 * jsdom env gives us a real localStorage + window.dispatchEvent for the
 * cross-tab storage-event sync test.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useSwatchPropagation } from "../hooks/useSwatchPropagation";
import {
  createGlobalColor,
  saveGlobalColor,
} from "../engine/proGrade";

const STORAGE_KEY = "zomieks_global_colors";

function seed(...names: string[]) {
  for (const n of names) saveGlobalColor(createGlobalColor(n, "#111111"));
}

beforeEach(() => {
  localStorage.removeItem(STORAGE_KEY);
});

describe("useSwatchPropagation", () => {
  it("loads existing swatches on mount", () => {
    seed("A", "B");
    const apply = vi.fn();
    const { result } = renderHook(() =>
      useSwatchPropagation({ applyColorToObject: apply }),
    );
    expect(result.current.swatches.map((s) => s.name)).toEqual(["A", "B"]);
  });

  it("link mutates the store and refreshes the snapshot", () => {
    seed("A");
    const apply = vi.fn();
    const { result } = renderHook(() =>
      useSwatchPropagation({ applyColorToObject: apply }),
    );
    const swatchId = result.current.swatches[0].id;
    act(() => result.current.link(swatchId, "obj-1"));
    expect(result.current.swatches[0].linkedObjects).toEqual(["obj-1"]);
  });

  it("recolor propagates the new hex via applyColorToObject and fires onPropagated", () => {
    seed("A");
    const apply = vi.fn();
    const onPropagated = vi.fn();
    const { result } = renderHook(() =>
      useSwatchPropagation({ applyColorToObject: apply, onPropagated }),
    );
    const swatchId = result.current.swatches[0].id;
    act(() => {
      result.current.link(swatchId, "obj-1");
      result.current.link(swatchId, "obj-2");
    });
    let propagationResult: ReturnType<typeof result.current.recolor> | null = null;
    act(() => {
      propagationResult = result.current.recolor(swatchId, "#ABCDEF");
    });
    expect(propagationResult?.changed).toBe(true);
    expect(propagationResult?.appliedTo).toEqual(["obj-1", "obj-2"]);
    expect(apply).toHaveBeenCalledTimes(2);
    expect(onPropagated).toHaveBeenCalledTimes(1);
    // Snapshot should reflect the new hex.
    expect(result.current.swatches[0].hex).toBe("#ABCDEF");
  });

  it("recolor skips onPropagated when the hex is unchanged", () => {
    seed("A");
    const apply = vi.fn();
    const onPropagated = vi.fn();
    const { result } = renderHook(() =>
      useSwatchPropagation({ applyColorToObject: apply, onPropagated }),
    );
    const swatchId = result.current.swatches[0].id;
    act(() => {
      result.current.recolor(swatchId, "#111111"); // identical to seed colour
    });
    expect(apply).not.toHaveBeenCalled();
    expect(onPropagated).not.toHaveBeenCalled();
  });

  it("unlink removes the object id from the swatch", () => {
    seed("A");
    const apply = vi.fn();
    const { result } = renderHook(() =>
      useSwatchPropagation({ applyColorToObject: apply }),
    );
    const swatchId = result.current.swatches[0].id;
    act(() => result.current.link(swatchId, "obj-1"));
    expect(result.current.swatches[0].linkedObjects).toEqual(["obj-1"]);
    act(() => result.current.unlink(swatchId, "obj-1"));
    expect(result.current.swatches[0].linkedObjects).toEqual([]);
  });

  it("unlinkObject sweeps every swatch and returns the count touched", () => {
    seed("A", "B", "C");
    const apply = vi.fn();
    const { result } = renderHook(() =>
      useSwatchPropagation({ applyColorToObject: apply }),
    );
    const [a, b, c] = result.current.swatches;
    act(() => {
      result.current.link(a.id, "obj-1");
      result.current.link(b.id, "obj-1");
      result.current.link(c.id, "obj-2");
    });
    let touched = 0;
    act(() => { touched = result.current.unlinkObject("obj-1"); });
    expect(touched).toBe(2);
    expect(result.current.swatches.find((s) => s.id === a.id)?.linkedObjects).toEqual([]);
    expect(result.current.swatches.find((s) => s.id === b.id)?.linkedObjects).toEqual([]);
    expect(result.current.swatches.find((s) => s.id === c.id)?.linkedObjects).toEqual(["obj-2"]);
  });

  it("refreshes when the storage event fires (cross-tab sync)", () => {
    seed("A");
    const apply = vi.fn();
    const { result } = renderHook(() =>
      useSwatchPropagation({ applyColorToObject: apply }),
    );
    expect(result.current.swatches).toHaveLength(1);
    // Simulate another tab adding a swatch.
    saveGlobalColor(createGlobalColor("From other tab", "#222222"));
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY }));
    });
    expect(result.current.swatches).toHaveLength(2);
  });
});
