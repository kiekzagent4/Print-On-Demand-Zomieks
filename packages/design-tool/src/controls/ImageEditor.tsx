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
  pixelate: 0, posterize: 0, invert: false, noise: 0, emboss: 0,
};

const DEFAULT_CROP = { x: 0, y: 0, width: 1, height: 1 };

export function ImageEditor({ image, onUpdate, onClose }: ImageEditorProps) {
  const [filters, setFilters] = useState<ImageFilters>(image.filters ?? { ...DEFAULT_FILTERS });
  const [flipH, setFlipH] = useState(image.scaleX < 0);
  const [flipV, setFlipV] = useState(image.scaleY < 0);

  // F18: Crop state
  const [cropActive, setCropActive] = useState(false);
  const [crop, setCrop] = useState(image.cropRect ?? { ...DEFAULT_CROP });

  const applyCrop = () => {
    // Clamp values to valid 0-1 range
    const clamped = {
      x: Math.max(0, Math.min(1, crop.x)),
      y: Math.max(0, Math.min(1, crop.y)),
      width: Math.max(0.05, Math.min(1, crop.width)),
      height: Math.max(0.05, Math.min(1, crop.height)),
    };
    // Ensure x+width and y+height don't exceed 1
    clamped.width = Math.min(clamped.width, 1 - clamped.x);
    clamped.height = Math.min(clamped.height, 1 - clamped.y);
    setCrop(clamped);
    onUpdate({ cropRect: clamped });
    setCropActive(false);
  };

  const resetCrop = () => {
    const full = { ...DEFAULT_CROP };
    setCrop(full);
    onUpdate({ cropRect: null });
    setCropActive(false);
  };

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
    setCrop({ ...DEFAULT_CROP });
    setCropActive(false);
    onUpdate({
      filters: f,
      scaleX: Math.abs(image.scaleX),
      scaleY: Math.abs(image.scaleY),
      cropRect: null,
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

        {/* F18: Crop controls */}
        <div style={{ display: "grid", gap: 8, marginBottom: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <label style={{ ...labelStyle, justifyContent: "flex-start" }}>Crop</label>
            {image.cropRect && (
              <span style={{ fontSize: "0.6rem", color: BRAND_COLOR, fontWeight: 600 }}>Active</span>
            )}
          </div>
          {!cropActive ? (
            <button type="button" onClick={() => setCropActive(true)}
              style={{
                padding: "8px 12px", borderRadius: 8,
                border: image.cropRect ? `2px solid ${BRAND_COLOR}` : "1px solid rgba(0,0,0,0.08)",
                background: image.cropRect ? "rgba(123,44,191,0.06)" : "#fff",
                cursor: "pointer", fontSize: "0.78rem", fontWeight: 600,
                color: image.cropRect ? BRAND_COLOR : "#475569",
              }}>
              {image.cropRect ? "Edit Crop" : "Crop Image"}
            </button>
          ) : (
            <div style={{ display: "grid", gap: 8, padding: "8px 0" }}>
              {/* Crop preview indicator */}
              <div style={{
                width: "100%", aspectRatio: "4/3", borderRadius: 8,
                border: "1px solid rgba(0,0,0,0.08)", background: "#f8fafc",
                position: "relative", overflow: "hidden",
              }}>
                {/* Full image area */}
                <div style={{ width: "100%", height: "100%", background: "rgba(0,0,0,0.3)" }} />
                {/* Crop region highlight */}
                <div style={{
                  position: "absolute",
                  left: `${crop.x * 100}%`,
                  top: `${crop.y * 100}%`,
                  width: `${crop.width * 100}%`,
                  height: `${crop.height * 100}%`,
                  background: "rgba(255,255,255,0.7)",
                  border: `2px solid ${BRAND_COLOR}`,
                  borderRadius: 2,
                  boxSizing: "border-box",
                }} />
              </div>
              {/* Crop input fields */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                {([
                  { key: "x" as const, label: "Left %" },
                  { key: "y" as const, label: "Top %" },
                  { key: "width" as const, label: "Width %" },
                  { key: "height" as const, label: "Height %" },
                ] as const).map(({ key, label }) => (
                  <div key={key}>
                    <label style={{ ...labelStyle, fontSize: "0.55rem" }}>{label}</label>
                    <input
                      type="number"
                      min={0}
                      max={key === "width" || key === "height" ? 100 : 99}
                      step={1}
                      value={Math.round(crop[key] * 100)}
                      onChange={(e) => {
                        const val = Number(e.target.value) / 100;
                        setCrop((prev) => ({ ...prev, [key]: val }));
                      }}
                      onClick={(e) => e.stopPropagation()}
                      style={{
                        width: "100%", padding: "5px 6px", fontSize: "0.75rem",
                        border: "1px solid rgba(0,0,0,0.08)", borderRadius: 6,
                        background: "#fff", color: "#1e293b", outline: "none",
                        boxSizing: "border-box", fontWeight: 600,
                      }}
                      onFocus={(e) => { e.currentTarget.style.borderColor = BRAND_COLOR; }}
                      onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.08)"; }}
                    />
                  </div>
                ))}
              </div>
              {/* Crop action buttons */}
              <div style={{ display: "flex", gap: 6 }}>
                <button type="button" onClick={resetCrop}
                  style={{
                    flex: 1, padding: "7px 10px", borderRadius: 8,
                    border: "1px solid rgba(0,0,0,0.06)", background: "#fff",
                    cursor: "pointer", fontSize: "0.72rem", fontWeight: 600, color: "#64748b",
                  }}>
                  Reset Crop
                </button>
                <button type="button" onClick={applyCrop}
                  style={{
                    flex: 1, padding: "7px 10px", borderRadius: 8,
                    border: "none", background: `linear-gradient(135deg, ${BRAND_COLOR}, #a855f7)`,
                    cursor: "pointer", fontSize: "0.72rem", fontWeight: 600, color: "#fff",
                    boxShadow: "0 2px 8px rgba(123,44,191,0.2)",
                  }}>
                  Apply Crop
                </button>
              </div>
            </div>
          )}
        </div>

        {/* #5: Image Border */}
        <div style={{ display: "grid", gap: 8, marginBottom: 16 }}>
          <label style={{ ...labelStyle, justifyContent: "flex-start" }}>Border</label>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input
              type="color"
              value={image.stroke || "#000000"}
              onChange={(e) => onUpdate({ stroke: e.target.value, strokeWidth: image.strokeWidth || 2 })}
              style={{ width: 36, height: 30, border: "1px solid rgba(0,0,0,0.08)", borderRadius: 6, cursor: "pointer", padding: 2 }}
            />
            <div style={{ flex: 1 }}>
              <label style={{ ...labelStyle, fontSize: "0.55rem" }}>
                <span>Width</span>
                <span style={{ color: "#64748b", fontWeight: 600 }}>{image.strokeWidth ?? 0}px</span>
              </label>
              <input
                type="range"
                min={0}
                max={10}
                step={0.5}
                value={image.strokeWidth ?? 0}
                onChange={(e) => {
                  const w = Number(e.target.value);
                  onUpdate({ strokeWidth: w, stroke: w > 0 ? (image.stroke || "#000000") : "" });
                }}
                style={{ width: "100%", accentColor: BRAND_COLOR }}
              />
            </div>
            {image.stroke && (image.strokeWidth ?? 0) > 0 && (
              <button type="button" onClick={() => onUpdate({ stroke: "", strokeWidth: 0 })}
                style={{
                  padding: "4px 8px", borderRadius: 6, border: "1px solid rgba(0,0,0,0.06)",
                  background: "#fff", cursor: "pointer", fontSize: "0.65rem", color: "#94a3b8",
                }}>
                Clear
              </button>
            )}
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
                value={Number(filters[key]) || 0}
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
