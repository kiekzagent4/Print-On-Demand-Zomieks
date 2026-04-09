/* ------------------------------------------------------------------ *
 *  MeasureTool — measure distance + angle between two canvas points    *
 * ------------------------------------------------------------------ */

import { useState, useEffect, useCallback, useRef } from "react";

const BRAND_COLOR = "#7b2cbf";

type MeasureToolProps = {
  active: boolean;
  onToggle: () => void;
};

interface Point {
  x: number;
  y: number;
}

export function MeasureTool({ active, onToggle }: MeasureToolProps) {
  const [pointA, setPointA] = useState<Point | null>(null);
  const [pointB, setPointB] = useState<Point | null>(null);
  const [dragging, setDragging] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const canvasRectRef = useRef<DOMRect | null>(null);

  const getCanvasPoint = useCallback((e: MouseEvent): Point | null => {
    const canvasArea = document.querySelector(".dt-canvas-area");
    const canvas = canvasArea?.querySelector("canvas:last-child");
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    canvasRectRef.current = rect;
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }, []);

  const handleMouseDown = useCallback(
    (e: MouseEvent) => {
      const pt = getCanvasPoint(e);
      if (!pt) return;
      setPointA(pt);
      setPointB(pt);
      setDragging(true);
    },
    [getCanvasPoint],
  );

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!dragging) return;
      const pt = getCanvasPoint(e);
      if (pt) setPointB(pt);
    },
    [dragging, getCanvasPoint],
  );

  const handleMouseUp = useCallback(() => {
    setDragging(false);
  }, []);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPointA(null);
        setPointB(null);
        setDragging(false);
        onToggle();
      }
    },
    [onToggle],
  );

  useEffect(() => {
    if (!active) {
      setPointA(null);
      setPointB(null);
      setDragging(false);
      return;
    }

    const canvasArea = document.querySelector(".dt-canvas-area");
    if (canvasArea) {
      (canvasArea as HTMLElement).style.cursor = "crosshair";
    }

    document.addEventListener("mousedown", handleMouseDown, true);
    document.addEventListener("mousemove", handleMouseMove, true);
    document.addEventListener("mouseup", handleMouseUp, true);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleMouseDown, true);
      document.removeEventListener("mousemove", handleMouseMove, true);
      document.removeEventListener("mouseup", handleMouseUp, true);
      document.removeEventListener("keydown", handleKeyDown);
      if (canvasArea) {
        (canvasArea as HTMLElement).style.cursor = "";
      }
    };
  }, [active, handleMouseDown, handleMouseMove, handleMouseUp, handleKeyDown]);

  // Compute measurement
  const distance =
    pointA && pointB
      ? Math.sqrt(Math.pow(pointB.x - pointA.x, 2) + Math.pow(pointB.y - pointA.y, 2))
      : 0;
  const angle =
    pointA && pointB
      ? (Math.atan2(pointB.y - pointA.y, pointB.x - pointA.x) * 180) / Math.PI
      : 0;

  return (
    <>
      <button
        type="button"
        title={active ? "Cancel measure (ESC)" : "Measure distance & angle"}
        aria-pressed={active}
        onClick={onToggle}
        style={{
          padding: "5px 10px",
          borderRadius: 8,
          border: active ? `2px solid ${BRAND_COLOR}` : "1px solid rgba(0,0,0,0.08)",
          background: active ? "rgba(123,44,191,0.1)" : "rgba(255,255,255,0.5)",
          cursor: "pointer",
          fontSize: "0.78rem",
          fontWeight: 600,
          color: active ? BRAND_COLOR : "#475569",
          display: "flex",
          alignItems: "center",
          gap: 4,
          transition: "all 0.2s ease",
        }}
      >
        <span style={{ fontSize: "0.9rem" }}>&#128207;</span>
        {active ? "Measuring..." : "Measure"}
      </button>

      {/* Overlay for rendering the measurement line */}
      {active && pointA && pointB && (
        <div
          ref={overlayRef}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9998,
            pointerEvents: "none",
          }}
        >
          <svg
            style={{ width: "100%", height: "100%", position: "absolute", inset: 0 }}
          >
            {canvasRectRef.current && (
              <>
                {/* Dashed measurement line */}
                <line
                  x1={pointA.x + canvasRectRef.current.left}
                  y1={pointA.y + canvasRectRef.current.top}
                  x2={pointB.x + canvasRectRef.current.left}
                  y2={pointB.y + canvasRectRef.current.top}
                  stroke={BRAND_COLOR}
                  strokeWidth={1.5}
                  strokeDasharray="6,4"
                />
                {/* Start point */}
                <circle
                  cx={pointA.x + canvasRectRef.current.left}
                  cy={pointA.y + canvasRectRef.current.top}
                  r={4}
                  fill={BRAND_COLOR}
                />
                {/* End point */}
                <circle
                  cx={pointB.x + canvasRectRef.current.left}
                  cy={pointB.y + canvasRectRef.current.top}
                  r={4}
                  fill={BRAND_COLOR}
                />
              </>
            )}
          </svg>

          {/* Distance + angle label */}
          {distance > 5 && canvasRectRef.current && (
            <div
              style={{
                position: "absolute",
                left: (pointA.x + pointB.x) / 2 + canvasRectRef.current.left,
                top: (pointA.y + pointB.y) / 2 + canvasRectRef.current.top - 28,
                transform: "translateX(-50%)",
                background: "rgba(0,0,0,0.8)",
                color: "#fff",
                padding: "4px 10px",
                borderRadius: 6,
                fontSize: "0.72rem",
                fontWeight: 600,
                whiteSpace: "nowrap",
                fontFamily: "monospace",
              }}
            >
              {Math.round(distance)}px &middot; {Math.round(angle)}&deg;
            </div>
          )}
        </div>
      )}
    </>
  );
}
