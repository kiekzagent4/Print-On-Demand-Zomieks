/* ------------------------------------------------------------------ *
 *  DesignToolbar — Top floating toolbar with view toggle, undo/redo,   *
 *                  grid, zoom, and the ToolBar component                *
 * ------------------------------------------------------------------ */

import { ToolBar } from "../controls/ToolBar";
import type { EditorViewportMode } from "../viewModes";

const BRAND_COLOR = "#7b2cbf";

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
  zoom: number;
  onResetZoom: () => void;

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
  zoom,
  onResetZoom,
  panelBg,
  panelBlur,
  panelRadius,
  panelBorder,
  panelShadow,
}: DesignToolbarProps) {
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
        zoom={zoom}
        onResetZoom={onResetZoom}
      />
    </div>
  );
}
