/* ------------------------------------------------------------------ *
 *  WidthProfilePanel — list editor for variable-width strokes (#21)    *
 *                                                                      *
 *  Pairs with useWidthProfileEditor for the on-canvas drag UX. This    *
 *  panel is the keyboard-friendly + screen-reader-friendly alternative *
 *  surface: each control point gets a row with a t slider + width      *
 *  slider + remove button, plus a small preset bar (uniform / taper / *
 *  bullet / calligraphic).                                             *
 *                                                                      *
 *  Stateless — consumes the UseWidthProfileEditorApi shape.            *
 * ------------------------------------------------------------------ */

import { memo } from "react";
import {
  defaultStrokeWidthProfile,
  uniformStrokeWidthProfile,
} from "../engine/widthProfileEditor";
import type { StrokeWidthProfile } from "../engine/advancedVector";

interface WidthProfilePanelProps {
  profile: StrokeWidthProfile;
  selectedIndex: number;
  selectHandle: (index: number) => void;
  updatePoint: (index: number, patch: Partial<{ t: number; width: number }>) => void;
  removePoint: (index: number) => void;
  /** Insert a new point at parameter t with the given width (default 1). */
  addPoint?: (t: number, width: number) => void;
  replace: (next: StrokeWidthProfile) => void;
}

/* ---- Built-in profile presets ------------------------------------ */

const TAPER_END: StrokeWidthProfile = {
  points: [
    { t: 0, width: 1 },
    { t: 1, width: 0 },
  ],
};

const TAPER_BOTH: StrokeWidthProfile = {
  points: [
    { t: 0, width: 0 },
    { t: 0.5, width: 1 },
    { t: 1, width: 0 },
  ],
};

const BULLET: StrokeWidthProfile = {
  points: [
    { t: 0, width: 0.4 },
    { t: 0.85, width: 1 },
    { t: 1, width: 0.6 },
  ],
};

const PRESETS: Array<{ id: string; label: string; profile: StrokeWidthProfile }> = [
  { id: "uniform", label: "Uniform", profile: uniformStrokeWidthProfile() },
  { id: "calligraphic", label: "Calligraphic", profile: defaultStrokeWidthProfile() },
  { id: "taper-end", label: "Taper end", profile: TAPER_END },
  { id: "taper-both", label: "Taper both", profile: TAPER_BOTH },
  { id: "bullet", label: "Bullet", profile: BULLET },
];

export const WidthProfilePanel = memo(function WidthProfilePanel({
  profile,
  selectedIndex,
  selectHandle,
  updatePoint,
  removePoint,
  addPoint,
  replace,
}: WidthProfilePanelProps) {
  return (
    <div style={panelStyle}>
      <div style={headerStyle}>
        <h4 style={titleStyle}>Stroke width profile</h4>
        <span style={countStyle}>{profile.points.length} point{profile.points.length === 1 ? "" : "s"}</span>
      </div>

      {/* Preset bar */}
      <div style={presetRowStyle}>
        {PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => replace(preset.profile)}
            style={presetButtonStyle}
            aria-label={`Apply ${preset.label} preset`}
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Per-point editor */}
      {profile.points.length === 0 ? (
        <p style={emptyStyle}>No control points. Apply a preset or add one below.</p>
      ) : (
        <ul style={listStyle}>
          {profile.points.map((cp, idx) => {
            const isSelected = idx === selectedIndex;
            const tPct = Math.round(cp.t * 100);
            const wPct = Math.round(cp.width * 100);
            return (
              <li
                key={idx}
                style={{
                  ...rowStyle,
                  background: isSelected ? "#ede9fe" : "#f9fafb",
                  border: `1px solid ${isSelected ? "#c4b5fd" : "#e5e7eb"}`,
                }}
                onClick={() => selectHandle(idx)}
              >
                <span style={indexBadgeStyle}>{idx + 1}</span>

                <label style={fieldStyle}>
                  <span style={fieldLabelStyle}>position</span>
                  <input
                    type="range"
                    min={0} max={1} step={0.01}
                    value={cp.t}
                    onChange={(e) => updatePoint(idx, { t: parseFloat(e.target.value) })}
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`Control point ${idx + 1} position`}
                    style={sliderStyle}
                  />
                  <span style={readoutStyle}>{tPct}%</span>
                </label>

                <label style={fieldStyle}>
                  <span style={fieldLabelStyle}>width</span>
                  <input
                    type="range"
                    min={0} max={1} step={0.01}
                    value={cp.width}
                    onChange={(e) => updatePoint(idx, { width: parseFloat(e.target.value) })}
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`Control point ${idx + 1} width`}
                    style={sliderStyle}
                  />
                  <span style={readoutStyle}>{wPct}%</span>
                </label>

                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); removePoint(idx); }}
                  aria-label={`Remove control point ${idx + 1}`}
                  style={removeButtonStyle}
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {addPoint && (
        <button
          type="button"
          onClick={() => {
            // Insert a midpoint between the last two control points (or at 0.5
            // when there's only one) — the most common "I want one more point" UX.
            const sorted = profile.points.slice().sort((a, b) => a.t - b.t);
            let insertT = 0.5;
            if (sorted.length >= 2) {
              const last = sorted[sorted.length - 1];
              const prev = sorted[sorted.length - 2];
              insertT = (last.t + prev.t) / 2;
            } else if (sorted.length === 1) {
              insertT = sorted[0].t < 0.5 ? 1 : 0;
            }
            addPoint(insertT, 1);
          }}
          style={addButtonStyle}
          aria-label="Add control point"
        >
          + Add control point
        </button>
      )}
    </div>
  );
});

/* ---- Styles ------------------------------------------------------- */

const panelStyle: React.CSSProperties = {
  padding: "12px 14px",
  fontFamily: "Inter, system-ui, sans-serif",
  color: "#1a1a1a",
  display: "flex", flexDirection: "column", gap: 8,
};
const headerStyle: React.CSSProperties = {
  display: "flex", justifyContent: "space-between", alignItems: "center",
};
const titleStyle: React.CSSProperties = { margin: 0, fontSize: "0.95rem", fontWeight: 700 };
const countStyle: React.CSSProperties = { fontSize: "0.72rem", color: "#6b7280" };
const presetRowStyle: React.CSSProperties = {
  display: "flex", flexWrap: "wrap", gap: 4,
};
const presetButtonStyle: React.CSSProperties = {
  padding: "4px 10px", borderRadius: 999,
  border: "1px solid #d1d5db", background: "#fff",
  color: "#374151", fontSize: "0.72rem", fontWeight: 600,
  cursor: "pointer",
};
const emptyStyle: React.CSSProperties = {
  fontSize: "0.78rem", color: "#9ca3af",
  margin: "12px 0", textAlign: "center",
};
const listStyle: React.CSSProperties = {
  listStyle: "none", padding: 0, margin: 0,
  display: "flex", flexDirection: "column", gap: 4,
};
const rowStyle: React.CSSProperties = {
  display: "flex", alignItems: "center", gap: 8,
  padding: 6, borderRadius: 6,
  cursor: "pointer",
};
const indexBadgeStyle: React.CSSProperties = {
  width: 22, height: 22, display: "inline-flex",
  alignItems: "center", justifyContent: "center",
  borderRadius: 999, background: "#7b2cbf", color: "#fff",
  fontSize: "0.72rem", fontWeight: 700, flexShrink: 0,
};
const fieldStyle: React.CSSProperties = {
  display: "flex", alignItems: "center", gap: 4, flex: 1, minWidth: 0,
};
const fieldLabelStyle: React.CSSProperties = {
  fontSize: "0.65rem", color: "#6b7280", fontWeight: 600, width: 50, flexShrink: 0,
};
const sliderStyle: React.CSSProperties = { flex: 1, minWidth: 60 };
const readoutStyle: React.CSSProperties = {
  fontSize: "0.72rem", color: "#374151",
  fontVariantNumeric: "tabular-nums", width: 36, textAlign: "right",
};
const removeButtonStyle: React.CSSProperties = {
  width: 22, height: 22, padding: 0, borderRadius: 4,
  border: "1px solid #d1d5db", background: "#fff",
  color: "#ef4444", fontSize: "0.85rem", cursor: "pointer",
  flexShrink: 0,
};
const addButtonStyle: React.CSSProperties = {
  padding: "8px 12px", borderRadius: 6,
  border: "1px dashed #c4b5fd", background: "#faf5ff",
  color: "#5b21b6", fontSize: "0.82rem", fontWeight: 600,
  cursor: "pointer", marginTop: 4,
};
