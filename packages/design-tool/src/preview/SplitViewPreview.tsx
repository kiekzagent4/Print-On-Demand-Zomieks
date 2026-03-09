/* ------------------------------------------------------------------ *
 *  F29: SplitViewPreview — real-time mockup preview panel              *
 * ------------------------------------------------------------------ */

import { useState, useEffect, useRef, useCallback } from "react";
import { MockupPreview } from "./MockupPreview";
import type { TshirtSide } from "../templates/tshirt";

const BRAND_COLOR = "#7b2cbf";
const THROTTLE_MS = 500;

type SplitViewPreviewProps = {
  /** Current design image URL (blob URL or data URL from canvas export). */
  designImageUrl: string | null;
  /** Current t-shirt color. */
  tshirtColor: string;
  /** Current editing side. */
  sideView: TshirtSide;
  /** Whether the panel is visible. */
  visible: boolean;
  /** Toggle visibility. */
  onToggle: () => void;
  /** Render tick — increment to trigger throttled re-render. */
  renderTick?: number;
};

export function SplitViewPreview({
  designImageUrl,
  tshirtColor,
  sideView,
  visible,
  onToggle,
  renderTick,
}: SplitViewPreviewProps) {
  const [previewMode, setPreviewMode] = useState<"realistic" | "flat">("realistic");
  const [throttledUrl, setThrottledUrl] = useState(designImageUrl);
  const lastUpdateRef = useRef(0);
  const pendingRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Throttle URL updates to avoid excessive re-renders during editing
  useEffect(() => {
    const now = Date.now();
    const elapsed = now - lastUpdateRef.current;

    if (elapsed >= THROTTLE_MS) {
      setThrottledUrl(designImageUrl);
      lastUpdateRef.current = now;
    } else {
      if (pendingRef.current) clearTimeout(pendingRef.current);
      pendingRef.current = setTimeout(() => {
        setThrottledUrl(designImageUrl);
        lastUpdateRef.current = Date.now();
      }, THROTTLE_MS - elapsed);
    }

    return () => {
      if (pendingRef.current) clearTimeout(pendingRef.current);
    };
  }, [designImageUrl, renderTick]);

  if (!visible) {
    return (
      <button
        type="button"
        onClick={onToggle}
        title="Show live preview"
        style={{
          position: "absolute", right: 12, top: 60, zIndex: 30,
          width: 36, height: 36, borderRadius: 10,
          border: "1px solid rgba(0,0,0,0.08)",
          background: "rgba(255,255,255,0.9)", backdropFilter: "blur(12px)",
          cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: "1rem", color: "#64748b",
          boxShadow: "0 2px 8px rgba(0,0,0,0.06)",
        }}
      >
        👁
      </button>
    );
  }

  return (
    <div style={{
      position: "absolute", right: 12, top: 60, zIndex: 30,
      width: 220, borderRadius: 14, overflow: "hidden",
      background: "rgba(255,255,255,0.92)", backdropFilter: "blur(20px) saturate(1.6)",
      border: "1px solid rgba(0,0,0,0.08)",
      boxShadow: "0 8px 32px rgba(0,0,0,0.1)",
    }}>
      {/* Header */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "8px 12px", borderBottom: "1px solid rgba(0,0,0,0.06)",
      }}>
        <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em" }}>
          Live Preview
        </span>
        <button
          type="button"
          onClick={onToggle}
          style={{ background: "none", border: "none", cursor: "pointer", color: "#94a3b8", fontSize: "0.9rem", padding: 2 }}
        >
          ×
        </button>
      </div>

      {/* Preview */}
      <div style={{ padding: 10, display: "flex", justifyContent: "center" }}>
        {previewMode === "realistic" ? (
          <MockupPreview
            designImageUrl={throttledUrl}
            tshirtColor={tshirtColor}
            width={200}
            sideView={sideView}
          />
        ) : (
          <div style={{
            width: 200, height: 240, borderRadius: 8,
            background: tshirtColor,
            border: "1px solid rgba(0,0,0,0.08)",
            display: "flex", alignItems: "center", justifyContent: "center",
            overflow: "hidden",
          }}>
            {throttledUrl ? (
              <img
                src={throttledUrl}
                alt="Design preview"
                style={{ maxWidth: "80%", maxHeight: "80%", objectFit: "contain" }}
              />
            ) : (
              <span style={{ fontSize: "0.72rem", color: "rgba(0,0,0,0.2)" }}>No design</span>
            )}
          </div>
        )}
      </div>

      {/* Controls */}
      <div style={{
        padding: "6px 10px 10px", display: "flex", gap: 4,
        borderTop: "1px solid rgba(0,0,0,0.04)",
      }}>
        {(["realistic", "flat"] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => setPreviewMode(mode)}
            style={{
              flex: 1, padding: "5px 8px", borderRadius: 6,
              border: "none", fontSize: "0.68rem", fontWeight: 600,
              cursor: "pointer", textTransform: "capitalize",
              background: previewMode === mode ? BRAND_COLOR : "rgba(0,0,0,0.04)",
              color: previewMode === mode ? "#fff" : "#64748b",
              transition: "all 0.15s ease",
            }}
          >
            {mode}
          </button>
        ))}
      </div>

      {/* Side indicator */}
      <div style={{
        padding: "4px 10px 8px", textAlign: "center",
        fontSize: "0.65rem", color: "#94a3b8", fontWeight: 600,
        textTransform: "capitalize",
      }}>
        {sideView} view · Updates live
      </div>
    </div>
  );
}
