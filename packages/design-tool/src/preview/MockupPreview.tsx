/* ------------------------------------------------------------------ *
 *  MockupPreview — read-only mockup + design thumbnail                *
 *  Uses raw Canvas 2D (not Fabric) to stay lightweight in product     *
 *  listings. Renders admin-uploaded mockup images as background.      *
 * ------------------------------------------------------------------ */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CANVAS_W,
  CANVAS_H,
  getSafezoneForSide,
  type TshirtSide,
  type Rect,
} from "../templates/tshirt";

/* ---- IndexedDB mockup cache for instant re-display ---------------- */
const IDB_NAME = "zomieks-mockup-cache";
const IDB_STORE = "renders";
const IDB_VERSION = 1;
const IDB_MAX_ENTRIES = 50;

function openMockupCacheDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") { resolve(null); return; }
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

async function getCachedMockup(key: string): Promise<Blob | null> {
  const db = await openMockupCacheDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : null);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

async function setCachedMockup(key: string, blob: Blob): Promise<void> {
  const db = await openMockupCacheDB();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, "readwrite");
    const store = tx.objectStore(IDB_STORE);
    store.put(blob, key);
    // Evict oldest if too many entries
    const countReq = store.count();
    countReq.onsuccess = () => {
      if (countReq.result > IDB_MAX_ENTRIES) {
        const cursor = store.openCursor();
        let deleted = 0;
        const toDelete = countReq.result - IDB_MAX_ENTRIES;
        cursor.onsuccess = () => {
          const c = cursor.result;
          if (c && deleted < toDelete) { c.delete(); deleted++; c.continue(); }
        };
      }
    };
  } catch { /* ignore write failures */ }
}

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
  /** Bundle manifest for structured layer compositing. When provided, uses BundleCompositor for rendering. */
  bundleManifest?: import("../engine/BundleCompositor").BundleManifest | null;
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
  // HiDPI: scale canvas buffer for sharp rendering on retina displays
  const dpr = Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 3);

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

    // HiDPI: use DPR transform so we draw in logical 500×600 coords
    // while the pixel buffer is CANVAS_W*dpr × CANVAS_H*dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = "#edeff1";
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Safezone: use custom (admin-set, already in canvas coords) or default
    const safezone = customSafezone ?? getSafezoneForSide(sideView);

    if (bgImg) {
      // Stretch to fill 500×600 canvas — matches the admin safezone editor
      // which uses drawImage(img, 0, 0, 500, 600). This ensures safezone
      // coordinates from the admin are perfectly aligned.
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bgImg, 0, 0, CANVAS_W, CANVAS_H);
    } else {
      // No admin mockup — clean solid color fill as placeholder
      ctx.fillStyle = tshirtColor;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }

    if (designImg) {
      const imgRatio = designImg.naturalWidth / designImg.naturalHeight;
      const zoneRatio = safezone.width / safezone.height;
      let drawW = safezone.width;
      let drawH = safezone.height;
      if (imgRatio > zoneRatio) {
        drawH = safezone.width / imgRatio;
      } else {
        drawW = safezone.height * imgRatio;
      }
      const offsetX = safezone.x + (safezone.width - drawW) / 2;
      const offsetY = safezone.y + (safezone.height - drawH) / 2;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(designImg, offsetX, offsetY, drawW, drawH);
    }
  }, [sideView, tshirtColor, customSafezone, dpr]);

  // Cache key based on visual inputs
  const cacheKey = `${designImageUrl || ""}|${mockupImageUrl || ""}|${tshirtColor}|${sideView}|${dpr}`;

  // Try to display cached render immediately on mount
  useEffect(() => {
    let cancelled = false;
    getCachedMockup(cacheKey).then((blob) => {
      if (cancelled || !blob) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const blobImg = new Image();
      const url = URL.createObjectURL(blob);
      blobImg.onload = () => {
        if (cancelled) { URL.revokeObjectURL(url); return; }
        const ctx = canvas.getContext("2d");
        if (ctx) { ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(blobImg, 0, 0); }
        URL.revokeObjectURL(url);
      };
      blobImg.src = url;
    });
    return () => { cancelled = true; };
  }, [cacheKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Only paint once all images are loaded — avoids the "blank t-shirt first, design pops in later" effect.
  // The shimmer overlay covers the canvas while loading, so no blank silhouette is needed.
  // (Previous behaviour drew the t-shirt silhouette immediately, causing a jarring pop-in.)

  // Only repaint once ALL images are loaded — prevents the "blank shirt flash"
  // where the mockup background appears before the design overlay is ready.
  // The shimmer loading overlay covers the canvas until loading is false.
  useEffect(() => {
    if (loading) return; // Still waiting for images — don't paint yet
    paint(img, mockupImg);
    // Save to IndexedDB cache after painting
    const canvas = canvasRef.current;
    if (canvas && (img || mockupImg)) {
      canvas.toBlob((blob) => {
        if (blob) setCachedMockup(cacheKey, blob);
      }, "image/png", 0.92);
    }
  }, [img, mockupImg, loading, paint, cacheKey]);

  // Crop region: zoom into the torso area (around the safezone) instead of
  // showing the full 500×600 canvas with empty shoulders/hem. Adds padding
  // around the safezone so the design is prominent but context is visible.
  const safezone = customSafezone ?? getSafezoneForSide(sideView);
  const pad = 30; // padding around safezone in canvas coords
  const cropX = Math.max(0, safezone.x - pad - 40);
  const cropY = Math.max(0, safezone.y - pad - 20);
  const cropR = Math.min(CANVAS_W, safezone.x + safezone.width + pad + 40);
  const cropB = Math.min(CANVAS_H, safezone.y + safezone.height + pad + 20);
  const cropW = cropR - cropX;
  const cropH = cropB - cropY;

  return (
    <div style={{ position: "relative", width: "100%", maxWidth: width || 600, margin: "0 auto", overflow: "hidden" }}>
      <canvas
        ref={canvasRef}
        width={CANVAS_W * dpr}
        height={CANVAS_H * dpr}
        style={{
          width: `${(CANVAS_W / cropW) * 100}%`,
          height: "auto",
          aspectRatio: `${CANVAS_W} / ${CANVAS_H}`,
          display: "block",
          marginLeft: `${(-cropX / cropW) * 100}%`,
          marginTop: `${(-cropY / cropH) * 100}%`,
        }}
      />
      {loading && (
        <div style={{
          position: "absolute", inset: 0, zIndex: 1,
          background: "linear-gradient(110deg, #edeff1 30%, #f5f6f8 50%, #edeff1 70%)",
          backgroundSize: "200% 100%",
          animation: "shimmer 1.4s ease-in-out infinite",
          borderRadius: 10,
          pointerEvents: "none",
        }} />
      )}
    </div>
  );
}
