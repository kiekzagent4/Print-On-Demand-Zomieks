/**
 * Unit tests for the drag-reorder polish (#26 + #19 follow-up).
 *
 * Covers the new index-based move ops on both engine modules + the
 * useDragReorder hook lifecycle. The full panel-level integration is
 * covered indirectly by the existing AppearanceStackPanel + ArtboardsPanel
 * tests + the pre-existing UI tests (which still pass).
 */
// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";

import {
  moveLayerByIndex,
  createFillLayer,
  type AppearanceStackLayer,
} from "../engine/appearanceStack";
import {
  moveArtboardByIndex,
  createArtboard,
  type Artboard,
} from "../engine/artboards";
import { useDragReorder } from "../hooks/useDragReorder";

/* ---- moveLayerByIndex / moveArtboardByIndex (mirrored contract) -- */

describe("moveLayerByIndex", () => {
  const seed = (): AppearanceStackLayer[] => [
    createFillLayer("#1"), createFillLayer("#2"), createFillLayer("#3"),
  ];

  it("moves an item to the target index, returning a new array", () => {
    const s = seed();
    const next = moveLayerByIndex(s, 0, 2);
    expect(next).not.toBe(s);
    expect(next.map((l) => l.value)).toEqual(["#2", "#3", "#1"]);
  });

  it("ref-equal short-circuits when from === to", () => {
    const s = seed();
    expect(moveLayerByIndex(s, 1, 1)).toBe(s);
  });

  it("ignores out-of-range indices", () => {
    const s = seed();
    expect(moveLayerByIndex(s, -1, 0)).toBe(s);
    expect(moveLayerByIndex(s, 0, 99)).toBe(s);
    expect(moveLayerByIndex(s, 99, 0)).toBe(s);
  });
});

describe("moveArtboardByIndex", () => {
  const seed = (): Artboard[] => [
    createArtboard("A", 100, 100), createArtboard("B", 100, 100), createArtboard("C", 100, 100),
  ];

  it("moves an item to the target index", () => {
    const s = seed();
    const next = moveArtboardByIndex(s, 2, 0);
    expect(next.map((a) => a.name)).toEqual(["C", "A", "B"]);
  });
  it("ref-equal short-circuits + ignores out-of-range", () => {
    const s = seed();
    expect(moveArtboardByIndex(s, 1, 1)).toBe(s);
    expect(moveArtboardByIndex(s, -1, 0)).toBe(s);
    expect(moveArtboardByIndex(s, 0, 99)).toBe(s);
  });
});

/* ---- useDragReorder hook ---------------------------------------- */

function makeDragEvent(): React.DragEvent<HTMLElement> {
  let dropEffect: string | undefined;
  let effectAllowed: string | undefined;
  return {
    dataTransfer: {
      get dropEffect() { return dropEffect; },
      set dropEffect(v: string) { dropEffect = v; },
      get effectAllowed() { return effectAllowed; },
      set effectAllowed(v: string) { effectAllowed = v; },
      setData: vi.fn(),
    },
    preventDefault: vi.fn(),
  } as unknown as React.DragEvent<HTMLElement>;
}

describe("useDragReorder", () => {
  it("initial state: nothing dragging or hovered", () => {
    const { result } = renderHook(() => useDragReorder({ count: 3, onMove: () => {} }));
    expect(result.current.draggingIndex).toBe(-1);
    expect(result.current.overIndex).toBe(-1);
  });

  it("onDragStart sets draggingIndex + records dataTransfer", () => {
    const { result } = renderHook(() => useDragReorder({ count: 3, onMove: () => {} }));
    const e = makeDragEvent();
    act(() => result.current.onDragStart(1)(e));
    expect(result.current.draggingIndex).toBe(1);
    expect(e.dataTransfer.effectAllowed).toBe("move");
    expect(e.dataTransfer.setData).toHaveBeenCalledWith("text/plain", "1");
  });

  it("onDragOver calls preventDefault, sets dropEffect + overIndex", () => {
    const { result } = renderHook(() => useDragReorder({ count: 3, onMove: () => {} }));
    const e = makeDragEvent();
    act(() => result.current.onDragOver(2)(e));
    expect(e.preventDefault).toHaveBeenCalled();
    expect(e.dataTransfer.dropEffect).toBe("move");
    expect(result.current.overIndex).toBe(2);
  });

  it("onDrop fires onMove(from, to) once + clears state", () => {
    const onMove = vi.fn();
    const { result } = renderHook(() => useDragReorder({ count: 3, onMove }));
    act(() => result.current.onDragStart(0)(makeDragEvent()));
    act(() => result.current.onDragOver(2)(makeDragEvent()));
    act(() => result.current.onDrop(2)(makeDragEvent()));
    expect(onMove).toHaveBeenCalledWith(0, 2);
    expect(result.current.draggingIndex).toBe(-1);
    expect(result.current.overIndex).toBe(-1);
  });

  it("onDrop on the same index is a no-op (no onMove call)", () => {
    const onMove = vi.fn();
    const { result } = renderHook(() => useDragReorder({ count: 3, onMove }));
    act(() => result.current.onDragStart(1)(makeDragEvent()));
    act(() => result.current.onDrop(1)(makeDragEvent()));
    expect(onMove).not.toHaveBeenCalled();
  });

  it("onDrop without a prior onDragStart is a no-op (defensive)", () => {
    const onMove = vi.fn();
    const { result } = renderHook(() => useDragReorder({ count: 3, onMove }));
    act(() => result.current.onDrop(2)(makeDragEvent()));
    expect(onMove).not.toHaveBeenCalled();
  });

  it("onDrop on out-of-range target is rejected", () => {
    const onMove = vi.fn();
    const { result } = renderHook(() => useDragReorder({ count: 3, onMove }));
    act(() => result.current.onDragStart(0)(makeDragEvent()));
    act(() => result.current.onDrop(99)(makeDragEvent()));
    expect(onMove).not.toHaveBeenCalled();
  });

  it("onDragEnd clears highlight state without firing onMove", () => {
    const onMove = vi.fn();
    const { result } = renderHook(() => useDragReorder({ count: 3, onMove }));
    act(() => result.current.onDragStart(0)(makeDragEvent()));
    act(() => result.current.onDragOver(2)(makeDragEvent()));
    act(() => result.current.onDragEnd());
    expect(result.current.draggingIndex).toBe(-1);
    expect(result.current.overIndex).toBe(-1);
    expect(onMove).not.toHaveBeenCalled();
  });

  it("onDragOver on an out-of-range target doesn't update overIndex", () => {
    const { result } = renderHook(() => useDragReorder({ count: 3, onMove: () => {} }));
    const e = makeDragEvent();
    act(() => result.current.onDragOver(99)(e));
    expect(e.preventDefault).not.toHaveBeenCalled();
    expect(result.current.overIndex).toBe(-1);
  });
});
