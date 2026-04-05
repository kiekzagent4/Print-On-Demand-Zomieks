/* ------------------------------------------------------------------ *
 *  F15: SpatialIndex — Quadtree for fast spatial queries              *
 * ------------------------------------------------------------------ */

interface AABB {
  x: number; y: number; w: number; h: number;
}

interface QuadEntry<T> {
  item: T;
  bounds: AABB;
}

const MAX_OBJECTS = 8;
const MAX_DEPTH = 6;

export class QuadTree<T> {
  private entries: QuadEntry<T>[] = [];
  private children: QuadTree<T>[] | null = null;
  private depth: number;
  private bounds: AABB;

  constructor(bounds: AABB, depth = 0) {
    this.bounds = bounds;
    this.depth = depth;
  }

  clear(): void {
    this.entries = [];
    this.children = null;
  }

  insert(item: T, bounds: AABB): void {
    if (!this.intersects(this.bounds, bounds)) return;

    if (this.children) {
      for (const child of this.children) child.insert(item, bounds);
      return;
    }

    this.entries.push({ item, bounds });

    if (this.entries.length > MAX_OBJECTS && this.depth < MAX_DEPTH) {
      this.subdivide();
      for (const entry of this.entries) {
        for (const child of this.children!) child.insert(entry.item, entry.bounds);
      }
      this.entries = [];
    }
  }

  query(area: AABB): T[] {
    const result: T[] = [];
    const seen = new Set<T>();
    this.queryInternal(area, result, seen);
    return result;
  }

  private queryInternal(area: AABB, result: T[], seen: Set<T>): void {
    if (!this.intersects(this.bounds, area)) return;

    for (const entry of this.entries) {
      if (!seen.has(entry.item) && this.intersects(entry.bounds, area)) {
        seen.add(entry.item);
        result.push(entry.item);
      }
    }

    if (this.children) {
      for (const child of this.children) child.queryInternal(area, result, seen);
    }
  }

  queryPoint(x: number, y: number): T[] {
    return this.query({ x: x - 1, y: y - 1, w: 2, h: 2 });
  }

  private subdivide(): void {
    const { x, y, w, h } = this.bounds;
    const hw = w / 2, hh = h / 2;
    const nd = this.depth + 1;
    this.children = [
      new QuadTree<T>({ x, y, w: hw, h: hh }, nd),
      new QuadTree<T>({ x: x + hw, y, w: hw, h: hh }, nd),
      new QuadTree<T>({ x, y: y + hh, w: hw, h: hh }, nd),
      new QuadTree<T>({ x: x + hw, y: y + hh, w: hw, h: hh }, nd),
    ];
  }

  private intersects(a: AABB, b: AABB): boolean {
    return !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
  }
}
