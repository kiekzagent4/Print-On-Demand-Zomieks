/* ------------------------------------------------------------------ *
 *  ToolBar — delete, undo/redo, layer ordering, align, duplicate,     *
 *  grid toggle, zoom indicator                                        *
 * ------------------------------------------------------------------ */

type AlignType = "left" | "centerH" | "right" | "top" | "centerV" | "bottom";

type ToolBarProps = {
  hasSelection: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onDelete: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  /** C11: Alignment */
  onAlign?: (alignment: AlignType) => void;
  /** C12: Duplicate */
  onDuplicate?: () => void;
  /** C14: Grid */
  showGrid?: boolean;
  onToggleGrid?: () => void;
  /** F14: Rulers */
  showRulers?: boolean;
  onToggleRulers?: () => void;
  /** C13: Zoom */
  zoom?: number;
  onResetZoom?: () => void;
  /** F12: Group/Ungroup */
  canGroup?: boolean;
  canUngroup?: boolean;
  onGroup?: () => void;
  onUngroup?: () => void;
  /** C4: Distribute */
  onDistribute?: (axis: "horizontal" | "vertical") => void;
  canDistribute?: boolean;
  /** #15: Symbols */
  canCreateSymbol?: boolean;
  canAddInstance?: boolean;
  onCreateSymbol?: () => void;
  onAddInstance?: () => void;
};

const btnBase: React.CSSProperties = {
  background: "rgba(255,255,255,0.6)",
  color: "#475569",
  border: "1px solid rgba(0,0,0,0.06)",
  borderRadius: 8,
  padding: "5px 8px",
  cursor: "pointer",
  fontWeight: 600,
  fontSize: "0.82rem",
  transition: "all 0.15s ease",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 28,
  minHeight: 28,
  boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
};

const btnDisabled: React.CSSProperties = {
  ...btnBase,
  opacity: 0.3,
  cursor: "default",
  boxShadow: "none",
};

const btnSmall: React.CSSProperties = {
  ...btnBase,
  padding: "4px 6px",
  fontSize: "0.8rem",
  minWidth: 26,
};

const separatorStyle: React.CSSProperties = {
  width: 1,
  height: 18,
  background: "rgba(0,0,0,0.08)",
  margin: "0 2px",
};

export function ToolBar({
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
  zoom = 1,
  onResetZoom,
  canGroup,
  canUngroup,
  onGroup,
  onUngroup,
  canCreateSymbol,
  canAddInstance,
  onDistribute,
  canDistribute = false,
  onCreateSymbol,
  onAddInstance,
}: ToolBarProps) {
  return (
    <div
      style={{
        display: "flex",
        gap: 3,
        flexWrap: "nowrap",
        alignItems: "center",
      }}
    >
      <button type="button" onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)"
        style={canUndo ? btnBase : btnDisabled}>↩</button>
      <button type="button" onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)"
        style={canRedo ? btnBase : btnDisabled}>↪</button>

      <span style={separatorStyle} />

      <button type="button" onClick={onDelete} disabled={!hasSelection} title="Delete (Del)"
        style={hasSelection ? { ...btnBase, color: "#dc2626" } : btnDisabled}>🗑</button>
      <button type="button" onClick={onDuplicate} disabled={!hasSelection} title="Duplicate (Ctrl+D)"
        style={hasSelection ? { ...btnBase, color: "#16a34a" } : btnDisabled}>⧉</button>

      {/* Group / Ungroup */}
      {(canGroup || canUngroup) && (
        <>
          <span style={separatorStyle} />
          {canGroup && onGroup && (
            <button type="button" onClick={onGroup} title="Group (Ctrl+G)"
              style={{ ...btnBase, color: "#7c3aed" }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/>
                <rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>
              </svg>
            </button>
          )}
          {canUngroup && onUngroup && (
            <button type="button" onClick={onUngroup} title="Ungroup (Ctrl+Shift+G)"
              style={{ ...btnBase, color: "#94a3b8" }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3 2">
                <rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/>
                <rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>
              </svg>
            </button>
          )}
        </>
      )}

      {/* #15: Symbol / Instance */}
      {(canCreateSymbol || canAddInstance) && (
        <>
          <span style={separatorStyle} />
          {canCreateSymbol && onCreateSymbol && (
            <button type="button" onClick={onCreateSymbol} title="Create Symbol"
              style={{ ...btnBase, color: "#7c3aed", fontSize: "0.7rem", fontWeight: 700, padding: "4px 8px" }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" style={{ marginRight: 3 }}>
                <path d="M12 2L22 12L12 22L2 12Z"/>
              </svg>
              Sym
            </button>
          )}
          {canAddInstance && onAddInstance && (
            <button type="button" onClick={onAddInstance} title="Add Instance"
              style={{ ...btnBase, color: "#3b82f6", fontSize: "0.7rem", fontWeight: 700, padding: "4px 8px" }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: 3 }}>
                <path d="M12 2L22 12L12 22L2 12Z"/>
              </svg>
              +Inst
            </button>
          )}
        </>
      )}

      <span style={separatorStyle} />

      <button type="button" onClick={onBringForward} disabled={!hasSelection} title="Bring forward"
        style={hasSelection ? btnBase : btnDisabled}>↑</button>
      <button type="button" onClick={onSendBackward} disabled={!hasSelection} title="Send backward"
        style={hasSelection ? btnBase : btnDisabled}>↓</button>

      {hasSelection && onAlign && (
        <>
          <span style={separatorStyle} />
          {([
            ["left", "⫷", "Align Left"],
            ["centerH", "⫿", "Center H"],
            ["right", "⫸", "Align Right"],
            ["top", "⫠", "Align Top"],
            ["centerV", "⫟", "Center V"],
            ["bottom", "⫡", "Align Bottom"],
          ] as [AlignType, string, string][]).map(([type, icon, title]) => (
            <button key={type} type="button" onClick={() => onAlign(type)} title={title}
              style={btnSmall}>{icon}</button>
          ))}
          {onDistribute && canDistribute && (
            <>
              <span style={separatorStyle} />
              <button type="button" onClick={() => onDistribute("horizontal")} title="Distribute Horizontally (3+ objects)"
                style={btnSmall}>⫼</button>
              <button type="button" onClick={() => onDistribute("vertical")} title="Distribute Vertically (3+ objects)"
                style={btnSmall}>⫻</button>
            </>
          )}
        </>
      )}

      <span style={separatorStyle} />

      {onToggleGrid && (
        <button type="button" onClick={onToggleGrid} title={showGrid ? "Hide Grid" : "Show Grid"}
          style={{ ...btnBase, color: showGrid ? "#4f46e5" : "#475569" }}>⊞</button>
      )}

      {onToggleRulers && (
        <button type="button" onClick={onToggleRulers} title={showRulers ? "Hide Rulers" : "Show Rulers"}
          style={{ ...btnBase, color: showRulers ? "#4f46e5" : "#475569", fontSize: "0.75rem", fontWeight: 700 }}>R</button>
      )}

      {onResetZoom && (
        <button type="button" onClick={onResetZoom} title="Reset zoom (double-click)"
          style={{ ...btnBase, fontSize: "0.7rem", fontWeight: 700, color: zoom !== 1 ? "#4f46e5" : "#94a3b8", minWidth: 40 }}>
          {Math.round(zoom * 100)}%
        </button>
      )}
    </div>
  );
}
