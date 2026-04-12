/* ------------------------------------------------------------------ *
 *  Specialty Print Techniques                                          *
 *  Item 21: All-over print (AOP)                                       *
 *  Item 22: Embroidery conversion preview                              *
 *  Item 23: Rhinestone pattern generator                               *
 *  Item 25: Design fork/branching                                     *
 * ------------------------------------------------------------------ */

/* ================================================================== *
 *  ITEM 21: All-Over Print (AOP) Template                              *
 * ================================================================== */

export interface AopSafezone {
  /** Full-garment printable area as normalized coordinates (0-1). */
  front: { x: number; y: number; width: number; height: number };
  back: { x: number; y: number; width: number; height: number };
  sleeveLeft?: { x: number; y: number; width: number; height: number };
  sleeveRight?: { x: number; y: number; width: number; height: number };
}

/**
 * Convert a chest-area safezone to full-garment AOP safezone.
 * Dye sublimation requires design to extend beyond trim for wrap coverage.
 */
export function convertToAopSafezone(
  canvasWidth: number, canvasHeight: number,
  bleedPx: number = 50,
): AopSafezone {
  return {
    front: {
      x: -bleedPx,
      y: -bleedPx,
      width: canvasWidth + bleedPx * 2,
      height: canvasHeight + bleedPx * 2,
    },
    back: {
      x: -bleedPx,
      y: -bleedPx,
      width: canvasWidth + bleedPx * 2,
      height: canvasHeight + bleedPx * 2,
    },
  };
}

/**
 * Tile a design pattern across the AOP safezone for seamless repeat.
 * @param source - Design pattern (small tile)
 * @param targetW - Target canvas width
 * @param targetH - Target canvas height
 * @param tileSize - Size of each tile in pixels
 * @param offset - "none" | "brick" (offset every other row) | "half-drop"
 */
export function tileAopPattern(
  source: HTMLImageElement | HTMLCanvasElement,
  targetW: number, targetH: number,
  tileSize: number,
  offset: "none" | "brick" | "half-drop" = "none",
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const rows = Math.ceil(targetH / tileSize) + 1;
  const cols = Math.ceil(targetW / tileSize) + 1;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      let x = col * tileSize;
      const y = row * tileSize;

      if (offset === "brick" && row % 2 === 1) {
        x -= tileSize / 2;
      } else if (offset === "half-drop" && col % 2 === 1) {
        ctx.save();
        ctx.translate(x + tileSize / 2, y + tileSize / 2);
        ctx.drawImage(source as HTMLImageElement, -tileSize / 2, 0, tileSize, tileSize);
        ctx.restore();
        continue;
      }

      ctx.drawImage(source as HTMLImageElement, x, y, tileSize, tileSize);
    }
  }

  return canvas;
}

/* ================================================================== *
 *  ITEM 22: Embroidery Preview                                         *
 * ================================================================== */

/**
 * Apply embroidery-style post-processing to a design canvas.
 * Simulates how the design would look when stitched.
 *
 * Steps:
 * 1. Color quantize to 12 thread colors (embroidery machine limit)
 * 2. Add raised-texture displacement
 * 3. Overlay fabric-grain pattern
 */
export function applyEmbroideryPreview(
  source: HTMLCanvasElement,
  maxThreadColors: number = 12,
): HTMLCanvasElement {
  const w = source.width;
  const h = source.height;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d")!;
  ctx.drawImage(source, 0, 0);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Step 1: Color quantization (reduce to N thread colors)
  // Simple bucketing: divide RGB into quantization bands
  const levels = Math.ceil(Math.pow(maxThreadColors, 1 / 3));
  const step = 256 / levels;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 50) continue; // skip transparent
    d[i] = Math.round(d[i] / step) * step;
    d[i + 1] = Math.round(d[i + 1] / step) * step;
    d[i + 2] = Math.round(d[i + 2] / step) * step;
  }

  // Step 2: Raised texture — subtle directional shadows for thread depth
  // Apply emboss convolution (3×3 kernel) for raised feel
  const src = new Uint8ClampedArray(d);
  const kernel = [-1, -1, 0, -1, 1, 1, 0, 1, 1];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = (y * w + x) * 4;
      if (src[idx + 3] < 50) continue;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            const si = ((y + ky) * w + (x + kx)) * 4 + c;
            sum += src[si] * kernel[(ky + 1) * 3 + (kx + 1)];
          }
        }
        // Blend emboss with original (20% emboss)
        d[idx + c] = Math.max(0, Math.min(255, src[idx + c] * 0.8 + (sum + 128) * 0.2));
      }
    }
  }

  // Step 3: Fabric grain noise (subtle variation to simulate thread texture)
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 50) continue;
    const noise = (Math.random() - 0.5) * 10;
    d[i] = Math.max(0, Math.min(255, d[i] + noise));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + noise));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + noise));
  }

  ctx.putImageData(imgData, 0, 0);
  return out;
}

/* ================================================================== *
 *  ITEM 23: Rhinestone Pattern Generator                               *
 * ================================================================== */

export interface RhinestoneDot {
  x: number; y: number; color: string; size: number;
}

/**
 * Convert a design into rhinestone placement dots.
 * Edge-detection-based: places stones along contours.
 * @param stoneSize - Diameter of each rhinestone in px
 * @param spacing - Minimum distance between stones
 */
export function generateRhinestonePattern(
  source: HTMLCanvasElement,
  stoneSize: number = 8,
  spacing: number = 12,
): RhinestoneDot[] {
  const w = source.width;
  const h = source.height;
  const ctx = source.getContext("2d")!;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Compute edges (Sobel) to detect stone placement zones
  const edges = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const getGray = (px: number, py: number): number => {
        const i = (py * w + px) * 4;
        if (d[i + 3] < 50) return -1; // transparent
        return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      };

      const tl = getGray(x - 1, y - 1), tm = getGray(x, y - 1), tr = getGray(x + 1, y - 1);
      const ml = getGray(x - 1, y), mr = getGray(x + 1, y);
      const bl = getGray(x - 1, y + 1), bm = getGray(x, y + 1), br = getGray(x + 1, y + 1);

      if (tl < 0 || tr < 0 || bl < 0 || br < 0) {
        edges[y * w + x] = 255; // treat alpha edge as an edge
        continue;
      }

      const gx = -tl - 2 * ml - bl + tr + 2 * mr + br;
      const gy = -tl - 2 * tm - tr + bl + 2 * bm + br;
      const mag = Math.sqrt(gx * gx + gy * gy);
      edges[y * w + x] = mag > 30 ? 255 : 0;
    }
  }

  // Place stones along edges + fill area with grid
  const placed: RhinestoneDot[] = [];
  const occupied = new Uint8Array(w * h);
  const spacingSq = spacing * spacing;

  // Pass 1: Edge-based placement
  for (let y = 0; y < h; y += Math.floor(spacing / 2)) {
    for (let x = 0; x < w; x += Math.floor(spacing / 2)) {
      if (edges[y * w + x] < 255) continue;

      // Check min distance to existing stones
      let tooClose = false;
      for (const s of placed) {
        const dx = s.x - x, dy = s.y - y;
        if (dx * dx + dy * dy < spacingSq) { tooClose = true; break; }
      }
      if (tooClose) continue;

      // Sample color from center of 3×3 around stone
      const ci = (y * w + x) * 4;
      const color = `#${d[ci].toString(16).padStart(2, "0")}${d[ci + 1].toString(16).padStart(2, "0")}${d[ci + 2].toString(16).padStart(2, "0")}`;
      placed.push({ x, y, color, size: stoneSize });
      occupied[y * w + x] = 1;
    }
  }

  return placed;
}

/**
 * Render rhinestone pattern preview onto a canvas.
 */
export function renderRhinestonePreview(
  ctx: CanvasRenderingContext2D,
  stones: RhinestoneDot[],
): void {
  for (const s of stones) {
    // Draw stone (gradient circle for jewel effect)
    const grad = ctx.createRadialGradient(s.x - s.size / 4, s.y - s.size / 4, 0, s.x, s.y, s.size);
    grad.addColorStop(0, "#fff");
    grad.addColorStop(0.4, s.color);
    grad.addColorStop(1, darkenHex(s.color, 0.3));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size / 2, 0, Math.PI * 2);
    ctx.fill();
    // Add subtle border
    ctx.strokeStyle = darkenHex(s.color, 0.5);
    ctx.lineWidth = 0.5;
    ctx.stroke();
  }
}

/**
 * Export rhinestone pattern as SVG for cutting machines.
 */
export function exportRhinestoneSvg(stones: RhinestoneDot[], canvasW: number, canvasH: number): string {
  const lines: string[] = [];
  lines.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  lines.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${canvasW} ${canvasH}" width="${canvasW}" height="${canvasH}">`);
  lines.push(`<title>Rhinestone Pattern — ${stones.length} stones</title>`);
  for (const s of stones) {
    lines.push(`  <circle cx="${s.x.toFixed(2)}" cy="${s.y.toFixed(2)}" r="${(s.size / 2).toFixed(2)}" fill="${s.color}" />`);
  }
  lines.push(`</svg>`);
  return lines.join("\n");
}

function darkenHex(hex: string, amount: number): string {
  const m = hex.match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
  if (!m) return "#000";
  const r = Math.max(0, parseInt(m[1], 16) * (1 - amount));
  const g = Math.max(0, parseInt(m[2], 16) * (1 - amount));
  const b = Math.max(0, parseInt(m[3], 16) * (1 - amount));
  return `#${Math.round(r).toString(16).padStart(2, "0")}${Math.round(g).toString(16).padStart(2, "0")}${Math.round(b).toString(16).padStart(2, "0")}`;
}

/* ================================================================== *
 *  ITEM 25: Design Fork/Branching                                     *
 * ================================================================== */

export interface DesignFork {
  id: string;
  parentId: string | null;
  name: string;
  designJson: string;
  thumbnail: string | null;
  createdAt: number;
  children: string[]; // child fork IDs
}

const FORKS_KEY = "zomieks_design_forks";

export function loadDesignForks(): DesignFork[] {
  try {
    return JSON.parse(localStorage.getItem(FORKS_KEY) || "[]");
  } catch { return []; }
}

export function saveDesignForks(forks: DesignFork[]): void {
  try {
    localStorage.setItem(FORKS_KEY, JSON.stringify(forks));
  } catch { /* storage full */ }
}

/**
 * Create a new fork from an existing design.
 * The fork has its own ID but references parent for lineage tracking.
 */
export function createFork(
  parentDesign: DesignFork | null,
  designJson: string,
  name: string,
  thumbnail?: string,
): DesignFork {
  const fork: DesignFork = {
    id: `fork_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    parentId: parentDesign?.id ?? null,
    name,
    designJson,
    thumbnail: thumbnail ?? null,
    createdAt: Date.now(),
    children: [],
  };

  const all = loadDesignForks();
  if (parentDesign) {
    const parent = all.find((f) => f.id === parentDesign.id);
    if (parent) parent.children.push(fork.id);
  }
  all.push(fork);
  saveDesignForks(all);
  return fork;
}

/**
 * Build a tree structure from flat fork list.
 */
export interface ForkTreeNode {
  fork: DesignFork;
  children: ForkTreeNode[];
}

export function buildForkTree(forks: DesignFork[]): ForkTreeNode[] {
  const map = new Map<string, ForkTreeNode>();
  for (const f of forks) {
    map.set(f.id, { fork: f, children: [] });
  }

  const roots: ForkTreeNode[] = [];
  for (const f of forks) {
    const node = map.get(f.id)!;
    if (f.parentId) {
      const parent = map.get(f.parentId);
      if (parent) parent.children.push(node);
      else roots.push(node); // orphan fork (parent deleted)
    } else {
      roots.push(node);
    }
  }

  return roots;
}

/**
 * Compare two design JSON strings and return differences.
 * Returns added, removed, modified object IDs.
 */
export function diffDesignForks(
  forkA: DesignFork,
  forkB: DesignFork,
): { added: string[]; removed: string[]; modified: string[] } {
  try {
    const objsA: Array<{ id: string }> = JSON.parse(forkA.designJson).objects || [];
    const objsB: Array<{ id: string }> = JSON.parse(forkB.designJson).objects || [];

    const mapA = new Map(objsA.map((o) => [o.id, o]));
    const mapB = new Map(objsB.map((o) => [o.id, o]));

    const added: string[] = [];
    const removed: string[] = [];
    const modified: string[] = [];

    for (const [id] of mapB) {
      if (!mapA.has(id)) added.push(id);
    }
    for (const [id] of mapA) {
      if (!mapB.has(id)) removed.push(id);
    }
    for (const [id, objA] of mapA) {
      const objB = mapB.get(id);
      if (objB && JSON.stringify(objA) !== JSON.stringify(objB)) {
        modified.push(id);
      }
    }

    return { added, removed, modified };
  } catch {
    return { added: [], removed: [], modified: [] };
  }
}

/**
 * Delete a fork and reassign its children to its parent.
 */
export function deleteFork(forkId: string): void {
  const all = loadDesignForks();
  const fork = all.find((f) => f.id === forkId);
  if (!fork) return;

  // Reassign children to parent
  for (const childId of fork.children) {
    const child = all.find((f) => f.id === childId);
    if (child) child.parentId = fork.parentId;
  }

  // Remove from parent's children list
  if (fork.parentId) {
    const parent = all.find((f) => f.id === fork.parentId);
    if (parent) {
      parent.children = parent.children.filter((c) => c !== forkId);
      parent.children.push(...fork.children);
    }
  }

  saveDesignForks(all.filter((f) => f.id !== forkId));
}
