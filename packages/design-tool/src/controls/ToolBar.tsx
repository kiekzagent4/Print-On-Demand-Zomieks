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
  /** C13: Zoom */
  zoom?: number;
  onResetZoom?: () => void;
};

const btnBase: React.CSSProperties = {
  background: "#ffffff",
  color: "#475569",
  border: "1px solid #e2e8f0",
  borderRadius: 8,
  padding: "7px 14px",
  cursor: "pointer",
  fontWeight: 600,
  fontSize: "0.78rem",
  transition: "all 0.15s ease",
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
};

const btnDisabled: React.CSSProperties = {
  ...btnBase,
  opacity: 0.4,
  cursor: "default",
  boxShadow: "none",
};

const btnSmall: React.CSSProperties = {
  ...btnBase,
  padding: "5px 8px",
  fontSize: "0.72rem",
  minWidth: 30,
};

const separatorStyle: React.CSSProperties = {
  width: 1,
  height: 24,
  background: "linear-gradient(180deg, transparent, #e2e8f0, transparent)",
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
  zoom = 1,
  onResetZoom,
}: ToolBarProps) {
  return (
    <div
      style={{
        display: "flex",
        gap: 6,
        flexWrap: "wrap",
        alignItems: "center",
        padding: "8px 12px",
        background: "#ffffff",
        borderRadius: 12,
        border: "1px solid #e2e8f0",
        boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
      }}
    >
      <button
        type="button"
        onClick={onUndo}
        disabled={!canUndo}
        title="Undo (Ctrl+Z)"
        style={canUndo ? btnBase : btnDisabled}
      >
        ↩ Undo
      </button>
      <button
        type="button"
        onClick={onRedo}
        disabled={!canRedo}
        title="Redo (Ctrl+Shift+Z)"
        style={canRedo ? btnBase : btnDisabled}
      >
        ↪ Redo
      </button>

      <span style={separatorStyle} />

      <button
        type="button"
        onClick={onDelete}
        disabled={!hasSelection}
        title="Delete selected (Del)"
        style={
          hasSelection
            ? { ...btnBase, background: "#fef2f2", color: "#dc2626", borderColor: "#fecaca" }
            : btnDisabled
        }
      >
        🗑 Delete
      </button>

      {/* C12: Duplicate */}
      <button
        type="button"
        onClick={onDuplicate}
        disabled={!hasSelection}
        title="Duplicate (Ctrl+D)"
        style={hasSelection ? { ...btnBase, background: "#f0fdf4", color: "#16a34a", borderColor: "#bbf7d0" } : btnDisabled}
      >
        ⧉ Duplicate
      </button>

      <span style={separatorStyle} />

      <button
        type="button"
        onClick={onBringForward}
        disabled={!hasSelection}
        title="Bring forward"
        style={hasSelection ? btnBase : btnDisabled}
      >
        ↑ Forward
      </button>
      <button
        type="button"
        onClick={onSendBackward}
        disabled={!hasSelection}
        title="Send backward"
        style={hasSelection ? btnBase : btnDisabled}
      >
        ↓ Backward
      </button>

      <span style={separatorStyle} />

      {/* C11: Alignment helpers */}
      {hasSelection && onAlign && (
        <>
          {([
            ["left", "⫷", "Align Left"],
            ["centerH", "⫿", "Center Horizontal"],
            ["right", "⫸", "Align Right"],
            ["top", "⫠", "Align Top"],
            ["centerV", "⫟", "Center Vertical"],
            ["bottom", "⫡", "Align Bottom"],
          ] as [AlignType, string, string][]).map(([type, icon, title]) => (
            <button
              key={type}
              type="button"
              onClick={() => onAlign(type)}
              title={title}
              style={btnSmall}
            >
              {icon}
            </button>
          ))}
          <span style={separatorStyle} />
        </>
      )}

      {/* C14: Grid toggle */}
      {onToggleGrid && (
        <button
          type="button"
          onClick={onToggleGrid}
          title={showGrid ? "Hide Grid" : "Show Grid"}
          style={{
            ...btnBase,
            background: showGrid ? "#eef2ff" : "#ffffff",
            color: showGrid ? "#4f46e5" : "#475569",
            borderColor: showGrid ? "#c7d2fe" : "#e2e8f0",
          }}
        >
          ⊞ Grid
        </button>
      )}

      {/* C13: Zoom indicator */}
      {onResetZoom && (
        <button
          type="button"
          onClick={onResetZoom}
          title="Reset zoom to 100% (double-click)"
          style={{
            ...btnBase,
            fontSize: "0.72rem",
            fontWeight: 700,
            color: zoom !== 1 ? "#4f46e5" : "#94a3b8",
            background: zoom !== 1 ? "#eef2ff" : "#ffffff",
            minWidth: 54,
            textAlign: "center",
          }}
        >
          {Math.round(zoom * 100)}%
        </button>
      )}

      {hasSelection && (
        <span style={{ fontSize: "0.7rem", color: "#94a3b8", marginLeft: 6, fontStyle: "italic" }}>
          Drag corners to resize · Rotate via handle
        </span>
      )}
    </div>
  );
}
