/* ------------------------------------------------------------------ *
 *  TransformPanel — Numeric position/size/rotation/opacity inputs     *
 *  for precision control of the selected design object.               *
 * ------------------------------------------------------------------ */

import { useState, useCallback } from "react";
import type { DesignObject } from "../engine/types";

const BRAND_COLOR = "#7b2cbf";

type TransformPanelProps = {
  selectedObject: DesignObject | null;
  onUpdate: (id: string, props: Partial<DesignObject>) => void;
};

export function TransformPanel({ selectedObject, onUpdate }: TransformPanelProps) {
  const [lockAspect, setLockAspect] = useState(true);

  const handleUpdate = useCallback(
    (props: Partial<DesignObject>) => {
      if (!selectedObject) return;
      onUpdate(selectedObject.id, props);
    },
    [selectedObject, onUpdate],
  );

  if (!selectedObject) return null;

  const scaledW = Math.round(selectedObject.width * selectedObject.scaleX);
  const scaledH = Math.round(selectedObject.height * selectedObject.scaleY);
  const rotDeg = Math.round((selectedObject.rotation * 180) / Math.PI);
  const opacityPct = Math.round((selectedObject.opacity ?? 1) * 100);

  const handleWidthChange = (v: number) => {
    if (!isFinite(v) || v <= 0 || selectedObject.width <= 0) return;
    const newScaleX = v / selectedObject.width;
    if (lockAspect) {
      const ratio = newScaleX / selectedObject.scaleX;
      handleUpdate({ scaleX: newScaleX, scaleY: selectedObject.scaleY * ratio } as Partial<DesignObject>);
    } else {
      handleUpdate({ scaleX: newScaleX } as Partial<DesignObject>);
    }
  };

  const handleHeightChange = (v: number) => {
    if (!isFinite(v) || v <= 0 || selectedObject.height <= 0) return;
    const newScaleY = v / selectedObject.height;
    if (lockAspect) {
      const ratio = newScaleY / selectedObject.scaleY;
      handleUpdate({ scaleX: selectedObject.scaleX * ratio, scaleY: newScaleY } as Partial<DesignObject>);
    } else {
      handleUpdate({ scaleY: newScaleY } as Partial<DesignObject>);
    }
  };

  const inputStyle: React.CSSProperties = {
    width: 60,
    padding: "4px 6px",
    fontSize: "0.74rem",
    fontWeight: 600,
    fontVariantNumeric: "tabular-nums",
    border: "1px solid rgba(0,0,0,0.08)",
    borderRadius: 5,
    background: "#fff",
    color: "#1e293b",
    outline: "none",
    boxSizing: "border-box" as const,
    textAlign: "right" as const,
  };

  const labelStyle: React.CSSProperties = {
    fontSize: "0.6rem",
    fontWeight: 700,
    color: "#94a3b8",
    textTransform: "uppercase" as const,
    letterSpacing: "0.05em",
    minWidth: 14,
  };

  const rowStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: 4,
  };

  return (
    <div style={{ display: "grid", gap: 4 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: "0.65rem", fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.04em" }}>
          Transform
        </span>
      </div>

      {/* Row 1: X / Y */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
        <div style={rowStyle}>
          <span style={labelStyle}>X</span>
          <input
            type="number"
            value={Math.round(selectedObject.x)}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (isFinite(v)) handleUpdate({ x: v } as Partial<DesignObject>);
            }}
            style={inputStyle}
            onFocus={(e) => { e.currentTarget.style.borderColor = BRAND_COLOR; }}
            onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.08)"; }}
          />
        </div>
        <div style={rowStyle}>
          <span style={labelStyle}>Y</span>
          <input
            type="number"
            value={Math.round(selectedObject.y)}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (isFinite(v)) handleUpdate({ y: v } as Partial<DesignObject>);
            }}
            style={inputStyle}
            onFocus={(e) => { e.currentTarget.style.borderColor = BRAND_COLOR; }}
            onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.08)"; }}
          />
        </div>
      </div>

      {/* Row 2: W / H with lock */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", gap: 4, alignItems: "center" }}>
        <div style={rowStyle}>
          <span style={labelStyle}>W</span>
          <input
            type="number"
            value={scaledW}
            min={1}
            onChange={(e) => handleWidthChange(Number(e.target.value))}
            style={inputStyle}
            onFocus={(e) => { e.currentTarget.style.borderColor = BRAND_COLOR; }}
            onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.08)"; }}
          />
        </div>
        <button
          type="button"
          onClick={() => setLockAspect((v) => !v)}
          title={lockAspect ? "Unlock aspect ratio" : "Lock aspect ratio"}
          style={{
            background: "none",
            border: "none",
            cursor: "pointer",
            padding: "2px 4px",
            fontSize: "0.85rem",
            color: lockAspect ? BRAND_COLOR : "#cbd5e1",
            lineHeight: 1,
          }}
        >
          {lockAspect ? "\u{1F517}" : "\u{26D3}\uFE0F"}
        </button>
        <div style={rowStyle}>
          <span style={labelStyle}>H</span>
          <input
            type="number"
            value={scaledH}
            min={1}
            onChange={(e) => handleHeightChange(Number(e.target.value))}
            style={inputStyle}
            onFocus={(e) => { e.currentTarget.style.borderColor = BRAND_COLOR; }}
            onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.08)"; }}
          />
        </div>
      </div>

      {/* Row 3: Rotation / Opacity */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
        <div style={rowStyle}>
          <span style={labelStyle}>R</span>
          <input
            type="number"
            value={rotDeg}
            onChange={(e) => {
              const deg = Number(e.target.value);
              if (isFinite(deg)) handleUpdate({ rotation: (deg * Math.PI) / 180 } as Partial<DesignObject>);
            }}
            style={inputStyle}
            onFocus={(e) => { e.currentTarget.style.borderColor = BRAND_COLOR; }}
            onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.08)"; }}
          />
          <span style={{ fontSize: "0.65rem", color: "#94a3b8" }}>deg</span>
        </div>
        <div style={rowStyle}>
          <span style={labelStyle}>O</span>
          <input
            type="number"
            value={opacityPct}
            min={0}
            max={100}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (isFinite(v)) handleUpdate({ opacity: Math.max(0, Math.min(1, v / 100)) } as Partial<DesignObject>);
            }}
            style={inputStyle}
            onFocus={(e) => { e.currentTarget.style.borderColor = BRAND_COLOR; }}
            onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.08)"; }}
          />
          <span style={{ fontSize: "0.65rem", color: "#94a3b8" }}>%</span>
        </div>
      </div>

      {/* Row 4: Skew X / Skew Y */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, marginTop: 4 }}>
        <div style={rowStyle}>
          <span style={labelStyle}>SX</span>
          <input
            type="number"
            value={Math.round(selectedObject.skewX ?? 0)}
            min={-45}
            max={45}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (isFinite(v)) handleUpdate({ skewX: Math.max(-45, Math.min(45, v)) } as Partial<DesignObject>);
            }}
            style={inputStyle}
            onFocus={(e) => { e.currentTarget.style.borderColor = BRAND_COLOR; }}
            onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.08)"; }}
          />
          <span style={{ fontSize: "0.65rem", color: "#94a3b8" }}>deg</span>
        </div>
        <div style={rowStyle}>
          <span style={labelStyle}>SY</span>
          <input
            type="number"
            value={Math.round(selectedObject.skewY ?? 0)}
            min={-45}
            max={45}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (isFinite(v)) handleUpdate({ skewY: Math.max(-45, Math.min(45, v)) } as Partial<DesignObject>);
            }}
            style={inputStyle}
            onFocus={(e) => { e.currentTarget.style.borderColor = BRAND_COLOR; }}
            onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.08)"; }}
          />
          <span style={{ fontSize: "0.65rem", color: "#94a3b8" }}>deg</span>
        </div>
      </div>
    </div>
  );
}
