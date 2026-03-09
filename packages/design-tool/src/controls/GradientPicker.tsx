/* ------------------------------------------------------------------ *
 *  GradientPicker — Visual gradient editor for shape/text fills       *
 *                                                                      *
 *  Features: angle control, color stop editor, preset gradients,      *
 *  linear/radial toggle.                                               *
 * ------------------------------------------------------------------ */

import { useState, useCallback } from "react";
import type { GradientFill, GradientStop, Fill } from "../engine/types";
import { isGradientFill } from "../engine/types";

const BRAND_COLOR = "#7b2cbf";

/* ---- Preset gradients -------------------------------------------- */

const PRESET_GRADIENTS: { name: string; fill: GradientFill }[] = [
  {
    name: "Sunset",
    fill: { type: "linear", angle: 135, stops: [{ offset: 0, color: "#ff6b6b" }, { offset: 1, color: "#feca57" }] },
  },
  {
    name: "Ocean",
    fill: { type: "linear", angle: 180, stops: [{ offset: 0, color: "#667eea" }, { offset: 1, color: "#764ba2" }] },
  },
  {
    name: "Forest",
    fill: { type: "linear", angle: 135, stops: [{ offset: 0, color: "#11998e" }, { offset: 1, color: "#38ef7d" }] },
  },
  {
    name: "Fire",
    fill: { type: "linear", angle: 90, stops: [{ offset: 0, color: "#f12711" }, { offset: 0.5, color: "#f5af19" }, { offset: 1, color: "#f12711" }] },
  },
  {
    name: "Midnight",
    fill: { type: "linear", angle: 180, stops: [{ offset: 0, color: "#0f0c29" }, { offset: 0.5, color: "#302b63" }, { offset: 1, color: "#24243e" }] },
  },
  {
    name: "Candy",
    fill: { type: "linear", angle: 45, stops: [{ offset: 0, color: "#fc5c7d" }, { offset: 1, color: "#6a82fb" }] },
  },
  {
    name: "Gold",
    fill: { type: "linear", angle: 135, stops: [{ offset: 0, color: "#f7971e" }, { offset: 1, color: "#ffd200" }] },
  },
  {
    name: "Lavender",
    fill: { type: "radial", angle: 0, stops: [{ offset: 0, color: "#ee9ca7" }, { offset: 1, color: "#ffdde1" }] },
  },
  {
    name: "Neon",
    fill: { type: "linear", angle: 90, stops: [{ offset: 0, color: "#00f260" }, { offset: 1, color: "#0575e6" }] },
  },
  {
    name: "Berry",
    fill: { type: "radial", angle: 0, stops: [{ offset: 0, color: "#8e2de2" }, { offset: 1, color: "#4a00e0" }] },
  },
];

/* ---- Component --------------------------------------------------- */

type GradientPickerProps = {
  value: Fill;
  onChange: (fill: Fill) => void;
};

export function GradientPicker({ value, onChange }: GradientPickerProps) {
  const isGrad = isGradientFill(value);
  const gradient: GradientFill = isGrad
    ? value
    : { type: "linear", angle: 135, stops: [{ offset: 0, color: typeof value === "string" ? value : "#4f46e5" }, { offset: 1, color: "#a855f7" }] };

  const [mode, setMode] = useState<"solid" | "gradient">(isGrad ? "gradient" : "solid");
  const [editingStopIdx, setEditingStopIdx] = useState(0);

  const handleModeChange = useCallback((newMode: "solid" | "gradient") => {
    setMode(newMode);
    if (newMode === "solid") {
      onChange(gradient.stops[0]?.color ?? "#4f46e5");
    } else {
      onChange(gradient);
    }
  }, [gradient, onChange]);

  const updateGradient = useCallback((updates: Partial<GradientFill>) => {
    const newGrad = { ...gradient, ...updates };
    onChange(newGrad);
  }, [gradient, onChange]);

  const updateStop = useCallback((idx: number, updates: Partial<GradientStop>) => {
    const newStops = gradient.stops.map((s, i) => i === idx ? { ...s, ...updates } : s);
    onChange({ ...gradient, stops: newStops });
  }, [gradient, onChange]);

  const addStop = useCallback(() => {
    if (gradient.stops.length >= 5) return;
    const newStop: GradientStop = { offset: 0.5, color: "#ffffff" };
    const stops = [...gradient.stops, newStop].sort((a, b) => a.offset - b.offset);
    onChange({ ...gradient, stops });
    setEditingStopIdx(stops.findIndex(s => s === newStop));
  }, [gradient, onChange]);

  const removeStop = useCallback((idx: number) => {
    if (gradient.stops.length <= 2) return;
    const stops = gradient.stops.filter((_, i) => i !== idx);
    onChange({ ...gradient, stops });
    setEditingStopIdx(Math.min(editingStopIdx, stops.length - 1));
  }, [gradient, onChange, editingStopIdx]);

  /* ---- Gradient CSS preview --------------------------------------- */

  const gradientCSS = gradient.type === "linear"
    ? `linear-gradient(${gradient.angle}deg, ${gradient.stops.map(s => `${s.color} ${s.offset * 100}%`).join(", ")})`
    : `radial-gradient(circle, ${gradient.stops.map(s => `${s.color} ${s.offset * 100}%`).join(", ")})`;

  const inputStyle = {
    width: "100%", padding: "5px 8px", fontSize: "0.78rem", fontWeight: 600 as const,
    border: "1px solid rgba(0,0,0,0.08)", borderRadius: 6, background: "#fff",
    color: "#1e293b", outline: "none", boxSizing: "border-box" as const,
  };

  const labelStyle = {
    fontSize: "0.6rem", fontWeight: 700 as const, color: "#94a3b8",
    textTransform: "uppercase" as const, letterSpacing: "0.05em",
  };

  return (
    <div style={{ display: "grid", gap: 8 }}>
      {/* Mode toggle */}
      <div style={{ display: "flex", gap: 4, background: "rgba(0,0,0,0.03)", borderRadius: 8, padding: 3 }}>
        {(["solid", "gradient"] as const).map((m) => (
          <button key={m} type="button" onClick={() => handleModeChange(m)}
            style={{
              flex: 1, padding: "5px 8px", borderRadius: 6, border: "none",
              background: mode === m ? "#fff" : "transparent",
              boxShadow: mode === m ? "0 1px 4px rgba(0,0,0,0.1)" : "none",
              cursor: "pointer", fontSize: "0.72rem", fontWeight: 600,
              color: mode === m ? BRAND_COLOR : "#64748b",
              textTransform: "capitalize",
            }}>
            {m}
          </button>
        ))}
      </div>

      {mode === "solid" && (
        <input type="color" value={typeof value === "string" ? value : "#4f46e5"}
          onChange={(e) => onChange(e.target.value)}
          style={{ width: "100%", height: 36, border: "1px solid rgba(0,0,0,0.08)", borderRadius: 6, cursor: "pointer", padding: 2 }}
        />
      )}

      {mode === "gradient" && (
        <>
          {/* Preview bar */}
          <div style={{
            height: 36, borderRadius: 8, background: gradientCSS,
            border: "1px solid rgba(0,0,0,0.08)", cursor: "pointer",
          }} />

          {/* Presets */}
          <div>
            <label style={labelStyle}>Presets</label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 4, marginTop: 4 }}>
              {PRESET_GRADIENTS.map((preset) => {
                const css = preset.fill.type === "linear"
                  ? `linear-gradient(${preset.fill.angle}deg, ${preset.fill.stops.map(s => `${s.color} ${s.offset * 100}%`).join(", ")})`
                  : `radial-gradient(circle, ${preset.fill.stops.map(s => `${s.color} ${s.offset * 100}%`).join(", ")})`;
                return (
                  <button key={preset.name} type="button" title={preset.name}
                    onClick={() => onChange(preset.fill)}
                    style={{
                      width: "100%", aspectRatio: "1", borderRadius: 6,
                      border: "1px solid rgba(0,0,0,0.08)", background: css,
                      cursor: "pointer", padding: 0,
                    }}
                  />
                );
              })}
            </div>
          </div>

          {/* Type toggle */}
          <div>
            <label style={labelStyle}>Type</label>
            <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
              {(["linear", "radial"] as const).map((t) => (
                <button key={t} type="button"
                  onClick={() => updateGradient({ type: t })}
                  style={{
                    flex: 1, padding: "5px 8px", borderRadius: 6,
                    border: `1px solid ${gradient.type === t ? BRAND_COLOR : "rgba(0,0,0,0.08)"}`,
                    background: gradient.type === t ? "rgba(123,44,191,0.06)" : "#fff",
                    cursor: "pointer", fontSize: "0.72rem", fontWeight: 600,
                    color: gradient.type === t ? BRAND_COLOR : "#64748b",
                    textTransform: "capitalize",
                  }}>
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Angle (for linear only) */}
          {gradient.type === "linear" && (
            <div>
              <label style={labelStyle}>Angle — {gradient.angle}°</label>
              <input type="range" min={0} max={360} step={1} value={gradient.angle}
                onChange={(e) => updateGradient({ angle: Number(e.target.value) })}
                style={{ width: "100%", accentColor: BRAND_COLOR }}
              />
            </div>
          )}

          {/* Color stops */}
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <label style={labelStyle}>Color Stops</label>
              {gradient.stops.length < 5 && (
                <button type="button" onClick={addStop}
                  style={{ background: "none", border: "none", cursor: "pointer", fontSize: "0.7rem", color: BRAND_COLOR, fontWeight: 600 }}>
                  + Add
                </button>
              )}
            </div>
            <div style={{ display: "grid", gap: 6, marginTop: 4 }}>
              {gradient.stops.map((stop, idx) => (
                <div key={idx} style={{ display: "flex", gap: 4, alignItems: "center" }}>
                  <input type="color" value={stop.color}
                    onChange={(e) => updateStop(idx, { color: e.target.value })}
                    style={{ width: 30, height: 26, border: "1px solid rgba(0,0,0,0.08)", borderRadius: 4, cursor: "pointer", padding: 1, flexShrink: 0 }}
                  />
                  <input type="number" min={0} max={100} step={1} value={Math.round(stop.offset * 100)}
                    onChange={(e) => updateStop(idx, { offset: Number(e.target.value) / 100 })}
                    style={{ ...inputStyle, width: 52, flexShrink: 0 }}
                  />
                  <span style={{ fontSize: "0.65rem", color: "#94a3b8" }}>%</span>
                  {gradient.stops.length > 2 && (
                    <button type="button" onClick={() => removeStop(idx)}
                      style={{ background: "none", border: "none", cursor: "pointer", fontSize: "0.85rem", color: "#94a3b8", padding: "0 2px", flexShrink: 0 }}>
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
