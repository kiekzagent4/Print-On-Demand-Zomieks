/* ------------------------------------------------------------------ *
 *  FilterPanel — Image filters, blend mode & drop shadow controls     *
 * ------------------------------------------------------------------ */

import { useState } from "react";
import type { ImageFilters, BaseObject } from "../engine/types";

type InnerShadow = NonNullable<BaseObject["innerShadow"]>;
type GlowEffect = NonNullable<BaseObject["glowEffect"]>;

const BRAND_COLOR = "#7b2cbf";

const DEFAULT_FILTERS: ImageFilters = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  blur: 0,
  hueRotate: 0,
};

const BLEND_MODES = [
  "normal", "multiply", "screen", "overlay", "darken", "lighten",
] as const;

type FilterPanelProps = {
  /** Image filters — pass undefined/null when selected element is not an image. */
  filters?: ImageFilters | null;
  blendMode?: string;
  onFiltersChange?: (filters: ImageFilters) => void;
  onBlendModeChange?: (mode: string) => void;
  onRemoveBackground?: () => Promise<void>;
  /** F16: Drop shadow for ALL element types. */
  dropShadow?: BaseObject["dropShadow"];
  onDropShadowChange?: (shadow: BaseObject["dropShadow"]) => void;
  /** #4: Inner shadow effect. */
  innerShadow?: BaseObject["innerShadow"];
  onInnerShadowChange?: (shadow: BaseObject["innerShadow"]) => void;
  /** #4: Glow effect. */
  glowEffect?: BaseObject["glowEffect"];
  onGlowEffectChange?: (glow: BaseObject["glowEffect"]) => void;
  /** Which element type is selected — controls which sections to show. */
  elementType?: "text" | "image" | "shape";
};

export function FilterPanel({
  filters,
  blendMode = "normal",
  onFiltersChange,
  onBlendModeChange,
  onRemoveBackground,
  dropShadow,
  onDropShadowChange,
  innerShadow,
  onInnerShadowChange,
  glowEffect,
  onGlowEffectChange,
  elementType,
}: FilterPanelProps) {
  const [removingBg, setRemovingBg] = useState(false);

  const handleRemoveBg = async () => {
    if (!onRemoveBackground || removingBg) return;
    setRemovingBg(true);
    try {
      await onRemoveBackground();
    } finally {
      setRemovingBg(false);
    }
  };

  const showFilters = !!onFiltersChange && !!filters;
  const f = showFilters ? { ...DEFAULT_FILTERS, ...filters } : DEFAULT_FILTERS;

  const updateFilter = (key: keyof ImageFilters, value: number) => {
    if (onFiltersChange) onFiltersChange({ ...f, [key]: value });
  };

  const resetAll = () => {
    if (onFiltersChange) onFiltersChange({ ...DEFAULT_FILTERS });
  };

  const isDefault = showFilters &&
    f.brightness === 100 && f.contrast === 100 && f.saturation === 100 &&
    f.blur === 0 && f.hueRotate === 0;

  const labelStyle: React.CSSProperties = {
    fontSize: "0.6rem", fontWeight: 700, color: "#94a3b8",
    textTransform: "uppercase", letterSpacing: "0.05em",
    display: "flex", justifyContent: "space-between",
  };
  const sliderStyle: React.CSSProperties = { width: "100%", accentColor: BRAND_COLOR };

  const sliders: Array<{ key: keyof ImageFilters; label: string; min: number; max: number; unit: string }> = [
    { key: "brightness", label: "Brightness", min: 0, max: 200, unit: "%" },
    { key: "contrast", label: "Contrast", min: 0, max: 200, unit: "%" },
    { key: "saturation", label: "Saturation", min: 0, max: 200, unit: "%" },
    { key: "blur", label: "Blur", min: 0, max: 20, unit: "px" },
    { key: "hueRotate", label: "Hue Rotate", min: 0, max: 360, unit: "°" },
  ];

  /* ---- Drop shadow helpers ---------------------------------------- */

  const shadowEnabled = !!dropShadow;
  const shadow = dropShadow ?? { offsetX: 3, offsetY: 3, blur: 8, color: "rgba(0,0,0,0.4)" };

  const updateShadow = (updates: Partial<NonNullable<BaseObject["dropShadow"]>>) => {
    if (onDropShadowChange) {
      onDropShadowChange({ ...shadow, ...updates });
    }
  };

  return (
    <div style={{ display: "grid", gap: 8 }}>
      {/* AI Background Remover */}
      {onRemoveBackground && (
        <button
          type="button"
          onClick={handleRemoveBg}
          disabled={removingBg}
          style={{
            padding: "8px 12px", borderRadius: 8,
            border: "none",
            background: removingBg ? "#e2e8f0" : `linear-gradient(135deg, ${BRAND_COLOR}, #c084fc)`,
            cursor: removingBg ? "wait" : "pointer",
            fontSize: "0.78rem", fontWeight: 700,
            color: removingBg ? "#94a3b8" : "#fff",
            textAlign: "center",
            display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
            transition: "all 0.2s ease",
          }}
        >
          {removingBg ? (
            <>
              <span style={{ display: "inline-block", width: 14, height: 14, border: "2px solid #94a3b8", borderTopColor: "transparent", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
              Removing...
            </>
          ) : (
            <>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 5h14v14H5z" opacity="0.3" />
                <path d="M9 3H5a2 2 0 0 0-2 2v4" />
                <path d="M15 3h4a2 2 0 0 1 2 2v4" />
                <path d="M9 21H5a2 2 0 0 1-2-2v-4" />
                <path d="M15 21h4a2 2 0 0 0 2-2v-4" />
              </svg>
              Remove Background (2 credits)
            </>
          )}
        </button>
      )}

      {/* F19: Blend Mode — shows for ALL element types */}
      {onBlendModeChange && (
        <div>
          <label style={{ fontSize: "0.6rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" }}>
            Blend Mode
          </label>
          <select
            value={blendMode}
            onChange={(e) => onBlendModeChange(e.target.value)}
            style={{
              width: "100%", padding: "5px 8px", fontSize: "0.78rem",
              border: "1px solid rgba(0,0,0,0.08)", borderRadius: 6,
              background: "#fff", color: "#1e293b", outline: "none",
              textTransform: "capitalize",
            }}
          >
            {BLEND_MODES.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>
      )}

      {/* Filter Sliders (image only) */}
      {showFilters && sliders.map(({ key, label, min, max, unit }) => (
        <div key={key}>
          <label style={labelStyle}>
            <span>{label}</span>
            <span style={{ color: "#64748b", fontWeight: 600 }}>
              {f[key]}{unit}
            </span>
          </label>
          <input
            type="range" min={min} max={max} step={key === "blur" ? 0.5 : 1}
            value={f[key]}
            onChange={(e) => updateFilter(key, Number(e.target.value))}
            style={sliderStyle}
          />
        </div>
      ))}

      {/* Reset filters (image only) */}
      {showFilters && !isDefault && (
        <button
          type="button"
          onClick={resetAll}
          style={{
            padding: "6px 12px", borderRadius: 8,
            border: "1px solid rgba(0,0,0,0.06)", background: "#fff",
            cursor: "pointer", fontSize: "0.72rem", fontWeight: 600,
            color: "#ef4444", textAlign: "center",
          }}
        >
          Reset Filters
        </button>
      )}

      {/* F16: Drop Shadow — shows for ALL element types */}
      {onDropShadowChange && (
        <>
          <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.06)", margin: "2px 0" }} />
          <div style={{ display: "grid", gap: 6 }}>
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "0.75rem", color: "#475569", cursor: "pointer", fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={shadowEnabled}
                onChange={(e) => {
                  if (e.target.checked) {
                    onDropShadowChange({ offsetX: 3, offsetY: 3, blur: 8, color: "rgba(0,0,0,0.4)" });
                  } else {
                    onDropShadowChange(null);
                  }
                }}
                style={{ accentColor: BRAND_COLOR }}
              />
              Drop Shadow
            </label>

            {shadowEnabled && (
              <div style={{ display: "grid", gap: 6, padding: 8, background: "rgba(255,255,255,0.5)", borderRadius: 10, border: "1px solid rgba(255,255,255,0.4)" }}>
                <div>
                  <label style={labelStyle}>
                    <span>X Offset</span>
                    <span style={{ color: "#64748b", fontWeight: 600 }}>{shadow.offsetX}px</span>
                  </label>
                  <input type="range" min={-20} max={20} step={1} value={shadow.offsetX}
                    onChange={(e) => updateShadow({ offsetX: Number(e.target.value) })}
                    style={sliderStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>
                    <span>Y Offset</span>
                    <span style={{ color: "#64748b", fontWeight: 600 }}>{shadow.offsetY}px</span>
                  </label>
                  <input type="range" min={-20} max={20} step={1} value={shadow.offsetY}
                    onChange={(e) => updateShadow({ offsetY: Number(e.target.value) })}
                    style={sliderStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>
                    <span>Blur</span>
                    <span style={{ color: "#64748b", fontWeight: 600 }}>{shadow.blur}px</span>
                  </label>
                  <input type="range" min={0} max={30} step={1} value={shadow.blur}
                    onChange={(e) => updateShadow({ blur: Number(e.target.value) })}
                    style={sliderStyle}
                  />
                </div>
                <div>
                  <label style={{ ...labelStyle, alignItems: "center" }}>
                    <span>Color</span>
                    <input type="color"
                      value={shadow.color.startsWith("rgba") ? "#000000" : shadow.color}
                      onChange={(e) => updateShadow({ color: e.target.value })}
                      style={{ width: 28, height: 22, border: "2px solid #e2e8f0", borderRadius: 4, cursor: "pointer", padding: 0 }}
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* #4: Inner Shadow */}
      {onInnerShadowChange && (
        <>
          <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.06)", margin: "2px 0" }} />
          <div style={{ display: "grid", gap: 6 }}>
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "0.75rem", color: "#475569", cursor: "pointer", fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={!!innerShadow}
                onChange={(e) => {
                  if (e.target.checked) {
                    onInnerShadowChange({ offsetX: 2, offsetY: 2, blur: 6, color: "rgba(0,0,0,0.4)" });
                  } else {
                    onInnerShadowChange(null);
                  }
                }}
                style={{ accentColor: BRAND_COLOR }}
              />
              Inner Shadow
            </label>

            {innerShadow && (() => {
              const is: InnerShadow = innerShadow;
              const updateIS = (updates: Partial<InnerShadow>) => {
                onInnerShadowChange({ ...is, ...updates });
              };
              return (
                <div style={{ display: "grid", gap: 6, padding: 8, background: "rgba(255,255,255,0.5)", borderRadius: 10, border: "1px solid rgba(255,255,255,0.4)" }}>
                  <div>
                    <label style={labelStyle}>
                      <span>X Offset</span>
                      <span style={{ color: "#64748b", fontWeight: 600 }}>{is.offsetX}px</span>
                    </label>
                    <input type="range" min={-20} max={20} step={1} value={is.offsetX}
                      onChange={(e) => updateIS({ offsetX: Number(e.target.value) })}
                      style={sliderStyle}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>
                      <span>Y Offset</span>
                      <span style={{ color: "#64748b", fontWeight: 600 }}>{is.offsetY}px</span>
                    </label>
                    <input type="range" min={-20} max={20} step={1} value={is.offsetY}
                      onChange={(e) => updateIS({ offsetY: Number(e.target.value) })}
                      style={sliderStyle}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>
                      <span>Blur</span>
                      <span style={{ color: "#64748b", fontWeight: 600 }}>{is.blur}px</span>
                    </label>
                    <input type="range" min={0} max={30} step={1} value={is.blur}
                      onChange={(e) => updateIS({ blur: Number(e.target.value) })}
                      style={sliderStyle}
                    />
                  </div>
                  <div>
                    <label style={{ ...labelStyle, alignItems: "center" }}>
                      <span>Color</span>
                      <input type="color"
                        value={is.color.startsWith("rgba") ? "#000000" : is.color}
                        onChange={(e) => updateIS({ color: e.target.value })}
                        style={{ width: 28, height: 22, border: "2px solid #e2e8f0", borderRadius: 4, cursor: "pointer", padding: 0 }}
                      />
                    </label>
                  </div>
                </div>
              );
            })()}
          </div>
        </>
      )}

      {/* #4: Glow Effect */}
      {onGlowEffectChange && (
        <>
          <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.06)", margin: "2px 0" }} />
          <div style={{ display: "grid", gap: 6 }}>
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "0.75rem", color: "#475569", cursor: "pointer", fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={!!glowEffect}
                onChange={(e) => {
                  if (e.target.checked) {
                    onGlowEffectChange({ blur: 15, color: "#facc15", opacity: 0.8 });
                  } else {
                    onGlowEffectChange(null);
                  }
                }}
                style={{ accentColor: BRAND_COLOR }}
              />
              Outer Glow
            </label>

            {glowEffect && (() => {
              const ge: GlowEffect = glowEffect;
              const updateGE = (updates: Partial<GlowEffect>) => {
                onGlowEffectChange({ ...ge, ...updates });
              };
              return (
                <div style={{ display: "grid", gap: 6, padding: 8, background: "rgba(255,255,255,0.5)", borderRadius: 10, border: "1px solid rgba(255,255,255,0.4)" }}>
                  <div>
                    <label style={labelStyle}>
                      <span>Blur</span>
                      <span style={{ color: "#64748b", fontWeight: 600 }}>{ge.blur}px</span>
                    </label>
                    <input type="range" min={0} max={40} step={1} value={ge.blur}
                      onChange={(e) => updateGE({ blur: Number(e.target.value) })}
                      style={sliderStyle}
                    />
                  </div>
                  <div>
                    <label style={{ ...labelStyle, alignItems: "center" }}>
                      <span>Color</span>
                      <input type="color"
                        value={ge.color.startsWith("rgba") ? "#facc15" : ge.color}
                        onChange={(e) => updateGE({ color: e.target.value })}
                        style={{ width: 28, height: 22, border: "2px solid #e2e8f0", borderRadius: 4, cursor: "pointer", padding: 0 }}
                      />
                    </label>
                  </div>
                  <div>
                    <label style={labelStyle}>
                      <span>Opacity</span>
                      <span style={{ color: "#64748b", fontWeight: 600 }}>{Math.round((ge.opacity ?? 1) * 100)}%</span>
                    </label>
                    <input type="range" min={0} max={100} step={1} value={Math.round((ge.opacity ?? 1) * 100)}
                      onChange={(e) => updateGE({ opacity: Number(e.target.value) / 100 })}
                      style={sliderStyle}
                    />
                  </div>
                </div>
              );
            })()}
          </div>
        </>
      )}
    </div>
  );
}
