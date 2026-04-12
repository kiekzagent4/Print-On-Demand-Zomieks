/* ------------------------------------------------------------------ *
 *  InkLimitOverlay — TAC ink-coverage heatmap (#8)                     *
 *                                                                      *
 *  Two stateless components:                                           *
 *    <InkLimitOverlay>   absolutely-positioned <canvas> that paints    *
 *                        the heatmap on top of the source canvas.      *
 *    <InkLimitPicker>    on/off + warn/error threshold sliders.        *
 *                                                                      *
 *  Host owns: the source canvas ref, the toggle/threshold state, and  *
 *  the "version" tick that tells the overlay to recompute (e.g. after  *
 *  any design change that should refresh the heatmap).                 *
 * ------------------------------------------------------------------ */

import { memo, useEffect, useRef, useState } from "react";
import { buildInkHeatmap, summarizeInkUsage, type InkLimitThresholds, type InkUsageSummary } from "../engine/inkLimitOverlay";

/* ---- Overlay: paints the heatmap on a transparent canvas ----------- */

interface InkLimitOverlayProps {
  /** Source canvas to analyse. When null/undefined, overlay renders blank. */
  sourceCanvas: HTMLCanvasElement | null | undefined;
  /** When false, the overlay canvas is not rendered at all. */
  visible?: boolean;
  /** Override default 250%/300% thresholds. */
  thresholds?: InkLimitThresholds;
  /**
   * Bumping this number forces a recompute. Host raises it whenever the
   * source canvas content changes (the overlay can't observe canvas paints).
   */
  version?: number;
  /** Optional callback firing once per recompute with the latest stats. */
  onSummary?: (summary: InkUsageSummary) => void;
}

export const InkLimitOverlay = memo(function InkLimitOverlay({
  sourceCanvas,
  visible = true,
  thresholds,
  version = 0,
  onSummary,
}: InkLimitOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!visible || !sourceCanvas) return;
    const out = canvasRef.current;
    if (!out) return;

    const w = sourceCanvas.width;
    const h = sourceCanvas.height;
    if (w === 0 || h === 0) return;

    // Match the overlay canvas to the source's pixel dimensions so we get
    // a 1:1 paint without scaling artefacts.
    if (out.width !== w) out.width = w;
    if (out.height !== h) out.height = h;

    const srcCtx = sourceCanvas.getContext("2d");
    const outCtx = out.getContext("2d");
    if (!srcCtx || !outCtx) return;

    let cancelled = false;
    const compute = () => {
      if (cancelled) return;
      try {
        const imageData = srcCtx.getImageData(0, 0, w, h);
        const heatmap = buildInkHeatmap(imageData, thresholds);
        outCtx.clearRect(0, 0, w, h);
        outCtx.putImageData(heatmap, 0, 0);
        if (onSummary) onSummary(summarizeInkUsage(imageData, thresholds));
      } catch {
        // getImageData may throw on tainted canvases (cross-origin sources).
        // Silently bail — the overlay simply doesn't show in that case.
      }
    };

    // Defer to idle when possible so heavy heatmaps don't block interaction.
    const ric = (globalThis as { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
    if (typeof ric === "function") {
      ric(compute);
    } else {
      // Tiny timeout still lets the current frame paint first.
      const id = setTimeout(compute, 0);
      return () => { cancelled = true; clearTimeout(id); };
    }
    return () => { cancelled = true; };
    // We intentionally include `version` so callers can force a recompute.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceCanvas, visible, version, thresholds?.warnAt, thresholds?.errorAt, thresholds?.showSafe]);

  if (!visible) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        mixBlendMode: "normal",
      }}
    />
  );
});

/* ---- Picker: on/off toggle + threshold sliders --------------------- */

interface InkLimitPickerProps {
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  warnAt: number;
  errorAt: number;
  onThresholdsChange: (next: { warnAt: number; errorAt: number }) => void;
  /** Optional latest summary to display. */
  summary?: InkUsageSummary | null;
}

export const InkLimitPicker = memo(function InkLimitPicker({
  enabled, onEnabledChange,
  warnAt, errorAt, onThresholdsChange,
  summary,
}: InkLimitPickerProps) {
  // Keep the two sliders coherent: warnAt can never exceed errorAt - 10.
  const setWarn = (v: number) => onThresholdsChange({ warnAt: Math.min(v, errorAt - 10), errorAt });
  const setError = (v: number) => onThresholdsChange({ warnAt: Math.min(warnAt, v - 10), errorAt: v });

  return (
    <div style={{ padding: "8px 10px", fontFamily: "Inter, system-ui, sans-serif", color: "#1a1a1a" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
        <span style={{ fontSize: "0.78rem", fontWeight: 600, color: "#4b5563" }}>
          Ink-limit overlay
        </span>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.74rem", cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => onEnabledChange(e.target.checked)}
          />
          {enabled ? "On" : "Off"}
        </label>
      </div>

      <div style={{ opacity: enabled ? 1 : 0.5, transition: "opacity 0.15s" }}>
        <label style={{ display: "block", fontSize: "0.72rem", color: "#6b7280", marginBottom: 2 }}>
          Warn at <strong style={{ color: "#b45309" }}>{warnAt}%</strong>
        </label>
        <input
          type="range"
          min={150}
          max={350}
          step={5}
          value={warnAt}
          disabled={!enabled}
          onChange={(e) => setWarn(Number(e.target.value))}
          style={{ width: "100%" }}
        />

        <label style={{ display: "block", fontSize: "0.72rem", color: "#6b7280", margin: "8px 0 2px" }}>
          Error at <strong style={{ color: "#b91c1c" }}>{errorAt}%</strong>
        </label>
        <input
          type="range"
          min={200}
          max={400}
          step={5}
          value={errorAt}
          disabled={!enabled}
          onChange={(e) => setError(Number(e.target.value))}
          style={{ width: "100%" }}
        />
      </div>

      {summary && (
        <div style={{ marginTop: 8, fontSize: "0.72rem", color: "#374151", lineHeight: 1.4 }}>
          <div>Max ink coverage: <strong>{summary.maxTac.toFixed(0)}%</strong></div>
          <div>
            <span style={{ color: "#b91c1c" }}>{summary.errorPixels.toLocaleString()}</span> over limit ·{" "}
            <span style={{ color: "#b45309" }}>{summary.warnPixels.toLocaleString()}</span> warn
          </div>
        </div>
      )}
    </div>
  );
});

/* Convenience hook: tracks a single InkUsageSummary in component state. */
export function useInkUsageSummary() {
  return useState<InkUsageSummary | null>(null);
}
