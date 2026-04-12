/* ------------------------------------------------------------------ *
 *  DpiBadgeOverlay — Live per-image DPI badges (#11)                   *
 *                                                                      *
 *  Pure presentation. The host app computes the screen-space bounds    *
 *  for each image (canvas-coords → CSS-px) and the effective DPI via   *
 *  summarizeDpi(...) from engine/imageDpi.ts, then renders this        *
 *  overlay positioned over the canvas.                                 *
 * ------------------------------------------------------------------ */

import { memo } from "react";
import type { DpiBadgeInfo, DpiSeverity } from "../engine/imageDpi";

export interface DpiBadge {
  /** Image object id (passed back via onBadgeClick). */
  id: string;
  /** Image bounds in container CSS pixels (top-left + size). */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Output of summarizeDpi(...) for this image. */
  info: DpiBadgeInfo;
}

interface DpiBadgeOverlayProps {
  badges: DpiBadge[];
  /** When false, renders nothing (host can toggle visibility). Default true. */
  visible?: boolean;
  /** Optional click handler — receives the image id. */
  onBadgeClick?: (id: string) => void;
}

const SEVERITY_STYLE: Record<DpiSeverity, { bg: string; fg: string; label: string }> = {
  ok:    { bg: "#16a34a", fg: "#ffffff", label: "" },         // green
  warn:  { bg: "#f59e0b", fg: "#1a1a1a", label: " · low" },   // amber
  error: { bg: "#dc2626", fg: "#ffffff", label: " · pixelated" }, // red
};

export const DpiBadgeOverlay = memo(function DpiBadgeOverlay({
  badges,
  visible = true,
  onBadgeClick,
}: DpiBadgeOverlayProps) {
  if (!visible || badges.length === 0) return null;

  return (
    <div
      aria-hidden={onBadgeClick ? undefined : true}
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: onBadgeClick ? "auto" : "none",
      }}
    >
      {badges.map((b) => {
        const style = SEVERITY_STYLE[b.info.severity];
        // Anchor each badge to the top-right corner of its image.
        const left = b.x + b.width;
        const top = b.y;
        return (
          <button
            key={b.id}
            type="button"
            disabled={!onBadgeClick}
            onClick={onBadgeClick ? () => onBadgeClick(b.id) : undefined}
            title={b.info.recommendation}
            aria-label={`Image ${b.id} effective DPI ${b.info.effectiveDpi}`}
            style={{
              position: "absolute",
              left,
              top,
              transform: "translate(-50%, -50%)",
              padding: "3px 8px",
              borderRadius: 999,
              border: "1.5px solid rgba(255,255,255,0.85)",
              background: style.bg,
              color: style.fg,
              fontFamily: "Inter, system-ui, sans-serif",
              fontSize: "0.7rem",
              fontWeight: 700,
              letterSpacing: "0.02em",
              whiteSpace: "nowrap",
              cursor: onBadgeClick ? "pointer" : "default",
              pointerEvents: "auto",
              boxShadow: "0 2px 6px rgba(0,0,0,0.18)",
              userSelect: "none",
            }}
          >
            {b.info.effectiveDpi} DPI{style.label}
          </button>
        );
      })}
    </div>
  );
});
