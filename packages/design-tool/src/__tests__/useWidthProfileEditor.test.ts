// @vitest-environment jsdom
/**
 * Hook tests for useWidthProfileEditor (#21).
 * Verifies drag arithmetic (pointer → width multiplier) on a horizontal
 * test path, plus add/remove/select lifecycle.
 */
import { describe, it, expect, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useWidthProfileEditor } from "../hooks/useWidthProfileEditor";
import { uniformStrokeWidthProfile } from "../engine/widthProfileEditor";
import type { StrokeWidthProfile } from "../engine/advancedVector";

const HORIZONTAL = [
  { x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 },
];
const MAX_WIDTH = 20;

describe("useWidthProfileEditor", () => {
  it("hydrates from initial or default profile", () => {
    const { result } = renderHook(() =>
      useWidthProfileEditor({ pathPoints: HORIZONTAL, maxWidth: MAX_WIDTH }),
    );
    expect(result.current.profile.points.length).toBeGreaterThanOrEqual(2);
    expect(result.current.handles.length).toBe(result.current.profile.points.length);
    expect(result.current.selectedIndex).toBe(-1);
    expect(result.current.isDragging).toBe(false);
  });

  it("hitTest returns the handle within radius and null otherwise", () => {
    const { result } = renderHook(() =>
      useWidthProfileEditor({
        pathPoints: HORIZONTAL,
        maxWidth: MAX_WIDTH,
        initial: uniformStrokeWidthProfile(),
      }),
    );
    // handle 0 left is at (0, +10) — normal for horizontal-right is (0, +1).
    const hit = result.current.hitTest(0, 10);
    expect(hit?.index).toBe(0);
    expect(hit?.side).toBe("left");
    expect(result.current.hitTest(50, 50)).toBeNull();
  });

  it("beginDrag selects the handle and flips isDragging on", () => {
    const { result } = renderHook(() =>
      useWidthProfileEditor({
        pathPoints: HORIZONTAL,
        maxWidth: MAX_WIDTH,
        initial: uniformStrokeWidthProfile(),
      }),
    );
    act(() => result.current.beginDrag(1, "left"));
    expect(result.current.selectedIndex).toBe(1);
    expect(result.current.isDragging).toBe(true);
  });

  it("dragTo: pointer 5px below centre on left handle → width = 5 / (maxWidth/2) = 0.5", () => {
    const onChange = vi.fn();
    const { result } = renderHook(() =>
      useWidthProfileEditor({
        pathPoints: HORIZONTAL,
        maxWidth: MAX_WIDTH,
        initial: uniformStrokeWidthProfile(),
        onChange,
      }),
    );
    act(() => result.current.beginDrag(1, "left"));
    // Centre of handle 1 is (100, 0), normal (0, +1). Pointer at (100, 5) → halfWidth = 5.
    act(() => result.current.dragTo(100, 5));
    const point = result.current.profile.points.find((p) => p.t === 1);
    expect(point?.width).toBeCloseTo(0.5, 5);
    expect(onChange).toHaveBeenCalled();
  });

  it("dragTo on right side flips the sign convention so dragging away grows width", () => {
    const { result } = renderHook(() =>
      useWidthProfileEditor({
        pathPoints: HORIZONTAL,
        maxWidth: MAX_WIDTH,
        initial: uniformStrokeWidthProfile(),
      }),
    );
    act(() => result.current.beginDrag(0, "right"));
    // Right handle is in -normal direction = (0, -1). Pointer (0, -5) → halfWidth 5.
    act(() => result.current.dragTo(0, -5));
    const point = result.current.profile.points[0];
    expect(point.width).toBeCloseTo(0.5, 5);
  });

  it("dragTo across the centre clamps width to 0 (doesn't go negative)", () => {
    const { result } = renderHook(() =>
      useWidthProfileEditor({
        pathPoints: HORIZONTAL,
        maxWidth: MAX_WIDTH,
        initial: uniformStrokeWidthProfile(),
      }),
    );
    act(() => result.current.beginDrag(0, "left"));
    // Left handle expects +normal direction (+y); dragging to -y crosses centre → clamp to 0.
    act(() => result.current.dragTo(0, -5));
    expect(result.current.profile.points[0].width).toBe(0);
  });

  it("dragTo when not dragging is a no-op", () => {
    const { result } = renderHook(() =>
      useWidthProfileEditor({
        pathPoints: HORIZONTAL,
        maxWidth: MAX_WIDTH,
        initial: uniformStrokeWidthProfile(),
      }),
    );
    const before = result.current.profile;
    act(() => result.current.dragTo(0, 5));
    expect(result.current.profile).toBe(before);
  });

  it("endDrag clears isDragging without changing the profile", () => {
    const { result } = renderHook(() =>
      useWidthProfileEditor({
        pathPoints: HORIZONTAL,
        maxWidth: MAX_WIDTH,
        initial: uniformStrokeWidthProfile(),
      }),
    );
    act(() => result.current.beginDrag(0, "left"));
    act(() => result.current.dragTo(0, 5));
    const profileAfterDrag = result.current.profile;
    act(() => result.current.endDrag());
    expect(result.current.isDragging).toBe(false);
    expect(result.current.profile).toBe(profileAfterDrag);
  });

  it("addPointAt inserts a new point at the projected t and selects it", () => {
    const { result } = renderHook(() =>
      useWidthProfileEditor({
        pathPoints: HORIZONTAL,
        maxWidth: MAX_WIDTH,
        initial: uniformStrokeWidthProfile(),
      }),
    );
    act(() => result.current.addPointAt(50, 0, 0.7));
    expect(result.current.profile.points).toHaveLength(3);
    const middle = result.current.profile.points.find(
      (p) => Math.abs(p.t - 0.5) < 1e-6,
    );
    expect(middle?.width).toBeCloseTo(0.7, 5);
    expect(result.current.selectedIndex).toBe(1);
  });

  it("removePoint removes the index and adjusts selection", () => {
    const initial: StrokeWidthProfile = {
      points: [
        { t: 0, width: 1 },
        { t: 0.5, width: 0.5 },
        { t: 1, width: 1 },
      ],
    };
    const { result } = renderHook(() =>
      useWidthProfileEditor({ pathPoints: HORIZONTAL, maxWidth: MAX_WIDTH, initial }),
    );
    act(() => result.current.selectHandle(2));
    act(() => result.current.removePoint(1));
    // Removing index 1 should shift the previously-selected index 2 down to 1.
    expect(result.current.profile.points).toHaveLength(2);
    expect(result.current.selectedIndex).toBe(1);
  });

  it("removePoint of the selected index clears selection", () => {
    const { result } = renderHook(() =>
      useWidthProfileEditor({
        pathPoints: HORIZONTAL,
        maxWidth: MAX_WIDTH,
        initial: uniformStrokeWidthProfile(),
      }),
    );
    act(() => result.current.selectHandle(0));
    act(() => result.current.removePoint(0));
    expect(result.current.selectedIndex).toBe(-1);
  });

  it("updatePoint patches t and/or width", () => {
    const { result } = renderHook(() =>
      useWidthProfileEditor({
        pathPoints: HORIZONTAL,
        maxWidth: MAX_WIDTH,
        initial: uniformStrokeWidthProfile(),
      }),
    );
    act(() => result.current.updatePoint(0, { width: 0.3 }));
    expect(result.current.profile.points[0].width).toBeCloseTo(0.3, 5);
  });

  it("replace + reset swap profile + clear selection + emit onChange", () => {
    const onChange = vi.fn();
    const { result } = renderHook(() =>
      useWidthProfileEditor({
        pathPoints: HORIZONTAL,
        maxWidth: MAX_WIDTH,
        initial: uniformStrokeWidthProfile(),
        onChange,
      }),
    );
    act(() => result.current.selectHandle(0));
    act(() => result.current.replace({ points: [{ t: 0.3, width: 0.5 }] }));
    expect(result.current.selectedIndex).toBe(-1);
    expect(result.current.profile.points).toHaveLength(1);
    expect(onChange).toHaveBeenCalled();
    onChange.mockClear();
    act(() => result.current.reset());
    expect(result.current.profile.points).toHaveLength(3); // calligraphic ribbon
    expect(onChange).toHaveBeenCalled();
  });
});
