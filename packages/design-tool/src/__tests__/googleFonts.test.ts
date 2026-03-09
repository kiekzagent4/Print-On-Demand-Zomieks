/**
 * Unit tests for fonts/googleFonts.ts
 */
import { describe, it, expect } from "vitest";
import { DESIGN_FONT_OPTIONS, ensureGoogleFontsLoaded } from "../fonts/googleFonts";

describe("DESIGN_FONT_OPTIONS", () => {
  it("should have at least 30 font options", () => {
    expect(DESIGN_FONT_OPTIONS.length).toBeGreaterThanOrEqual(30);
  });

  it("each font should have label, family, and cssValue", () => {
    for (const font of DESIGN_FONT_OPTIONS) {
      expect(font.label).toBeTruthy();
      expect(font.family).toBeTruthy();
      expect(font.cssValue).toBeTruthy();
    }
  });

  it("should have unique labels", () => {
    const labels = DESIGN_FONT_OPTIONS.map((f) => f.label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("should have unique families", () => {
    const families = DESIGN_FONT_OPTIONS.map((f) => f.family);
    expect(new Set(families).size).toBe(families.length);
  });

  it("should include Inter as the first font", () => {
    expect(DESIGN_FONT_OPTIONS[0].family).toBe("Inter");
  });

  it("should include JetBrains Mono as a monospace option", () => {
    const mono = DESIGN_FONT_OPTIONS.find((f) => f.family === "JetBrains Mono");
    expect(mono).toBeDefined();
    expect(mono!.cssValue).toContain("monospace");
  });

  it("cssValue should contain the font family", () => {
    for (const font of DESIGN_FONT_OPTIONS) {
      // Family name should appear in cssValue (possibly quoted)
      const familyName = font.family.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      expect(font.cssValue).toMatch(new RegExp(familyName));
    }
  });

  it("cssValue should include fallback fonts", () => {
    for (const font of DESIGN_FONT_OPTIONS) {
      // Each cssValue should have at least a fallback
      expect(font.cssValue).toContain(",");
    }
  });
});

describe("ensureGoogleFontsLoaded", () => {
  it("should not throw in a non-browser environment", () => {
    // In Node.js/vitest without jsdom, document may or may not be defined
    // Function should gracefully handle both cases
    expect(() => ensureGoogleFontsLoaded()).not.toThrow();
  });
});
