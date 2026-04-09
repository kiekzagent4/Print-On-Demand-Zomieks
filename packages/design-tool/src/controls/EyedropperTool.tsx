/* ------------------------------------------------------------------ *
 *  EyedropperTool — pick a color from the canvas by clicking           *
 * ------------------------------------------------------------------ */

import { useEffect, useCallback } from "react";

const BRAND_COLOR = "#7b2cbf";

type EyedropperToolProps = {
  active: boolean;
  onToggle: () => void;
  onColorPicked: (hex: string) => void;
};

/** Convert RGBA pixel values to a hex color string. */
function rgbaToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [r, g, b]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
  );
}

export function EyedropperTool({ active, onToggle, onColorPicked }: EyedropperToolProps) {
  const handleCanvasClick = useCallback(
    (e: MouseEvent) => {
      const canvas = (e.target as HTMLElement).closest("canvas");
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const x = Math.round((e.clientX - rect.left) * scaleX);
      const y = Math.round((e.clientY - rect.top) * scaleY);

      try {
        const pixel = ctx.getImageData(x, y, 1, 1).data;
        const hex = rgbaToHex(pixel[0], pixel[1], pixel[2]);
        onColorPicked(hex);
      } catch {
        // Security or cross-origin — ignore
      }
      onToggle(); // Deactivate after pick
    },
    [onColorPicked, onToggle],
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") onToggle();
    },
    [onToggle],
  );

  // Attach/detach canvas click listener and ESC handler
  useEffect(() => {
    if (!active) return;

    const canvasArea = document.querySelector(".dt-canvas-area");
    if (canvasArea) {
      (canvasArea as HTMLElement).style.cursor = "crosshair";
    }

    document.addEventListener("click", handleCanvasClick, true);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("click", handleCanvasClick, true);
      document.removeEventListener("keydown", handleKeyDown);
      if (canvasArea) {
        (canvasArea as HTMLElement).style.cursor = "";
      }
    };
  }, [active, handleCanvasClick, handleKeyDown]);

  return (
    <button
      type="button"
      title={active ? "Cancel eyedropper (ESC)" : "Pick color from canvas"}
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
      <span style={{ fontSize: "0.9rem" }}>&#128065;</span>
      {active ? "Picking..." : "Eyedropper"}
    </button>
  );
}
