/* ------------------------------------------------------------------ *
 *  DesignToolDiagnostics — dev-mode HUD over the design tool          *
 *                                                                      *
 *  Mounts the four "infrastructure" panels from the design-tool       *
 *  package as a collapsible bottom-right overlay:                     *
 *    • RendererBackendPicker (Auto / WebGPU / Canvas 2D)              *
 *    • QualitySettingsPanel (adaptive quality scaler)                 *
 *    • TextureManagerPanel (atlas + LOD cache stats)                  *
 *    • RendererStatusBadge (live worker status pill)                  *
 *                                                                      *
 *  Visibility rules (any one enables the HUD):                        *
 *    • import.meta.env.DEV (Vite dev mode)                            *
 *    • ?diag=1 in the URL                                             *
 *    • localStorage.getItem("zomieks_design_diagnostics") === "1"     *
 *                                                                      *
 *  Each panel owns its own engine state internally — nothing is wired *
 *  to the real DesignTool render loop in v1; that's a follow-up. The  *
 *  HUD is a working integration of the host-mounting pattern that the *
 *  17 design-tool features were built to support.                     *
 * ------------------------------------------------------------------ */

import { useState } from "react";
import {
  RendererBackendPicker,
  QualitySettingsPanel,
  TextureManagerPanel,
  RendererStatusBadge,
  useRendererBackend,
  useAdaptiveQuality,
  useTextureManager,
  useOffscreenRenderer,
} from "@zomieks/design-tool";

function shouldShowHud(): boolean {
  if (typeof window === "undefined") return false;
  if (import.meta.env.DEV) return true;
  try {
    if (new URLSearchParams(window.location.search).get("diag") === "1") return true;
    if (window.localStorage.getItem("zomieks_design_diagnostics") === "1") return true;
  } catch { /* sandbox / privacy mode — fall through */ }
  return false;
}

export default function DesignToolDiagnostics() {
  const [collapsed, setCollapsed] = useState<boolean>(true);
  const [enabled] = useState<boolean>(() => shouldShowHud());

  // Hooks must be called unconditionally — wrap below in `enabled` instead.
  const rendererApi = useRendererBackend();
  const qualityApi = useAdaptiveQuality({ autoRecordFrames: true });
  const textureApi = useTextureManager({ statsPollMs: 500 });
  const offscreenApi = useOffscreenRenderer({ statusPollMs: 500 });

  if (!enabled) return null;

  return (
    <div style={containerStyle} aria-live="polite">
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        aria-expanded={!collapsed}
        aria-label={collapsed ? "Expand design-tool diagnostics" : "Collapse design-tool diagnostics"}
        style={toggleStyle}
      >
        <span style={{ fontWeight: 700 }}>Diagnostics</span>
        <RendererStatusBadge
          isWorker={offscreenApi.isWorker}
          status={offscreenApi.status}
          lastError={offscreenApi.lastError}
        />
        <span style={{ marginLeft: "auto", color: "#9ca3af" }}>{collapsed ? "▾" : "▴"}</span>
      </button>

      {!collapsed && (
        <div style={contentStyle}>
          <RendererBackendPicker
            preference={rendererApi.preference}
            setPreference={rendererApi.setPreference}
            capabilities={rendererApi.capabilities}
            selection={rendererApi.selection}
            detecting={rendererApi.detecting}
          />
          <hr style={dividerStyle} />
          <QualitySettingsPanel
            profile={qualityApi.profile}
            isAdaptive={qualityApi.isAdaptive}
            onToggleAdaptive={qualityApi.setAdaptive}
            onReset={qualityApi.reset}
          />
          <hr style={dividerStyle} />
          <TextureManagerPanel
            stats={textureApi.stats}
            evictAll={textureApi.evictAll}
          />
        </div>
      )}
    </div>
  );
}

/* ---- Styles ------------------------------------------------------- */

const containerStyle: React.CSSProperties = {
  position: "fixed",
  bottom: 16,
  right: 16,
  width: 320,
  maxHeight: "85vh",
  overflowY: "auto",
  background: "rgba(255,255,255,0.97)",
  border: "1px solid #e5e7eb",
  borderRadius: 12,
  boxShadow: "0 10px 30px rgba(0,0,0,0.18)",
  zIndex: 9999,
  fontFamily: "Inter, system-ui, sans-serif",
};
const toggleStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 10,
  width: "100%",
  padding: "10px 12px",
  border: "none",
  background: "transparent",
  cursor: "pointer",
  fontSize: "0.85rem",
  color: "#1f2937",
};
const contentStyle: React.CSSProperties = {
  padding: 0,
  display: "flex",
  flexDirection: "column",
};
const dividerStyle: React.CSSProperties = {
  margin: 0,
  border: "none",
  borderTop: "1px solid #f3f4f6",
};
