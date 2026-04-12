/**
 * Unit tests for engine/meshGradientEditor.ts (#22).
 * Pure index/hit-test/update logic + presets. Node env, no DOM.
 */
import { describe, it, expect } from "vitest";
import {
  MESH_GRADIENT_PRESETS,
  applyMeshPreset,
  getMeshCornerColors,
  getMeshGridCoord,
  getMeshIndex,
  hitTestMeshHandle,
  isValidGridCoord,
  listMeshHandlePositions,
  resizeMeshGrid,
  updateMeshPoint,
} from "../engine/meshGradientEditor";
import {
  createDefaultGradientMesh,
  type GradientMesh,
} from "../engine/fineDetail";

const seedMesh = (n: number = 3): GradientMesh =>
  createDefaultGradientMesh(100, 100, n, {
    tl: "#FF0000", tr: "#00FF00", bl: "#0000FF", br: "#FFFFFF",
  });

describe("index helpers", () => {
  it("getMeshIndex computes flat index = gy * N + gx", () => {
    expect(getMeshIndex(3, 0, 0)).toBe(0);
    expect(getMeshIndex(3, 2, 0)).toBe(2);
    expect(getMeshIndex(3, 0, 2)).toBe(6);
    expect(getMeshIndex(3, 2, 2)).toBe(8);
    expect(getMeshIndex(4, 3, 1)).toBe(7);
  });
  it("getMeshGridCoord is the inverse of getMeshIndex", () => {
    for (const N of [2, 3, 4, 5]) {
      for (let gy = 0; gy < N; gy++) {
        for (let gx = 0; gx < N; gx++) {
          const idx = getMeshIndex(N, gx, gy);
          expect(getMeshGridCoord(N, idx)).toEqual({ gx, gy });
        }
      }
    }
  });
  it("isValidGridCoord rejects negatives and out-of-range", () => {
    expect(isValidGridCoord(3, 0, 0)).toBe(true);
    expect(isValidGridCoord(3, 2, 2)).toBe(true);
    expect(isValidGridCoord(3, 3, 0)).toBe(false);
    expect(isValidGridCoord(3, -1, 0)).toBe(false);
    expect(isValidGridCoord(3, 0, 3)).toBe(false);
  });
});

describe("listMeshHandlePositions", () => {
  it("returns N*N entries for an N×N mesh", () => {
    expect(listMeshHandlePositions(seedMesh(3))).toHaveLength(9);
    expect(listMeshHandlePositions(seedMesh(4))).toHaveLength(16);
  });
  it("each entry carries gx/gy/index/point matching the underlying array", () => {
    const mesh = seedMesh(3);
    const positions = listMeshHandlePositions(mesh);
    for (const p of positions) {
      expect(p.index).toBe(getMeshIndex(mesh.gridSize, p.gx, p.gy));
      expect(p.point).toBe(mesh.points[p.index]);
    }
  });
});

describe("hitTestMeshHandle", () => {
  it("returns null when nothing is within the radius", () => {
    const mesh = seedMesh(3);
    expect(hitTestMeshHandle(mesh, -50, -50, 5)).toBeNull();
  });
  it("returns the closest handle within hitRadius with distance + grid coord", () => {
    const mesh = seedMesh(3); // 100×100, 3×3 → corners at (0,0),(50,0),(100,0),(0,50)…
    const hit = hitTestMeshHandle(mesh, 2, 2, 5);
    expect(hit).not.toBeNull();
    expect(hit?.gx).toBe(0);
    expect(hit?.gy).toBe(0);
    expect(hit?.index).toBe(0);
    expect(hit?.distance).toBeCloseTo(Math.hypot(2, 2), 5);
  });
  it("breaks ties by minimum distance", () => {
    const mesh = seedMesh(3);
    // Pointer near (50, 50) — the centre handle of a 3×3 mesh sized 100×100.
    const hit = hitTestMeshHandle(mesh, 50, 50, 50);
    expect(hit?.gx).toBe(1);
    expect(hit?.gy).toBe(1);
  });
});

describe("updateMeshPoint", () => {
  it("patches colour without touching position", () => {
    const mesh = seedMesh(3);
    const next = updateMeshPoint(mesh, 1, 1, { color: "#ABCDEF" });
    expect(next).not.toBe(mesh);
    const idx = getMeshIndex(3, 1, 1);
    expect(next.points[idx].color).toBe("#ABCDEF");
    expect(next.points[idx].x).toBe(mesh.points[idx].x);
    expect(next.points[idx].y).toBe(mesh.points[idx].y);
  });
  it("patches position without touching colour", () => {
    const mesh = seedMesh(3);
    const next = updateMeshPoint(mesh, 0, 0, { x: 7, y: 11 });
    const idx = getMeshIndex(3, 0, 0);
    expect(next.points[idx]).toMatchObject({ x: 7, y: 11, color: mesh.points[idx].color });
  });
  it("ref-equal short-circuits when nothing changes", () => {
    const mesh = seedMesh(3);
    const idx = getMeshIndex(3, 0, 0);
    const cur = mesh.points[idx];
    expect(updateMeshPoint(mesh, 0, 0, { color: cur.color, x: cur.x, y: cur.y })).toBe(mesh);
  });
  it("ignores out-of-range grid coords", () => {
    const mesh = seedMesh(3);
    expect(updateMeshPoint(mesh, 5, 5, { color: "#000" })).toBe(mesh);
    expect(updateMeshPoint(mesh, -1, 0, { color: "#000" })).toBe(mesh);
  });
});

describe("resizeMeshGrid", () => {
  it("returns the same mesh when newGridSize equals current", () => {
    const mesh = seedMesh(3);
    expect(resizeMeshGrid(mesh, 3)).toBe(mesh);
  });
  it("reseeds with the existing four corner colours", () => {
    const mesh = seedMesh(3);
    const corners = getMeshCornerColors(mesh);
    const next = resizeMeshGrid(mesh, 4);
    expect(next.gridSize).toBe(4);
    expect(next.points).toHaveLength(16);
    // Corner colours should be preserved exactly.
    const nextCorners = getMeshCornerColors(next);
    expect(nextCorners).toEqual(corners);
  });
  it("clamps to [2, 8]", () => {
    const mesh = seedMesh(3);
    expect(resizeMeshGrid(mesh, 1).gridSize).toBe(2);
    expect(resizeMeshGrid(mesh, 999).gridSize).toBe(8);
  });
});

describe("applyMeshPreset", () => {
  it("reseeds the mesh with the preset's corner colours (case-insensitive — renderer normalises hex case)", () => {
    const mesh = seedMesh(3);
    const preset = MESH_GRADIENT_PRESETS.find((p) => p.id === "ocean")!;
    const next = applyMeshPreset(mesh, preset);
    const nextCorners = getMeshCornerColors(next);
    expect(nextCorners.tl.toUpperCase()).toBe(preset.corners.tl.toUpperCase());
    expect(nextCorners.tr.toUpperCase()).toBe(preset.corners.tr.toUpperCase());
    expect(nextCorners.bl.toUpperCase()).toBe(preset.corners.bl.toUpperCase());
    expect(nextCorners.br.toUpperCase()).toBe(preset.corners.br.toUpperCase());
    expect(next.gridSize).toBe(mesh.gridSize);
    expect(next.width).toBe(mesh.width);
    expect(next.height).toBe(mesh.height);
  });
});

describe("MESH_GRADIENT_PRESETS", () => {
  it("includes the documented set with valid hex corners", () => {
    expect(MESH_GRADIENT_PRESETS.length).toBeGreaterThanOrEqual(6);
    for (const preset of MESH_GRADIENT_PRESETS) {
      expect(preset.id).toMatch(/^[a-z][\w-]*$/);
      expect(preset.label.length).toBeGreaterThan(0);
      for (const corner of [preset.corners.tl, preset.corners.tr, preset.corners.bl, preset.corners.br]) {
        expect(corner).toMatch(/^#[0-9A-Fa-f]{6}$/);
      }
    }
  });
});
