/* ------------------------------------------------------------------ *
 *  F17: ImageEditor — crop, flip, and adjust images                   *
 * ------------------------------------------------------------------ */

import { useState } from "react";
import type { ImageObject, ImageFilters } from "../engine/types";

const BRAND_COLOR = "#7b2cbf";

type ImageEditorProps = {
  image: ImageObject;
  onUpdate: (props: Partial<Omit<ImageObject, "id" | "type">>) => void;
  onClose: () => void;
};

const DEFAULT_FILTERS: ImageFilters = {
  brightness: 100, contrast: 100, saturation: 100, blur: 0, hueRotate: 0,
};

export function ImageEditor({ image, onUpdate, onClose }: ImageEditorProps) {
  const [filters, setFilters] = useState<ImageFilters>(image.filters ?? { ...DEFAULT_FILTERS });
  const [flipH, setFlipH] = useState(image.scaleX < 0);
  const [flipV, setFlipV] = useState(image.scaleY < 0);

  const applyFilters = (f: ImageFilters) => {
    setFilters(f);
    onUpdate({ filters: f });
  };

  const toggleFlipH = () => {
    const next = !flipH;
    setFlipH(next);
    onUpdate({ scaleX: Math.abs(image.scaleX) * (next ? -1 : 1) });
  };

  const toggleFlipV = () => {
    const next = !flipV;
    setFlipV(next);
    onUpdate({ scaleY: Math.abs(image.scaleY) * (next ? -1 : 1) });
  };

  const resetAll = () => {
    const f = { ...DEFAULT_FILTERS };
    setFilters(f);
    setFlipH(false);
    setFlipV(false);
    onUpdate({
      filters: f,
      scaleX: Math.abs(image.scaleX),
      scaleY: Math.abs(image.scaleY),
    });
  };

  const labelStyle: React.CSSProperties = {
    fontSize: "0.6rem", fontWeight: 700, color: "#94a3b8",
    textTransform: "uppercase", letterSpacing: "0.05em",
    display: "flex", justifyContent: "space-between",
  };

  const sliders: Array<{ key: keyof ImageFilters; label: string; min: number; max: number; unit: string }> = [
    { key: "brightness", label: "Brightness", min: 0, max: 200, unit: "%" },
    { key: "contrast", label: "Contrast", min: 0, max: 200, unit: "%" },
    { key: "saturation", label: "Saturation", min: 0, max: 200, unit: "%" },
    { key: "blur", label: "Blur", min: 0, max: 20, unit: "px" },
    { key: "hueRotate", label: "Hue Rotate", min: 0, max: 360, unit: "deg" },
  ];

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 1000,
      background: "rgba(0,0,0,0.5)", backdropFilter: "blur(8px)",
      display: "flex", alignItems: "center", justifyContent: "center",
    }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{
        width: 380, maxHeight: "80vh", overflowY: "auto",
        background: "#fff", borderRadius: 20, padding: 24,
        boxShadow: "0 24px 80px rgba(0,0,0,0.25)",
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <h2 style={{ margin: 0, fontSize: "1rem", fontWeight: 700, color: "#1e293b" }}>Edit Image</h2>
          <button type="button" onClick={onClose}
            style={{ background: "none", border: "none", fontSize: "1.2rem", cursor: "pointer", color: "#94a3b8" }}>
            ×
          </button>
        </div>

        {/* Flip controls */}
        <div style={{ display: "grid", gap: 8, marginBottom: 16 }}>
          <label style={{ ...labelStyle, justifyContent: "flex-start" }}>Transform</label>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" onClick={toggleFlipH}
              style={{
                flex: 1, padding: "8px 12px", borderRadius: 8,
                border: flipH ? `2px solid ${BRAND_COLOR}` : "1px solid rgba(0,0,0,0.08)",
                background: flipH ? "rgba(123,44,191,0.06)" : "#fff",
                cursor: "pointer", fontSize: "0.78rem", fontWeight: 600,
                color: flipH ? BRAND_COLOR : "#475569",
              }}>
              Flip H
            </button>
            <button type="button" onClick={toggleFlipV}
              style={{
                flex: 1, padding: "8px 12px", borderRadius: 8,
                border: flipV ? `2px solid ${BRAND_COLOR}` : "1px solid rgba(0,0,0,0.08)",
                background: flipV ? "rgba(123,44,191,0.06)" : "#fff",
                cursor: "pointer", fontSize: "0.78rem", fontWeight: 600,
                color: flipV ? BRAND_COLOR : "#475569",
              }}>
              Flip V
            </button>
          </div>
        </div>

        {/* Adjustment sliders */}
        <div style={{ display: "grid", gap: 10 }}>
          <label style={{ ...labelStyle, justifyContent: "flex-start" }}>Adjustments</label>
          {sliders.map(({ key, label, min, max, unit }) => (
            <div key={key}>
              <label style={labelStyle}>
                <span>{label}</span>
                <span style={{ color: "#64748b", fontWeight: 600 }}>{filters[key]}{unit}</span>
              </label>
              <input
                type="range" min={min} max={max} step={key === "blur" ? 0.5 : 1}
                value={filters[key]}
                onChange={(e) => applyFilters({ ...filters, [key]: Number(e.target.value) })}
                style={{ width: "100%", accentColor: BRAND_COLOR }}
              />
            </div>
          ))}
        </div>

        {/* Actions */}
        <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
          <button type="button" onClick={resetAll}
            style={{
              flex: 1, padding: "8px 12px", borderRadius: 10,
              border: "1px solid rgba(0,0,0,0.06)", background: "#fff",
              cursor: "pointer", fontSize: "0.78rem", fontWeight: 600, color: "#64748b",
            }}>
            Reset All
          </button>
          <button type="button" onClick={onClose}
            style={{
              flex: 1, padding: "8px 12px", borderRadius: 10,
              border: "none", background: `linear-gradient(135deg, ${BRAND_COLOR}, #a855f7)`,
              cursor: "pointer", fontSize: "0.78rem", fontWeight: 600, color: "#fff",
              boxShadow: "0 4px 12px rgba(123,44,191,0.2)",
            }}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
