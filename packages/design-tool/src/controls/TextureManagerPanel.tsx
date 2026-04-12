/* ------------------------------------------------------------------ *
 *  TextureManagerPanel — diagnostic panel for the atlas/LOD cache (#3) *
 *                                                                      *
 *  Stateless live-readout. Hosts forward { stats, evictAll } from     *
 *  useTextureManager. Useful for dev-mode HUDs and power-user         *
 *  settings — surfaces whether the cache is under pressure and lets   *
 *  the user manually free everything.                                 *
 * ------------------------------------------------------------------ */

import { memo } from "react";
import type { TextureManagerStats } from "../engine/textureManager";

interface TextureManagerPanelProps {
  stats: TextureManagerStats;
  evictAll: () => number;
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const TextureManagerPanel = memo(function TextureManagerPanel({
  stats,
  evictAll,
}: TextureManagerPanelProps) {
  // Tone the bar based on how close we are to the soft budget.
  const usedRatio = stats.softBudgetBytes > 0
    ? Math.min(1, stats.totalBytes / stats.softBudgetBytes)
    : 0;
  const overSoft = stats.totalBytes > stats.softBudgetBytes;
  const overHard = stats.totalBytes > stats.hardBudgetBytes;
  const tone = overSoft ? "#b45309" : overHard ? "#991b1b" : "#15803d";

  return (
    <div style={panelStyle}>
      <div style={headerStyle}>
        <h4 style={titleStyle}>Texture cache</h4>
        <span style={countStyle}>{stats.entries} entr{stats.entries === 1 ? "y" : "ies"}</span>
      </div>

      <dl style={dlStyle}>
        <dt style={dtStyle}>Used</dt>
        <dd style={ddStyle}>
          <div style={barOuterStyle} aria-label={`Cache uses ${formatMb(stats.totalBytes)}`}>
            <div style={{ ...barInnerStyle, width: `${Math.round(usedRatio * 100)}%`, background: tone }} />
          </div>
          <span style={readoutStyle}>{formatMb(stats.totalBytes)}</span>
        </dd>

        <dt style={dtStyle}>Soft budget</dt>
        <dd style={ddStyle}>
          <span style={readoutStyle}>{formatMb(stats.softBudgetBytes)}</span>
        </dd>

        <dt style={dtStyle}>Hard budget</dt>
        <dd style={ddStyle}>
          <span style={readoutStyle}>{formatMb(stats.hardBudgetBytes)}</span>
        </dd>
      </dl>

      <button
        type="button"
        onClick={() => evictAll()}
        disabled={stats.entries === 0}
        aria-label="Evict every cached texture"
        style={{
          ...evictButtonStyle,
          background: stats.entries === 0 ? "#f3f4f6" : "#fff",
          color: stats.entries === 0 ? "#9ca3af" : "#374151",
          cursor: stats.entries === 0 ? "not-allowed" : "pointer",
        }}
      >
        Evict all
      </button>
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
const countStyle: React.CSSProperties = { fontSize: "0.72rem", color: "#6b7280" };
const dlStyle: React.CSSProperties = {
  margin: 0, display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 12px",
  alignItems: "center",
};
const dtStyle: React.CSSProperties = { fontSize: "0.72rem", color: "#6b7280", fontWeight: 600 };
const ddStyle: React.CSSProperties = {
  margin: 0, fontSize: "0.82rem", display: "flex", alignItems: "center", gap: 8,
};
const barOuterStyle: React.CSSProperties = {
  flex: 1, height: 6, background: "#e5e7eb", borderRadius: 999, overflow: "hidden",
  minWidth: 80,
};
const barInnerStyle: React.CSSProperties = {
  height: "100%", borderRadius: 999, transition: "width 0.15s, background 0.15s",
};
const readoutStyle: React.CSSProperties = {
  fontSize: "0.78rem", color: "#374151",
  fontVariantNumeric: "tabular-nums",
  whiteSpace: "nowrap",
};
const evictButtonStyle: React.CSSProperties = {
  padding: "6px 12px", borderRadius: 6,
  border: "1px solid #d1d5db",
  fontSize: "0.78rem", fontWeight: 600,
  alignSelf: "flex-start",
};
