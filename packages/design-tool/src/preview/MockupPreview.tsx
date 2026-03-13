/* ------------------------------------------------------------------ *
 *  MockupPreview — read-only t-shirt + design thumbnail               *
 *  Uses raw Canvas 2D (not Fabric) to stay lightweight in product     *
 *  listings while still producing realistic mockup quality.           *
 * ------------------------------------------------------------------ */

import { useEffect, useRef, useState } from "react";
import {
  CANVAS_W,
  CANVAS_H,
  getSafezoneForSide,
  TSHIRT_PATH,
  COLLAR,
  type TshirtSide,
  type Rect,
} from "../templates/tshirt";

type MockupPreviewProps = {
  /** URL of the design image to overlay on the chest area. */
  designImageUrl: string | null;
  /** T-shirt hex colour. Defaults to white. */
  tshirtColor?: string;
  /** Rendered width in CSS pixels. Height scales proportionally. */
  width?: number;
  /** Garment side to render. Defaults to front. */
  sideView?: TshirtSide;
  /** Custom safezone override. Falls back to built-in constants if omitted. */
  safezone?: Rect | null;
  /** Admin-uploaded mockup image URL. When provided, renders photo instead of programmatic t-shirt. */
  mockupImageUrl?: string | null;
};

/**
 * Load an image from a URL.  If the initial load fails (common with
 * raw SVG data URIs that contain unencoded `<>` chars), fall back to
 * extracting the SVG source and wrapping it in a Blob URL which is
 * universally supported by `new Image()`.
 */
function loadImage(
  url: string,
  onSuccess: (img: HTMLImageElement) => void,
  onError: () => void,
): () => void {
  let objectUrl: string | null = null;

  const tryLoad = (src: string, fallback: boolean) => {
    const image = new Image();
    // Do NOT set crossOrigin if it is a same-origin or proxied request
    if (src.startsWith("http") && !src.includes(window.location.host)) {
      image.crossOrigin = "anonymous";
    }
    image.onload = () => onSuccess(image);
    image.onerror = () => {
      if (!fallback && url.startsWith("data:image/svg+xml")) {
        // Extract raw SVG from the data URI, decode, and re-wrap as a Blob URL
        try {
          const commaIdx = url.indexOf(",");
          const raw = url.substring(commaIdx + 1);
          const svgStr = decodeURIComponent(raw);
          const blob = new Blob([svgStr], { type: "image/svg+xml" });
          objectUrl = URL.createObjectURL(blob);
          tryLoad(objectUrl, true);
        } catch {
          onError();
        }
      } else {
        onError();
      }
    };
    image.src = src;
  };

  tryLoad(url, false);

  return () => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  };
}

/** Draw a realistic t-shirt with fabric shading, shadow, and collar depth. */
function drawRealisticTshirt(
  ctx: CanvasRenderingContext2D,
  color: string,
  w: number,
  h: number,
  sideView: TshirtSide,
): void {
  const sx = w / CANVAS_W;
  const sy = h / CANVAS_H;

  // Scale all path coordinates
  const scaledPath = TSHIRT_PATH.map(([px, py]): [number, number] => [px * sx, py * sy]);

  // Drop shadow
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.10)";
  ctx.shadowBlur = 14 * Math.min(sx, sy);
  ctx.shadowOffsetY = 5 * sy;
  ctx.beginPath();
  const [first, ...rest] = scaledPath;
  ctx.moveTo(first[0], first[1]);
  for (const [px, py] of rest) ctx.lineTo(px, py);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();

  // Clean fill
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  for (const [px, py] of rest) ctx.lineTo(px, py);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.08)";
  ctx.lineWidth = 1.2 * Math.min(sx, sy);
  ctx.stroke();

  // Fabric shading gradient
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  for (const [px, py] of rest) ctx.lineTo(px, py);
  ctx.closePath();
  ctx.clip();
  const fabricGrad = ctx.createRadialGradient(
    w / 2, h * 0.38, 20 * Math.min(sx, sy),
    w / 2, h * 0.38, w * 0.48,
  );
  fabricGrad.addColorStop(0, "rgba(255,255,255,0.06)");
  fabricGrad.addColorStop(0.5, "rgba(0,0,0,0.0)");
  fabricGrad.addColorStop(1, "rgba(0,0,0,0.04)");
  ctx.fillStyle = fabricGrad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  if (sideView === "front") {
    const cx = COLLAR.cx * sx;
    const cy = COLLAR.cy * sy;
    const rx = COLLAR.rx * sx;
    const ry = COLLAR.ry * sy;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.closePath();
    const collarGrad = ctx.createRadialGradient(cx, cy - 2 * sy, 3 * Math.min(sx, sy), cx, cy, rx);
    collarGrad.addColorStop(0, "#f0f4ff");
    collarGrad.addColorStop(1, "#e0e6f0");
    ctx.fillStyle = collarGrad;
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.12)";
    ctx.lineWidth = 1 * Math.min(sx, sy);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo((COLLAR.cx - COLLAR.rx) * sx, COLLAR.cy * sy);
    ctx.quadraticCurveTo(COLLAR.cx * sx, (COLLAR.cy - 10) * sy, (COLLAR.cx + COLLAR.rx) * sx, COLLAR.cy * sy);
    ctx.strokeStyle = "rgba(0,0,0,0.15)";
    ctx.lineWidth = 1 * Math.min(sx, sy);
    ctx.stroke();
  }
}

export function MockupPreview({
  designImageUrl,
  tshirtColor = "#FFFFFF",
  width = 180,
  sideView = "front",
  safezone: customSafezone,
  mockupImageUrl,
}: MockupPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null!);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [mockupImg, setMockupImg] = useState<HTMLImageElement | null>(null);

  // Load the design image when URL changes
  useEffect(() => {
    if (!designImageUrl) {
      setImg(null);
      return;
    }
    const cleanup = loadImage(
      designImageUrl,
      (image) => setImg(image),
      () => setImg(null),
    );
    return cleanup;
  }, [designImageUrl]);

  // Load the mockup background image when URL changes
  useEffect(() => {
    if (!mockupImageUrl) {
      setMockupImg(null);
      return;
    }
    const cleanup = loadImage(
      mockupImageUrl,
      (image) => setMockupImg(image),
      () => setMockupImg(null),
    );
    return cleanup;
  }, [mockupImageUrl]);

  // Paint
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const sx = w / CANVAS_W;
    const sy = h / CANVAS_H;

    // Studio background
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#f8faff");
    grad.addColorStop(0.5, "#f1f5ff");
    grad.addColorStop(1, "#e8eeff");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const safezone = customSafezone ?? getSafezoneForSide(sideView);

    // Draw mockup: prefer uploaded photo, fall back to programmatic t-shirt
    if (mockupImg) {
      const mw = mockupImg.naturalWidth;
      const mh = mockupImg.naturalHeight;
      const scale = Math.min(w / mw, h / mh);
      const dw = mw * scale;
      const dh = mh * scale;
      const dx = (w - dw) / 2;
      const dy = (h - dh) / 2;
      ctx.drawImage(mockupImg, dx, dy, dw, dh);
    } else {
      drawRealisticTshirt(ctx, tshirtColor, w, h, sideView);
    }

    if (img) {
      const dx = safezone.x * sx;
      const dy = safezone.y * sy;
      const dw = safezone.width * sx;
      const dh = safezone.height * sy;

      // Fit image within safezone preserving aspect ratio
      const imgRatio = img.naturalWidth / img.naturalHeight;
      const zoneRatio = dw / dh;
      let drawW = dw;
      let drawH = dh;
      if (imgRatio > zoneRatio) {
        drawH = dw / imgRatio;
      } else {
        drawW = dh * imgRatio;
      }
      const offsetX = dx + (dw - drawW) / 2;
      const offsetY = dy + (dh - drawH) / 2;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
    }
  }, [img, mockupImg, sideView, tshirtColor, customSafezone]);

  const height = Math.round(width * (CANVAS_H / CANVAS_W));

  return (
    <canvas
      ref={canvasRef}
      width={CANVAS_W}
      height={CANVAS_H}
      style={{
        width,
        height,
        borderRadius: 10,
        boxShadow: "0 2px 12px rgba(43, 73, 168, 0.10)",
      }}
    />
  );
}
