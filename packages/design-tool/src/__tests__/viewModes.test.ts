import { describe, expect, it } from "vitest";
import { CANVAS_H, CANVAS_W, CHEST_SAFEZONE, getSafezoneForSide } from "../templates/tshirt";
import { getViewportCopy, getViewportTransform } from "../viewModes";

describe("viewModes", () => {
  it("returns a neutral full mockup transform", () => {
    expect(getViewportTransform("mockup")).toEqual({
      zoom: 1,
      panX: 0,
      panY: 0,
    });
  });

  it("returns a safe-zone transform that centers and enlarges the editable area", () => {
    const focus = getViewportTransform("focus");
    const safezoneCenterX = CHEST_SAFEZONE.x + CHEST_SAFEZONE.width / 2;
    const safezoneCenterY = CHEST_SAFEZONE.y + CHEST_SAFEZONE.height / 2;

    expect(focus.zoom).toBeGreaterThan(2);
    expect(focus.zoom).toBeLessThanOrEqual(3);
    expect(focus.panX).toBeCloseTo(CANVAS_W / 2 - safezoneCenterX * focus.zoom, 4);
    expect(focus.panY).toBeCloseTo(CANVAS_H / 2 - safezoneCenterY * focus.zoom, 4);
  });

  it("uses the back safezone when focusing the back view", () => {
    const backSafezone = getSafezoneForSide("back");
    const focus = getViewportTransform("focus", "back");
    const safezoneCenterY = backSafezone.y + backSafezone.height / 2;

    expect(focus.panY).toBeCloseTo(CANVAS_H / 2 - safezoneCenterY * focus.zoom, 4);
    expect(focus.panY).toBeLessThan(getViewportTransform("focus", "front").panY);
  });

  it("describes the safe-zone view as the larger detailed editing mode", () => {
    const focus = getViewportCopy("focus");
    const mockup = getViewportCopy("mockup");

    expect(focus.canvasMaxWidth).toBeGreaterThan(mockup.canvasMaxWidth);
    expect(focus.toggleLabel).toMatch(/show full mockup/i);
    expect(focus.helper).toMatch(/safe zone fills the canvas/i);
    expect(mockup.toggleLabel).toMatch(/focus safe zone/i);
  });
});
