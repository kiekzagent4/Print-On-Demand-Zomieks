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

    expect(focus.zoom).toBeGreaterThan(1.0);
    expect(focus.zoom).toBeLessThanOrEqual(3);
    // The entire safezone (including label above) should fit within the canvas
    const sz = CHEST_SAFEZONE;
    const topInCanvas = (sz.y - 28) * focus.zoom + focus.panY;
    const bottomInCanvas = (sz.y + sz.height) * focus.zoom + focus.panY;
    expect(topInCanvas).toBeGreaterThanOrEqual(0);
    expect(bottomInCanvas).toBeLessThanOrEqual(CANVAS_H);
    // X should be centered
    const safezoneCenterX = sz.x + sz.width / 2;
    expect(focus.panX).toBeCloseTo(CANVAS_W / 2 - safezoneCenterX * focus.zoom, 4);
  });

  it("uses the back safezone when focusing the back view", () => {
    const focus = getViewportTransform("focus", "back");
    const backSafezone = getSafezoneForSide("back");

    // Back safezone bottom should also be fully visible
    const bottomInCanvas = (backSafezone.y + backSafezone.height) * focus.zoom + focus.panY;
    expect(bottomInCanvas).toBeLessThanOrEqual(CANVAS_H);
    // Back has a lower y position, so panY should differ from front
    expect(focus.panY).not.toEqual(getViewportTransform("focus", "front").panY);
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
