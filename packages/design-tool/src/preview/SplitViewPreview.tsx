/* ------------------------------------------------------------------ *
 *  F29: SplitViewPreview — Front / Back preview with both thumbnails  *
 * ------------------------------------------------------------------ */

import { useState, useEffect, useRef } from "react";
import { MockupPreview } from "./MockupPreview";
import type { TshirtSide } from "../templates/tshirt";

const BRAND_COLOR = "#7b2cbf";
const THROTTLE_MS = 500;

type SplitViewPreviewProps = {
  designImageUrl: string | null;
  tshirtColor: string;
  sideView: TshirtSide;
  visible: boolean;
  onToggle: () => void;
  renderTick?: number;
  mockupImageUrl?: string | null;
  /** Optional: design URL for the opposite side (for simultaneous preview) */
  otherSideDesignUrl?: string | null;
  /** Optional: mockup for the opposite side */
  otherSideMockupUrl?: string | null;
};

export function SplitViewPreview({
  designImageUrl,
  tshirtColor,
  sideView,
  visible,
  onToggle,
  renderTick,
  mockupImageUrl,
  otherSideDesignUrl,
  otherSideMockupUrl,
}: SplitViewPreviewProps) {
  const [expanded, setExpanded] = useState(false);
  const [throttledUrl, setThrottledUrl] = useState(designImageUrl);
  const lastUpdateRef = useRef(0);
  const pendingRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  const otherSide: TshirtSide = sideView === "front" ? "back" : "front";

  return (
    <>
      {/* Preview toggle button */}
      <div style={{
        position: "absolute", right: 12, top: 56, zIndex: 30,
        display: "flex", gap: 6,
      }}>
        <button
          type="button"
          onClick={() => setExpanded((p) => !p)}
          style={{
            padding: "5px 14px", borderRadius: 8,
            border: expanded ? `2px solid ${BRAND_COLOR}` : "1px solid rgba(0,0,0,0.1)",
            background: expanded ? "rgba(123,44,191,0.08)" : "rgba(255,255,255,0.92)",
            backdropFilter: "blur(12px)",
            cursor: "pointer",
            fontSize: "0.7rem", fontWeight: 700,
            color: expanded ? BRAND_COLOR : "#64748b",
            boxShadow: "0 2px 8px rgba(0,0,0,0.06)",
          }}
        >
          Preview
        </button>
      </div>

      {/* Both-sides preview panel */}
      {expanded && (
        <div style={{
          position: "absolute", right: 12, top: 92, zIndex: 30,
          width: 220, borderRadius: 12, overflow: "hidden",
          background: "rgba(255,255,255,0.95)", backdropFilter: "blur(20px) saturate(1.6)",
          border: "1px solid rgba(0,0,0,0.08)",
          boxShadow: "0 8px 28px rgba(0,0,0,0.1)",
        }}>
          <div style={{ padding: "6px 10px", borderBottom: "1px solid rgba(0,0,0,0.04)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "0.65rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Mockup Preview
            </span>
            <button type="button" onClick={() => setExpanded(false)}
              style={{ background: "none", border: "none", cursor: "pointer", color: "#94a3b8", fontSize: "0.85rem", padding: 0, lineHeight: 1 }}>x</button>
          </div>

          {/* Front and back side-by-side thumbnails */}
          <div style={{ display: "flex", gap: 6, padding: 8 }}>
            <div style={{ flex: 1, textAlign: "center" }}>
              <div style={{ fontSize: "0.6rem", fontWeight: 600, color: sideView === "front" ? BRAND_COLOR : "#94a3b8", marginBottom: 4, textTransform: "uppercase" }}>
                Front {sideView === "front" && "(editing)"}
              </div>
              <MockupPreview
                designImageUrl={sideView === "front" ? throttledUrl : otherSideDesignUrl || null}
                tshirtColor={tshirtColor}
                width={95}
                sideView="front"
                mockupImageUrl={sideView === "front" ? mockupImageUrl : otherSideMockupUrl}
              />
            </div>
            <div style={{ flex: 1, textAlign: "center" }}>
              <div style={{ fontSize: "0.6rem", fontWeight: 600, color: sideView === "back" ? BRAND_COLOR : "#94a3b8", marginBottom: 4, textTransform: "uppercase" }}>
                Back {sideView === "back" && "(editing)"}
              </div>
              <MockupPreview
                designImageUrl={sideView === "back" ? throttledUrl : otherSideDesignUrl || null}
                tshirtColor={tshirtColor}
                width={95}
                sideView="back"
                mockupImageUrl={sideView === "back" ? mockupImageUrl : otherSideMockupUrl}
              />
            </div>
          </div>

          <div style={{ padding: "4px 0 6px", textAlign: "center", fontSize: "0.58rem", color: "#94a3b8" }}>
            Live preview — print area shown on canvas
          </div>
        </div>
      )}
    </>
  );
}
