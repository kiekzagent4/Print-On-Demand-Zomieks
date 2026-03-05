/* ------------------------------------------------------------------ *
 *  exportSVG — Converts canvas design objects to SVG markup           *
 *                                                                      *
 *  Produces lossless vector output for text-heavy designs,            *
 *  avoiding pixel compression. Images are embedded as base64.         *
 * ------------------------------------------------------------------ */

import type { DesignObject, TextObject, ImageObject } from "./types";
import { CHEST_SAFEZONE } from "../templates/tshirt";

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

function renderTextSVG(obj: TextObject): string {
  const lines = obj.text.split("\n");
  const lineHeight = obj.fontSize * 1.25;
  const totalHeight = lines.length * lineHeight;
  let startY = -totalHeight / 2 + lineHeight / 2;

  let anchor = "middle";
  if (obj.textAlign === "left") anchor = "start";
  else if (obj.textAlign === "right") anchor = "end";

  let alignX = 0;
  if (obj.textAlign === "left") alignX = -obj.width / 2;
  else if (obj.textAlign === "right") alignX = obj.width / 2;

  const transform = buildTransform(obj);
  const parts: string[] = [];

  // Curved text via textPath
  if (obj.arcRadius && obj.arcRadius !== 0) {
    const pathId = `arc-${obj.id}`;
    const radius = Math.abs(obj.arcRadius);
    const clockwise = obj.arcRadius > 0;
    // SVG arc path
    const sweep = clockwise ? 0 : 1;
    const d = clockwise
      ? `M ${-radius},0 A ${radius},${radius} 0 0,${sweep} ${radius},0`
      : `M ${-radius},0 A ${radius},${radius} 0 0,${sweep} ${radius},0`;

    parts.push(`<g transform="${transform}">`);
    parts.push(`  <defs><path id="${pathId}" d="${d}" /></defs>`);
    parts.push(`  <text font-family="${escapeXml(obj.fontFamily)}" font-size="${obj.fontSize}" font-weight="${obj.fontWeight}" font-style="${obj.fontStyle}" fill="${escapeXml(obj.fill)}" text-anchor="${anchor}">`);
    parts.push(`    <textPath href="#${pathId}" startOffset="50%">${escapeXml(obj.text)}</textPath>`);
    parts.push(`  </text>`);
    parts.push(`</g>`);
    return parts.join("\n");
  }

  // Straight text
  parts.push(`<g transform="${transform}">`);

  // Outline filter
  if (obj.outline) {
    const filterId = `outline-${obj.id}`;
    parts.push(`  <defs><filter id="${filterId}"><feMorphology operator="dilate" radius="${obj.outline.width / 2}" in="SourceAlpha" result="dilated"/><feFlood flood-color="${escapeXml(obj.outline.color)}" result="color"/><feComposite in="color" in2="dilated" operator="in" result="outline"/><feMerge><feMergeNode in="outline"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`);
  }

  for (const line of lines) {
    const attrs = [
      `x="${alignX}"`,
      `y="${startY}"`,
      `font-family="${escapeXml(obj.fontFamily)}"`,
      `font-size="${obj.fontSize}"`,
      `font-weight="${obj.fontWeight}"`,
      `font-style="${obj.fontStyle}"`,
      `fill="${escapeXml(obj.fill)}"`,
      `text-anchor="${anchor}"`,
      `dominant-baseline="central"`,
    ];

    if (obj.letterSpacing) {
      attrs.push(`letter-spacing="${obj.letterSpacing}"`);
    }

    if (obj.shadow) {
      // Use a simple SVG filter for drop shadow
      const shadowId = `shadow-${obj.id}`;
      parts.push(`  <defs><filter id="${shadowId}"><feDropShadow dx="${obj.shadow.offsetX}" dy="${obj.shadow.offsetY}" stdDeviation="${obj.shadow.blur}" flood-color="${escapeXml(obj.shadow.color)}" /></filter></defs>`);
      attrs.push(`filter="url(#${shadowId})"`);
    }

    if (obj.outline) {
      // Draw outline as stroke
      parts.push(`  <text ${attrs.join(" ")} stroke="${escapeXml(obj.outline.color)}" stroke-width="${obj.outline.width}" stroke-linejoin="round">${escapeXml(line)}</text>`);
    }

    parts.push(`  <text ${attrs.join(" ")}>${escapeXml(line)}</text>`);

    startY += lineHeight;
  }

  parts.push(`</g>`);
  return parts.join("\n");
}

function renderImageSVG(obj: ImageObject): string {
  const transform = buildTransform(obj);
  const w = obj.width * obj.scaleX;
  const h = obj.height * obj.scaleY;
  return `<image transform="${transform}" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" href="${escapeXml(obj.src)}" />`;
}

function buildTransform(obj: DesignObject): string {
  const parts: string[] = [];
  parts.push(`translate(${obj.x}, ${obj.y})`);
  if (obj.rotation !== 0) {
    parts.push(`rotate(${radToDeg(obj.rotation)})`);
  }
  if (obj.type !== "image") {
    if (obj.scaleX !== 1 || obj.scaleY !== 1) {
      parts.push(`scale(${obj.scaleX}, ${obj.scaleY})`);
    }
  }
  return parts.join(" ");
}

/**
 * Convert an array of design objects into an SVG string.
 * The SVG viewport matches the chest safezone dimensions.
 */
export function exportToSVG(objects: DesignObject[]): string {
  const sz = CHEST_SAFEZONE;
  const sorted = [...objects]
    .filter((o) => o.visible)
    .sort((a, b) => a.zIndex - b.zIndex);

  const parts: string[] = [];
  parts.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${sz.x} ${sz.y} ${sz.width} ${sz.height}" width="${sz.width}" height="${sz.height}">`);

  for (const obj of sorted) {
    if (obj.type === "text") {
      parts.push(renderTextSVG(obj as TextObject));
    } else if (obj.type === "image") {
      parts.push(renderImageSVG(obj as ImageObject));
    }
  }

  parts.push(`</svg>`);
  return parts.join("\n");
}
