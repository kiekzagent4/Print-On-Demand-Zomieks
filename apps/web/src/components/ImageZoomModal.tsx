/* ------------------------------------------------------------------ *
 *  Item 1: ImageZoomModal — full-screen product image zoom/lightbox    *
 *  Click product image to open, pinch/scroll to zoom, drag to pan.    *
 * ------------------------------------------------------------------ */

import { useState, useRef, useCallback, useEffect, memo } from "react";

interface ImageZoomModalProps {
  src: string;
  alt: string;
  onClose: () => void;
}

export const ImageZoomModal = memo(function ImageZoomModal({ src, alt, onClose }: ImageZoomModalProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const lastPos = useRef({ x: 0, y: 0 });
  const imgRef = useRef<HTMLImageElement>(null);

  // Zoom with scroll wheel
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    setZoom((z) => Math.max(0.5, Math.min(5, z - e.deltaY * 0.002)));
  }, []);

  // Drag to pan
  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (zoom <= 1) return;
    setDragging(true);
    lastPos.current = { x: e.clientX, y: e.clientY };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }, [zoom]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - lastPos.current.x;
    const dy = e.clientY - lastPos.current.y;
    lastPos.current = { x: e.clientX, y: e.clientY };
    setPan((p) => ({ x: p.x + dx, y: p.y + dy }));
  }, [dragging]);

  const handlePointerUp = useCallback(() => setDragging(false), []);

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  // Double-click to toggle zoom
  const handleDoubleClick = useCallback(() => {
    if (zoom > 1) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
    } else {
      setZoom(2.5);
    }
  }, [zoom]);

  return (
    <div
      style={{
        position: "fixed", inset: 0, zIndex: 9999,
        background: "rgba(0,0,0,0.92)", display: "flex",
        alignItems: "center", justifyContent: "center",
        cursor: zoom > 1 ? (dragging ? "grabbing" : "grab") : "zoom-in",
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onWheel={handleWheel}
    >
      {/* Close button */}
      <button
        type="button"
        onClick={onClose}
        style={{
          position: "absolute", top: 16, right: 16, zIndex: 10,
          background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)",
          color: "#fff", width: 40, height: 40, borderRadius: "50%",
          cursor: "pointer", fontSize: "1.2rem", display: "flex",
          alignItems: "center", justifyContent: "center",
          backdropFilter: "blur(8px)",
        }}
      >
        ✕
      </button>

      {/* Zoom indicator */}
      <div style={{
        position: "absolute", bottom: 20, left: "50%", transform: "translateX(-50%)",
        background: "rgba(0,0,0,0.6)", color: "#fff", padding: "6px 16px",
        borderRadius: 20, fontSize: "0.8rem", fontWeight: 600,
        backdropFilter: "blur(8px)",
      }}>
        {Math.round(zoom * 100)}% — scroll to zoom, drag to pan
      </div>

      {/* Image */}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        draggable={false}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        style={{
          maxWidth: "90vw", maxHeight: "90vh",
          transform: `scale(${zoom}) translate(${pan.x / zoom}px, ${pan.y / zoom}px)`,
          transition: dragging ? "none" : "transform 0.15s ease-out",
          userSelect: "none", pointerEvents: "auto",
        }}
      />
    </div>
  );
});
