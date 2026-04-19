/**
 * Unit tests for the admin AI-mockup prompt library.
 *
 * Two categories of assertions:
 *
 *   1. Snapshots per (garmentType × view) — pin the full prompt so silent
 *      regressions in wording (e.g. someone accidentally re-introducing "A4
 *      portrait (210x297mm)" after the 2026-04-19 tune) fail CI loudly.
 *
 *   2. Invariants that can't be captured in a single snapshot:
 *        - print-carrying views ({front, back}) MUST include the vertical-
 *          rectangle clause; non-print views MUST NOT.
 *        - the output must be ASCII-only — gpt-image-1 rejects unicode in
 *          the request body with a 400 "unicode decode error" (caught the
 *          hard way during the initial smoke test; the degree sign in the
 *          lighting clause had to be swapped to "45 degree").
 *        - admin notes are appended, not substituted.
 */

import { describe, it, expect } from "vitest";
import {
  buildPrompt,
  estimateJobCostUsd,
  type GarmentType,
  type GarmentView,
} from "../admin/garment-prompts";

const PRINT_CARRYING: GarmentView[] = ["front", "back"];
const NON_PRINT: GarmentView[] = ["flatlay", "sleeve", "detail", "model"];
const GARMENTS: GarmentType[] = ["tshirt", "tank", "hoodie", "sweatshirt"];

describe("buildPrompt — snapshots", () => {
  // One snapshot per garment for the front view (print-carrying) so a
  // wholesale change to the print-area language is immediately visible
  // across all four garment types.
  for (const g of GARMENTS) {
    it(`${g} × front is stable`, () => {
      const prompt = buildPrompt({ garmentType: g, colorHex: "#FFFFFF", view: "front" });
      expect(prompt).toMatchSnapshot();
    });
  }

  // Back-view snapshot on the tshirt to pin the "upper back" placement
  // wording (vs. "chest" for front).
  it("tshirt × back targets the upper back", () => {
    const prompt = buildPrompt({ garmentType: "tshirt", colorHex: "#1A1A1A", view: "back" });
    expect(prompt).toMatchSnapshot();
  });

  // A non-print view so the diff against the print-carrying snapshots
  // reveals the A4 clause being dropped cleanly.
  it("tshirt × flatlay has no print-area clause", () => {
    const prompt = buildPrompt({ garmentType: "tshirt", colorHex: "#FFFFFF", view: "flatlay" });
    expect(prompt).toMatchSnapshot();
  });

  // Custom fabric + notes — default substitution + notes-appended behaviour.
  it("custom fabric and notes land in the prompt", () => {
    const prompt = buildPrompt({
      garmentType: "hoodie",
      colorHex: "#2B3A42",
      view: "front",
      fabric: "400gsm vintage fleece",
      notes: "slight pilling, worn-in feel",
    });
    expect(prompt).toMatchSnapshot();
  });
});

describe("buildPrompt — invariants", () => {
  describe("print-area clause", () => {
    for (const view of PRINT_CARRYING) {
      it(`${view} includes VERTICAL RECTANGLE language`, () => {
        const prompt = buildPrompt({ garmentType: "tshirt", colorHex: "#FFFFFF", view });
        expect(prompt).toContain("VERTICAL RECTANGLE");
        expect(prompt).toContain("noticeably TALLER than it is wide");
        // The A4 analogy still present for context.
        expect(prompt).toContain("A4 printer paper");
      });
    }

    for (const view of NON_PRINT) {
      it(`${view} has NO print-area clause`, () => {
        const prompt = buildPrompt({ garmentType: "tshirt", colorHex: "#FFFFFF", view });
        expect(prompt).not.toContain("VERTICAL RECTANGLE");
        expect(prompt).not.toContain("A4 printer paper");
      });
    }

    it("front view targets the chest", () => {
      const prompt = buildPrompt({ garmentType: "tshirt", colorHex: "#FFFFFF", view: "front" });
      expect(prompt).toContain("centred on the chest");
    });

    it("back view targets the upper back", () => {
      const prompt = buildPrompt({ garmentType: "tshirt", colorHex: "#FFFFFF", view: "back" });
      expect(prompt).toContain("centred on the upper back");
    });
  });

  describe("ASCII-only (gpt-image-1 unicode 400 regression guard)", () => {
    // Any non-ASCII character in the prompt string would cause OpenAI's
    // images.generate endpoint to reject the request with
    //   "Invalid body: encountered a unicode decode error when parsing
    //    this JSON value."
    // Happened during the initial smoke test with the degree sign in
    // "45° key light". Keep this guard on every (garment × view) so a
    // future reviewer can't silently re-introduce the same bug.
    const ASCII_ONLY = /^[\x20-\x7e\t\n\r]*$/;
    for (const g of GARMENTS) {
      for (const v of [...PRINT_CARRYING, ...NON_PRINT] as GarmentView[]) {
        it(`${g} × ${v} is ASCII-only`, () => {
          const prompt = buildPrompt({ garmentType: g, colorHex: "#123456", view: v });
          expect(prompt).toMatch(ASCII_ONLY);
        });
      }
    }
  });

  describe("admin notes behaviour", () => {
    it("appends notes, not replaces other clauses", () => {
      const withoutNotes = buildPrompt({ garmentType: "tshirt", colorHex: "#FFFFFF", view: "front" });
      const withNotes = buildPrompt({
        garmentType: "tshirt",
        colorHex: "#FFFFFF",
        view: "front",
        notes: "slight vintage wash",
      });
      // Every clause from the no-notes version still appears.
      expect(withNotes).toContain("Photorealistic product photography");
      expect(withNotes).toContain("VERTICAL RECTANGLE");
      // And the notes ride in their dedicated slot.
      expect(withNotes).toContain("Additional notes: slight vintage wash");
      // Without notes, the "Additional notes:" phrase is absent — proves
      // the slot is conditional, not a blank-string fall-through.
      expect(withoutNotes).not.toContain("Additional notes:");
    });

    it("trims notes and drops them when whitespace-only", () => {
      const whitespace = buildPrompt({
        garmentType: "tshirt",
        colorHex: "#FFFFFF",
        view: "front",
        notes: "   \t\n  ",
      });
      expect(whitespace).not.toContain("Additional notes:");
    });
  });

  describe("colour + fabric substitution", () => {
    it("upcases the supplied hex", () => {
      const prompt = buildPrompt({ garmentType: "tshirt", colorHex: "#abcdef", view: "front" });
      expect(prompt).toContain("solid #ABCDEF");
    });

    it("defaults to the per-garment fabric when none supplied", () => {
      const tee = buildPrompt({ garmentType: "tshirt", colorHex: "#FFFFFF", view: "front" });
      const hood = buildPrompt({ garmentType: "hoodie", colorHex: "#FFFFFF", view: "front" });
      expect(tee).toContain("180gsm combed ringspun cotton jersey");
      expect(hood).toContain("320gsm brushed cotton/poly fleece");
    });
  });
});

describe("estimateJobCostUsd", () => {
  it("rounds to 2 decimals", () => {
    // 8 tiles × 0.19 = 1.52 exactly — check
    expect(estimateJobCostUsd(8, 0.19)).toBe(1.52);
    // 3 × 0.19 = 0.57 — check rounding doesn't shift it
    expect(estimateJobCostUsd(3, 0.19)).toBe(0.57);
  });

  it("handles zero tiles", () => {
    expect(estimateJobCostUsd(0, 0.19)).toBe(0);
  });
});
