/* ------------------------------------------------------------------ *
 *  RendererBackendPicker — segmented control + capability readout (#2) *
 *                                                                      *
 *  Stateless companion to useRendererBackend. Lets the user pick      *
 *  Auto / WebGPU / Canvas 2D and shows the active backend +           *
 *  degradation warning underneath.                                    *
 * ------------------------------------------------------------------ */

import { memo } from "react";
import {
  describeBackend,
  formatRendererLabel,
  type RendererPreference,
  type SelectionResult,
} from "../engine/rendererBackendSelector";
import type { RendererCapabilities } from "../engine/gpuRenderer";

interface RendererBackendPickerProps {
  preference: RendererPreference;
  setPreference: (next: RendererPreference) => void;
  capabilities: RendererCapabilities | null;
  selection: SelectionResult | null;
  detecting: boolean;
}

const OPTIONS: Array<{ id: RendererPreference; label: string; hint: string }> = [
  { id: "auto",     label: "Auto",     hint: "Use the highest-priority backend the browser supports." },
  { id: "webgpu",   label: "WebGPU",   hint: "Force the modern GPU pipeline (falls back gracefully)." },
  { id: "canvas2d", label: "Canvas 2D", hint: "Force CPU rendering — universal compatibility." },
];

export const RendererBackendPicker = memo(function RendererBackendPicker({
  preference,
  setPreference,
  capabilities,
  selection,
  detecting,
}: RendererBackendPickerProps) {
  return (
    <div style={panelStyle}>
      <div style={headerStyle}>
        <h4 style={titleStyle}>Renderer</h4>
        {detecting && <span style={detectingStyle}>detecting…</span>}
      </div>

      <div role="radiogroup" aria-label="Renderer backend preference" style={segmentStyle}>
        {OPTIONS.map((opt) => {
          const isActive = preference === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={isActive}
              onClick={() => setPreference(opt.id)}
              title={opt.hint}
              style={{
                ...segmentButtonStyle,
                background: isActive ? "#7b2cbf" : "#fff",
                color: isActive ? "#fff" : "#374151",
                borderColor: isActive ? "#7b2cbf" : "#d1d5db",
                fontWeight: isActive ? 700 : 500,
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Capability + active-backend readout */}
      {capabilities && selection && (
        <dl style={dlStyle}>
          <dt style={dtStyle}>Active</dt>
          <dd style={ddStyle}>
            <strong>{formatRendererLabel(selection.backend)}</strong>
            <span style={describeStyle}> · {describeBackend(selection.backend)}</span>
          </dd>
          <dt style={dtStyle}>Detected</dt>
          <dd style={ddStyle}>
            {formatRendererLabel(capabilities.backend)}
            {capabilities.deviceName && capabilities.deviceName !== formatRendererLabel(capabilities.backend) && (
              <span style={describeStyle}> · {capabilities.deviceName}</span>
            )}
          </dd>
          <dt style={dtStyle}>Max texture</dt>
          <dd style={ddStyle}>
            <span style={monoStyle}>{capabilities.maxTextureSize.toLocaleString()} px</span>
          </dd>
        </dl>
      )}

      {selection?.degraded && selection.reason && (
        <div role="alert" style={warningStyle}>{selection.reason}</div>
      )}
    </div>
  );
});

/* ---- Styles ------------------------------------------------------- */

const panelStyle: React.CSSProperties = {
  padding: "12px 14px",
  fontFamily: "Inter, system-ui, sans-serif",
  color: "#1a1a1a",
  display: "flex", flexDirection: "column", gap: 8,
};
const headerStyle: React.CSSProperties = {
  display: "flex", justifyContent: "space-between", alignItems: "center",
};
const titleStyle: React.CSSProperties = { margin: 0, fontSize: "0.95rem", fontWeight: 700 };
const detectingStyle: React.CSSProperties = {
  fontSize: "0.7rem", color: "#9ca3af", fontStyle: "italic",
};
const segmentStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(3, 1fr)",
  gap: 4,
  padding: 4,
  background: "#f3f4f6",
  borderRadius: 8,
};
const segmentButtonStyle: React.CSSProperties = {
  padding: "6px 8px",
  borderRadius: 6,
  border: "1px solid #d1d5db",
  fontSize: "0.78rem",
  cursor: "pointer",
};
const dlStyle: React.CSSProperties = {
  margin: 0, display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 12px",
  alignItems: "baseline",
};
const dtStyle: React.CSSProperties = { fontSize: "0.7rem", color: "#6b7280", fontWeight: 600 };
const ddStyle: React.CSSProperties = { margin: 0, fontSize: "0.78rem", color: "#374151" };
const describeStyle: React.CSSProperties = { color: "#6b7280" };
const monoStyle: React.CSSProperties = {
  fontFamily: "monospace", fontVariantNumeric: "tabular-nums",
};
const warningStyle: React.CSSProperties = {
  padding: "8px 10px", borderRadius: 6,
  background: "#fef3c7", color: "#92400e",
  fontSize: "0.78rem",
  border: "1px solid #fde68a",
};
