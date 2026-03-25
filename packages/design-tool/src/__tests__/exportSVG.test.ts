/**
 * Unit tests for engine/exportSVG.ts — SVG export
 */
import { describe, it, expect } from "vitest";
import { exportToSVG } from "../engine/exportSVG";
import type { TextObject, ImageObject, DesignObject } from "../engine/types";
import { CHEST_SAFEZONE } from "../templates/tshirt";

function makeTextObj(overrides: Partial<TextObject> = {}): TextObject {
  return {
    id: "text-1",
    type: "text",
    x: 250,
    y: 220,
    width: 100,
    height: 30,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    zIndex: 1,
    visible: true,
    locked: false,
    opacity: 1,
    text: "Hello",
    fontFamily: "Inter",
    fontSize: 24,
    fill: "#000000",
    fontWeight: "normal",
    fontStyle: "normal",
    letterSpacing: 0,
    shadow: null,
    outline: null,
    textAlign: "center",
    arcRadius: 0,
    ...overrides,
  };
}

function makeImageObj(overrides: Partial<ImageObject> = {}): ImageObject {
  return {
    id: "img-1",
    type: "image",
    x: 250,
    y: 220,
    width: 80,
    height: 80,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    zIndex: 0,
    visible: true,
    locked: false,
    opacity: 1,
    src: "data:image/png;base64,iVBOR",
    bitmap: null,
    imageElement: null,
    naturalWidth: 200,
    naturalHeight: 200,
    ...overrides,
  };
}

describe("exportToSVG", () => {
  it("should produce valid SVG with XML declaration", () => {
    const svg = exportToSVG([]);
    expect(svg).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(svg).toContain("<svg");
    expect(svg).toContain("</svg>");
  });

  it("should use CHEST_SAFEZONE for viewBox", () => {
    const svg = exportToSVG([]);
    const sz = CHEST_SAFEZONE;
    expect(svg).toContain(`viewBox="${sz.x} ${sz.y} ${sz.width} ${sz.height}"`);
    expect(svg).toContain(`width="${sz.width}"`);
    expect(svg).toContain(`height="${sz.height}"`);
  });

  it("should render text objects", () => {
    const textObj = makeTextObj({ text: "Test Design" });
    const svg = exportToSVG([textObj]);
    expect(svg).toContain("Test Design");
    expect(svg).toContain('font-family="Inter"');
    expect(svg).toContain('font-size="24"');
    expect(svg).toContain('fill="#000000"');
  });

  it("should render image objects", () => {
    const imgObj = makeImageObj();
    const svg = exportToSVG([imgObj]);
    expect(svg).toContain("<image");
    expect(svg).toContain("data:image/png;base64,iVBOR");
  });

  it("should filter out invisible objects", () => {
    const hiddenText = makeTextObj({ text: "Hidden", visible: false });
    const visibleText = makeTextObj({ id: "text-2", text: "Visible", visible: true });
    const svg = exportToSVG([hiddenText, visibleText]);
    expect(svg).not.toContain("Hidden");
    expect(svg).toContain("Visible");
  });

  it("should sort objects by zIndex (low to high)", () => {
    const top = makeTextObj({ id: "top", text: "TopText", zIndex: 10 });
    const bottom = makeTextObj({ id: "bottom", text: "BottomText", zIndex: 1 });
    const svg = exportToSVG([top, bottom]);
    const bottomIdx = svg.indexOf("BottomText");
    const topIdx = svg.indexOf("TopText");
    // Bottom should come before top in SVG (lower zIndex = rendered first)
    expect(bottomIdx).toBeLessThan(topIdx);
  });

  it("should escape special XML characters in text", () => {
    const textObj = makeTextObj({ text: 'Hello <World> & "Everyone"' });
    const svg = exportToSVG([textObj]);
    expect(svg).toContain("&lt;World&gt;");
    expect(svg).toContain("&amp;");
    expect(svg).toContain("&quot;Everyone&quot;");
  });

  it("should handle text alignment", () => {
    const leftAligned = makeTextObj({ textAlign: "left" });
    const svg = exportToSVG([leftAligned]);
    expect(svg).toContain('text-anchor="start"');
  });

  it("should handle right text alignment", () => {
    const rightAligned = makeTextObj({ textAlign: "right" });
    const svg = exportToSVG([rightAligned]);
    expect(svg).toContain('text-anchor="end"');
  });

  it("should include rotation transform when rotation is non-zero", () => {
    const rotated = makeTextObj({ rotation: Math.PI / 4 });
    const svg = exportToSVG([rotated]);
    expect(svg).toContain("rotate(");
  });

  it("should not include rotation transform when rotation is zero", () => {
    const noRotation = makeTextObj({ rotation: 0 });
    const svg = exportToSVG([noRotation]);
    expect(svg).not.toContain("rotate(");
  });

  it("should handle curved text with arcRadius", () => {
    const curved = makeTextObj({ arcRadius: 150 });
    const svg = exportToSVG([curved]);
    expect(svg).toContain("textPath");
    expect(svg).toContain("arc-text-1");
  });

  it("should handle negative arcRadius (curve down)", () => {
    const curved = makeTextObj({ arcRadius: -150 });
    const svg = exportToSVG([curved]);
    expect(svg).toContain("textPath");
  });

  it("should include shadow filter when text has shadow", () => {
    const withShadow = makeTextObj({
      shadow: { offsetX: 2, offsetY: 2, blur: 4, color: "#000" },
    });
    const svg = exportToSVG([withShadow]);
    expect(svg).toContain("feDropShadow");
    expect(svg).toContain("filter=");
  });

  it("should include outline when text has outline", () => {
    const withOutline = makeTextObj({
      outline: { width: 2, color: "#FF0000" },
    });
    const svg = exportToSVG([withOutline]);
    expect(svg).toContain("stroke=");
    expect(svg).toContain("#FF0000");
  });

  it("should handle letter spacing", () => {
    const spaced = makeTextObj({ letterSpacing: 2 });
    const svg = exportToSVG([spaced]);
    expect(svg).toContain('letter-spacing="2"');
  });

  it("should handle multiline text", () => {
    const multiline = makeTextObj({ text: "Line 1\nLine 2\nLine 3" });
    const svg = exportToSVG([multiline]);
    expect(svg).toContain("Line 1");
    expect(svg).toContain("Line 2");
    expect(svg).toContain("Line 3");
  });

  it("should handle image with scale transform", () => {
    const imgObj = makeImageObj({ scaleX: 2, scaleY: 2 });
    const svg = exportToSVG([imgObj]);
    expect(svg).toContain("<image");
    // Image scaled width/height
    expect(svg).toContain('width="160"');
    expect(svg).toContain('height="160"');
  });

  it("should produce empty SVG for no visible objects", () => {
    const svg = exportToSVG([]);
    expect(svg).toContain("<svg");
    expect(svg).toContain("</svg>");
    // Only XML declaration, SVG open/close
    const lines = svg.split("\n");
    expect(lines.length).toBe(3); // XML, <svg>, </svg>
  });

  it("should handle mixed text and image objects", () => {
    const text = makeTextObj({ text: "Logo Text" });
    const img = makeImageObj();
    const svg = exportToSVG([text, img]);
    expect(svg).toContain("Logo Text");
    expect(svg).toContain("<image");
  });
});
