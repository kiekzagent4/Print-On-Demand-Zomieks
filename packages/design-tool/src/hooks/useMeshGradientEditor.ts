/* ------------------------------------------------------------------ *
 *  useMeshGradientEditor — drag lifecycle for mesh gradients (#22)     *
 *                                                                      *
 *  Owns the GradientMesh + selected control point. Implements the     *
 *  drag arithmetic (set point.x/y on the active handle to clamped     *
 *  pointer position) so consumers only forward pointer events from   *
 *  the canvas / SVG overlay.                                         *
 *                                                                      *
 *  Position editing is decoupled from colour editing — both are      *
 *  exposed as separate update calls so the panel + canvas drag loop  *
 *  can call only what they need.                                     *
 * ------------------------------------------------------------------ */

import { useCallback, useRef, useState } from "react";
import {
  applyMeshPreset,
  hitTestMeshHandle,
  resizeMeshGrid,
  updateMeshPoint,
  type MeshHandleHit,
  type MeshGradientPreset,
} from "../engine/meshGradientEditor";
import {
  createDefaultGradientMesh,
  type GradientMesh,
} from "../engine/fineDetail";

export interface UseMeshGradientEditorOptions {
  /** Initial mesh. Defaults to a 3×3 rainbow-corners mesh sized to (width, height). */
  initial?: GradientMesh;
  /** Width + height fallback when initial is omitted. Default 200×200. */
  width?: number;
  height?: number;
  /** Pointer hit radius in px. Default 10. */
  hitRadius?: number;
  /** Fired with the new mesh after every commit. */
  onChange?: (next: GradientMesh) => void;
}

export interface UseMeshGradientEditorApi {
  mesh: GradientMesh;
  /** Index of the currently selected handle (-1 when none). */
  selectedIndex: number;
  /** Currently dragging a handle? */
  isDragging: boolean;
  /** Test (x, y) against handles. Pure passthrough. */
  hitTest: (x: number, y: number) => MeshHandleHit | null;
  /** Mark a handle as selected without starting a drag. -1 to clear. */
  selectHandle: (index: number) => void;
  /** Begin a position drag on the handle at flat index. Selects it. */
  beginDrag: (index: number) => void;
  /** Update during drag — pointer (x, y) becomes the new handle position (clamped to mesh). */
  dragTo: (x: number, y: number) => void;
  /** End the drag without changing the mesh. */
  endDrag: () => void;
  /** Patch the colour of a single control point (by flat index). */
  setColor: (index: number, color: string) => void;
  /** Resize the grid (clamped to [2, 8]). Reseeds from current corners. */
  setGridSize: (gridSize: number) => void;
  /** Apply a curated colour preset to the four corners + reseed. */
  applyPreset: (preset: MeshGradientPreset) => void;
  /** Replace the entire mesh (e.g. when the host swaps the selected object). */
  replace: (next: GradientMesh) => void;
  /** Reset to the default rainbow-corners mesh at the same size + grid. */
  reset: () => void;
}

export function useMeshGradientEditor(
  options: UseMeshGradientEditorOptions = {},
): UseMeshGradientEditorApi {
  const {
    width = 200,
    height = 200,
    hitRadius = 10,
    onChange,
  } = options;

  const [mesh, setMesh] = useState<GradientMesh>(
    options.initial ?? createDefaultGradientMesh(width, height, 3),
  );
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const dragRef = useRef<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const commit = useCallback((next: GradientMesh) => {
    setMesh((current) => {
      if (next === current) return current;
      onChange?.(next);
      return next;
    });
  }, [onChange]);

  const hitTest = useCallback(
    (x: number, y: number) => hitTestMeshHandle(mesh, x, y, hitRadius),
    [mesh, hitRadius],
  );

  const selectHandle = useCallback((index: number) => {
    setSelectedIndex(index);
  }, []);

  const beginDrag = useCallback((index: number) => {
    dragRef.current = index;
    setSelectedIndex(index);
    setIsDragging(true);
  }, []);

  const dragTo = useCallback((x: number, y: number) => {
    const idx = dragRef.current;
    if (idx === null) return;
    const N = mesh.gridSize;
    const gx = idx % N;
    const gy = Math.floor(idx / N);
    // Clamp to the mesh bounding box so handles never escape the canvas.
    const clampedX = Math.max(0, Math.min(mesh.width, x));
    const clampedY = Math.max(0, Math.min(mesh.height, y));
    commit(updateMeshPoint(mesh, gx, gy, { x: clampedX, y: clampedY }));
  }, [mesh, commit]);

  const endDrag = useCallback(() => {
    dragRef.current = null;
    setIsDragging(false);
  }, []);

  const setColor = useCallback((index: number, color: string) => {
    const N = mesh.gridSize;
    const gx = index % N;
    const gy = Math.floor(index / N);
    commit(updateMeshPoint(mesh, gx, gy, { color }));
  }, [mesh, commit]);

  const setGridSize = useCallback((gridSize: number) => {
    const next = resizeMeshGrid(mesh, gridSize);
    if (next !== mesh) {
      // Selection is meaningless across grid resizes (flat indexes shift).
      setSelectedIndex(-1);
    }
    commit(next);
  }, [mesh, commit]);

  const applyPreset = useCallback((preset: MeshGradientPreset) => {
    commit(applyMeshPreset(mesh, preset));
  }, [mesh, commit]);

  const replace = useCallback((next: GradientMesh) => {
    setMesh(next);
    setSelectedIndex(-1);
    onChange?.(next);
  }, [onChange]);

  const reset = useCallback(() => {
    const next = createDefaultGradientMesh(mesh.width, mesh.height, mesh.gridSize);
    setMesh(next);
    setSelectedIndex(-1);
    onChange?.(next);
  }, [mesh.width, mesh.height, mesh.gridSize, onChange]);

  return {
    mesh,
    selectedIndex,
    isDragging,
    hitTest,
    selectHandle,
    beginDrag,
    dragTo,
    endDrag,
    setColor,
    setGridSize,
    applyPreset,
    replace,
    reset,
  };
}
