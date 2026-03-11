/* ------------------------------------------------------------------ *
 *  DesignToolbar — Top floating toolbar with view toggle, undo/redo,   *
 *                  grid, zoom, and the ToolBar component                *
 * ------------------------------------------------------------------ */

import { ToolBar } from "../controls/ToolBar";

const BRAND_COLOR = "#7b2cbf";

export type DesignToolbarProps = {
  /* View toggle */
  currentView: "front" | "back";
  onSwitchView: (view: "front" | "back") => void;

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
    <div style={{
      position: "absolute", top: 12, left: "50%", transform: "translateX(-50%)",
      zIndex: 20, display: "flex", alignItems: "center", gap: 8,
      padding: "6px 10px",
      background: panelBg, backdropFilter: panelBlur,
      borderRadius: panelRadius, border: panelBorder, boxShadow: panelShadow,
    }}>
      {/* Front/Back toggle */}
      <div style={{ display: "flex", gap: 0, background: "rgba(0,0,0,0.03)", padding: 3, borderRadius: 10 }}>
        {(["front", "back"] as const).map((side) => (
          <button key={side} type="button" onClick={() => onSwitchView(side)}
            style={{
              padding: "6px 14px", borderRadius: 8, border: "none",
              background: currentView === side ? "#fff" : "transparent",
              fontWeight: currentView === side ? 700 : 500,
              color: currentView === side ? "#1e293b" : "#94a3b8",
              cursor: "pointer", fontSize: "0.78rem", transition: "all 0.2s",
              boxShadow: currentView === side ? "0 1px 4px rgba(0,0,0,0.06)" : "none",
              textTransform: "capitalize",
            }}>
            {side}
          </button>
        ))}
      </div>

      <div style={{ width: 1, height: 20, background: "rgba(0,0,0,0.06)" }} />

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
