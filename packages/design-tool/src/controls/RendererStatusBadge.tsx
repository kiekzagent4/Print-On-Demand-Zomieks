/* ------------------------------------------------------------------ *
 *  RendererStatusBadge — diagnostic indicator for the offscreen        *
 *  renderer (#1).                                                      *
 *                                                                      *
 *  Stateless — host owns the hook and forwards { isWorker, status,    *
 *  lastError }. Pairs with QualitySettingsPanel and similar dev-mode  *
 *  HUD components.                                                    *
 * ------------------------------------------------------------------ */

import { memo } from "react";
import type { RendererStatus } from "../engine/offscreenRenderClient";

interface RendererStatusBadgeProps {
  isWorker: boolean;
  status: RendererStatus;
  lastError: string | null;
  /** Optional click handler (e.g. for opening a debug panel). */
  onClick?: () => void;
}

const STATUS_LABEL: Record<RendererStatus, string> = {
  uninitialised: "Idle",
  initialising: "Starting…",
  ready: "Ready",
  rendering: "Rendering…",
  error: "Error",
  terminated: "Stopped",
};

export const RendererStatusBadge = memo(function RendererStatusBadge({
  isWorker,
  status,
  lastError,
  onClick,
}: RendererStatusBadgeProps) {
  const tone = status === "error" ? errorTone
    : status === "rendering" ? activeTone
    : status === "ready" ? readyTone
    : neutralTone;

  return (
    <button
      type="button"
      onClick={onClick}
      title={lastError
        ? `${isWorker ? "Worker" : "Main thread"} · ${STATUS_LABEL[status]} — ${lastError}`
        : `${isWorker ? "Worker" : "Main thread"} · ${STATUS_LABEL[status]}`}
      aria-label={`Renderer ${isWorker ? "worker" : "main thread"} status ${STATUS_LABEL[status]}`}
      style={{
        ...badgeStyle,
        background: tone.bg,
        color: tone.fg,
        border: `1px solid ${tone.border}`,
        cursor: onClick ? "pointer" : "default",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 6, height: 6, borderRadius: "50%",
          background: tone.fg,
          // Pulse while actively rendering — purely cosmetic.
          opacity: status === "rendering" ? 0.6 : 1,
        }}
      />
      <span style={{ fontWeight: 700, fontSize: "0.7rem" }}>
        {isWorker ? "Worker" : "Main"}
      </span>
      <span style={{ fontSize: "0.7rem", opacity: 0.85 }}>
        · {STATUS_LABEL[status]}
      </span>
    </button>
  );
});

const badgeStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "4px 10px",
  borderRadius: 999,
  fontFamily: "Inter, system-ui, sans-serif",
  whiteSpace: "nowrap",
};

const readyTone = { bg: "#e8f5ec", fg: "#15803d", border: "#bbf7d0" };
const activeTone = { bg: "#ede9fe", fg: "#5b21b6", border: "#c4b5fd" };
const errorTone = { bg: "#fef2f2", fg: "#991b1b", border: "#fecaca" };
const neutralTone = { bg: "#f3f4f6", fg: "#6b7280", border: "#e5e7eb" };
