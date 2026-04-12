/**
 * Unit tests for engine/artboards.ts (#19).
 * Pure CRUD + reorder + duplicate + template helpers + export
 * orchestrator (with a fake renderToBlob; real PDF assembly is covered
 * by the underlying buildMultiPagePdf elsewhere).
 *
 * buildMultiPagePdf is mocked at module-load time so the orchestrator
 * test can verify hand-off without decoding real PNG bytes.
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("../engine/professionalExport2", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../engine/professionalExport2")>();
  return {
    ...actual,
    buildMultiPagePdf: vi.fn(async () =>
      new Blob(["%PDF-fake"], { type: "application/pdf" }),
    ),
  };
});

import {
  ARTBOARD_TEMPLATES,
  addArtboard,
  createArtboard,
  createArtboardFromTemplate,
  duplicateArtboard,
  exportArtboardsToPdf,
  findArtboard,
  findArtboardIndex,
  moveArtboard,
  removeArtboard,
  renameArtboard,
  resizeArtboard,
  setArtboardThumbnail,
  type Artboard,
} from "../engine/artboards";
import { buildMultiPagePdf } from "../engine/professionalExport2";

const seed = (...names: string[]): Artboard[] =>
  names.map((n) => createArtboard(n, 1200, 1500));

describe("createArtboard", () => {
  it("mints a unique id with the ab_ prefix and trims/falls back the name", () => {
    const a = createArtboard("Front", 1200, 1500);
    const b = createArtboard("Front", 1200, 1500);
    expect(a.id).not.toBe(b.id);
    expect(a.id.startsWith("ab_")).toBe(true);
    expect(createArtboard("   ", 1200, 1500).name).toBe("Untitled");
    expect(createArtboard("  Hello  ", 1200, 1500).name).toBe("Hello");
  });
  it("clamps width/height to >= 1 and floors fractions", () => {
    const a = createArtboard("X", -5, 0);
    expect(a.width).toBe(1);
    expect(a.height).toBe(1);
    const b = createArtboard("X", 100.7, 50.4);
    expect(b.width).toBe(100);
    expect(b.height).toBe(50);
  });
});

describe("createArtboardFromTemplate", () => {
  it("uses the template's label + dimensions", () => {
    const tpl = ARTBOARD_TEMPLATES.find((t) => t.id === "tshirt-front")!;
    const a = createArtboardFromTemplate(tpl);
    expect(a.name).toBe(tpl.label);
    expect(a.width).toBe(tpl.width);
    expect(a.height).toBe(tpl.height);
  });
});

describe("ARTBOARD_TEMPLATES", () => {
  it("exposes at least the standard POD sizes with valid shape", () => {
    expect(ARTBOARD_TEMPLATES.length).toBeGreaterThanOrEqual(6);
    for (const t of ARTBOARD_TEMPLATES) {
      expect(t.id).toMatch(/^[a-z][\w-]*$/);
      expect(t.label.length).toBeGreaterThan(0);
      expect(t.width).toBeGreaterThan(0);
      expect(t.height).toBeGreaterThan(0);
    }
  });
});

describe("CRUD ops (immutable, ref-equal short-circuit)", () => {
  it("addArtboard appends and returns a new array", () => {
    const list = seed("Front");
    const next = addArtboard(list, createArtboard("Back", 1200, 1500));
    expect(next).not.toBe(list);
    expect(next).toHaveLength(2);
  });

  it("removeArtboard removes only the matching id", () => {
    const list = seed("A", "B", "C");
    const next = removeArtboard(list, list[1].id);
    expect(next.map((a) => a.name)).toEqual(["A", "C"]);
  });
  it("removeArtboard with unknown id returns same ref", () => {
    const list = seed("A");
    expect(removeArtboard(list, "nope")).toBe(list);
  });

  it("renameArtboard trims and ignores empty / unchanged names (same ref)", () => {
    const list = seed("Front");
    const next = renameArtboard(list, list[0].id, "Back");
    expect(next[0].name).toBe("Back");
    expect(renameArtboard(list, list[0].id, "")).toBe(list);
    expect(renameArtboard(list, list[0].id, "  Front  ")).toBe(list);
    expect(renameArtboard(list, "missing", "X")).toBe(list);
  });

  it("resizeArtboard clamps to >= 1 and ref-equal short-circuits when unchanged", () => {
    const list = seed("Front");
    const next = resizeArtboard(list, list[0].id, 800, 1000);
    expect(next[0].width).toBe(800);
    expect(next[0].height).toBe(1000);
    expect(resizeArtboard(list, list[0].id, 1200, 1500)).toBe(list);
    expect(resizeArtboard(list, "missing", 1, 1)).toBe(list);
  });

  it("setArtboardThumbnail patches + short-circuits when unchanged", () => {
    const list = seed("Front");
    const next = setArtboardThumbnail(list, list[0].id, "data:thumb");
    expect(next[0].thumbnail).toBe("data:thumb");
    expect(setArtboardThumbnail(next, list[0].id, "data:thumb")).toBe(next);
    expect(setArtboardThumbnail(list, list[0].id, undefined)).toBe(list);
  });
});

describe("moveArtboard", () => {
  it("up/down shift one slot at a time and clamp at edges", () => {
    const list = seed("A", "B", "C");
    expect(moveArtboard(list, list[1].id, "up").map((a) => a.name))
      .toEqual(["B", "A", "C"]);
    expect(moveArtboard(list, list[1].id, "down").map((a) => a.name))
      .toEqual(["A", "C", "B"]);
    expect(moveArtboard(list, list[0].id, "up")).toBe(list);
    expect(moveArtboard(list, list[2].id, "down")).toBe(list);
  });
  it("top/bottom jump to extremes", () => {
    const list = seed("A", "B", "C");
    expect(moveArtboard(list, list[2].id, "top").map((a) => a.name))
      .toEqual(["C", "A", "B"]);
    expect(moveArtboard(list, list[0].id, "bottom").map((a) => a.name))
      .toEqual(["B", "C", "A"]);
  });
  it("missing id is a no-op", () => {
    const list = seed("A");
    expect(moveArtboard(list, "nope", "up")).toBe(list);
  });
});

describe("duplicateArtboard", () => {
  it("inserts a copy with a fresh id directly after the source", () => {
    const list = seed("Front");
    const next = duplicateArtboard(list, list[0].id);
    expect(next).toHaveLength(2);
    expect(next[0].id).toBe(list[0].id);
    expect(next[1].id).not.toBe(list[0].id);
  });
  it("dedupes the name with copy / copy 2 / copy 3 … (insertion at idx+1, so newest copy lands at index 1)", () => {
    const list = seed("Front");
    const a = duplicateArtboard(list, list[0].id);
    // a = ["Front", "Front copy"]
    expect(a[1].name).toBe("Front copy");
    const b = duplicateArtboard(a, list[0].id);
    // b = ["Front", "Front copy 2", "Front copy"] — duplicate inserted at idx+1
    expect(b[1].name).toBe("Front copy 2");
    const c = duplicateArtboard(b, list[0].id);
    // c = ["Front", "Front copy 3", "Front copy 2", "Front copy"]
    expect(c[1].name).toBe("Front copy 3");
  });
  it("missing id is a no-op", () => {
    const list = seed("A");
    expect(duplicateArtboard(list, "nope")).toBe(list);
  });
});

describe("findArtboard / findArtboardIndex", () => {
  it("returns the artboard or undefined", () => {
    const list = seed("A", "B");
    expect(findArtboard(list, list[1].id)?.name).toBe("B");
    expect(findArtboard(list, "nope")).toBeUndefined();
    expect(findArtboardIndex(list, list[1].id)).toBe(1);
    expect(findArtboardIndex(list, "nope")).toBe(-1);
  });
});

describe("exportArtboardsToPdf", () => {
  it("calls renderArtboardToBlob once per artboard, in order", async () => {
    vi.mocked(buildMultiPagePdf).mockClear();
    const list = seed("Front", "Back", "Sleeve");
    const calls: string[] = [];
    const renderToBlob = vi.fn(async (artboard: Artboard, idx: number) => {
      calls.push(`${idx}:${artboard.name}`);
      return new Blob([new Uint8Array(8)], { type: "image/png" });
    });
    const blob = await exportArtboardsToPdf(list, renderToBlob);
    expect(blob.type).toBe("application/pdf");
    expect(calls).toEqual(["0:Front", "1:Back", "2:Sleeve"]);
    expect(buildMultiPagePdf).toHaveBeenCalledTimes(1);
    // Verify the pages array passed to buildMultiPagePdf has titles + blobs.
    const passedPages = vi.mocked(buildMultiPagePdf).mock.calls[0][0];
    expect(passedPages).toHaveLength(3);
    expect(passedPages[0].title).toBe("Front");
    expect(passedPages[2].title).toBe("Sleeve");
  });

  it("forwards dpi + cropMarks options to buildMultiPagePdf", async () => {
    vi.mocked(buildMultiPagePdf).mockClear();
    const list = seed("Front");
    await exportArtboardsToPdf(
      list,
      async () => new Blob([new Uint8Array(8)], { type: "image/png" }),
      { dpi: 600, cropMarks: false },
    );
    const args = vi.mocked(buildMultiPagePdf).mock.calls[0];
    expect(args[1]).toBe(600);
    expect(args[2]).toBe(false);
  });

  it("throws when the artboard list is empty", async () => {
    await expect(exportArtboardsToPdf([], async () => new Blob())).rejects.toThrow(/no artboards/i);
  });

  it("propagates per-artboard render errors (no swallowing)", async () => {
    const list = seed("Front");
    const renderToBlob = vi.fn(async () => { throw new Error("render kaboom"); });
    await expect(exportArtboardsToPdf(list, renderToBlob)).rejects.toThrow(/render kaboom/);
  });
});
