/* ------------------------------------------------------------------ *
 *  MockupPreview — read-only t-shirt + design thumbnail               *
 *  Uses raw Canvas 2D (not Fabric) to stay lightweight in product     *
 *  listings where we just need a static image overlay.                *
 * ------------------------------------------------------------------ */

import { useEffect, useRef, useState } from "react";
import { CANVAS_W, CANVAS_H, CHEST_SAFEZONE } from "../templates/tshirt";
import { drawBackground, drawTshirt } from "../renderers/drawTshirt";

type MockupPreviewProps = {
  /** URL of the design image to overlay on the chest area. */
  designImageUrl: string | null;
  /** T-shirt hex colour. Defaults to white. */
  tshirtColor?: string;
  /** Rendered width in CSS pixels. Height scales proportionally. */
  width?: number;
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

export function MockupPreview({
  designImageUrl,
  tshirtColor = "#FFFFFF",
  width = 180,
}: MockupPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null!);
  const [img, setImg] = useState<HTMLImageElement | null>(null);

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

    ctx.clearRect(0, 0, w, h);
    drawBackground(ctx, w, h);
    drawTshirt(ctx, tshirtColor, w, h);

    if (img) {
      const dx = CHEST_SAFEZONE.x * sx;
      const dy = CHEST_SAFEZONE.y * sy;
      const dw = CHEST_SAFEZONE.width * sx;
      const dh = CHEST_SAFEZONE.height * sy;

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

      ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
    }
  }, [tshirtColor, img]);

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
        boxShadow: "0 2px 10px rgba(43, 73, 168, 0.08)",
      }}
    />
  );
}
