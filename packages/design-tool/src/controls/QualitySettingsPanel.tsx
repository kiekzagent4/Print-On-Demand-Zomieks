/* ------------------------------------------------------------------ *
 *  QualitySettingsPanel — live readout + adaptive-quality toggle (#4)  *
 *                                                                      *
 *  A small debug-friendly panel that surfaces the current quality      *
 *  profile (render scale, which passes are gated, current mode) and    *
 *  exposes a single Adaptive on/off toggle.                            *
 *                                                                      *
 *  Stateless — host owns the hook. Pass in `profile`, `isAdaptive`,    *
 *  `onToggleAdaptive` from useAdaptiveQuality and the panel renders    *
 *  the rest. Useful for power-user settings, support diagnostics, or   *
 *  a dev-mode HUD overlay.                                             *
 * ------------------------------------------------------------------ */

import { memo } from "react";
import type { QualityProfile } from "../engine/qualityScaler";

interface QualitySettingsPanelProps {
  profile: QualityProfile;
  isAdaptive: boolean;
  onToggleAdaptive: (next: boolean) => void;
  /** Optional reset hook (clears the controller frame buffer). */
  onReset?: () => void;
}

const MODE_LABEL: Record<QualityProfile["mode"], string> = {
  idle: "Idle",
  drag: "Dragging",
  zoom: "Zooming",
  scroll: "Scrolling",
  resize: "Resizing",
};

export const QualitySettingsPanel = memo(function QualitySettingsPanel({
  profile,
  isAdaptive,
  onToggleAdaptive,
  onReset,
}: QualitySettingsPanelProps) {
  const scalePct = Math.round(profile.renderScale * 100);
  const reductionTone = profile.isReduced ? "#b45309" : "#15803d";

  return (
    <div style={panelStyle}>
      <div style={headerStyle}>
        <h4 style={titleStyle}>Render quality</h4>
        <span style={{ ...badgeStyle, background: reductionTone }}>
          {profile.isReduced ? "Reduced" : "Full"}
        </span>
      </div>

      <label style={rowStyle}>
        <input
          type="checkbox"
          checked={isAdaptive}
          onChange={(e) => onToggleAdaptive(e.target.checked)}
          aria-label="Enable adaptive quality scaling"
        />
        <span><strong>Adaptive scaling</strong> · drop quality during interaction to keep FPS</span>
      </label>

      <dl style={dlStyle}>
        <dt style={dtStyle}>Mode</dt>
        <dd style={ddStyle}>{MODE_LABEL[profile.mode]}</dd>
        <dt style={dtStyle}>Render scale</dt>
        <dd style={ddStyle}>
          <div style={barOuterStyle} aria-label={`Render scale ${scalePct}%`}>
            <div style={{ ...barInnerStyle, width: `${scalePct}%`, background: reductionTone }} />
          </div>
          <span style={{ marginLeft: 8, fontVariantNumeric: "tabular-nums" }}>{scalePct}%</span>
        </dd>
      </dl>

      <div style={passesGridStyle}>
        <PassPill label="Soft-proof" enabled={profile.enableSoftProof} />
        <PassPill label="Unsharp" enabled={profile.enableUnsharp} />
        <PassPill label="Shadows" enabled={profile.enableShadows} />
        <PassPill label="HQ resample" enabled={profile.enableHighQualityResampling} />
      </div>

      {onReset && (
        <button
          type="button"
          onClick={onReset}
          style={resetButtonStyle}
          aria-label="Reset frame timing buffer"
        >
          Reset frame buffer
        </button>
      )}
    </div>
  );
});

function PassPill({ label, enabled }: { label: string; enabled: boolean }) {
  return (
    <span
      title={enabled ? `${label}: running` : `${label}: skipped while interacting`}
      style={{
        display: "inline-flex", alignItems: "center", gap: 4,
        padding: "3px 8px", borderRadius: 999,
        fontSize: "0.7rem", fontWeight: 600,
        background: enabled ? "#e8f5ec" : "#f3f4f6",
        color: enabled ? "#15803d" : "#9ca3af",
        border: `1px solid ${enabled ? "#bbf7d0" : "#e5e7eb"}`,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 6, height: 6, borderRadius: "50%",
          background: enabled ? "#15803d" : "#9ca3af",
        }}
      />
      {label}
    </span>
  );
}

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
const badgeStyle: React.CSSProperties = {
  padding: "2px 8px", borderRadius: 999,
  fontSize: "0.68rem", fontWeight: 700,
  color: "#fff",
};
const rowStyle: React.CSSProperties = {
  display: "flex", alignItems: "center", gap: 8, fontSize: "0.82rem",
};
const dlStyle: React.CSSProperties = {
  margin: 0, display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 12px",
  alignItems: "center",
};
const dtStyle: React.CSSProperties = { fontSize: "0.72rem", color: "#6b7280", fontWeight: 600 };
const ddStyle: React.CSSProperties = { margin: 0, fontSize: "0.82rem", display: "flex", alignItems: "center" };
const barOuterStyle: React.CSSProperties = {
  flex: 1, height: 6, background: "#e5e7eb", borderRadius: 999, overflow: "hidden",
  minWidth: 80,
};
const barInnerStyle: React.CSSProperties = {
  height: "100%", borderRadius: 999, transition: "width 0.15s",
};
const passesGridStyle: React.CSSProperties = {
  display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4,
};
const resetButtonStyle: React.CSSProperties = {
  marginTop: 4, padding: "6px 12px", borderRadius: 6,
  border: "1px solid #d1d5db", background: "#fff", color: "#374151",
  fontSize: "0.78rem", fontWeight: 600, cursor: "pointer",
  alignSelf: "flex-start",
};
