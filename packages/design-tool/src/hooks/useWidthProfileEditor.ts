/* ------------------------------------------------------------------ *
 *  useWidthProfileEditor — drag lifecycle for variable-width strokes (#21) *
 *                                                                      *
 *  Owns the StrokeWidthProfile + the currently selected handle, and    *
 *  implements the drag arithmetic so consumers only need to forward    *
 *  pointer events from their canvas overlay (or SVG layer).            *
 *                                                                      *
 *  Drag math (per pointer move while dragging):                       *
 *    • Project the pointer onto the path normal at the control's t.    *
 *    • The signed distance from the path centre = the new half-width  *
 *      in pixels. Convert to a width multiplier by dividing by         *
 *      (maxWidth / 2) and clamp to [0, 1].                             *
 *    • The side ("left"/"right") only flips the sign convention so    *
 *      dragging away from the path always grows the width.            *
 *                                                                      *
 *  T-position dragging is intentionally not bundled here — most editors *
 *  add new points by clicking empty path stretches (tNearestPoint) and *
 *  treat width as the only handle gesture.                            *
 * ------------------------------------------------------------------ */

import { useCallback, useMemo, useRef, useState } from "react";
import {
  addWidthControlPoint,
  computeWidthHandlePositions,
  defaultStrokeWidthProfile,
  hitTestWidthHandle,
  removeWidthControlPoint,
  tNearestPoint,
  updateWidthControlPoint,
  type HandleHit,
  type HandleSide,
  type PathPoint,
  type WidthHandlePosition,
} from "../engine/widthProfileEditor";
import type { StrokeWidthProfile } from "./../engine/advancedVector";

export interface UseWidthProfileEditorOptions {
  /** Initial profile (default: calligraphic ribbon). */
  initial?: StrokeWidthProfile;
  /** Polyline that the profile applies to. */
  pathPoints: PathPoint[];
  /** Maximum stroke width in pixels (the value the profile multiplies). */
  maxWidth: number;
  /** Pointer hit-test radius in pixels. Default 8. */
  hitRadius?: number;
  /** Fired with the new profile on every commit. */
  onChange?: (next: StrokeWidthProfile) => void;
}

export interface UseWidthProfileEditorApi {
  profile: StrokeWidthProfile;
  /** Computed handle positions (re-derives when path / profile / maxWidth changes). */
  handles: WidthHandlePosition[];
  /** Index of the selected handle (-1 when none). Drives selection rings. */
  selectedIndex: number;
  /** True while a drag is in flight. */
  isDragging: boolean;
  /** Mark a handle as selected without starting a drag. -1 to clear. */
  selectHandle: (index: number) => void;
  /** Test (x,y) against current handles. Pure passthrough. */
  hitTest: (x: number, y: number) => HandleHit | null;
  /** Begin a drag on a handle. Selects it. */
  beginDrag: (index: number, side: HandleSide) => void;
  /** Update during drag. (x,y) is canvas-space. No-op if not dragging. */
  dragTo: (x: number, y: number) => void;
  /** End the drag without changing the profile shape. */
  endDrag: () => void;
  /** Add a new control point at path-space (x, y) with the given width multiplier (default 1). */
  addPointAt: (x: number, y: number, width?: number) => void;
  /** Remove a control point by index. */
  removePoint: (index: number) => void;
  /** Patch a point's t / width. */
  updatePoint: (index: number, patch: Partial<{ t: number; width: number }>) => void;
  /** Replace the entire profile. */
  replace: (next: StrokeWidthProfile) => void;
  /** Reset to the default calligraphic ribbon. */
  reset: () => void;
}

interface DragState {
  index: number;
  side: HandleSide;
}

export function useWidthProfileEditor(
  options: UseWidthProfileEditorOptions,
): UseWidthProfileEditorApi {
  const { pathPoints, maxWidth, hitRadius = 8, onChange } = options;
  const [profile, setProfile] = useState<StrokeWidthProfile>(
    options.initial ?? defaultStrokeWidthProfile(),
  );
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const dragRef = useRef<DragState | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handles = useMemo(
    () => computeWidthHandlePositions(pathPoints, profile, maxWidth),
    [pathPoints, profile, maxWidth],
  );

  const commit = useCallback((next: StrokeWidthProfile) => {
    setProfile((current) => {
      if (next === current) return current;
      onChange?.(next);
      return next;
    });
  }, [onChange]);

  const hitTest = useCallback(
    (x: number, y: number): HandleHit | null => hitTestWidthHandle(handles, x, y, hitRadius),
    [handles, hitRadius],
  );

  const selectHandle = useCallback((index: number) => {
    setSelectedIndex(index);
  }, []);

  const beginDrag = useCallback((index: number, side: HandleSide) => {
    dragRef.current = { index, side };
    setSelectedIndex(index);
    setIsDragging(true);
  }, []);

  const endDrag = useCallback(() => {
    dragRef.current = null;
    setIsDragging(false);
  }, []);

  /**
   * Pointer (x, y) → new width multiplier.
   * 1. Take the centre + outward normal at the dragging point's t.
   * 2. signedDist = (pointer - centre) · normal, sign-flipped for the right side.
   * 3. width = |signedDist| / (maxWidth / 2), clamped to [0, 1].
   */
  const dragTo = useCallback((x: number, y: number) => {
    const drag = dragRef.current;
    if (!drag) return;
    const pos = handles.find((h) => h.index === drag.index);
    if (!pos) return;
    const dx = x - pos.center.x;
    const dy = y - pos.center.y;
    let signedDist = dx * pos.normal.x + dy * pos.normal.y;
    if (drag.side === "right") signedDist = -signedDist;
    // signedDist < 0 means the user dragged across the centre; treat as 0.
    const halfWidth = Math.max(0, signedDist);
    const denom = maxWidth / 2;
    const widthMultiplier = denom > 0 ? halfWidth / denom : 0;
    commit(updateWidthControlPoint(profile, drag.index, { width: widthMultiplier }));
  }, [handles, maxWidth, commit, profile]);

  const addPointAt = useCallback((x: number, y: number, width: number = 1) => {
    const t = tNearestPoint(pathPoints, x, y);
    const next = addWidthControlPoint(profile, t, width);
    commit(next);
    // Select the newly inserted point. addWidthControlPoint sorts by t, so
    // we look it up by matching t/width for the result index.
    const newIdx = next.points.findIndex(
      (p) => Math.abs(p.t - Math.max(0, Math.min(1, t))) < 1e-9
        && Math.abs(p.width - Math.max(0, Math.min(1, width))) < 1e-9,
    );
    if (newIdx >= 0) setSelectedIndex(newIdx);
  }, [pathPoints, profile, commit]);

  const removePoint = useCallback((index: number) => {
    if (index < 0 || index >= profile.points.length) return;
    commit(removeWidthControlPoint(profile, index));
    setSelectedIndex((cur) => (cur === index ? -1 : cur > index ? cur - 1 : cur));
  }, [profile, commit]);

  const updatePoint = useCallback((index: number, patch: Partial<{ t: number; width: number }>) => {
    commit(updateWidthControlPoint(profile, index, patch));
  }, [profile, commit]);

  const replace = useCallback((next: StrokeWidthProfile) => {
    setProfile(next);
    setSelectedIndex(-1);
    onChange?.(next);
  }, [onChange]);

  const reset = useCallback(() => {
    const next = defaultStrokeWidthProfile();
    setProfile(next);
    setSelectedIndex(-1);
    onChange?.(next);
  }, [onChange]);

  return {
    profile,
    handles,
    selectedIndex,
    isDragging,
    selectHandle,
    hitTest,
    beginDrag,
    dragTo,
    endDrag,
    addPointAt,
    removePoint,
    updatePoint,
    replace,
    reset,
  };
}
