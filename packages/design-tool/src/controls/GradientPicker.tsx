/* ------------------------------------------------------------------ *
 *  GradientPicker — Visual gradient editor for shape/text fills       *
 *                                                                      *
 *  Features: angle control with circular dial, color stop editor,     *
 *  preset gradients, linear/radial toggle, custom presets (localStorage)*
 * ------------------------------------------------------------------ */

import { useState, useCallback, useEffect, useRef } from "react";
import type { GradientFill, GradientStop, Fill, PatternFill } from "../engine/types";
import { isGradientFill, isPatternFill } from "../engine/types";

const BRAND_COLOR = "#7b2cbf";
const CUSTOM_PRESETS_KEY = "zomieks_custom_gradients";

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

/* ---- Preset patterns --------------------------------------------- */

const PRESET_PATTERNS: { name: string; fill: PatternFill }[] = [
  { name: "Stripes", fill: { type: "pattern", pattern: "stripes", foreground: "#1e293b", background: "#ffffff", scale: 1, rotation: 0 } },
  { name: "Dots", fill: { type: "pattern", pattern: "dots", foreground: "#7b2cbf", background: "#faf5ff", scale: 1, rotation: 0 } },
  { name: "Chevron", fill: { type: "pattern", pattern: "chevron", foreground: "#ef4444", background: "#fff1f2", scale: 1, rotation: 0 } },
  { name: "Crosshatch", fill: { type: "pattern", pattern: "crosshatch", foreground: "#475569", background: "#f8fafc", scale: 1, rotation: 0 } },
  { name: "Diagonal", fill: { type: "pattern", pattern: "diagonal", foreground: "#3b82f6", background: "#eff6ff", scale: 1, rotation: 0 } },
];

/* ---- Helper: pattern to CSS string (approx for preview) ---------- */

function patternToCSS(p: PatternFill): string {
  const size = Math.round(12 * p.scale);
  switch (p.pattern) {
    case "stripes":
      return `repeating-linear-gradient(${p.rotation}deg, ${p.foreground} 0px, ${p.foreground} ${size / 4}px, ${p.background} ${size / 4}px, ${p.background} ${size}px)`;
    case "dots":
      return `radial-gradient(circle ${size / 5}px, ${p.foreground} 99%, ${p.background} 100%)`;
    case "chevron":
      return `linear-gradient(${45 + p.rotation}deg, ${p.foreground} 25%, transparent 25%) -${size}px 0, linear-gradient(${-45 + p.rotation}deg, ${p.foreground} 25%, ${p.background} 25%)`;
    case "crosshatch":
      return `repeating-linear-gradient(${45 + p.rotation}deg, ${p.foreground} 0px, ${p.foreground} 1px, ${p.background} 1px, ${p.background} ${size}px)`;
    case "diagonal":
      return `repeating-linear-gradient(${45 + p.rotation}deg, ${p.foreground} 0px, ${p.foreground} 1px, ${p.background} 1px, ${p.background} ${size}px)`;
  }
}

/* ---- Custom preset persistence ----------------------------------- */

function loadCustomPresets(): { name: string; fill: GradientFill }[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PRESETS_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as { name: string; fill: GradientFill }[];
  } catch {
    return [];
  }
}

function saveCustomPresets(presets: { name: string; fill: GradientFill }[]) {
  try {
    localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(presets));
  } catch { /* quota exceeded — ignore */ }
}

/* ---- Helper: gradient to CSS string ------------------------------ */

function gradientToCSS(g: GradientFill): string {
  return g.type === "linear"
    ? `linear-gradient(${g.angle}deg, ${g.stops.map(s => `${s.color} ${s.offset * 100}%`).join(", ")})`
    : `radial-gradient(circle, ${g.stops.map(s => `${s.color} ${s.offset * 100}%`).join(", ")})`;
}

/* ---- Circular angle dial ----------------------------------------- */

function AngleDial({ angle, onChange }: { angle: number; onChange: (a: number) => void }) {
  const dialRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  const calcAngle = useCallback((e: { clientX: number; clientY: number }) => {
    const el = dialRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    let deg = Math.round(Math.atan2(dy, dx) * (180 / Math.PI) + 90);
    if (deg < 0) deg += 360;
    onChange(deg);
  }, [onChange]);

  useEffect(() => {
    if (!dragging) return;
    const move = (e: MouseEvent) => calcAngle(e);
    const up = () => setDragging(false);
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    return () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
  }, [dragging, calcAngle]);

  const rad = (angle - 90) * (Math.PI / 180);
  const r = 14;
  const kx = 18 + Math.cos(rad) * r;
  const ky = 18 + Math.sin(rad) * r;

  return (
    <div
      ref={dialRef}
      onMouseDown={(e) => { e.preventDefault(); setDragging(true); calcAngle(e); }}
      style={{
        width: 36,
        height: 36,
        borderRadius: "50%",
        border: "2px solid rgba(0,0,0,0.12)",
        background: "#fff",
        position: "relative",
        cursor: "pointer",
        flexShrink: 0,
      }}
      title={`${angle}deg — click & drag to adjust`}
    >
      {/* Center dot */}
      <div style={{
        position: "absolute",
        left: 15,
        top: 15,
        width: 6,
        height: 6,
        borderRadius: "50%",
        background: "#94a3b8",
      }} />
      {/* Direction indicator */}
      <div style={{
        position: "absolute",
        left: kx - 4,
        top: ky - 4,
        width: 8,
        height: 8,
        borderRadius: "50%",
        background: BRAND_COLOR,
        transition: dragging ? "none" : "all 0.1s ease",
      }} />
    </div>
  );
}

/* ---- Component --------------------------------------------------- */

type GradientPickerProps = {
  value: Fill;
  onChange: (fill: Fill) => void;
};

export function GradientPicker({ value, onChange }: GradientPickerProps) {
  const isGrad = isGradientFill(value);
  const isPat = isPatternFill(value);
  const gradient: GradientFill = isGrad
    ? value
    : { type: "linear", angle: 135, stops: [{ offset: 0, color: typeof value === "string" ? value : "#4f46e5" }, { offset: 1, color: "#a855f7" }] };
  const patternFill: PatternFill = isPat
    ? value
    : { type: "pattern", pattern: "stripes", foreground: "#1e293b", background: "#ffffff", scale: 1, rotation: 0 };

  const [mode, setMode] = useState<"solid" | "gradient" | "pattern">(isGrad ? "gradient" : isPat ? "pattern" : "solid");
  const [editingStopIdx, setEditingStopIdx] = useState(0);
  const [customPresets, setCustomPresets] = useState(() => loadCustomPresets());

  const handleModeChange = useCallback((newMode: "solid" | "gradient" | "pattern") => {
    setMode(newMode);
    if (newMode === "solid") {
      onChange(isGrad ? (gradient.stops[0]?.color ?? "#4f46e5") : isPat ? patternFill.foreground : (typeof value === "string" ? value : "#4f46e5"));
    } else if (newMode === "gradient") {
      onChange(gradient);
    } else {
      onChange(patternFill);
    }
  }, [gradient, patternFill, onChange, isGrad, isPat, value]);

  const updateGradient = useCallback((updates: Partial<GradientFill>) => {
    const newGrad = { ...gradient, ...updates };
    onChange(newGrad);
  }, [gradient, onChange]);

  const updateStop = useCallback((idx: number, updates: Partial<GradientStop>) => {
    const newStops = gradient.stops.map((s, i) => i === idx ? { ...s, ...updates } : s);
    onChange({ ...gradient, stops: newStops });
  }, [gradient, onChange]);

  const addStop = useCallback(() => {
    if (gradient.stops.length >= 10) return;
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

  /* ---- Save custom preset ----------------------------------------- */

  const savePreset = useCallback(() => {
    const name = `Custom ${customPresets.length + 1}`;
    const newPresets = [...customPresets, { name, fill: { ...gradient } }];
    setCustomPresets(newPresets);
    saveCustomPresets(newPresets);
  }, [gradient, customPresets]);

  const deleteCustomPreset = useCallback((idx: number) => {
    const newPresets = customPresets.filter((_, i) => i !== idx);
    setCustomPresets(newPresets);
    saveCustomPresets(newPresets);
  }, [customPresets]);

  /* ---- Gradient CSS preview --------------------------------------- */

  const gradientCSS = gradientToCSS(gradient);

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
        {(["solid", "gradient", "pattern"] as const).map((m) => (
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
          {/* F20: Visual gradient preview bar */}
          <div style={{
            height: 36, borderRadius: 8, background: gradientCSS,
            border: "1px solid rgba(0,0,0,0.08)", cursor: "pointer",
          }} />

          {/* Presets (built-in) */}
          <div>
            <label style={labelStyle}>Presets</label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 4, marginTop: 4 }}>
              {PRESET_GRADIENTS.map((preset) => {
                const css = gradientToCSS(preset.fill);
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

          {/* F20: Custom presets (from localStorage) */}
          {customPresets.length > 0 && (
            <div>
              <label style={labelStyle}>Saved Presets</label>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 4, marginTop: 4 }}>
                {customPresets.map((preset, idx) => {
                  const css = gradientToCSS(preset.fill);
                  return (
                    <div key={idx} style={{ position: "relative" }}>
                      <button type="button" title={preset.name}
                        onClick={() => onChange(preset.fill)}
                        style={{
                          width: "100%", aspectRatio: "1", borderRadius: 6,
                          border: "1px solid rgba(0,0,0,0.08)", background: css,
                          cursor: "pointer", padding: 0,
                        }}
                      />
                      <button type="button" title="Delete preset"
                        onClick={(e) => { e.stopPropagation(); deleteCustomPreset(idx); }}
                        style={{
                          position: "absolute", top: -4, right: -4,
                          width: 14, height: 14, borderRadius: "50%",
                          background: "#ef4444", color: "#fff", border: "none",
                          cursor: "pointer", fontSize: "0.55rem", lineHeight: 1,
                          display: "flex", alignItems: "center", justifyContent: "center",
                        }}
                      >
                        x
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* F20: Save Preset button */}
          <button type="button" onClick={savePreset}
            style={{
              padding: "5px 10px", borderRadius: 6,
              border: `1px solid ${BRAND_COLOR}`,
              background: "rgba(123,44,191,0.06)",
              cursor: "pointer", fontSize: "0.7rem", fontWeight: 600,
              color: BRAND_COLOR, textAlign: "center",
            }}>
            Save Preset
          </button>

          {/* Type toggle */}
          <div>
            <label style={labelStyle}>Type</label>
            <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
              {(["linear", "radial", "conic"] as const).map((t) => (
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

          {/* F20: Angle with circular dial (for linear only) */}
          {gradient.type === "linear" && (
            <div>
              <label style={labelStyle}>Angle — {gradient.angle}deg</label>
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 4 }}>
                <AngleDial angle={gradient.angle} onChange={(a) => updateGradient({ angle: a })} />
                <input type="range" min={0} max={360} step={1} value={gradient.angle}
                  onChange={(e) => updateGradient({ angle: Number(e.target.value) })}
                  style={{ flex: 1, accentColor: BRAND_COLOR }}
                />
              </div>
            </div>
          )}

          {/* Color stops */}
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <label style={labelStyle}>Color Stops ({gradient.stops.length}/10)</label>
              {gradient.stops.length < 10 && (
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
                      x
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {mode === "pattern" && (
        <>
          {/* Pattern presets */}
          <div>
            <label style={labelStyle}>Pattern Presets</label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 4, marginTop: 4 }}>
              {PRESET_PATTERNS.map((preset) => {
                const css = patternToCSS(preset.fill);
                return (
                  <button key={preset.name} type="button" title={preset.name}
                    onClick={() => onChange({ ...preset.fill, foreground: patternFill.foreground, background: patternFill.background })}
                    style={{
                      width: "100%", aspectRatio: "1", borderRadius: 6,
                      border: patternFill.pattern === preset.fill.pattern ? `2px solid ${BRAND_COLOR}` : "1px solid rgba(0,0,0,0.08)",
                      background: css, backgroundSize: `${Math.round(12 * preset.fill.scale)}px ${Math.round(12 * preset.fill.scale)}px`,
                      cursor: "pointer", padding: 0,
                    }}
                  />
                );
              })}
            </div>
          </div>

          {/* Preview */}
          <div style={{
            height: 36, borderRadius: 8,
            background: patternToCSS(patternFill),
            backgroundSize: `${Math.round(12 * patternFill.scale)}px ${Math.round(12 * patternFill.scale)}px`,
            border: "1px solid rgba(0,0,0,0.08)",
          }} />

          {/* Foreground color */}
          <div>
            <label style={labelStyle}>Foreground</label>
            <input type="color" value={patternFill.foreground}
              onChange={(e) => onChange({ ...patternFill, foreground: e.target.value })}
              style={{ width: "100%", height: 30, border: "1px solid rgba(0,0,0,0.08)", borderRadius: 6, cursor: "pointer", padding: 2, marginTop: 4 }}
            />
          </div>

          {/* Background color */}
          <div>
            <label style={labelStyle}>Background</label>
            <input type="color" value={patternFill.background}
              onChange={(e) => onChange({ ...patternFill, background: e.target.value })}
              style={{ width: "100%", height: 30, border: "1px solid rgba(0,0,0,0.08)", borderRadius: 6, cursor: "pointer", padding: 2, marginTop: 4 }}
            />
          </div>

          {/* Scale slider */}
          <div>
            <label style={{ ...labelStyle, display: "flex", justifyContent: "space-between" }}>
              <span>Scale</span>
              <span style={{ color: "#64748b", fontWeight: 600 }}>{patternFill.scale.toFixed(1)}x</span>
            </label>
            <input type="range" min={0.5} max={3.0} step={0.1} value={patternFill.scale}
              onChange={(e) => onChange({ ...patternFill, scale: Number(e.target.value) })}
              style={{ width: "100%", accentColor: BRAND_COLOR, marginTop: 4 }}
            />
          </div>

          {/* Rotation slider */}
          <div>
            <label style={{ ...labelStyle, display: "flex", justifyContent: "space-between" }}>
              <span>Rotation</span>
              <span style={{ color: "#64748b", fontWeight: 600 }}>{Math.round(patternFill.rotation)}deg</span>
            </label>
            <input type="range" min={0} max={360} step={1} value={patternFill.rotation}
              onChange={(e) => onChange({ ...patternFill, rotation: Number(e.target.value) })}
              style={{ width: "100%", accentColor: BRAND_COLOR, marginTop: 4 }}
            />
          </div>
        </>
      )}
    </div>
  );
}
