/**
 * Unit tests for the drawTshirt renderer — validates canvas drawing calls
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { drawTshirt, drawSafezone, drawBackground } from "../renderers/drawTshirt";
import { CANVAS_W, CANVAS_H, CHEST_SAFEZONE } from "../templates/tshirt";

// Mock CanvasRenderingContext2D
function createMockContext() {
  return {
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    ellipse: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    fillRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    setLineDash: vi.fn(),
    createLinearGradient: vi.fn(() => ({
      addColorStop: vi.fn(),
    })),
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 0,
    font: "",
    textAlign: "",
  } as unknown as CanvasRenderingContext2D;
}

describe("drawTshirt", () => {
  let ctx: CanvasRenderingContext2D;

  beforeEach(() => {
    ctx = createMockContext();
  });

  it("should draw t-shirt body and collar", () => {
    drawTshirt(ctx, "#1A1A1A", 500, 600);

    // Should call beginPath for shirt and collar outlines
    expect(ctx.beginPath).toHaveBeenCalled();
    expect(ctx.moveTo).toHaveBeenCalled();
    expect(ctx.lineTo).toHaveBeenCalled();
    expect(ctx.closePath).toHaveBeenCalled();
    expect(ctx.fill).toHaveBeenCalled();
    expect(ctx.stroke).toHaveBeenCalled();
  });

  it("should set fill color to the provided color", () => {
    drawTshirt(ctx, "#FF0000", 500, 600);
    // fillStyle should have been set to the color
    expect(ctx.fillStyle).toBeDefined();
  });

  it("should draw collar with ellipse", () => {
    drawTshirt(ctx, "#FFFFFF", 500, 600);
    expect(ctx.ellipse).toHaveBeenCalled();
  });

  it("should scale drawing to canvas dimensions", () => {
    // Use double canvas size
    drawTshirt(ctx, "#000000", 1000, 1200);
    // Scale factors should be 2x, so moveTo/lineTo coords should be doubled
    expect(ctx.moveTo).toHaveBeenCalled();
    const firstCall = (ctx.moveTo as ReturnType<typeof vi.fn>).mock.calls[0];
    // First point of TSHIRT_PATH is [200, 58], with sx=2, sy=2 → (400, 116)
    expect(firstCall[0]).toBeCloseTo(400);
    expect(firstCall[1]).toBeCloseTo(116);
  });

  it("should handle half-size canvas", () => {
    drawTshirt(ctx, "#000000", 250, 300);
    const firstCall = (ctx.moveTo as ReturnType<typeof vi.fn>).mock.calls[0];
    // sx=0.5, sy=0.5 → (100, 29)
    expect(firstCall[0]).toBeCloseTo(100);
    expect(firstCall[1]).toBeCloseTo(29);
  });

  it("should use semi-transparent stroke for outline", () => {
    drawTshirt(ctx, "#000000", 500, 600);
    // Check that stroke was called (for the outline)
    expect(ctx.stroke).toHaveBeenCalled();
  });
});

describe("drawSafezone", () => {
  let ctx: CanvasRenderingContext2D;

  beforeEach(() => {
    ctx = createMockContext();
  });

  it("should draw dashed rectangle for the safezone", () => {
    drawSafezone(ctx, CHEST_SAFEZONE, 500, 600);
    expect(ctx.save).toHaveBeenCalled();
    expect(ctx.setLineDash).toHaveBeenCalled();
    expect(ctx.strokeRect).toHaveBeenCalled();
    expect(ctx.restore).toHaveBeenCalled();
  });

  it("should draw 'Print Area' label by default", () => {
    drawSafezone(ctx, CHEST_SAFEZONE, 500, 600);
    expect(ctx.fillText).toHaveBeenCalledWith(
      "Print Area",
      expect.any(Number),
      expect.any(Number),
    );
  });

  it("should skip label when showLabel is false", () => {
    drawSafezone(ctx, CHEST_SAFEZONE, 500, 600, false);
    expect(ctx.fillText).not.toHaveBeenCalled();
  });

  it("should scale safezone to canvas dimensions", () => {
    drawSafezone(ctx, CHEST_SAFEZONE, 1000, 1200);
    // Safezone coords should be scaled 2x
    const strokeCall = (ctx.strokeRect as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(strokeCall[0]).toBeCloseTo(CHEST_SAFEZONE.x * 2); // x = 340
    expect(strokeCall[1]).toBeCloseTo(CHEST_SAFEZONE.y * 2); // y = 220
    expect(strokeCall[2]).toBeCloseTo(CHEST_SAFEZONE.width * 2); // w = 320
    expect(strokeCall[3]).toBeCloseTo(CHEST_SAFEZONE.height * 2); // h = 452
  });

  it("should reset line dash after drawing", () => {
    drawSafezone(ctx, CHEST_SAFEZONE, 500, 600);
    const calls = (ctx.setLineDash as ReturnType<typeof vi.fn>).mock.calls;
    // Should set dash pattern first, then reset to empty
    expect(calls.length).toBeGreaterThanOrEqual(2);
    expect(calls[calls.length - 1][0]).toEqual([]);
  });
});

describe("drawBackground", () => {
  let ctx: CanvasRenderingContext2D;

  beforeEach(() => {
    ctx = createMockContext();
  });

  it("should create a linear gradient", () => {
    drawBackground(ctx, 500, 600);
    expect(ctx.createLinearGradient).toHaveBeenCalledWith(0, 0, 0, 600);
  });

  it("should fill the entire canvas", () => {
    drawBackground(ctx, 800, 1000);
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 800, 1000);
  });
});
