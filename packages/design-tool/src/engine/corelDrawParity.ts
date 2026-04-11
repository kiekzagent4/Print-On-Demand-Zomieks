/* ------------------------------------------------------------------ *
 *  CorelDRAW Parity Utilities — Phase 1 features                      *
 *  Items: 6 (paragraph text), 8 (rich text), 11 (eyedropper),        *
 *  16 (rotation pivot), 24 (zoom to cursor — already done)            *
 * ------------------------------------------------------------------ */

/* ================================================================== *
 *  ITEM 6: Paragraph Text Word Wrapping                                *
 * ================================================================== */

/**
 * Word-wrap text to fit within a given pixel width.
 * Returns an array of lines that fit within the frame.
 */
export function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  fontSize: number,
  fontFamily: string,
  fontWeight: string,
  fontStyle: string,
  letterSpacing = 0,
): { lines: string[]; overflow: boolean; totalHeight: number } {
  ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;
  if (letterSpacing) (ctx as any).letterSpacing = `${letterSpacing}px`;

  const paragraphs = text.split("\n");
  const lines: string[] = [];
  const lineHeight = fontSize * 1.25;

  for (const para of paragraphs) {
    if (para.trim() === "") {
      lines.push("");
      continue;
    }

    const words = para.split(/\s+/);
    let currentLine = "";

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      const metrics = ctx.measureText(testLine);

      if (metrics.width > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine);
  }

  const totalHeight = lines.length * lineHeight;
  return { lines, overflow: false, totalHeight };
}

/**
 * Check if wrapped text overflows a text frame.
 */
export function checkTextFrameOverflow(
  ctx: CanvasRenderingContext2D,
  text: string,
  frameWidth: number,
  frameHeight: number,
  fontSize: number,
  fontFamily: string,
  fontWeight: string,
  fontStyle: string,
  lineHeight = 1.25,
): boolean {
  const { lines } = wrapText(ctx, text, frameWidth, fontSize, fontFamily, fontWeight, fontStyle);
  const totalHeight = lines.length * fontSize * lineHeight;
  return totalHeight > frameHeight;
}

/* ================================================================== *
 *  ITEM 8: Rich Text Run Rendering                                     *
 * ================================================================== */

export interface TextRun {
  start: number;
  end: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  fontSize?: number;
}

/**
 * Split text into styled segments based on rich text runs.
 * Returns segments in order with their formatting.
 */
export function splitIntoRuns(
  text: string,
  runs: TextRun[],
  defaultStyle: { bold: boolean; italic: boolean; color: string; fontSize: number },
): Array<{ text: string; bold: boolean; italic: boolean; color: string; fontSize: number }> {
  if (!runs || runs.length === 0) {
    return [{ text, ...defaultStyle }];
  }

  // Sort runs by start position
  const sorted = [...runs].sort((a, b) => a.start - b.start);
  const segments: Array<{ text: string; bold: boolean; italic: boolean; color: string; fontSize: number }> = [];
  let pos = 0;

  for (const run of sorted) {
    // Gap before this run (use default style)
    if (run.start > pos) {
      segments.push({
        text: text.slice(pos, run.start),
        ...defaultStyle,
      });
    }

    // The run itself
    const end = Math.min(run.end, text.length);
    segments.push({
      text: text.slice(run.start, end),
      bold: run.bold ?? defaultStyle.bold,
      italic: run.italic ?? defaultStyle.italic,
      color: run.color ?? defaultStyle.color,
      fontSize: run.fontSize ?? defaultStyle.fontSize,
    });
    pos = end;
  }

  // Remainder after last run
  if (pos < text.length) {
    segments.push({ text: text.slice(pos), ...defaultStyle });
  }

  return segments.filter((s) => s.text.length > 0);
}

/**
 * Render a line of rich text (multiple formatting runs) at a given Y position.
 * Returns the total width rendered.
 */
export function renderRichTextLine(
  ctx: CanvasRenderingContext2D,
  segments: Array<{ text: string; bold: boolean; italic: boolean; color: string; fontSize: number }>,
  x: number,
  y: number,
  align: "left" | "center" | "right" = "left",
): number {
  // Measure total width first for alignment
  let totalWidth = 0;
  for (const seg of segments) {
    const weight = seg.bold ? "bold" : "normal";
    const style = seg.italic ? "italic" : "normal";
    ctx.font = `${style} ${weight} ${seg.fontSize}px inherit`;
    totalWidth += ctx.measureText(seg.text).width;
  }

  // Calculate start X based on alignment
  let drawX = x;
  if (align === "center") drawX = x - totalWidth / 2;
  else if (align === "right") drawX = x - totalWidth;

  // Render each segment
  ctx.textAlign = "left";
  for (const seg of segments) {
    const weight = seg.bold ? "bold" : "normal";
    const style = seg.italic ? "italic" : "normal";
    ctx.font = `${style} ${weight} ${seg.fontSize}px inherit`;
    ctx.fillStyle = seg.color;
    ctx.fillText(seg.text, drawX, y);
    drawX += ctx.measureText(seg.text).width;
  }

  return totalWidth;
}

/* ================================================================== *
 *  ITEM 11: Eyedropper Color Sampling                                  *
 * ================================================================== */

/**
 * Sample the color at a specific pixel coordinate from a canvas.
 * Returns hex color string.
 */
export function sampleCanvasColor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
): string {
  try {
    const pixel = ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data;
    const r = pixel[0].toString(16).padStart(2, "0");
    const g = pixel[1].toString(16).padStart(2, "0");
    const b = pixel[2].toString(16).padStart(2, "0");
    return `#${r}${g}${b}`;
  } catch {
    return "#000000";
  }
}

/* ================================================================== *
 *  ITEM 16: Rotation Pivot Point                                       *
 * ================================================================== */

/**
 * Calculate the actual rotation transform with a custom pivot offset.
 * In CorelDRAW, users can drag the rotation center away from the object center.
 *
 * @param objX - Object center X
 * @param objY - Object center Y
 * @param pivotX - Pivot offset from center X (0 = center)
 * @param pivotY - Pivot offset from center Y (0 = center)
 * @param rotation - Rotation angle in radians
 */
export function applyPivotRotation(
  ctx: CanvasRenderingContext2D,
  objX: number,
  objY: number,
  pivotX: number,
  pivotY: number,
  rotation: number,
): void {
  if (pivotX === 0 && pivotY === 0) {
    // Standard rotation around center
    ctx.translate(objX, objY);
    ctx.rotate(rotation);
  } else {
    // Custom pivot: translate to pivot → rotate → translate back
    const px = objX + pivotX;
    const py = objY + pivotY;
    ctx.translate(px, py);
    ctx.rotate(rotation);
    ctx.translate(-pivotX, -pivotY);
  }
}

/**
 * Render the rotation pivot point indicator on canvas.
 * Shows a crosshair + circle at the pivot position.
 */
export function renderPivotIndicator(
  ctx: CanvasRenderingContext2D,
  objX: number,
  objY: number,
  pivotX: number,
  pivotY: number,
): void {
  const px = objX + pivotX;
  const py = objY + pivotY;
  const size = 6;

  ctx.save();
  ctx.strokeStyle = "#e11d48";
  ctx.lineWidth = 1;

  // Crosshair
  ctx.beginPath();
  ctx.moveTo(px - size, py);
  ctx.lineTo(px + size, py);
  ctx.moveTo(px, py - size);
  ctx.lineTo(px, py + size);
  ctx.stroke();

  // Circle
  ctx.beginPath();
  ctx.arc(px, py, size * 0.7, 0, Math.PI * 2);
  ctx.stroke();

  // Dashed line from object center to pivot
  if (pivotX !== 0 || pivotY !== 0) {
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(objX, objY);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}
