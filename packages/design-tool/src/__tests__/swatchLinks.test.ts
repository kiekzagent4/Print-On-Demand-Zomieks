/**
 * Unit tests for engine/swatchLinks.ts (#27 follow-up).
 *
 * The design-tool vitest project uses the node environment, so we install a
 * minimal in-memory localStorage shim before importing the swatch helpers.
 */
import { describe, it, expect, beforeEach, beforeAll, vi } from "vitest";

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

const { createGlobalColor, saveGlobalColor, loadGlobalColors } =
  await import("../engine/proGrade");
const {
  normalizeSwatchHex,
  linkObjectToSwatchPure, unlinkObjectFromSwatchPure,
  linkObjectToSwatch, unlinkObjectFromSwatch, unlinkObjectFromAllSwatches,
  findSwatchesLinkingObject, getLinkedObjectIds,
  propagateSwatchChange,
} = await import("../engine/swatchLinks");

const STORAGE_KEY = "zomieks_global_colors";

function seed(...names: string[]) {
  for (const name of names) {
    saveGlobalColor(createGlobalColor(name, "#111111"));
  }
  return loadGlobalColors();
}

describe("normalizeSwatchHex", () => {
  it("accepts # and bare-hex inputs and uppercases them", () => {
    expect(normalizeSwatchHex("#abcdef")).toBe("#ABCDEF");
    expect(normalizeSwatchHex("abcdef")).toBe("#ABCDEF");
    expect(normalizeSwatchHex("  #ABCDEF  ")).toBe("#ABCDEF");
  });
  it("rejects malformed inputs (wrong length, non-hex chars, empty)", () => {
    expect(normalizeSwatchHex("")).toBeNull();
    expect(normalizeSwatchHex("#abc")).toBeNull();
    expect(normalizeSwatchHex("#zzzzzz")).toBeNull();
    expect(normalizeSwatchHex("rgb(0,0,0)")).toBeNull();
  });
});

describe("pure link/unlink mutators", () => {
  const base = { id: "s1", name: "x", hex: "#111111", linkedObjects: ["a"] };

  it("linkObjectToSwatchPure appends new ids and returns the same ref when idempotent", () => {
    const next = linkObjectToSwatchPure(base, "b");
    expect(next.linkedObjects).toEqual(["a", "b"]);
    expect(next).not.toBe(base);
    const noop = linkObjectToSwatchPure(base, "a");
    expect(noop).toBe(base); // strict ref equality — important for the persistent path
  });
  it("linkObjectToSwatchPure ignores empty object ids", () => {
    expect(linkObjectToSwatchPure(base, "")).toBe(base);
  });
  it("unlinkObjectFromSwatchPure removes the id and returns same ref when idempotent", () => {
    const next = unlinkObjectFromSwatchPure(base, "a");
    expect(next.linkedObjects).toEqual([]);
    expect(next).not.toBe(base);
    const noop = unlinkObjectFromSwatchPure(base, "missing");
    expect(noop).toBe(base);
  });
});

describe("persistent link/unlink", () => {
  beforeEach(() => { localStorage.removeItem(STORAGE_KEY); });

  it("linkObjectToSwatch persists the new linked id and is idempotent", () => {
    const [a] = seed("A");
    linkObjectToSwatch(a.id, "obj-1");
    linkObjectToSwatch(a.id, "obj-1"); // idempotent
    expect(getLinkedObjectIds(a.id)).toEqual(["obj-1"]);
  });

  it("returns null when the swatch id is unknown", () => {
    expect(linkObjectToSwatch("nope", "obj-1")).toBeNull();
    expect(unlinkObjectFromSwatch("nope", "obj-1")).toBeNull();
  });

  it("unlinkObjectFromSwatch removes a single object from a single swatch", () => {
    const [a] = seed("A");
    linkObjectToSwatch(a.id, "obj-1");
    linkObjectToSwatch(a.id, "obj-2");
    unlinkObjectFromSwatch(a.id, "obj-1");
    expect(getLinkedObjectIds(a.id)).toEqual(["obj-2"]);
  });

  it("unlinkObjectFromAllSwatches sweeps every swatch and reports the count touched", () => {
    const [a, b, c] = seed("A", "B", "C");
    linkObjectToSwatch(a.id, "obj-1");
    linkObjectToSwatch(b.id, "obj-1");
    linkObjectToSwatch(c.id, "obj-2"); // not touched
    const touched = unlinkObjectFromAllSwatches("obj-1");
    expect(touched).toBe(2);
    expect(getLinkedObjectIds(a.id)).toEqual([]);
    expect(getLinkedObjectIds(b.id)).toEqual([]);
    expect(getLinkedObjectIds(c.id)).toEqual(["obj-2"]);
  });

  it("findSwatchesLinkingObject returns every swatch referencing the id", () => {
    const [a, b, c] = seed("A", "B", "C");
    linkObjectToSwatch(a.id, "obj-1");
    linkObjectToSwatch(c.id, "obj-1");
    const matches = findSwatchesLinkingObject("obj-1").map((s) => s.id);
    expect(matches.sort()).toEqual([a.id, c.id].sort());
    expect(findSwatchesLinkingObject("nobody")).toEqual([]);
  });
});

describe("propagateSwatchChange", () => {
  beforeEach(() => { localStorage.removeItem(STORAGE_KEY); });

  it("recolours the swatch and fans the new hex out to every linked object", () => {
    const [a] = seed("Brand");
    linkObjectToSwatch(a.id, "obj-1");
    linkObjectToSwatch(a.id, "obj-2");
    const apply = vi.fn();
    const result = propagateSwatchChange(a.id, "#ABCDEF", apply);
    expect(result.changed).toBe(true);
    expect(result.appliedTo).toEqual(["obj-1", "obj-2"]);
    expect(apply).toHaveBeenNthCalledWith(1, "obj-1", "#ABCDEF");
    expect(apply).toHaveBeenNthCalledWith(2, "obj-2", "#ABCDEF");
    // Persistence: hex should now match in storage.
    expect(loadGlobalColors().find((s) => s.id === a.id)?.hex).toBe("#ABCDEF");
  });

  it("normalises the hex (case + missing #) before persisting", () => {
    const [a] = seed("Brand");
    linkObjectToSwatch(a.id, "obj-1");
    const apply = vi.fn();
    propagateSwatchChange(a.id, "abcdef", apply);
    expect(apply).toHaveBeenCalledWith("obj-1", "#ABCDEF");
    expect(loadGlobalColors()[0].hex).toBe("#ABCDEF");
  });

  it("returns changed=false and skips fan-out when the hex is the same", () => {
    const [a] = seed("Brand");
    saveGlobalColor({ ...a, hex: "#ABCDEF" });
    linkObjectToSwatch(a.id, "obj-1");
    const apply = vi.fn();
    const result = propagateSwatchChange(a.id, "#abcdef", apply); // same colour, different case
    expect(result.changed).toBe(false);
    expect(apply).not.toHaveBeenCalled();
    expect(result.swatch?.id).toBe(a.id);
  });

  it("returns changed=false on bad hex without touching storage or callback", () => {
    const [a] = seed("Brand");
    linkObjectToSwatch(a.id, "obj-1");
    const apply = vi.fn();
    const result = propagateSwatchChange(a.id, "not-a-color", apply);
    expect(result.changed).toBe(false);
    expect(result.swatch).toBeNull();
    expect(apply).not.toHaveBeenCalled();
  });

  it("returns changed=false when the swatch id is unknown", () => {
    seed("Brand");
    const apply = vi.fn();
    const result = propagateSwatchChange("nope", "#ABCDEF", apply);
    expect(result.changed).toBe(false);
    expect(result.swatch).toBeNull();
    expect(apply).not.toHaveBeenCalled();
  });

  it("keeps fan-out going when a single applyColorToObject call throws", () => {
    const [a] = seed("Brand");
    linkObjectToSwatch(a.id, "obj-1");
    linkObjectToSwatch(a.id, "obj-bad");
    linkObjectToSwatch(a.id, "obj-3");
    const apply = vi.fn((objectId: string) => {
      if (objectId === "obj-bad") throw new Error("boom");
    });
    const result = propagateSwatchChange(a.id, "#ABCDEF", apply);
    expect(result.changed).toBe(true);
    expect(result.appliedTo).toEqual(["obj-1", "obj-3"]); // bad one is skipped, others succeed
    expect(apply).toHaveBeenCalledTimes(3);
  });
});
