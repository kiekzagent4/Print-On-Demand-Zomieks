/**
 * Unit tests for the design-tool package index (public API)
 */
import { describe, it, expect } from "vitest";
import {
  TSHIRT_COLORS,
  CHEST_SAFEZONE,
  BACK_SAFEZONE,
  CANVAS_W,
  CANVAS_H,
  MOCKUP_EXPORT_W,
  MOCKUP_EXPORT_H,
} from "../index";

describe("design-tool public API", () => {
  it("should export TSHIRT_COLORS", () => {
    expect(TSHIRT_COLORS).toBeDefined();
    expect(Array.isArray(TSHIRT_COLORS)).toBe(true);
    expect(TSHIRT_COLORS.length).toBe(12);
  });

  it("should export CHEST_SAFEZONE", () => {
    expect(CHEST_SAFEZONE).toBeDefined();
    expect(CHEST_SAFEZONE.x).toBe(130);
    expect(CHEST_SAFEZONE.y).toBe(155);
    expect(CHEST_SAFEZONE.width).toBe(240);
    expect(CHEST_SAFEZONE.height).toBe(339);
  });

  it("should export canvas dimensions", () => {
    expect(CANVAS_W).toBe(500);
    expect(CANVAS_H).toBe(600);
  });

  it("should export the back safezone and hd mockup dimensions", () => {
    expect(BACK_SAFEZONE.y).toBe(170);
    expect(MOCKUP_EXPORT_W).toBe(2000);
    expect(MOCKUP_EXPORT_H).toBe(2400);
  });
});
