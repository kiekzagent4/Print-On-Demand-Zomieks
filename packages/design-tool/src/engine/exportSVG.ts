/* ------------------------------------------------------------------ *
 *  exportSVG — Converts canvas design objects to SVG markup           *
 *                                                                      *
 *  Produces lossless vector output for text-heavy designs,            *
 *  avoiding pixel compression. Images are embedded as base64.         *
 * ------------------------------------------------------------------ */

import type { DesignObject, TextObject, ImageObject, ShapeObject, Fill } from "./types";
import { isGradientFill, isPatternFill } from "./types";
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

function applyTextTransform(text: string, transform?: TextObject["textTransform"]): string {
  if (!transform || transform === "none") return text;
  switch (transform) {
    case "uppercase": return text.toUpperCase();
    case "lowercase": return text.toLowerCase();
    case "capitalize": return text.replace(/\b\w/g, (c) => c.toUpperCase());
    default: return text;
  }
}

function renderTextSVG(obj: TextObject): string {
  const displayText = applyTextTransform(obj.text, obj.textTransform);
  const lines = displayText.split("\n");
  const lineHeight = obj.fontSize * (obj.lineHeight ?? 1.25);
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
    parts.push(`    <textPath href="#${pathId}" startOffset="50%">${escapeXml(displayText)}</textPath>`);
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

function fillToSvg(fill: Fill, objId: string, defs: string[]): string {
  if (isPatternFill(fill)) return escapeXml(fill.foreground);
  if (!isGradientFill(fill)) return escapeXml(fill);
  const id = `grad-${objId}`;
  if (fill.type === "radial") {
    const stops = fill.stops.map(s => `<stop offset="${s.offset}" stop-color="${escapeXml(s.color)}" />`).join("");
    defs.push(`<radialGradient id="${id}">${stops}</radialGradient>`);
  } else {
    const angle = (fill.angle * Math.PI) / 180;
    const x1 = 50 - Math.cos(angle) * 50;
    const y1 = 50 - Math.sin(angle) * 50;
    const x2 = 50 + Math.cos(angle) * 50;
    const y2 = 50 + Math.sin(angle) * 50;
    const stops = fill.stops.map(s => `<stop offset="${s.offset}" stop-color="${escapeXml(s.color)}" />`).join("");
    defs.push(`<linearGradient id="${id}" x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%">${stops}</linearGradient>`);
  }
  return `url(#${id})`;
}

function renderShapeSVG(obj: ShapeObject): string {
  const transform = buildTransform(obj);
  const hw = obj.width / 2;
  const hh = obj.height / 2;
  const defs: string[] = [];
  const fillRef = fillToSvg(obj.fill, obj.id, defs);
  const strokeAttr = obj.stroke && obj.strokeWidth > 0
    ? ` stroke="${escapeXml(obj.stroke)}" stroke-width="${obj.strokeWidth}"`
    : "";
  const opacityAttr = obj.opacity < 1 ? ` opacity="${obj.opacity}"` : "";

  let shapeMarkup = "";
  switch (obj.shapeType) {
    case "rectangle":
      shapeMarkup = obj.cornerRadius > 0
        ? `<rect x="${-hw}" y="${-hh}" width="${obj.width}" height="${obj.height}" rx="${obj.cornerRadius}" fill="${fillRef}"${strokeAttr} />`
        : `<rect x="${-hw}" y="${-hh}" width="${obj.width}" height="${obj.height}" fill="${fillRef}"${strokeAttr} />`;
      break;
    case "circle":
      shapeMarkup = `<ellipse cx="0" cy="0" rx="${hw}" ry="${hh}" fill="${fillRef}"${strokeAttr} />`;
      break;
    case "triangle":
      shapeMarkup = `<polygon points="0,${-hh} ${hw},${hh} ${-hw},${hh}" fill="${fillRef}"${strokeAttr} />`;
      break;
    case "diamond":
      shapeMarkup = `<polygon points="0,${-hh} ${hw},0 0,${hh} ${-hw},0" fill="${fillRef}"${strokeAttr} />`;
      break;
    case "star": {
      const pts = obj.points || 5;
      const outerR = Math.min(hw, hh);
      const innerR = outerR * 0.4;
      const points: string[] = [];
      for (let i = 0; i < pts * 2; i++) {
        const angle = (Math.PI * i) / pts - Math.PI / 2;
        const r = i % 2 === 0 ? outerR : innerR;
        points.push(`${Math.cos(angle) * r},${Math.sin(angle) * r}`);
      }
      shapeMarkup = `<polygon points="${points.join(" ")}" fill="${fillRef}"${strokeAttr} />`;
      break;
    }
    case "hexagon": {
      const points: string[] = [];
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI * 2 * i) / 6 - Math.PI / 2;
        points.push(`${Math.cos(angle) * hw},${Math.sin(angle) * hh}`);
      }
      shapeMarkup = `<polygon points="${points.join(" ")}" fill="${fillRef}"${strokeAttr} />`;
      break;
    }
    case "line":
    case "arrow": {
      const lineStroke = obj.stroke && obj.strokeWidth > 0 ? escapeXml(obj.stroke) : fillRef;
      const lw = obj.strokeWidth || 3;
      shapeMarkup = `<line x1="${-hw}" y1="0" x2="${hw}" y2="0" stroke="${lineStroke}" stroke-width="${lw}" />`;
      break;
    }
    default:
      shapeMarkup = `<rect x="${-hw}" y="${-hh}" width="${obj.width}" height="${obj.height}" fill="${fillRef}"${strokeAttr} />`;
  }

  const defsStr = defs.length > 0 ? `<defs>${defs.join("")}</defs>` : "";
  return `<g transform="${transform}"${opacityAttr}>${defsStr}${shapeMarkup}</g>`;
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
    } else if (obj.type === "shape") {
      parts.push(renderShapeSVG(obj as ShapeObject));
    }
  }

  parts.push(`</svg>`);
  return parts.join("\n");
}
