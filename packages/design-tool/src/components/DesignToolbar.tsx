/* ------------------------------------------------------------------ *
 *  DesignToolbar — Top floating toolbar with view toggle, undo/redo,   *
 *                  grid, zoom, and the ToolBar component                *
 * ------------------------------------------------------------------ */

import { useState } from "react";
import { ToolBar } from "../controls/ToolBar";
import type { EditorViewportMode } from "../viewModes";
import type { DesignObject, ImageObject } from "../engine/types";
import { CANVAS_W } from "../templates/tshirt";

const BRAND_COLOR = "#7b2cbf";

/* ---- DPI helpers ---- */
const A4_PRINT_WIDTH_PX = 2480; // A4 at 300 DPI

function computeOverallDpi(objects: DesignObject[]): { minDpi: number; avgDpi: number; imageCount: number } {
  const dpis: number[] = [];
  for (const obj of objects) {
    if (obj.type !== "image" || !obj.visible) continue;
    const img = obj as ImageObject;
    if (!img.naturalWidth || !img.naturalHeight) continue;
    const printWidth = (obj.width * obj.scaleX) / CANVAS_W * A4_PRINT_WIDTH_PX;
    if (printWidth <= 0) continue;
    const dpi = (img.naturalWidth / printWidth) * 300;
    dpis.push(dpi);
  }
  if (dpis.length === 0) return { minDpi: 0, avgDpi: 0, imageCount: 0 };
  const minDpi = Math.min(...dpis);
  const avgDpi = dpis.reduce((a, b) => a + b, 0) / dpis.length;
  return { minDpi: Math.round(minDpi), avgDpi: Math.round(avgDpi), imageCount: dpis.length };
}

type DpiLevel = "excellent" | "good" | "fair" | "low";

function getDpiLevel(dpi: number): DpiLevel {
  if (dpi >= 300) return "excellent";
  if (dpi >= 200) return "good";
  if (dpi >= 150) return "fair";
  return "low";
}

const DPI_COLORS: Record<DpiLevel, string> = {
  excellent: "#16a34a",
  good: "#2563eb",
  fair: "#d97706",
  low: "#dc2626",
};

const DPI_LABELS: Record<DpiLevel, string> = {
  excellent: "Excellent",
  good: "Good",
  fair: "Fair",
  low: "Low",
};

export type DesignToolbarProps = {
  /* View toggle */
  currentView: "front" | "back";
  onSwitchView: (view: "front" | "back") => void;

  /* Editor mode */
  editorMode: EditorViewportMode;
  onToggleEditorMode: () => void;

  /* ToolBar passthrough */
  hasSelection: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onDelete: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  onAlign: (alignment: "left" | "centerH" | "right" | "top" | "centerV" | "bottom") => void;
  onDuplicate: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  showRulers?: boolean;
  onToggleRulers?: () => void;
  cmykPreview: boolean;
  onToggleCmyk: () => void;
  zoom: number;
  onResetZoom: () => void;

  /* Group / Ungroup */
  canGroup?: boolean;
  canUngroup?: boolean;
  onGroup?: () => void;
  onUngroup?: () => void;

  /* C4: Distribute */
  onDistribute?: (axis: "horizontal" | "vertical") => void;
  canDistribute?: boolean;

  /* #15: Symbols */
  canCreateSymbol?: boolean;
  canAddInstance?: boolean;
  onCreateSymbol?: () => void;
  onAddInstance?: () => void;

  /* Design objects for DPI calculation */
  designObjects?: DesignObject[];

  /* Styling */
  panelBg: string;
  panelBlur: string;
  panelRadius: number;
  panelBorder: string;
  panelShadow: string;
};

export function DesignToolbar({
  currentView,
  onSwitchView,
  editorMode,
  onToggleEditorMode,
  hasSelection,
  canUndo,
  canRedo,
  onDelete,
  onUndo,
  onRedo,
  onBringForward,
  onSendBackward,
  onAlign,
  onDuplicate,
  showGrid,
  onToggleGrid,
  showRulers,
  onToggleRulers,
  cmykPreview,
  onToggleCmyk,
  zoom,
  onResetZoom,
  canGroup,
  canUngroup,
  onGroup,
  onUngroup,
  onDistribute,
  canDistribute,
  canCreateSymbol,
  canAddInstance,
  onCreateSymbol,
  onAddInstance,
  designObjects,
  panelBg,
  panelBlur,
  panelRadius,
  panelBorder,
  panelShadow,
}: DesignToolbarProps) {
  const [showDpiDetail, setShowDpiDetail] = useState(false);
  const dpiInfo = computeOverallDpi(designObjects ?? []);
  const dpiLevel = dpiInfo.imageCount > 0 ? getDpiLevel(dpiInfo.minDpi) : null;

  return (
    <div className="dt-top-toolbar" style={{
      position: "absolute", top: 8, left: "50%", transform: "translateX(-50%)",
      zIndex: 20, display: "flex", alignItems: "center", gap: 6,
      padding: "4px 8px",
      background: panelBg, backdropFilter: panelBlur,
      borderRadius: 12, border: panelBorder, boxShadow: panelShadow,
    }}>
      {/* Front/Back toggle */}
      <div style={{ display: "flex", gap: 0, background: "rgba(0,0,0,0.03)", padding: 2, borderRadius: 8 }}>
        {(["front", "back"] as const).map((side) => (
          <button key={side} type="button" onClick={() => onSwitchView(side)}
            style={{
              padding: "4px 12px", borderRadius: 6, border: "none",
              background: currentView === side ? "#fff" : "transparent",
              fontWeight: currentView === side ? 700 : 500,
              color: currentView === side ? "#1e293b" : "#94a3b8",
              cursor: "pointer", fontSize: "0.75rem", transition: "all 0.15s",
              boxShadow: currentView === side ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
              textTransform: "capitalize",
            }}>
            {side}
          </button>
        ))}
      </div>

      <div style={{ width: 1, height: 18, background: "rgba(0,0,0,0.08)" }} />

      {/* Full Mockup / Focus toggle */}
      <button type="button" onClick={onToggleEditorMode}
        title={editorMode === "focus" ? "Show Full Mockup" : "Focus Safe Zone"}
        style={{
          padding: "4px 10px", borderRadius: 6, border: "none",
          background: editorMode === "focus"
            ? "linear-gradient(135deg, #7c3aed, #a855f7)"
            : "rgba(0,0,0,0.04)",
          color: editorMode === "focus" ? "#fff" : "#64748b",
          cursor: "pointer", fontSize: "0.68rem", fontWeight: 700,
          transition: "all 0.15s",
          whiteSpace: "nowrap",
        }}>
        {editorMode === "focus" ? "\uD83D\uDD0D Full Mockup" : "\uD83C\uDFAF Focus Zone"}
      </button>

      <div style={{ width: 1, height: 18, background: "rgba(0,0,0,0.08)" }} />

      {/* Toolbar buttons */}
      <ToolBar
        hasSelection={hasSelection}
        canUndo={canUndo}
        canRedo={canRedo}
        onDelete={onDelete}
        onUndo={onUndo}
        onRedo={onRedo}
        onBringForward={onBringForward}
        onSendBackward={onSendBackward}
        onAlign={onAlign}
        onDuplicate={onDuplicate}
        showGrid={showGrid}
        onToggleGrid={onToggleGrid}
        showRulers={showRulers}
        onToggleRulers={onToggleRulers}
        zoom={zoom}
        onResetZoom={onResetZoom}
        canGroup={canGroup}
        canUngroup={canUngroup}
        onGroup={onGroup}
        onUngroup={onUngroup}
        onDistribute={onDistribute}
        canDistribute={canDistribute}
        canCreateSymbol={canCreateSymbol}
        canAddInstance={canAddInstance}
        onCreateSymbol={onCreateSymbol}
        onAddInstance={onAddInstance}
      />

      {/* DPI Quality Indicator */}
      <div style={{ width: 1, height: 18, background: "rgba(0,0,0,0.08)" }} />
      <div style={{ position: "relative" }}>
        <button
          type="button"
          onClick={() => setShowDpiDetail((v) => !v)}
          title="Print quality (DPI)"
          style={{
            padding: "4px 10px", borderRadius: 6, border: "none",
            background: dpiLevel ? `${DPI_COLORS[dpiLevel]}15` : "rgba(0,0,0,0.04)",
            color: dpiLevel ? DPI_COLORS[dpiLevel] : "#94a3b8",
            cursor: "pointer", fontSize: "0.68rem", fontWeight: 700,
            whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 4,
            transition: "all 0.15s",
          }}
        >
          <span style={{ fontSize: "0.8rem" }}>{dpiLevel ? (dpiLevel === "excellent" || dpiLevel === "good" ? "\u2714" : "\u26A0") : "\u{1F4CA}"}</span>
          DPI {dpiLevel ? `${dpiInfo.minDpi}` : "—"}
        </button>

        {/* DPI Detail Popover */}
        {showDpiDetail && (
          <div
            style={{
              position: "absolute", top: "calc(100% + 8px)", right: 0, zIndex: 100,
              background: "#fff", borderRadius: 12, padding: 16,
              boxShadow: "0 12px 40px rgba(0,0,0,0.15)", border: "1px solid rgba(0,0,0,0.08)",
              width: 300, fontSize: "0.8rem", lineHeight: 1.6,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h4 style={{ margin: 0, fontSize: "0.9rem", fontWeight: 700 }}>Print Quality (DPI)</h4>
              <button
                onClick={() => setShowDpiDetail(false)}
                style={{ background: "none", border: "none", cursor: "pointer", fontSize: "1rem", color: "#94a3b8" }}
              >✕</button>
            </div>

            {dpiInfo.imageCount > 0 ? (
              <>
                <div style={{
                  padding: "10px 12px", borderRadius: 8, marginBottom: 12,
                  background: `${DPI_COLORS[dpiLevel!]}10`, border: `1px solid ${DPI_COLORS[dpiLevel!]}30`,
                }}>
                  <div style={{ fontWeight: 700, color: DPI_COLORS[dpiLevel!], fontSize: "1rem", marginBottom: 2 }}>
                    {DPI_LABELS[dpiLevel!]} Quality — {dpiInfo.minDpi} DPI
                  </div>
                  <div style={{ color: "#64748b", fontSize: "0.75rem" }}>
                    {dpiInfo.imageCount} image{dpiInfo.imageCount > 1 ? "s" : ""} · Lowest: {dpiInfo.minDpi} DPI · Avg: {dpiInfo.avgDpi} DPI
                  </div>
                </div>
              </>
            ) : (
              <div style={{ padding: "10px 12px", borderRadius: 8, background: "#f8fafc", marginBottom: 12, color: "#64748b" }}>
                No images in design. DPI applies to uploaded images only.
              </div>
            )}

            {/* DPI Scale Guide */}
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontWeight: 600, marginBottom: 6, color: "#334155" }}>DPI Quality Guide</div>
              <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 10px" }}>
                {([
                  ["300+", "excellent", "Professional print quality. Crisp, sharp details."],
                  ["200–299", "good", "Good for most prints. Minor softness at close inspection."],
                  ["150–199", "fair", "Acceptable quality. Some visible pixelation in fine details."],
                  ["< 150", "low", "Low resolution. Noticeable pixelation — use a larger image."],
                ] as [string, DpiLevel, string][]).map(([range, level, desc]) => (
                  <div key={range} style={{ display: "contents" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <span style={{
                        width: 8, height: 8, borderRadius: "50%",
                        background: DPI_COLORS[level], display: "inline-block",
                      }} />
                      <span style={{ fontWeight: 600, color: DPI_COLORS[level], fontSize: "0.72rem" }}>{range}</span>
                    </div>
                    <span style={{ color: "#64748b", fontSize: "0.72rem" }}>{desc}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Safezone Dimensions */}
            <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: 12 }}>
              <div style={{ fontWeight: 600, marginBottom: 6, color: "#334155" }}>Safe Zone Dimensions</div>
              <div style={{ color: "#64748b", fontSize: "0.75rem", marginBottom: 8 }}>
                Design images off-platform? Use these dimensions for a perfect fit:
              </div>
              <div style={{
                display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6,
              }}>
                {([
                  ["Pixels (300 DPI)", "2480 × 3508 px"],
                  ["Millimeters", "210 × 297 mm"],
                  ["Inches", "8.27 × 11.69 in"],
                  ["Aspect Ratio", "1 : 1.414 (A4)"],
                ] as [string, string][]).map(([label, value]) => (
                  <div key={label} style={{
                    padding: "6px 8px", borderRadius: 6, background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                  }}>
                    <div style={{ fontSize: "0.65rem", color: "#94a3b8", fontWeight: 500, marginBottom: 1 }}>{label}</div>
                    <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "#1e293b" }}>{value}</div>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 8, padding: "8px 10px", borderRadius: 6, background: "#eff6ff", border: "1px solid #bfdbfe", fontSize: "0.72rem", color: "#1e40af" }}>
                <strong>Tip:</strong> For the sharpest prints, export your designs at 2480×3508 pixels (A4 at 300 DPI).
                PNG format with transparent background works best.
              </div>
            </div>
          </div>
        )}
      </div>

      {/* CMYK Preview Toggle */}
      <div style={{ width: 1, height: 18, background: "rgba(0,0,0,0.08)" }} />
      <button
        type="button"
        onClick={onToggleCmyk}
        title={cmykPreview ? "Switch back to RGB preview" : "Preview CMYK print colors"}
        style={{
          padding: "4px 10px", borderRadius: 6, border: "none",
          background: cmykPreview ? "#fef3c7" : "rgba(0,0,0,0.04)",
          color: cmykPreview ? "#92400e" : "#94a3b8",
          cursor: "pointer", fontSize: "0.68rem", fontWeight: 700,
          whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 4,
          transition: "all 0.15s",
        }}
      >
        🎨 {cmykPreview ? "CMYK" : "RGB"}
      </button>
    </div>
  );
}
