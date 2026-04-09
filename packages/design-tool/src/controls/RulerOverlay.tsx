/* ------------------------------------------------------------------ *
 *  F14: RulerOverlay — canvas rulers with tick marks and labels       *
 * ------------------------------------------------------------------ */

import { useEffect, useRef } from "react";

const RULER_SIZE = 22;
const TICK_SMALL = 5;
const TICK_LARGE = 10;
const LABEL_INTERVAL = 50;

type RulerOverlayProps = {
  canvasWidth: number;
  canvasHeight: number;
  zoom: number;
  panX: number;
  panY: number;
  visible: boolean;
  guides: { axis: "x" | "y"; position: number }[];
  onAddGuide?: (axis: "x" | "y", position: number) => void;
  onRemoveGuide?: (index: number) => void;
};

export function RulerOverlay({
  canvasWidth,
  canvasHeight,
  zoom,
  panX,
  panY,
  visible,
  guides,
  onAddGuide,
  onRemoveGuide,
}: RulerOverlayProps) {
  const hRulerRef = useRef<HTMLCanvasElement>(null);
  const vRulerRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!visible) return;
    drawHorizontalRuler();
    drawVerticalRuler();
  }, [visible, canvasWidth, canvasHeight, zoom, panX, panY]);

  const drawHorizontalRuler = () => {
    const canvas = hRulerRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = canvasWidth * dpr;
    canvas.height = RULER_SIZE * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, canvasWidth, RULER_SIZE);

    // Background
    ctx.fillStyle = "rgba(241,245,249,0.95)";
    ctx.fillRect(0, 0, canvasWidth, RULER_SIZE);

    // Ticks
    ctx.fillStyle = "#94a3b8";
    ctx.strokeStyle = "#cbd5e1";
    ctx.font = "9px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";

    const step = zoom >= 2 ? 5 : zoom >= 1 ? 10 : 25;
    const start = Math.floor(-panX / zoom / step) * step;
    const end = Math.ceil((canvasWidth - panX) / zoom / step) * step;

    for (let px = start; px <= end; px += step) {
      const screenX = px * zoom + panX;
      if (screenX < 0 || screenX > canvasWidth) continue;

      const isMajor = px % LABEL_INTERVAL === 0;
      ctx.beginPath();
      ctx.moveTo(screenX, RULER_SIZE);
      ctx.lineTo(screenX, RULER_SIZE - (isMajor ? TICK_LARGE : TICK_SMALL));
      ctx.stroke();

      if (isMajor) {
        ctx.fillText(`${px}`, screenX, 10);
      }
    }

    // Guide indicators
    ctx.fillStyle = "rgba(236,72,153,0.6)";
    for (const guide of guides) {
      if (guide.axis !== "x") continue;
      const sx = guide.position * zoom + panX;
      ctx.fillRect(sx - 1, 0, 2, RULER_SIZE);
    }

    // Bottom border
    ctx.strokeStyle = "rgba(0,0,0,0.08)";
    ctx.beginPath();
    ctx.moveTo(0, RULER_SIZE - 0.5);
    ctx.lineTo(canvasWidth, RULER_SIZE - 0.5);
    ctx.stroke();
  };

  const drawVerticalRuler = () => {
    const canvas = vRulerRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = RULER_SIZE * dpr;
    canvas.height = canvasHeight * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, RULER_SIZE, canvasHeight);

    // Background
    ctx.fillStyle = "rgba(241,245,249,0.95)";
    ctx.fillRect(0, 0, RULER_SIZE, canvasHeight);

    // Ticks
    ctx.fillStyle = "#94a3b8";
    ctx.strokeStyle = "#cbd5e1";
    ctx.font = "9px Inter, system-ui, sans-serif";
    ctx.textAlign = "right";

    const step = zoom >= 2 ? 5 : zoom >= 1 ? 10 : 25;
    const start = Math.floor(-panY / zoom / step) * step;
    const end = Math.ceil((canvasHeight - panY) / zoom / step) * step;

    for (let py = start; py <= end; py += step) {
      const screenY = py * zoom + panY;
      if (screenY < 0 || screenY > canvasHeight) continue;

      const isMajor = py % LABEL_INTERVAL === 0;
      ctx.beginPath();
      ctx.moveTo(RULER_SIZE, screenY);
      ctx.lineTo(RULER_SIZE - (isMajor ? TICK_LARGE : TICK_SMALL), screenY);
      ctx.stroke();

      if (isMajor) {
        ctx.save();
        ctx.translate(10, screenY);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = "center";
        ctx.fillText(`${py}`, 0, 0);
        ctx.restore();
      }
    }

    // Guide indicators
    ctx.fillStyle = "rgba(236,72,153,0.6)";
    for (const guide of guides) {
      if (guide.axis !== "y") continue;
      const sy = guide.position * zoom + panY;
      ctx.fillRect(0, sy - 1, RULER_SIZE, 2);
    }

    // Right border
    ctx.strokeStyle = "rgba(0,0,0,0.08)";
    ctx.beginPath();
    ctx.moveTo(RULER_SIZE - 0.5, 0);
    ctx.lineTo(RULER_SIZE - 0.5, canvasHeight);
    ctx.stroke();
  };

  if (!visible) return null;

  return (
    <>
      {/* Horizontal ruler (top) */}
      <canvas
        ref={hRulerRef}
        style={{
          position: "absolute", top: 0, left: RULER_SIZE,
          width: canvasWidth - RULER_SIZE, height: RULER_SIZE,
          zIndex: 40, pointerEvents: "auto", cursor: "col-resize",
        }}
        onClick={(e) => {
          if (!onAddGuide) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const pos = (e.clientX - rect.left - panX) / zoom;
          onAddGuide("x", Math.round(pos));
        }}
      />

      {/* Vertical ruler (left) */}
      <canvas
        ref={vRulerRef}
        style={{
          position: "absolute", top: RULER_SIZE, left: 0,
          width: RULER_SIZE, height: canvasHeight - RULER_SIZE,
          zIndex: 40, pointerEvents: "auto", cursor: "row-resize",
        }}
        onClick={(e) => {
          if (!onAddGuide) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const pos = (e.clientY - rect.top - panY) / zoom;
          onAddGuide("y", Math.round(pos));
        }}
      />

      {/* Guide lines rendered as overlays */}
      {guides.map((guide, index) => {
        if (guide.axis === "x") {
          const sx = guide.position * zoom + panX + RULER_SIZE;
          return (
            <div
              key={`guide-x-${index}`}
              style={{
                position: "absolute",
                top: RULER_SIZE,
                left: sx - 1,
                width: 2,
                height: canvasHeight - RULER_SIZE,
                background: "rgba(236,72,153,0.4)",
                zIndex: 39,
                pointerEvents: "auto",
                cursor: "col-resize",
              }}
              title={`Guide at x=${guide.position} — right-click to delete`}
              onContextMenu={(e) => {
                e.preventDefault();
                onRemoveGuide?.(index);
              }}
            />
          );
        } else {
          const sy = guide.position * zoom + panY + RULER_SIZE;
          return (
            <div
              key={`guide-y-${index}`}
              style={{
                position: "absolute",
                top: sy - 1,
                left: RULER_SIZE,
                width: canvasWidth - RULER_SIZE,
                height: 2,
                background: "rgba(236,72,153,0.4)",
                zIndex: 39,
                pointerEvents: "auto",
                cursor: "row-resize",
              }}
              title={`Guide at y=${guide.position} — right-click to delete`}
              onContextMenu={(e) => {
                e.preventDefault();
                onRemoveGuide?.(index);
              }}
            />
          );
        }
      })}

      {/* Corner square */}
      <div style={{
        position: "absolute", top: 0, left: 0,
        width: RULER_SIZE, height: RULER_SIZE,
        background: "rgba(241,245,249,0.95)", zIndex: 41,
        borderRight: "1px solid rgba(0,0,0,0.08)",
        borderBottom: "1px solid rgba(0,0,0,0.08)",
      }} />
    </>
  );
}
