/* ------------------------------------------------------------------ *
 *  F29: SplitViewPreview — Front / Back preview buttons                *
 * ------------------------------------------------------------------ */

import { useState, useEffect, useRef } from "react";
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
  /** Admin-uploaded mockup image URL for current view+color. */
  mockupImageUrl?: string | null;
};

export function SplitViewPreview({
  designImageUrl,
  tshirtColor,
  sideView,
  visible,
  onToggle,
  renderTick,
  mockupImageUrl,
}: SplitViewPreviewProps) {
  const [previewSide, setPreviewSide] = useState<TshirtSide | null>(null);
  const [throttledUrl, setThrottledUrl] = useState(designImageUrl);
  const lastUpdateRef = useRef(0);
  const pendingRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Throttle URL updates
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
    return () => { if (pendingRef.current) clearTimeout(pendingRef.current); };
  }, [designImageUrl, renderTick]);

  if (!visible) return null;

  return (
    <>
      {/* Front / Back toggle buttons */}
      <div style={{
        position: "absolute", right: 12, top: 56, zIndex: 30,
        display: "flex", gap: 6,
      }}>
        {(["front", "back"] as const).map((side) => (
          <button
            key={side}
            type="button"
            onClick={() => setPreviewSide((prev) => prev === side ? null : side)}
            style={{
              padding: "5px 14px", borderRadius: 8,
              border: previewSide === side ? `2px solid ${BRAND_COLOR}` : "1px solid rgba(0,0,0,0.1)",
              background: previewSide === side ? "rgba(123,44,191,0.08)" : "rgba(255,255,255,0.92)",
              backdropFilter: "blur(12px)",
              cursor: "pointer",
              fontSize: "0.7rem", fontWeight: 700, textTransform: "capitalize",
              color: previewSide === side ? BRAND_COLOR : "#64748b",
              boxShadow: "0 2px 8px rgba(0,0,0,0.06)",
              transition: "all 0.15s ease",
            }}
            onMouseEnter={(e) => { if (previewSide !== side) e.currentTarget.style.background = "rgba(123,44,191,0.04)"; }}
            onMouseLeave={(e) => { if (previewSide !== side) e.currentTarget.style.background = "rgba(255,255,255,0.92)"; }}
          >
            {side}
          </button>
        ))}
      </div>

      {/* Preview popup */}
      {previewSide && (
        <div style={{
          position: "absolute", right: 12, top: 92, zIndex: 30,
          width: 200, borderRadius: 12, overflow: "hidden",
          background: "rgba(255,255,255,0.95)", backdropFilter: "blur(20px) saturate(1.6)",
          border: "1px solid rgba(0,0,0,0.08)",
          boxShadow: "0 8px 28px rgba(0,0,0,0.1)",
        }}>
          <div style={{ padding: "6px 10px", borderBottom: "1px solid rgba(0,0,0,0.04)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "0.65rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em" }}>
              {previewSide} preview
            </span>
            <button type="button" onClick={() => setPreviewSide(null)}
              style={{ background: "none", border: "none", cursor: "pointer", color: "#94a3b8", fontSize: "0.85rem", padding: 0, lineHeight: 1 }}>×</button>
          </div>
          <div style={{ padding: 8, display: "flex", justifyContent: "center" }}>
            <MockupPreview
              designImageUrl={previewSide === sideView ? throttledUrl : null}
              tshirtColor={tshirtColor}
              width={184}
              sideView={previewSide}
              mockupImageUrl={mockupImageUrl}
            />
          </div>
          <div style={{ padding: "4px 0 6px", textAlign: "center", fontSize: "0.6rem", color: "#94a3b8" }}>
            {previewSide === sideView ? "Live · no safezone" : "Switch to edit this side"}
          </div>
        </div>
      )}
    </>
  );
}
