/* ------------------------------------------------------------------ *
 *  MockupPreview — read-only mockup + design thumbnail                *
 *  Uses raw Canvas 2D (not Fabric) to stay lightweight in product     *
 *  listings. Renders admin-uploaded mockup images as background.      *
 * ------------------------------------------------------------------ */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CANVAS_W,
  CANVAS_H,
  TSHIRT_PATH,
  COLLAR,
  getSafezoneForSide,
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

// Inject shimmer keyframe once
let _shimmerInjected = false;
function ensureShimmerAnimation() {
  if (_shimmerInjected || typeof document === "undefined") return;
  _shimmerInjected = true;
  const style = document.createElement("style");
  style.textContent = `@keyframes shimmer{0%{background-position:200% 0}to{background-position:-200% 0}}`;
  document.head.appendChild(style);
}

export function MockupPreview({
  designImageUrl,
  tshirtColor = "#FFFFFF",
  width = 180,
  sideView = "front",
  safezone: customSafezone,
  mockupImageUrl,
}: MockupPreviewProps) {
  ensureShimmerAnimation();
  const canvasRef = useRef<HTMLCanvasElement>(null!);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [mockupImg, setMockupImg] = useState<HTMLImageElement | null>(null);
  const [loading, setLoading] = useState(true);

  // Load both images in parallel when URLs change
  useEffect(() => {
    let cancelled = false;
    const cleanups: Array<() => void> = [];

    const designReady = !designImageUrl;
    const mockupReady = !mockupImageUrl;

    // If both are already null, we're "loaded" immediately
    if (designReady && mockupReady) {
      setImg(null);
      setMockupImg(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    let doneCount = 0;
    const totalExpected = (designImageUrl ? 1 : 0) + (mockupImageUrl ? 1 : 0);
    const checkDone = () => { if (++doneCount >= totalExpected && !cancelled) setLoading(false); };

    if (designImageUrl) {
      cleanups.push(loadImage(
        designImageUrl,
        (image) => { if (!cancelled) { setImg(image); checkDone(); } },
        () => { if (!cancelled) { setImg(null); checkDone(); } },
      ));
    } else {
      setImg(null);
    }

    if (mockupImageUrl) {
      cleanups.push(loadImage(
        mockupImageUrl,
        (image) => { if (!cancelled) { setMockupImg(image); checkDone(); } },
        () => { if (!cancelled) { setMockupImg(null); checkDone(); } },
      ));
    } else {
      setMockupImg(null);
    }

    return () => {
      cancelled = true;
      cleanups.forEach((c) => c());
    };
  }, [designImageUrl, mockupImageUrl]);

  // Shared paint function — used by both useEffect and immediate paint
  const paint = useCallback((designImg: HTMLImageElement | null, bgImg: HTMLImageElement | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const sx = w / CANVAS_W;
    const sy = h / CANVAS_H;

    ctx.fillStyle = "#edeff1";
    ctx.fillRect(0, 0, w, h);

    const safezone = customSafezone ?? getSafezoneForSide(sideView);

    if (bgImg) {
      const mw = bgImg.naturalWidth;
      const mh = bgImg.naturalHeight;
      const scale = Math.max(w / mw, h / mh);
      const dw = mw * scale;
      const dh = mh * scale;
      const dx = (w - dw) / 2;
      const dy = (h - dh) / 2;
      ctx.drawImage(bgImg, dx, dy, dw, dh);
    } else {
      const [first, ...rest] = TSHIRT_PATH;
      ctx.beginPath();
      ctx.moveTo(first[0] * sx, first[1] * sy);
      for (const [px, py] of rest) ctx.lineTo(px * sx, py * sy);
      ctx.closePath();
      ctx.fillStyle = tshirtColor;
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.10)";
      ctx.lineWidth = 1.5 * Math.min(sx, sy);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(COLLAR.cx * sx, COLLAR.cy * sy, COLLAR.rx * sx, COLLAR.ry * sy, 0, 0, Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = "#f5f8ff";
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.15)";
      ctx.lineWidth = 1.2 * Math.min(sx, sy);
      ctx.stroke();
    }

    if (designImg) {
      const dx = safezone.x * sx;
      const dy = safezone.y * sy;
      const dw = safezone.width * sx;
      const dh = safezone.height * sy;

      const imgRatio = designImg.naturalWidth / designImg.naturalHeight;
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
      ctx.drawImage(designImg, offsetX, offsetY, drawW, drawH);
    }
  }, [sideView, tshirtColor, customSafezone]);

  // Paint immediately when no mockup image (show t-shirt silhouette right away)
  useEffect(() => {
    if (!mockupImageUrl) {
      paint(null, null);
    }
  }, [mockupImageUrl, paint]);

  // Repaint whenever images change
  useEffect(() => {
    paint(img, mockupImg);
  }, [img, mockupImg, paint]);

  const height = Math.round(width * (CANVAS_H / CANVAS_W));

  return (
    <div style={{ position: "relative", width, height, borderRadius: 10, overflow: "hidden" }}>
      {loading && (
        <div style={{
          position: "absolute", inset: 0, zIndex: 1,
          background: "linear-gradient(110deg, #edeff1 30%, #f5f6f8 50%, #edeff1 70%)",
          backgroundSize: "200% 100%",
          animation: "shimmer 1.4s ease-in-out infinite",
          borderRadius: 10,
        }} />
      )}
      <canvas
        ref={canvasRef}
        width={CANVAS_W}
        height={CANVAS_H}
        style={{
          width,
          height,
          borderRadius: 10,
          boxShadow: "0 2px 12px rgba(43, 73, 168, 0.10)",
          opacity: loading ? 0 : 1,
          transition: "opacity 0.25s ease-in",
        }}
      />
    </div>
  );
}
