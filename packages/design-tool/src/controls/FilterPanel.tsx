/* ------------------------------------------------------------------ *
 *  FilterPanel — Image filters & blend mode controls                  *
 * ------------------------------------------------------------------ */

import { useState } from "react";
import type { ImageFilters } from "../engine/types";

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
  filters: ImageFilters;
  blendMode?: string;
  onFiltersChange: (filters: ImageFilters) => void;
  onBlendModeChange?: (mode: string) => void;
  onRemoveBackground?: () => Promise<void>;
};

export function FilterPanel({
  filters,
  blendMode = "normal",
  onFiltersChange,
  onBlendModeChange,
  onRemoveBackground,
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
  const f = { ...DEFAULT_FILTERS, ...filters };

  const updateFilter = (key: keyof ImageFilters, value: number) => {
    onFiltersChange({ ...f, [key]: value });
  };

  const resetAll = () => {
    onFiltersChange({ ...DEFAULT_FILTERS });
  };

  const isDefault =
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

      {/* Blend Mode */}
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

      {/* Filter Sliders */}
      {sliders.map(({ key, label, min, max, unit }) => (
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

      {/* Reset */}
      {!isDefault && (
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
    </div>
  );
}
