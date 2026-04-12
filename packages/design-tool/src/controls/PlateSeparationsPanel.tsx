/* ------------------------------------------------------------------ *
 *  PlateSeparationsPanel — config UI for plate-separations export (#17) *
 *                                                                      *
 *  Stateless container — host owns the source canvas + the runner. The *
 *  panel composes a PlateSeparationsOptions object and emits it via    *
 *  onExport. The host then calls exportPlateSeparationsAsZip + downloads. *
 *                                                                      *
 *  This split mirrors Phase 1's pattern: the panel never touches the   *
 *  canvas, never triggers a download, never owns localStorage. Hosts   *
 *  decide how the ZIP is delivered (browser download / share-sheet /   *
 *  upload to printer portal).                                          *
 * ------------------------------------------------------------------ */

import { memo, useMemo, useState, useCallback } from "react";
import {
  validatePlateSeparationsOptions,
  type PlateSeparationsOptions,
  type SpotColorSpec,
} from "../engine/plateSeparations";

interface PlateSeparationsPanelProps {
  /**
   * Called when the user clicks "Export ZIP". The host is responsible for
   * running exportPlateSeparationsAsZip(canvas, options) and downloading
   * the result.
   */
  onExport: (options: PlateSeparationsOptions) => void;
  /** Optional initial options (useful for "remember last settings"). */
  initialOptions?: PlateSeparationsOptions;
  /** True when the host's export pipeline is mid-run. Disables the button. */
  exporting?: boolean;
}

const HEX_RE = /^#?[0-9a-fA-F]{6}$/;

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  if (!HEX_RE.test(hex.trim())) return null;
  const h = hex.trim().replace(/^#/, "");
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

function rgbToHex(c: { r: number; g: number; b: number }): string {
  const h = (n: number) => n.toString(16).padStart(2, "0").toUpperCase();
  return `#${h(c.r)}${h(c.g)}${h(c.b)}`;
}

export const PlateSeparationsPanel = memo(function PlateSeparationsPanel({
  onExport,
  initialOptions,
  exporting = false,
}: PlateSeparationsPanelProps) {
  const [includeCmyk, setIncludeCmyk] = useState(initialOptions?.includeCmyk !== false);
  const [halftoneEnabled, setHalftoneEnabled] = useState(!!initialOptions?.halftone);
  const [lpi, setLpi] = useState(initialOptions?.halftone?.lpi ?? 45);
  const [dpi, setDpi] = useState(initialOptions?.halftone?.dpi ?? 300);
  const [includeManifest, setIncludeManifest] = useState(initialOptions?.includeManifest !== false);
  const [spotColors, setSpotColors] = useState<SpotColorSpec[]>(initialOptions?.spotColors ?? []);
  const [newSpotName, setNewSpotName] = useState("");
  const [newSpotHex, setNewSpotHex] = useState("#7B2CBF");
  const [newSpotTolerance, setNewSpotTolerance] = useState(30);

  const composedOptions = useMemo<PlateSeparationsOptions>(() => ({
    includeCmyk,
    halftone: halftoneEnabled ? { lpi, dpi } : undefined,
    spotColors: spotColors.length > 0 ? spotColors : undefined,
    includeManifest,
  }), [includeCmyk, halftoneEnabled, lpi, dpi, spotColors, includeManifest]);

  const errors = useMemo(
    () => validatePlateSeparationsOptions(composedOptions),
    [composedOptions],
  );
  const canExport = errors.length === 0 && !exporting;
  const totalPlates = (includeCmyk ? 4 : 0) + spotColors.length;

  const addSpot = useCallback(() => {
    const name = newSpotName.trim();
    const rgb = hexToRgb(newSpotHex);
    if (!name || !rgb) return;
    setSpotColors((prev) => [...prev, { name, color: rgb, tolerance: newSpotTolerance }]);
    setNewSpotName("");
  }, [newSpotName, newSpotHex, newSpotTolerance]);

  const removeSpot = useCallback((idx: number) => {
    setSpotColors((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  const handleExport = useCallback(() => {
    if (!canExport) return;
    onExport(composedOptions);
  }, [canExport, composedOptions, onExport]);

  return (
    <div style={panelStyle}>
      <div style={headerStyle}>
        <h4 style={titleStyle}>Plate separations</h4>
        <span style={countStyle}>{totalPlates} plate{totalPlates === 1 ? "" : "s"}</span>
      </div>

      {/* Process inks */}
      <label style={rowStyle}>
        <input
          type="checkbox"
          checked={includeCmyk}
          onChange={(e) => setIncludeCmyk(e.target.checked)}
        />
        <span><strong>CMYK process inks</strong> · 4 plates (Cyan, Magenta, Yellow, Black)</span>
      </label>

      {/* Halftone block */}
      <div style={blockStyle}>
        <label style={rowStyle}>
          <input
            type="checkbox"
            checked={halftoneEnabled}
            onChange={(e) => setHalftoneEnabled(e.target.checked)}
          />
          <span><strong>Halftone screen</strong> · convert each plate to dot pattern</span>
        </label>
        {halftoneEnabled && (
          <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
            <label style={fieldStyle}>
              <span style={fieldLabelStyle}>LPI</span>
              <input
                type="number" min={20} max={150} value={lpi}
                onChange={(e) => setLpi(parseInt(e.target.value, 10) || 0)}
                style={numberInputStyle}
                aria-label="Lines per inch"
              />
            </label>
            <label style={fieldStyle}>
              <span style={fieldLabelStyle}>DPI</span>
              <input
                type="number" min={72} max={1200} value={dpi}
                onChange={(e) => setDpi(parseInt(e.target.value, 10) || 0)}
                style={numberInputStyle}
                aria-label="Output DPI"
              />
            </label>
            <span style={hintStyle}>
              Standard CMYK angles applied automatically (C 15° M 75° Y 0° K 45°).
            </span>
          </div>
        )}
      </div>

      {/* Spot colours */}
      <div style={blockStyle}>
        <div style={rowStyle}>
          <strong>Spot colours</strong>
          <span style={{ color: "#6b7280", fontSize: "0.72rem" }}>{spotColors.length} added</span>
        </div>
        {spotColors.length > 0 && (
          <ul style={listStyle}>
            {spotColors.map((sc, idx) => (
              <li key={`${sc.name}-${idx}`} style={spotItemStyle}>
                <span style={{
                  width: 18, height: 18, borderRadius: 4,
                  background: rgbToHex(sc.color),
                  border: "1px solid rgba(0,0,0,0.15)",
                  flexShrink: 0,
                }} />
                <span style={{ flex: 1, fontSize: "0.82rem" }}>{sc.name}</span>
                <span style={{ fontSize: "0.7rem", fontFamily: "monospace", color: "#6b7280" }}>
                  ±{sc.tolerance ?? 30}
                </span>
                <button
                  type="button"
                  onClick={() => removeSpot(idx)}
                  aria-label={`Remove ${sc.name}`}
                  style={miniButtonStyle}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <div style={{ display: "flex", gap: 6, marginTop: 6, alignItems: "center" }}>
          <input
            type="color"
            value={newSpotHex}
            onChange={(e) => setNewSpotHex(e.target.value.toUpperCase())}
            aria-label="Spot colour swatch"
            style={{ width: 32, height: 32, border: "1px solid #d1d5db", borderRadius: 4, padding: 0 }}
          />
          <input
            type="text"
            value={newSpotName}
            onChange={(e) => setNewSpotName(e.target.value)}
            placeholder="Spot name (e.g. Pantone 286 C)"
            aria-label="New spot colour name"
            onKeyDown={(e) => { if (e.key === "Enter") addSpot(); }}
            style={{
              flex: 1, padding: "6px 8px", fontSize: "0.82rem",
              border: "1px solid #d1d5db", borderRadius: 6,
              background: "#fff", color: "#1a1a1a",
            }}
          />
          <label style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            <span style={{ fontSize: "0.65rem", color: "#6b7280" }}>±</span>
            <input
              type="number" min={1} max={255}
              value={newSpotTolerance}
              onChange={(e) => setNewSpotTolerance(Math.max(1, Math.min(255, parseInt(e.target.value, 10) || 30)))}
              aria-label="Spot match tolerance"
              style={{ width: 48, padding: "4px 6px", fontSize: "0.78rem", border: "1px solid #d1d5db", borderRadius: 4 }}
            />
          </label>
          <button
            type="button"
            onClick={addSpot}
            disabled={!newSpotName.trim() || !hexToRgb(newSpotHex)}
            style={{
              padding: "0 12px", borderRadius: 6, border: "none",
              background: newSpotName.trim() && hexToRgb(newSpotHex) ? "#7b2cbf" : "#e5e7eb",
              color: newSpotName.trim() && hexToRgb(newSpotHex) ? "#fff" : "#9ca3af",
              fontSize: "0.82rem", fontWeight: 600,
              cursor: newSpotName.trim() && hexToRgb(newSpotHex) ? "pointer" : "not-allowed",
              height: 32,
            }}
          >
            Add
          </button>
        </div>
      </div>

      {/* Manifest toggle */}
      <label style={rowStyle}>
        <input
          type="checkbox"
          checked={includeManifest}
          onChange={(e) => setIncludeManifest(e.target.checked)}
        />
        <span><strong>Include manifest.json</strong> · plate names, halftone angles, source size</span>
      </label>

      {/* Validation errors */}
      {errors.length > 0 && (
        <ul style={errorsStyle} aria-live="polite">
          {errors.map((msg, i) => <li key={i}>{msg}</li>)}
        </ul>
      )}

      {/* Export button */}
      <button
        type="button"
        onClick={handleExport}
        disabled={!canExport}
        aria-busy={exporting}
        style={{
          marginTop: 10,
          padding: "10px 16px", borderRadius: 8, border: "none",
          background: canExport ? "#7b2cbf" : "#e5e7eb",
          color: canExport ? "#fff" : "#9ca3af",
          fontSize: "0.88rem", fontWeight: 700,
          cursor: canExport ? "pointer" : "not-allowed",
          width: "100%",
        }}
      >
        {exporting ? "Exporting…" : `Export ${totalPlates} plate${totalPlates === 1 ? "" : "s"} as ZIP`}
      </button>
    </div>
  );
});

/* ---- Inline styles (consistent with the other Phase 1/2 panels) --- */

const panelStyle: React.CSSProperties = {
  padding: "12px 14px",
  fontFamily: "Inter, system-ui, sans-serif",
  color: "#1a1a1a",
  display: "flex",
  flexDirection: "column",
  gap: 8,
};
const headerStyle: React.CSSProperties = {
  display: "flex", justifyContent: "space-between", alignItems: "center",
};
const titleStyle: React.CSSProperties = { margin: 0, fontSize: "0.95rem", fontWeight: 700 };
const countStyle: React.CSSProperties = { fontSize: "0.72rem", color: "#6b7280" };
const rowStyle: React.CSSProperties = {
  display: "flex", alignItems: "center", gap: 8, fontSize: "0.82rem",
};
const blockStyle: React.CSSProperties = {
  padding: "8px 10px",
  borderRadius: 8,
  background: "#f9fafb",
  border: "1px solid #e5e7eb",
  display: "flex", flexDirection: "column", gap: 4,
};
const fieldStyle: React.CSSProperties = {
  display: "flex", alignItems: "center", gap: 4,
};
const fieldLabelStyle: React.CSSProperties = {
  fontSize: "0.7rem", color: "#6b7280", fontWeight: 600,
};
const numberInputStyle: React.CSSProperties = {
  width: 60, padding: "4px 6px", fontSize: "0.82rem",
  border: "1px solid #d1d5db", borderRadius: 4,
};
const hintStyle: React.CSSProperties = {
  fontSize: "0.68rem", color: "#9ca3af", flex: 1, alignSelf: "center",
};
const listStyle: React.CSSProperties = {
  listStyle: "none", padding: 0, margin: "4px 0",
  display: "flex", flexDirection: "column", gap: 4,
};
const spotItemStyle: React.CSSProperties = {
  display: "flex", alignItems: "center", gap: 8,
  padding: 4, borderRadius: 4, background: "#fff",
  border: "1px solid #e5e7eb",
};
const miniButtonStyle: React.CSSProperties = {
  padding: "2px 6px", fontSize: "0.7rem", borderRadius: 4,
  border: "none", background: "transparent", color: "#ef4444",
  cursor: "pointer",
};
const errorsStyle: React.CSSProperties = {
  margin: "4px 0 0", padding: "8px 10px",
  borderRadius: 6, background: "#fef2f2", color: "#991b1b",
  fontSize: "0.78rem",
  listStylePosition: "inside",
};
