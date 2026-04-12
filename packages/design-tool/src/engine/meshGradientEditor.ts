/* ------------------------------------------------------------------ *
 *  meshGradientEditor — interactive editing for mesh gradients (#22)   *
 *                                                                      *
 *  fineDetail.ts already exposes GradientMesh + renderGradientMesh     *
 *  (bilinear interpolation across an N×N control grid) and            *
 *  createDefaultGradientMesh (corner-seeded grid). What's missing:     *
 *  per-handle update, hit-testing, grid resize, and curated presets    *
 *  so a panel can drive the renderer without hand-writing flat-array  *
 *  arithmetic.                                                         *
 *                                                                      *
 *  NOTE on positional editing: the existing renderer interpolates     *
 *  colours on a regular grid (point.x/y are decorative — they place   *
 *  the handle on the canvas overlay but don't warp the colour field). *
 *  We expose updatePointPosition for the future renderer that warps   *
 *  the mesh; today it just affects handle placement.                  *
 *                                                                      *
 *  Pure module — no DOM, no canvas. Tests pin every helper.           *
 * ------------------------------------------------------------------ */

import {
  createDefaultGradientMesh,
  type GradientMesh,
  type GradientMeshPoint,
} from "./fineDetail";

/* ---- Public types ------------------------------------------------- */

export interface MeshHandlePosition {
  /** Grid-x in [0, N-1]. */
  gx: number;
  /** Grid-y in [0, N-1]. */
  gy: number;
  /** Flat-array index = gy * N + gx. */
  index: number;
  point: GradientMeshPoint;
}

export interface MeshHandleHit extends MeshHandlePosition {
  distance: number;
}

export interface MeshGradientPreset {
  id: string;
  label: string;
  corners: { tl: string; tr: string; bl: string; br: string };
}

/* ---- Curated presets --------------------------------------------- */

export const MESH_GRADIENT_PRESETS: readonly MeshGradientPreset[] = [
  { id: "rainbow",  label: "Rainbow",  corners: { tl: "#FF0000", tr: "#FFFF00", bl: "#0000FF", br: "#00FF00" } },
  { id: "sunset",   label: "Sunset",   corners: { tl: "#FF6E40", tr: "#FFC371", bl: "#FF5F6D", br: "#7B2CBF" } },
  { id: "ocean",    label: "Ocean",    corners: { tl: "#00C9FF", tr: "#92FE9D", bl: "#005AA7", br: "#FFFDE4" } },
  { id: "neon",     label: "Neon",     corners: { tl: "#FF006E", tr: "#FFBE0B", bl: "#3A86FF", br: "#8338EC" } },
  { id: "pastel",   label: "Pastel",   corners: { tl: "#FBC2EB", tr: "#A6C1EE", bl: "#FAD0C4", br: "#FFD1FF" } },
  { id: "mono",     label: "Monochrome", corners: { tl: "#FFFFFF", tr: "#D1D5DB", bl: "#9CA3AF", br: "#374151" } },
];

/* ---- Index helpers ----------------------------------------------- */

/** Flat-array index for (gx, gy) within an N×N grid. */
export function getMeshIndex(gridSize: number, gx: number, gy: number): number {
  return gy * gridSize + gx;
}

/** Inverse: (index) → { gx, gy } within an N×N grid. */
export function getMeshGridCoord(gridSize: number, index: number): { gx: number; gy: number } {
  return { gx: index % gridSize, gy: Math.floor(index / gridSize) };
}

/** True when (gx, gy) is in-bounds for the given grid size. */
export function isValidGridCoord(gridSize: number, gx: number, gy: number): boolean {
  return gx >= 0 && gx < gridSize && gy >= 0 && gy < gridSize;
}

/* ---- Handle positions + hit-testing ----------------------------- */

/** Get the on-canvas position + flat-array index for every control point. */
export function listMeshHandlePositions(mesh: GradientMesh): MeshHandlePosition[] {
  const out: MeshHandlePosition[] = [];
  const N = mesh.gridSize;
  for (let gy = 0; gy < N; gy++) {
    for (let gx = 0; gx < N; gx++) {
      const index = getMeshIndex(N, gx, gy);
      const point = mesh.points[index];
      if (!point) continue;
      out.push({ gx, gy, index, point });
    }
  }
  return out;
}

/**
 * Closest control-point handle within `hitRadius` of (x, y), or null.
 * Returns the canvas-space distance so callers can render falloff or pick
 * the absolute nearest when several handles overlap.
 */
export function hitTestMeshHandle(
  mesh: GradientMesh,
  x: number, y: number,
  hitRadius: number = 10,
): MeshHandleHit | null {
  let best: MeshHandleHit | null = null;
  for (const h of listMeshHandlePositions(mesh)) {
    const dx = h.point.x - x;
    const dy = h.point.y - y;
    const d = Math.hypot(dx, dy);
    if (d <= hitRadius && (best === null || d < best.distance)) {
      best = { ...h, distance: d };
    }
  }
  return best;
}

/* ---- Mutations --------------------------------------------------- */

/**
 * Patch the colour and/or position of a single control point.
 * Returns the same mesh reference when no field actually changed (so
 * React state setters can short-circuit).
 */
export function updateMeshPoint(
  mesh: GradientMesh,
  gx: number, gy: number,
  patch: Partial<GradientMeshPoint>,
): GradientMesh {
  if (!isValidGridCoord(mesh.gridSize, gx, gy)) return mesh;
  const idx = getMeshIndex(mesh.gridSize, gx, gy);
  const current = mesh.points[idx];
  if (!current) return mesh;

  const nextColor = patch.color !== undefined ? patch.color : current.color;
  const nextX = patch.x !== undefined ? patch.x : current.x;
  const nextY = patch.y !== undefined ? patch.y : current.y;
  if (nextColor === current.color && nextX === current.x && nextY === current.y) {
    return mesh;
  }
  const points = mesh.points.slice();
  points[idx] = { x: nextX, y: nextY, color: nextColor };
  return { ...mesh, points };
}

/**
 * Resize the grid — discards old colours that don't have a corresponding
 * cell in the new grid; for a smaller grid we sample evenly. New cells
 * inherit the corner colours of the current mesh so the visual stays
 * close to the previous look.
 *
 * No-op when newGridSize equals the current size.
 */
export function resizeMeshGrid(
  mesh: GradientMesh,
  newGridSize: number,
): GradientMesh {
  const clamped = Math.max(2, Math.min(8, Math.floor(newGridSize)));
  if (clamped === mesh.gridSize) return mesh;
  // Pull the four corners from the existing mesh to seed the new one.
  const N = mesh.gridSize;
  const tl = mesh.points[getMeshIndex(N, 0, 0)]?.color ?? "#000000";
  const tr = mesh.points[getMeshIndex(N, N - 1, 0)]?.color ?? "#000000";
  const bl = mesh.points[getMeshIndex(N, 0, N - 1)]?.color ?? "#000000";
  const br = mesh.points[getMeshIndex(N, N - 1, N - 1)]?.color ?? "#000000";
  return createDefaultGradientMesh(mesh.width, mesh.height, clamped, { tl, tr, bl, br });
}

/** Replace the four-corner colours and reseed the grid in place. */
export function applyMeshPreset(
  mesh: GradientMesh,
  preset: MeshGradientPreset,
): GradientMesh {
  return createDefaultGradientMesh(mesh.width, mesh.height, mesh.gridSize, preset.corners);
}

/** Convenience: get the four corner colours of the current mesh. */
export function getMeshCornerColors(mesh: GradientMesh): {
  tl: string; tr: string; bl: string; br: string;
} {
  const N = mesh.gridSize;
  return {
    tl: mesh.points[getMeshIndex(N, 0, 0)]?.color ?? "#000000",
    tr: mesh.points[getMeshIndex(N, N - 1, 0)]?.color ?? "#000000",
    bl: mesh.points[getMeshIndex(N, 0, N - 1)]?.color ?? "#000000",
    br: mesh.points[getMeshIndex(N, N - 1, N - 1)]?.color ?? "#000000",
  };
}
