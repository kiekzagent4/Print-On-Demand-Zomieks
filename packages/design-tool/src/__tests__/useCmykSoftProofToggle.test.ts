// @vitest-environment jsdom
/**
 * Hook tests for useCmykSoftProofToggle (#6) — verifies engine-flag
 * wiring with a tiny mock CanvasEngine surface.
 */
import { describe, it, expect, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import {
  useCmykSoftProofToggle,
  type CmykSoftProofEngine,
} from "../hooks/useCmykSoftProofToggle";

function makeEngine(initial = false): CmykSoftProofEngine & {
  setCmykPreview: ReturnType<typeof vi.fn>;
  getCmykPreview: ReturnType<typeof vi.fn>;
  _value: boolean;
} {
  const state = { _value: initial };
  return {
    _value: initial,
    getCmykPreview: vi.fn(() => state._value),
    setCmykPreview: vi.fn((next: boolean) => { state._value = next; }),
  };
}

describe("useCmykSoftProofToggle", () => {
  it("mirrors the engine's initial value", () => {
    const engine = makeEngine(true);
    const { result } = renderHook(() => useCmykSoftProofToggle(engine));
    expect(result.current.enabled).toBe(true);
    expect(result.current.isReady).toBe(true);
  });

  it("setEnabled forwards the new value to the engine and updates state", () => {
    const engine = makeEngine(false);
    const { result } = renderHook(() => useCmykSoftProofToggle(engine));
    expect(result.current.enabled).toBe(false);
    act(() => result.current.setEnabled(true));
    expect(engine.setCmykPreview).toHaveBeenCalledWith(true);
    expect(result.current.enabled).toBe(true);
  });

  it("toggle flips the engine value", () => {
    const engine = makeEngine(false);
    const { result } = renderHook(() => useCmykSoftProofToggle(engine));
    act(() => result.current.toggle());
    expect(engine.setCmykPreview).toHaveBeenCalledWith(true);
    expect(result.current.enabled).toBe(true);
    act(() => result.current.toggle());
    expect(engine.setCmykPreview).toHaveBeenLastCalledWith(false);
    expect(result.current.enabled).toBe(false);
  });

  it("is a no-op when engine is null (does not throw)", () => {
    const { result } = renderHook(() => useCmykSoftProofToggle(null));
    expect(result.current.isReady).toBe(false);
    expect(result.current.enabled).toBe(false);
    // Should not throw.
    expect(() => act(() => result.current.setEnabled(true))).not.toThrow();
    expect(() => act(() => result.current.toggle())).not.toThrow();
    expect(result.current.enabled).toBe(false);
  });

  it("re-syncs when a new engine is bound", () => {
    const a = makeEngine(false);
    const b = makeEngine(true);
    const { result, rerender } = renderHook(
      ({ engine }) => useCmykSoftProofToggle(engine),
      { initialProps: { engine: a as CmykSoftProofEngine | null } },
    );
    expect(result.current.enabled).toBe(false);
    rerender({ engine: b });
    expect(result.current.enabled).toBe(true);
    rerender({ engine: null });
    expect(result.current.enabled).toBe(false);
    expect(result.current.isReady).toBe(false);
  });

  it("isReady reflects whether an engine handle is currently bound", () => {
    const engine = makeEngine();
    const { result, rerender } = renderHook(
      ({ engine }) => useCmykSoftProofToggle(engine),
      { initialProps: { engine: engine as CmykSoftProofEngine | null } },
    );
    expect(result.current.isReady).toBe(true);
    rerender({ engine: null });
    expect(result.current.isReady).toBe(false);
  });
});
