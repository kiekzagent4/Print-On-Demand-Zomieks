/* ------------------------------------------------------------------ *
 *  PdpGallery — product image gallery for the PDP.                    *
 *                                                                     *
 *  Features (in priority order):                                      *
 *    • Large hero tile with a soft off-white frame                    *
 *    • Thumbnail strip underneath (one per view — front / back)       *
 *    • Front/back toggle pill floating on the hero                    *
 *    • Hover-pan zoom on desktop (CSS scale + origin tracking)        *
 *    • Horizontal swipe-to-switch on mobile                           *
 *    • Click-to-zoom opens the parent's ImageZoomModal                *
 *    • Gracefully collapses to one thumb + hero when only a front     *
 *      image exists                                                   *
 *                                                                     *
 *  The gallery composes design + tshirt colour via MockupPreview      *
 *  (same as the rest of the app), so the thumbs and hero always       *
 *  stay in sync with the selected colour.                             *
 * ------------------------------------------------------------------ */

import { useCallback, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MockupPreview } from "@zomieks/design-tool";

export type GallerySafezone = { x: number; y: number; width: number; height: number };

export type PdpGalleryProps = {
  designFrontUrl: string | null;
  designBackUrl: string | null;
  mockupFrontUrl: string | null;
  mockupBackUrl: string | null;
  tshirtColor: string;
  /** Safezones keyed by view side. Used by MockupPreview to position
   *  the design within the printable area. */
  safezones?: { front?: GallerySafezone; back?: GallerySafezone } | null;
  /** Accent colour used for the active thumbnail ring + toggle pill. */
  accent: string;
  viewSide: "front" | "back";
  onViewSideChange: (side: "front" | "back") => void;
  /** Optional highest-resolution source URL for the front view's zoom
   *  modal (plan #21). When provided, click-to-zoom uses this instead of
   *  the hero mockup URL — typically the seller's 3000×3600 full mockup,
   *  which gives proper 3-4× sharpness vs. CSS-scaling the lossy hero. */
  zoomFrontUrl?: string | null;
  /** Same for the back view. Null when the seller didn't upload a back
   *  design or before the publish flow started storing the full mockup. */
  zoomBackUrl?: string | null;
  /** Fired with the best-available source URL when the user clicks
   *  the hero to zoom. The parent wires this into its ImageZoomModal. */
  onRequestZoom: (url: string) => void;
};

type View = {
  id: "front" | "back";
  label: string;
  designUrl: string | null;
  mockupUrl: string | null;
};

export function PdpGallery({
  designFrontUrl,
  designBackUrl,
  mockupFrontUrl,
  mockupBackUrl,
  tshirtColor,
  safezones,
  accent,
  viewSide,
  onViewSideChange,
  zoomFrontUrl,
  zoomBackUrl,
  onRequestZoom,
}: PdpGalleryProps) {
  /* ---- Build the list of views that actually exist. Falls back to
     front-only when the seller hasn't uploaded a back design — the
     gallery still renders the single thumb underneath the hero so
     the layout doesn't feel empty. */
  const views: View[] = useMemo(() => {
    const list: View[] = [
      {
        id: "front",
        label: "Front",
        designUrl: designFrontUrl,
        mockupUrl: mockupFrontUrl,
      },
    ];
    if (designBackUrl || mockupBackUrl) {
      list.push({
        id: "back",
        label: "Back",
        designUrl: designBackUrl,
        mockupUrl: mockupBackUrl,
      });
    }
    return list;
  }, [designFrontUrl, designBackUrl, mockupFrontUrl, mockupBackUrl]);

  const hasMultipleViews = views.length > 1;
  const activeView = views.find((v) => v.id === viewSide) ?? views[0];

  /* ---- Hover-pan zoom (desktop only) --------------------------------
     The image itself is composited on the fly by MockupPreview so we
     can't use a background-image trick. Instead, scale the inner wrapper
     and track the cursor-relative origin so the zoom feels like it's
     following the cursor. Disabled on touch via the hover media query. */
  const [hovering, setHovering] = useState(false);
  const [origin, setOrigin] = useState<{ x: number; y: number }>({ x: 50, y: 50 });
  const prefersHover = typeof window !== "undefined"
    ? window.matchMedia?.("(hover: hover)").matches
    : false;

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!prefersHover) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setOrigin({ x, y });
  }, [prefersHover]);

  /* ---- Swipe-to-switch on mobile -----------------------------------
     Listen to touchstart + touchend on the hero; if the horizontal
     delta is >50px and a back view exists, flip sides. Doesn't fight
     vertical scroll (we bail if the Y delta dominates). */
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    const t = e.touches[0];
    swipeStartRef.current = { x: t.clientX, y: t.clientY };
  }, []);
  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || !hasMultipleViews) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = Math.abs(t.clientY - start.y);
    if (Math.abs(dx) < 50 || dy > Math.abs(dx)) return;
    /* Swipe left = next, swipe right = previous. For 2 views this just
       toggles, but the same API would extend to N views cleanly. */
    const idx = views.findIndex((v) => v.id === viewSide);
    const nextIdx = dx < 0
      ? Math.min(idx + 1, views.length - 1)
      : Math.max(idx - 1, 0);
    if (nextIdx !== idx) onViewSideChange(views[nextIdx].id);
  }, [hasMultipleViews, views, viewSide, onViewSideChange]);

  /* ---- Zoom click handler. Prefers the HD override (seller's full
     3000×3600 mockup) so the ImageZoomModal can legitimately do 3-4×
     without going soft. Falls back to the per-color template mockup
     (correct colour, lower res) and finally to the design-only PNG. */
  const handleHeroClick = useCallback(() => {
    const hdOverride = activeView.id === "front" ? zoomFrontUrl : zoomBackUrl;
    const src = hdOverride || activeView.mockupUrl || activeView.designUrl;
    if (src) onRequestZoom(src);
  }, [activeView, zoomFrontUrl, zoomBackUrl, onRequestZoom]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* ---- Hero tile ---- */}
      <div
        onMouseEnter={() => setHovering(true)}
        onMouseLeave={() => setHovering(false)}
        onMouseMove={handleMouseMove}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        style={{
          /* Premium frame: soft radial off-white with a subtle inset
             shadow so the product looks like it's sitting inside a
             shallow matte tray. */
          background: "radial-gradient(circle at 50% 30%, #ffffff 0%, #f5f3ff 55%, #edeff5 100%)",
          borderRadius: 20,
          position: "relative",
          aspectRatio: "5 / 6",
          maxHeight: "75vh",
          overflow: "hidden",
          boxShadow: "inset 0 0 0 1px rgba(15,23,42,0.06), 0 2px 12px rgba(15,23,42,0.04)",
          cursor: "zoom-in",
        }}
        onClick={handleHeroClick}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={`${activeView.id}-${tshirtColor}`}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                width: "100%",
                maxWidth: 600,
                transform: hovering && prefersHover ? "scale(1.7)" : "scale(1)",
                transformOrigin: `${origin.x}% ${origin.y}%`,
                transition: hovering
                  ? "transform 0.2s ease"
                  : "transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)",
                pointerEvents: "none",
              }}
            >
              <MockupPreview
                designImageUrl={activeView.designUrl}
                tshirtColor={tshirtColor}
                mockupImageUrl={activeView.mockupUrl}
                safezone={safezones?.[activeView.id] ?? null}
                width={600}
              />
            </div>
          </motion.div>
        </AnimatePresence>

        {/* HD badge — shown when the seller has a rendered mockup
            (not just a raw design PNG). Signals print-ready quality. */}
        {activeView.mockupUrl && (
          <div
            style={{
              position: "absolute", top: 14, left: 14, zIndex: 3,
              background: "rgba(0,0,0,0.6)", color: "#fff",
              padding: "3px 8px", borderRadius: 6, fontSize: "0.65rem",
              fontWeight: 700, letterSpacing: "0.05em",
              backdropFilter: "blur(4px)",
            }}
          >
            HD
          </div>
        )}

        {/* Zoom hint on hover — fades the cursor-in helper text so the
            user knows hover zoom is available (and that click zooms
            further). Suppressed on touch. */}
        {prefersHover && (
          <div
            aria-hidden
            style={{
              position: "absolute", top: 14, right: 14, zIndex: 3,
              background: "rgba(15,23,42,0.75)", color: "#fff",
              padding: "3px 10px", borderRadius: 999, fontSize: "0.68rem",
              fontWeight: 600, letterSpacing: "0.02em",
              opacity: hovering ? 0 : 0.9,
              transition: "opacity 0.2s ease",
              pointerEvents: "none",
              display: "inline-flex", alignItems: "center", gap: 4,
            }}
          >
            <span aria-hidden>{"\u{1F50D}"}</span> Hover to zoom
          </div>
        )}

        {/* Front/back floating toggle — only rendered when a back view
            exists. Positioned above the bottom edge with a glass pill. */}
        {hasMultipleViews && (
          <div
            style={{
              position: "absolute", bottom: 16, left: "50%",
              transform: "translateX(-50%)", zIndex: 3,
              display: "flex", gap: 4,
              background: "rgba(255,255,255,0.92)",
              backdropFilter: "blur(10px)",
              borderRadius: 999, padding: 4,
              boxShadow: "0 4px 14px rgba(15,23,42,0.12)",
              border: "1px solid rgba(15,23,42,0.06)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {views.map((v) => {
              const active = v.id === viewSide;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onViewSideChange(v.id); }}
                  aria-pressed={active}
                  style={{
                    padding: "6px 16px",
                    borderRadius: 999,
                    border: "none",
                    background: active ? accent : "transparent",
                    color: active ? "#fff" : "#4b5563",
                    fontWeight: 700,
                    fontSize: "0.78rem",
                    cursor: "pointer",
                    transition: "background 0.15s ease, color 0.15s ease",
                    textTransform: "capitalize",
                  }}
                >
                  {v.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ---- Thumbnail strip ----
           One thumb per view. When only a front view exists we still
           render a single thumb so the layout feels intentional (the
           spec is explicit: "if only 1 image exists, still present it
           beautifully"). */}
      <div
        role="tablist"
        aria-label="Product views"
        style={{
          display: "flex",
          gap: 8,
          alignItems: "stretch",
          justifyContent: views.length === 1 ? "center" : "flex-start",
          padding: "4px 0",
        }}
      >
        {views.map((v) => {
          const active = v.id === viewSide;
          return (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onViewSideChange(v.id)}
              title={v.label}
              style={{
                flex: views.length === 1 ? "0 0 96px" : "0 0 84px",
                aspectRatio: "1 / 1",
                padding: 0,
                borderRadius: 14,
                /* Active state: brand-coloured ring + subtle lift. The
                   inactive state is a thin neutral border so the strip
                   still looks like a gallery not a row of buttons. */
                border: active ? `2px solid ${accent}` : "1px solid rgba(15,23,42,0.08)",
                background: "radial-gradient(circle at 50% 30%, #ffffff 0%, #f5f3ff 100%)",
                cursor: "pointer",
                overflow: "hidden",
                position: "relative",
                boxShadow: active
                  ? `0 8px 20px ${accent}33, 0 0 0 3px ${accent}22`
                  : "0 2px 6px rgba(15,23,42,0.04)",
                transform: active ? "translateY(-1px)" : "none",
                transition: "transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease",
              }}
            >
              <div
                style={{
                  position: "absolute", inset: 0,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  pointerEvents: "none",
                }}
              >
                {(v.designUrl || v.mockupUrl) ? (
                  <div style={{ width: "100%", transform: "scale(0.95)" }}>
                    <MockupPreview
                      designImageUrl={v.designUrl}
                      tshirtColor={tshirtColor}
                      mockupImageUrl={v.mockupUrl}
                      safezone={safezones?.[v.id] ?? null}
                      width={120}
                    />
                  </div>
                ) : (
                  <span style={{ fontSize: "0.72rem", fontWeight: 600, color: "#6b7280" }}>
                    {v.label}
                  </span>
                )}
              </div>
              {/* View label — sits at the bottom of the thumb. The
                  active thumb swaps to the accent colour so the user
                  can read which view is selected at a glance. */}
              <div
                aria-hidden
                style={{
                  position: "absolute",
                  bottom: 4, left: 4, right: 4,
                  textAlign: "center",
                  fontSize: "0.62rem",
                  fontWeight: 700,
                  letterSpacing: "0.04em",
                  textTransform: "uppercase",
                  color: active ? accent : "#94a3b8",
                  pointerEvents: "none",
                }}
              >
                {v.label}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
