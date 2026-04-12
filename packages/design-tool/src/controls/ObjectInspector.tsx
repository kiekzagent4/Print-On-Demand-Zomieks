/* ------------------------------------------------------------------ *
 *  ObjectInspector — consolidated properties panel for selected object *
 *  Item 26: Single view showing all properties (position, size, style) *
 * ------------------------------------------------------------------ */

import { memo } from "react";
import type { DesignObject, TextObject, ImageObject, ShapeObject } from "../engine/types";

interface ObjectInspectorProps {
  obj: DesignObject;
  onChange: (props: Partial<DesignObject>) => void;
}

const sectionStyle: React.CSSProperties = {
  padding: "8px 10px",
  borderBottom: "1px solid rgba(255,255,255,0.06)",
  fontSize: "0.72rem",
};

const labelStyle: React.CSSProperties = {
  fontSize: "0.62rem",
  fontWeight: 700,
  color: "#94a3b8",
  textTransform: "uppercase",
  letterSpacing: "0.05em",
  marginBottom: 4,
};

const rowStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  gap: 6,
  marginBottom: 6,
};

const fieldStyle: React.CSSProperties = {
  width: "100%",
  padding: "4px 6px",
  fontSize: "0.7rem",
  border: "1px solid rgba(255,255,255,0.1)",
  borderRadius: 5,
  background: "rgba(255,255,255,0.04)",
  color: "#e2e8f0",
  fontFamily: "monospace",
  textAlign: "right",
};

function NumInput({ label, value, onCommit, step = 1, min, max, unit }: {
  label: string; value: number; onCommit: (v: number) => void;
  step?: number; min?: number; max?: number; unit?: string;
}) {
  return (
    <div>
      <div style={labelStyle}>{label}{unit ? ` (${unit})` : ""}</div>
      <input
        type="number"
        defaultValue={Math.round(value * 100) / 100}
        step={step}
        min={min}
        max={max}
        onBlur={(e) => {
          const v = parseFloat(e.target.value);
          if (!isNaN(v)) {
            const clamped = Math.max(min ?? -Infinity, Math.min(max ?? Infinity, v));
            onCommit(clamped);
          }
        }}
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
        style={fieldStyle}
      />
    </div>
  );
}

export const ObjectInspector = memo(function ObjectInspector({ obj, onChange }: ObjectInspectorProps) {
  const rotDeg = obj.rotation * 180 / Math.PI;
  const actualW = obj.width * obj.scaleX;
  const actualH = obj.height * obj.scaleY;

  return (
    <div style={{
      background: "rgba(15,23,42,0.95)", backdropFilter: "blur(12px)",
      color: "#e2e8f0", borderRadius: 10,
      border: "1px solid rgba(255,255,255,0.08)",
      maxHeight: "80vh", overflow: "auto",
      minWidth: 240,
    }}>
      {/* Header */}
      <div style={{
        padding: "10px 12px", borderBottom: "1px solid rgba(255,255,255,0.1)",
        fontSize: "0.78rem", fontWeight: 700, color: "#cbd5e1",
        display: "flex", justifyContent: "space-between", alignItems: "center",
      }}>
        <span>Inspector</span>
        <span style={{
          fontSize: "0.65rem", fontWeight: 600, color: "#94a3b8",
          background: "rgba(255,255,255,0.06)", padding: "2px 6px", borderRadius: 6,
        }}>
          {obj.type}
        </span>
      </div>

      {/* Position */}
      <div style={sectionStyle}>
        <div style={labelStyle}>Position</div>
        <div style={rowStyle}>
          <NumInput label="X" value={obj.x} onCommit={(v) => onChange({ x: v })} />
          <NumInput label="Y" value={obj.y} onCommit={(v) => onChange({ y: v })} />
        </div>
      </div>

      {/* Size */}
      <div style={sectionStyle}>
        <div style={labelStyle}>Size</div>
        <div style={rowStyle}>
          <NumInput label="W" value={actualW} min={1}
            onCommit={(v) => onChange({ scaleX: v / obj.width } as Partial<DesignObject>)} />
          <NumInput label="H" value={actualH} min={1}
            onCommit={(v) => onChange({ scaleY: v / obj.height } as Partial<DesignObject>)} />
        </div>
      </div>

      {/* Transform */}
      <div style={sectionStyle}>
        <div style={labelStyle}>Transform</div>
        <div style={rowStyle}>
          <NumInput label="Rotation" value={rotDeg} step={1} unit="deg"
            onCommit={(v) => onChange({ rotation: v * Math.PI / 180 })} />
          <NumInput label="Opacity" value={Math.round(obj.opacity * 100)} min={0} max={100} unit="%"
            onCommit={(v) => onChange({ opacity: v / 100 })} />
        </div>
        <div style={rowStyle}>
          <NumInput label="Skew X" value={obj.skewX ?? 0} min={-45} max={45} unit="deg"
            onCommit={(v) => onChange({ skewX: v } as Partial<DesignObject>)} />
          <NumInput label="Skew Y" value={obj.skewY ?? 0} min={-45} max={45} unit="deg"
            onCommit={(v) => onChange({ skewY: v } as Partial<DesignObject>)} />
        </div>
      </div>

      {/* Pivot */}
      <div style={sectionStyle}>
        <div style={labelStyle}>Rotation Pivot</div>
        <div style={rowStyle}>
          <NumInput label="Pivot X" value={obj.pivotX ?? 0}
            onCommit={(v) => onChange({ pivotX: v } as Partial<DesignObject>)} />
          <NumInput label="Pivot Y" value={obj.pivotY ?? 0}
            onCommit={(v) => onChange({ pivotY: v } as Partial<DesignObject>)} />
        </div>
      </div>

      {/* Style (type-specific) */}
      {obj.type === "shape" && (
        <div style={sectionStyle}>
          <div style={labelStyle}>Shape Style</div>
          <div style={{ ...rowStyle, gridTemplateColumns: "1fr" }}>
            <div>
              <div style={{ ...labelStyle, fontSize: "0.6rem" }}>Fill Type</div>
              <div style={{ fontSize: "0.68rem", color: "#cbd5e1" }}>
                {typeof (obj as ShapeObject).fill === "string" ? "Solid color" :
                 (() => {
                   const f = (obj as ShapeObject).fill;
                   if (f && typeof f === "object" && "type" in f) {
                     return (f as { type: string }).type + " gradient";
                   }
                   return "none";
                 })()}
              </div>
            </div>
          </div>
          <NumInput label="Stroke Width" value={(obj as ShapeObject).strokeWidth} min={0} max={20} step={0.5}
            onCommit={(v) => onChange({ strokeWidth: v } as Partial<DesignObject>)} />
        </div>
      )}

      {obj.type === "text" && (
        <div style={sectionStyle}>
          <div style={labelStyle}>Text Style</div>
          <NumInput label="Font Size" value={(obj as TextObject).fontSize} min={4} max={200}
            onCommit={(v) => onChange({ fontSize: v } as Partial<DesignObject>)} />
          <NumInput label="Letter Spacing" value={(obj as TextObject).letterSpacing ?? 0} min={-5} max={30}
            onCommit={(v) => onChange({ letterSpacing: v } as Partial<DesignObject>)} />
        </div>
      )}

      {obj.type === "image" && (obj as ImageObject).naturalWidth > 0 && (
        <div style={sectionStyle}>
          <div style={labelStyle}>Image Info</div>
          <div style={{ fontSize: "0.65rem", color: "#94a3b8", lineHeight: 1.5 }}>
            Natural: {(obj as ImageObject).naturalWidth}×{(obj as ImageObject).naturalHeight}px<br />
            Effective DPI: {Math.round(((obj as ImageObject).naturalWidth / actualW) * 72)}
          </div>
        </div>
      )}

      {/* Layer */}
      <div style={sectionStyle}>
        <div style={labelStyle}>Layer</div>
        <div style={{ display: "flex", gap: 6, fontSize: "0.68rem", color: "#cbd5e1" }}>
          <label style={{ display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
            <input type="checkbox" checked={obj.visible} onChange={(e) => onChange({ visible: e.target.checked })} />
            Visible
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
            <input type="checkbox" checked={obj.locked} onChange={(e) => onChange({ locked: e.target.checked })} />
            Locked
          </label>
        </div>
        <div style={{ marginTop: 6 }}>
          <NumInput label="Z-Index" value={obj.zIndex} step={1}
            onCommit={(v) => onChange({ zIndex: Math.round(v) })} />
        </div>
      </div>
    </div>
  );
});
