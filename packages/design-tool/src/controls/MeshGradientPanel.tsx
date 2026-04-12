/* ------------------------------------------------------------------ *
 *  MeshGradientPanel — preset bar + grid-size + per-handle editor (#22) *
 *                                                                      *
 *  Stateless companion to the on-canvas drag UX. Pairs with           *
 *  useMeshGradientEditor — host forwards the same { mesh,             *
 *  selectedIndex, setColor, setGridSize, applyPreset, reset }.        *
 *                                                                      *
 *  Renders a strip of preset swatches (rainbow / sunset / ocean /     *
 *  neon / pastel / mono), a 2-8 grid-size slider with live readout,   *
 *  and a per-handle colour picker (only when a handle is selected).   *
 * ------------------------------------------------------------------ */

import { memo } from "react";
import {
  MESH_GRADIENT_PRESETS,
  type MeshGradientPreset,
} from "../engine/meshGradientEditor";
import type { GradientMesh } from "../engine/fineDetail";

interface MeshGradientPanelProps {
  mesh: GradientMesh;
  selectedIndex: number;
  setColor: (index: number, color: string) => void;
  setGridSize: (gridSize: number) => void;
  applyPreset: (preset: MeshGradientPreset) => void;
  reset: () => void;
}

const HEX_RE = /^#?[0-9a-fA-F]{6}$/;
function normaliseForColorInput(value: string): string {
  return HEX_RE.test(value.trim()) ? (value.trim().startsWith("#") ? value.trim() : `#${value.trim()}`) : "#000000";
}

export const MeshGradientPanel = memo(function MeshGradientPanel({
  mesh,
  selectedIndex,
  setColor,
  setGridSize,
  applyPreset,
  reset,
}: MeshGradientPanelProps) {
  const selected = selectedIndex >= 0 && selectedIndex < mesh.points.length
    ? mesh.points[selectedIndex]
    : null;

  return (
    <div style={panelStyle}>
      <div style={headerStyle}>
        <h4 style={titleStyle}>Mesh gradient</h4>
        <span style={countStyle}>{mesh.gridSize}×{mesh.gridSize} · {mesh.points.length} pts</span>
      </div>

      {/* Preset bar */}
      <div style={presetRowStyle} role="group" aria-label="Mesh gradient presets">
        {MESH_GRADIENT_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => applyPreset(preset)}
            aria-label={`Apply ${preset.label} preset`}
            title={preset.label}
            style={{
              ...presetButtonStyle,
              background: `linear-gradient(135deg, ${preset.corners.tl}, ${preset.corners.tr}, ${preset.corners.br}, ${preset.corners.bl})`,
            }}
          >
            <span style={presetLabelStyle}>{preset.label}</span>
          </button>
        ))}
      </div>

      {/* Grid size */}
      <label style={fieldStyle}>
        <span style={fieldLabelStyle}>Grid size</span>
        <input
          type="range"
          min={2} max={8}
          value={mesh.gridSize}
          onChange={(e) => setGridSize(parseInt(e.target.value, 10))}
          aria-label="Mesh grid size"
          style={{ flex: 1 }}
        />
        <span style={readoutStyle}>{mesh.gridSize}×{mesh.gridSize}</span>
      </label>

      {/* Selected-handle editor */}
      <div style={selectedBlockStyle}>
        {selected ? (
          <>
            <div style={selectedHeaderStyle}>
              <span style={selectedBadgeStyle}>#{selectedIndex + 1}</span>
              <span style={{ fontSize: "0.78rem", color: "#374151" }}>
                Handle at ({Math.round(selected.x)}, {Math.round(selected.y)})
              </span>
            </div>
            <label style={fieldStyle}>
              <span style={fieldLabelStyle}>Colour</span>
              <input
                type="color"
                value={normaliseForColorInput(selected.color)}
                onChange={(e) => setColor(selectedIndex, e.target.value.toUpperCase())}
                aria-label="Selected handle colour"
                style={colorInputStyle}
              />
              <span style={{ ...readoutStyle, fontFamily: "monospace" }}>{selected.color}</span>
            </label>
          </>
        ) : (
          <p style={emptyStyle}>Click a handle on the canvas to edit its colour.</p>
        )}
      </div>

      <button
        type="button"
        onClick={reset}
        aria-label="Reset to default mesh"
        style={resetButtonStyle}
      >
        Reset to default
      </button>
    </div>
  );
});

/* ---- Styles ------------------------------------------------------- */

const panelStyle: React.CSSProperties = {
  padding: "12px 14px",
  fontFamily: "Inter, system-ui, sans-serif",
  color: "#1a1a1a",
  display: "flex", flexDirection: "column", gap: 10,
};
const headerStyle: React.CSSProperties = {
  display: "flex", justifyContent: "space-between", alignItems: "center",
};
const titleStyle: React.CSSProperties = { margin: 0, fontSize: "0.95rem", fontWeight: 700 };
const countStyle: React.CSSProperties = {
  fontSize: "0.72rem", color: "#6b7280", fontVariantNumeric: "tabular-nums",
};
const presetRowStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(3, 1fr)",
  gap: 6,
};
const presetButtonStyle: React.CSSProperties = {
  position: "relative",
  height: 42,
  borderRadius: 6,
  border: "1px solid rgba(0,0,0,0.15)",
  cursor: "pointer",
  padding: 0,
  overflow: "hidden",
};
const presetLabelStyle: React.CSSProperties = {
  position: "absolute",
  left: 0, right: 0, bottom: 0,
  padding: "2px 6px",
  background: "rgba(255,255,255,0.85)",
  color: "#1a1a1a",
  fontSize: "0.65rem",
  fontWeight: 700,
  textAlign: "center",
};
const fieldStyle: React.CSSProperties = {
  display: "flex", alignItems: "center", gap: 8, fontSize: "0.82rem",
};
const fieldLabelStyle: React.CSSProperties = {
  fontSize: "0.72rem", color: "#6b7280", fontWeight: 600, width: 70, flexShrink: 0,
};
const readoutStyle: React.CSSProperties = {
  fontSize: "0.72rem", color: "#374151",
  fontVariantNumeric: "tabular-nums", minWidth: 60, textAlign: "right",
};
const selectedBlockStyle: React.CSSProperties = {
  padding: "8px 10px",
  borderRadius: 8,
  background: "#f9fafb",
  border: "1px solid #e5e7eb",
  display: "flex", flexDirection: "column", gap: 6,
};
const selectedHeaderStyle: React.CSSProperties = {
  display: "flex", alignItems: "center", gap: 8,
};
const selectedBadgeStyle: React.CSSProperties = {
  display: "inline-flex", alignItems: "center", justifyContent: "center",
  width: 22, height: 22, borderRadius: 999,
  background: "#7b2cbf", color: "#fff",
  fontSize: "0.7rem", fontWeight: 700,
};
const colorInputStyle: React.CSSProperties = {
  width: 32, height: 32, padding: 0,
  border: "1px solid #d1d5db", borderRadius: 4,
};
const emptyStyle: React.CSSProperties = {
  margin: 0, fontSize: "0.78rem", color: "#9ca3af", textAlign: "center",
};
const resetButtonStyle: React.CSSProperties = {
  padding: "6px 12px", borderRadius: 6,
  border: "1px solid #d1d5db", background: "#fff", color: "#374151",
  fontSize: "0.78rem", fontWeight: 600, cursor: "pointer",
  alignSelf: "flex-start",
};
