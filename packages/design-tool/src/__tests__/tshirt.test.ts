/**
 * Unit tests for templates/tshirt.ts — T-shirt template constants
 */
import { describe, it, expect } from "vitest";
import {
  CANVAS_W,
  CANVAS_H,
  TSHIRT_PATH,
  COLLAR,
  TSHIRT_COLORS,
  CHEST_SAFEZONE,
  BACK_SAFEZONE,
  MOCKUP_EXPORT_W,
  MOCKUP_EXPORT_H,
  getSafezoneForSide,
} from "../templates/tshirt";

describe("Canvas dimensions", () => {
  it("should have correct reference canvas size", () => {
    expect(CANVAS_W).toBe(500);
    expect(CANVAS_H).toBe(600);
  });
});

describe("TSHIRT_PATH", () => {
  it("should be a non-empty array of [x, y] tuples", () => {
    expect(TSHIRT_PATH.length).toBeGreaterThan(10);
    for (const point of TSHIRT_PATH) {
      expect(point).toHaveLength(2);
      expect(point[0]).toBeTypeOf("number");
      expect(point[1]).toBeTypeOf("number");
    }
  });

  it("should have all points within canvas bounds", () => {
    for (const [x, y] of TSHIRT_PATH) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(CANVAS_W);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(CANVAS_H);
    }
  });

  it("should be symmetrical about the vertical center (x=250)", () => {
    // Check that the overall shape spans roughly symmetrically
    const xs = TSHIRT_PATH.map(([x]) => x);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const center = CANVAS_W / 2;
    // Left extent and right extent should be roughly equal
    expect(Math.abs((center - minX) - (maxX - center))).toBeLessThan(5);
  });
});

describe("COLLAR", () => {
  it("should be centered at x=250 (canvas center)", () => {
    expect(COLLAR.cx).toBe(250);
  });

  it("should have positive radii", () => {
    expect(COLLAR.rx).toBeGreaterThan(0);
    expect(COLLAR.ry).toBeGreaterThan(0);
  });

  it("should be near the top of the shirt", () => {
    expect(COLLAR.cy).toBeLessThan(100);
  });
});

describe("TSHIRT_COLORS", () => {
  it("should contain at least 10 colors", () => {
    expect(TSHIRT_COLORS.length).toBeGreaterThanOrEqual(10);
  });

  it("should have 12 specific colors", () => {
    expect(TSHIRT_COLORS.length).toBe(12);
  });

  it("should have valid hex colors", () => {
    for (const color of TSHIRT_COLORS) {
      expect(color.hex).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(color.contrast).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });

  it("should have unique names", () => {
    const names = TSHIRT_COLORS.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("should include Black and White", () => {
    const names = TSHIRT_COLORS.map((c) => c.name);
    expect(names).toContain("Black");
    expect(names).toContain("White");
  });

  it("each color should have a name, hex, and contrast", () => {
    for (const color of TSHIRT_COLORS) {
      expect(color.name).toBeTruthy();
      expect(color.hex).toBeTruthy();
      expect(color.contrast).toBeTruthy();
    }
  });
});

describe("CHEST_SAFEZONE", () => {
  it("should have all numeric properties", () => {
    expect(CHEST_SAFEZONE.x).toBeTypeOf("number");
    expect(CHEST_SAFEZONE.y).toBeTypeOf("number");
    expect(CHEST_SAFEZONE.width).toBeTypeOf("number");
    expect(CHEST_SAFEZONE.height).toBeTypeOf("number");
  });

  it("should have positive dimensions", () => {
    expect(CHEST_SAFEZONE.width).toBeGreaterThan(0);
    expect(CHEST_SAFEZONE.height).toBeGreaterThan(0);
  });

  it("should be within canvas bounds", () => {
    expect(CHEST_SAFEZONE.x).toBeGreaterThanOrEqual(0);
    expect(CHEST_SAFEZONE.y).toBeGreaterThanOrEqual(0);
    expect(CHEST_SAFEZONE.x + CHEST_SAFEZONE.width).toBeLessThanOrEqual(CANVAS_W);
    expect(CHEST_SAFEZONE.y + CHEST_SAFEZONE.height).toBeLessThanOrEqual(CANVAS_H);
  });

  it("should approximately match A4 aspect ratio (1:1.414)", () => {
    const ratio = CHEST_SAFEZONE.height / CHEST_SAFEZONE.width;
    expect(ratio).toBeCloseTo(1.414, 1);
  });

  it("should be centered horizontally on the canvas", () => {
    const centerX = CHEST_SAFEZONE.x + CHEST_SAFEZONE.width / 2;
    expect(centerX).toBe(CANVAS_W / 2);
  });
});

describe("side-specific safezones", () => {
  it("keeps the back print area aligned with the documented lower Y position", () => {
    expect(BACK_SAFEZONE).toEqual({
      x: 170,
      y: 130,
      width: 160,
      height: 226,
    });
    expect(getSafezoneForSide("back")).toEqual(BACK_SAFEZONE);
  });

  it("exports the documented high-resolution mockup size", () => {
    expect(MOCKUP_EXPORT_W).toBe(2000);
    expect(MOCKUP_EXPORT_H).toBe(2400);
  });
});
