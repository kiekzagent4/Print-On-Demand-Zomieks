// @vitest-environment jsdom
/**
 * Hook tests for useArtboards (#19).
 * Covers the active-artboard tracking semantics + mutation wiring +
 * onChange notification correctness.
 */
import { describe, it, expect, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useArtboards } from "../hooks/useArtboards";
import { ARTBOARD_TEMPLATES, createArtboard } from "../engine/artboards";

describe("useArtboards", () => {
  it("default initial: one 1200×1500 'Front' artboard, active = its id", () => {
    const { result } = renderHook(() => useArtboards());
    expect(result.current.artboards).toHaveLength(1);
    expect(result.current.artboards[0].name).toBe("Front");
    expect(result.current.activeId).toBe(result.current.artboards[0].id);
    expect(result.current.active?.name).toBe("Front");
  });

  it("hydrates from initial + initialActiveId", () => {
    const initial = [createArtboard("A", 100, 100), createArtboard("B", 200, 200)];
    const { result } = renderHook(() =>
      useArtboards({ initial, initialActiveId: initial[1].id }),
    );
    expect(result.current.artboards).toHaveLength(2);
    expect(result.current.activeId).toBe(initial[1].id);
  });

  it("add appends + selects + onChange + onActiveChange", () => {
    const onChange = vi.fn();
    const onActiveChange = vi.fn();
    const { result } = renderHook(() =>
      useArtboards({ initial: [], initialActiveId: null, onChange, onActiveChange }),
    );
    let added: ReturnType<typeof result.current.add> | null = null;
    act(() => { added = result.current.add("Back", 800, 1000); });
    expect(result.current.artboards).toHaveLength(1);
    expect(result.current.activeId).toBe(added?.id);
    expect(onChange).toHaveBeenCalled();
    expect(onActiveChange).toHaveBeenCalledWith(added?.id);
  });

  it("addFromTemplate uses template dimensions", () => {
    const { result } = renderHook(() => useArtboards({ initial: [] }));
    const tpl = ARTBOARD_TEMPLATES.find((t) => t.id === "card-front")!;
    let added: ReturnType<typeof result.current.addFromTemplate> | null = null;
    act(() => { added = result.current.addFromTemplate(tpl); });
    expect(added?.width).toBe(tpl.width);
    expect(added?.height).toBe(tpl.height);
    expect(added?.name).toBe(tpl.label);
  });

  it("remove drops the artboard; active rolls to the new first when removed", () => {
    const initial = [
      createArtboard("A", 100, 100),
      createArtboard("B", 100, 100),
      createArtboard("C", 100, 100),
    ];
    const onActiveChange = vi.fn();
    const { result } = renderHook(() =>
      useArtboards({ initial, initialActiveId: initial[1].id, onActiveChange }),
    );
    act(() => result.current.remove(initial[1].id));
    expect(result.current.artboards.map((a) => a.name)).toEqual(["A", "C"]);
    // B was active; gone — sync useEffect rolls active to the new first (A).
    expect(result.current.activeId).toBe(initial[0].id);
    expect(onActiveChange).toHaveBeenCalledWith(initial[0].id);
  });

  it("remove that drops the last artboard sets active to null", () => {
    const initial = [createArtboard("Solo", 100, 100)];
    const { result } = renderHook(() =>
      useArtboards({ initial, initialActiveId: initial[0].id }),
    );
    act(() => result.current.remove(initial[0].id));
    expect(result.current.artboards).toEqual([]);
    expect(result.current.activeId).toBeNull();
    expect(result.current.active).toBeNull();
  });

  it("rename / resize / setThumbnail / move / duplicate forward to the pure ops", () => {
    const initial = [
      createArtboard("A", 100, 100),
      createArtboard("B", 100, 100),
    ];
    const { result } = renderHook(() => useArtboards({ initial }));
    act(() => result.current.rename(initial[0].id, "AA"));
    expect(result.current.artboards[0].name).toBe("AA");
    act(() => result.current.resize(initial[0].id, 800, 600));
    expect(result.current.artboards[0].width).toBe(800);
    expect(result.current.artboards[0].height).toBe(600);
    act(() => result.current.setThumbnail(initial[0].id, "data:thumb"));
    expect(result.current.artboards[0].thumbnail).toBe("data:thumb");
    act(() => result.current.move(initial[0].id, "down"));
    expect(result.current.artboards[0].id).toBe(initial[1].id);
    act(() => result.current.duplicate(initial[1].id));
    expect(result.current.artboards).toHaveLength(3);
  });

  it("onChange is NOT fired when a mutation no-ops", () => {
    const onChange = vi.fn();
    const initial = [createArtboard("Solo", 100, 100)];
    const { result } = renderHook(() =>
      useArtboards({ initial, initialActiveId: initial[0].id, onChange }),
    );
    act(() => result.current.rename(initial[0].id, "Solo")); // no change
    act(() => result.current.move(initial[0].id, "up"));     // already top
    act(() => result.current.remove("missing-id"));          // unknown
    expect(onChange).not.toHaveBeenCalled();
  });

  it("setActive only fires onActiveChange when the id actually changes", () => {
    const onActiveChange = vi.fn();
    const initial = [createArtboard("A", 100, 100), createArtboard("B", 100, 100)];
    const { result } = renderHook(() =>
      useArtboards({ initial, initialActiveId: initial[0].id, onActiveChange }),
    );
    act(() => result.current.setActive(initial[0].id)); // no change
    expect(onActiveChange).not.toHaveBeenCalled();
    act(() => result.current.setActive(initial[1].id));
    expect(onActiveChange).toHaveBeenCalledWith(initial[1].id);
  });

  it("replace swaps array + clears/reseats active per the new defaults", () => {
    const initial = [createArtboard("A", 100, 100)];
    const onChange = vi.fn();
    const onActiveChange = vi.fn();
    const { result } = renderHook(() =>
      useArtboards({ initial, initialActiveId: initial[0].id, onChange, onActiveChange }),
    );
    const next = [createArtboard("X", 200, 200), createArtboard("Y", 200, 200)];
    act(() => result.current.replace(next));
    expect(result.current.artboards).toBe(next);
    // Default active = first of the new list.
    expect(result.current.activeId).toBe(next[0].id);
    expect(onChange).toHaveBeenCalledWith(next);
    expect(onActiveChange).toHaveBeenCalledWith(next[0].id);
  });

  it("replace honours an explicit nextActiveId (including null)", () => {
    const initial = [createArtboard("A", 100, 100)];
    const { result } = renderHook(() =>
      useArtboards({ initial, initialActiveId: initial[0].id }),
    );
    const next = [createArtboard("X", 200, 200), createArtboard("Y", 200, 200)];
    act(() => result.current.replace(next, next[1].id));
    expect(result.current.activeId).toBe(next[1].id);
    act(() => result.current.replace([], null));
    expect(result.current.activeId).toBeNull();
    expect(result.current.active).toBeNull();
  });
});
