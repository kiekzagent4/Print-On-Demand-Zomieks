/**
 * Unit tests for engine/proGrade.ts global swatches store (#27).
 * Validates create / save / delete round-trip via localStorage.
 *
 * The design-tool vitest project uses the node environment, so we install a
 * minimal in-memory localStorage shim before importing proGrade.
 */
import { describe, it, expect, beforeEach, beforeAll } from "vitest";

beforeAll(() => {
  if (typeof globalThis.localStorage === "undefined") {
    const store = new Map<string, string>();
    globalThis.localStorage = {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
      clear: () => { store.clear(); },
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() { return store.size; },
    } as Storage;
  }
});

const {
  loadGlobalColors,
  saveGlobalColor,
  deleteGlobalColor,
  createGlobalColor,
} = await import("../engine/proGrade");

const STORAGE_KEY = "zomieks_global_colors";

describe("global swatches store", () => {
  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEY);
  });

  it("returns an empty array when no swatches have been saved", () => {
    expect(loadGlobalColors()).toEqual([]);
  });

  it("createGlobalColor mints unique ids with the gc_ prefix", () => {
    const a = createGlobalColor("Brand purple", "#7B2CBF");
    const b = createGlobalColor("Brand purple", "#7B2CBF");
    expect(a.id).not.toBe(b.id);
    expect(a.id.startsWith("gc_")).toBe(true);
    expect(a.linkedObjects).toEqual([]);
    expect(a.hex).toBe("#7B2CBF");
  });

  it("saveGlobalColor persists swatches and loadGlobalColors reads them back", () => {
    const swatch = createGlobalColor("Brand purple", "#7B2CBF");
    saveGlobalColor(swatch);
    const loaded = loadGlobalColors();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].id).toBe(swatch.id);
    expect(loaded[0].hex).toBe("#7B2CBF");
    expect(loaded[0].name).toBe("Brand purple");
  });

  it("saveGlobalColor updates an existing swatch in place (matched by id)", () => {
    const swatch = createGlobalColor("Brand purple", "#7B2CBF");
    saveGlobalColor(swatch);
    saveGlobalColor({ ...swatch, hex: "#ABCDEF", name: "Light purple" });
    const loaded = loadGlobalColors();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].hex).toBe("#ABCDEF");
    expect(loaded[0].name).toBe("Light purple");
  });

  it("deleteGlobalColor removes only the targeted swatch", () => {
    const a = createGlobalColor("A", "#111111");
    const b = createGlobalColor("B", "#222222");
    const c = createGlobalColor("C", "#333333");
    saveGlobalColor(a);
    saveGlobalColor(b);
    saveGlobalColor(c);
    deleteGlobalColor(b.id);
    const loaded = loadGlobalColors();
    expect(loaded.map((s) => s.id)).toEqual([a.id, c.id]);
  });

  it("deleteGlobalColor on a missing id is a no-op", () => {
    const a = createGlobalColor("A", "#111111");
    saveGlobalColor(a);
    deleteGlobalColor("gc_missing");
    expect(loadGlobalColors()).toHaveLength(1);
  });
});
