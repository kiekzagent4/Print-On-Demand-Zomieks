/**
 * Unit tests for the drawTshirt renderer — validates canvas drawing calls
 * Note: Polygon silhouette was removed; drawTshirt now does a solid color fill.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { drawTshirt, drawSafezone, drawBackground } from "../renderers/drawTshirt";
import { CHEST_SAFEZONE } from "../templates/tshirt";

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

  it("should fill the canvas with the provided color", () => {
    drawTshirt(ctx, "#1A1A1A", 500, 600);
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 500, 600);
    expect(ctx.fillStyle).toBe("#1A1A1A");
  });

  it("should set fill color to the provided color", () => {
    drawTshirt(ctx, "#FF0000", 500, 600);
    expect(ctx.fillStyle).toBe("#FF0000");
  });

  it("should fill at the given canvas dimensions", () => {
    drawTshirt(ctx, "#000000", 1000, 1200);
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 1000, 1200);
  });

  it("should handle half-size canvas", () => {
    drawTshirt(ctx, "#000000", 250, 300);
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 250, 300);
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
    const strokeCall = (ctx.strokeRect as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(strokeCall[0]).toBeCloseTo(CHEST_SAFEZONE.x * 2);
    expect(strokeCall[1]).toBeCloseTo(CHEST_SAFEZONE.y * 2);
    expect(strokeCall[2]).toBeCloseTo(CHEST_SAFEZONE.width * 2);
    expect(strokeCall[3]).toBeCloseTo(CHEST_SAFEZONE.height * 2);
  });

  it("should reset line dash after drawing", () => {
    drawSafezone(ctx, CHEST_SAFEZONE, 500, 600);
    const calls = (ctx.setLineDash as ReturnType<typeof vi.fn>).mock.calls;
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
