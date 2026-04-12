// @vitest-environment jsdom
/**
 * Hook tests for useAppearanceStack (#26). Covers state wiring +
 * onChange firing semantics. Pure ops are tested in appearanceStack.test.
 */
import { describe, it, expect, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useAppearanceStack } from "../hooks/useAppearanceStack";
import { createFillLayer, createStrokeLayer } from "../engine/appearanceStack";

describe("useAppearanceStack", () => {
  it("initial empty state, no onChange fires on mount", () => {
    const onChange = vi.fn();
    const { result } = renderHook(() => useAppearanceStack({ onChange }));
    expect(result.current.stack).toEqual([]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("hydrates from initial layers", () => {
    const initial = [createFillLayer("#FF0000"), createStrokeLayer("#00FF00", 2)];
    const { result } = renderHook(() => useAppearanceStack({ initial }));
    expect(result.current.stack).toHaveLength(2);
  });

  it("addFill appends + onChange fires with the new stack + returns the layer", () => {
    const onChange = vi.fn();
    const { result } = renderHook(() => useAppearanceStack({ onChange }));
    let layer: ReturnType<typeof result.current.addFill> | null = null;
    act(() => { layer = result.current.addFill("#ABCDEF"); });
    expect(result.current.stack).toHaveLength(1);
    expect(result.current.stack[0]).toBe(layer);
    expect(onChange).toHaveBeenCalledWith(result.current.stack);
  });

  it("addStroke appends a stroke layer", () => {
    const { result } = renderHook(() => useAppearanceStack());
    act(() => { result.current.addStroke("#000000", 4); });
    expect(result.current.stack[0].type).toBe("stroke");
  });

  it("remove drops the layer; remove(missing) is a no-op (no onChange)", () => {
    const onChange = vi.fn();
    const { result } = renderHook(() => useAppearanceStack({ onChange }));
    act(() => { result.current.addFill("#000"); });
    onChange.mockClear();
    act(() => { result.current.remove("missing-id"); });
    expect(onChange).not.toHaveBeenCalled();
    const id = result.current.stack[0].id;
    act(() => { result.current.remove(id); });
    expect(result.current.stack).toEqual([]);
    expect(onChange).toHaveBeenCalled();
  });

  it("move up/down/top/bottom + edge clamp doesn't fire onChange", () => {
    const onChange = vi.fn();
    const { result } = renderHook(() => useAppearanceStack({ onChange }));
    act(() => {
      result.current.addFill("#A");
      result.current.addFill("#B");
      result.current.addFill("#C");
    });
    const ids = result.current.stack.map((l) => l.id);
    onChange.mockClear();
    act(() => { result.current.move(ids[0], "down"); }); // already at bottom
    expect(onChange).not.toHaveBeenCalled();
    act(() => { result.current.move(ids[0], "top"); });
    expect(result.current.stack.map((l) => l.id)).toEqual([ids[1], ids[2], ids[0]]);
    expect(onChange).toHaveBeenCalled();
  });

  it("update patches a layer", () => {
    const { result } = renderHook(() => useAppearanceStack());
    act(() => { result.current.addFill("#000"); });
    const id = result.current.stack[0].id;
    act(() => { result.current.update(id, { value: "#FF00FF", opacity: 0.4 }); });
    expect(result.current.stack[0].value).toBe("#FF00FF");
    expect(result.current.stack[0].opacity).toBe(0.4);
  });

  it("duplicate inserts a copy with a fresh id directly above the source", () => {
    const { result } = renderHook(() => useAppearanceStack());
    act(() => { result.current.addFill("#000"); });
    const sourceId = result.current.stack[0].id;
    act(() => { result.current.duplicate(sourceId); });
    expect(result.current.stack).toHaveLength(2);
    expect(result.current.stack[0].id).toBe(sourceId);
    expect(result.current.stack[1].id).not.toBe(sourceId);
    expect(result.current.stack[1].value).toBe("#000");
  });

  it("toggleVisible flips visible flag", () => {
    const { result } = renderHook(() => useAppearanceStack());
    act(() => { result.current.addFill("#000"); });
    const id = result.current.stack[0].id;
    expect(result.current.stack[0].visible).toBe(true);
    act(() => { result.current.toggleVisible(id); });
    expect(result.current.stack[0].visible).toBe(false);
  });

  it("replace swaps the whole stack and fires onChange", () => {
    const onChange = vi.fn();
    const { result } = renderHook(() => useAppearanceStack({ onChange }));
    const next = [createFillLayer("#1"), createFillLayer("#2")];
    act(() => { result.current.replace(next); });
    expect(result.current.stack).toBe(next);
    expect(onChange).toHaveBeenCalledWith(next);
  });

  it("clear empties the stack; idempotent (no onChange when already empty)", () => {
    const onChange = vi.fn();
    const { result } = renderHook(() => useAppearanceStack({ onChange }));
    act(() => { result.current.addFill("#000"); });
    onChange.mockClear();
    act(() => { result.current.clear(); });
    expect(result.current.stack).toEqual([]);
    expect(onChange).toHaveBeenCalledWith([]);
    onChange.mockClear();
    act(() => { result.current.clear(); });
    expect(onChange).not.toHaveBeenCalled();
  });
});
