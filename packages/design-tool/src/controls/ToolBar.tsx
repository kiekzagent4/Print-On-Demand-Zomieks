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
  background: "rgba(255,255,255,0.6)",
  color: "#475569",
  border: "1px solid rgba(0,0,0,0.06)",
  borderRadius: 10,
  padding: "7px 14px",
  cursor: "pointer",
  fontWeight: 600,
  fontSize: "0.78rem",
  transition: "all 0.2s ease",
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  boxShadow: "0 1px 3px rgba(0,0,0,0.03)",
  backdropFilter: "blur(8px)",
  WebkitBackdropFilter: "blur(8px)",
};

const btnDisabled: React.CSSProperties = {
  ...btnBase,
  opacity: 0.35,
  cursor: "default",
  boxShadow: "none",
};

const btnSmall: React.CSSProperties = {
  ...btnBase,
  padding: "5px 8px",
  fontSize: "0.72rem",
  minWidth: 30,
  borderRadius: 8,
};

const separatorStyle: React.CSSProperties = {
  width: 1,
  height: 22,
  background: "linear-gradient(180deg, transparent, rgba(0,0,0,0.06), transparent)",
  margin: "0 3px",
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
        padding: "9px 14px",
        background: "rgba(255,255,255,0.5)",
        backdropFilter: "blur(24px) saturate(1.4)",
        WebkitBackdropFilter: "blur(24px) saturate(1.4)",
        borderRadius: 16,
        border: "1px solid rgba(255,255,255,0.45)",
        boxShadow: "0 2px 8px rgba(0,0,0,0.03)",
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
            ? { ...btnBase, background: "rgba(254,242,242,0.6)", color: "#dc2626", borderColor: "rgba(254,202,202,0.5)" }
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
        style={hasSelection ? { ...btnBase, background: "rgba(240,253,244,0.6)", color: "#16a34a", borderColor: "rgba(187,247,208,0.5)" } : btnDisabled}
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
            background: showGrid ? "rgba(238,242,255,0.6)" : "rgba(255,255,255,0.6)",
            color: showGrid ? "#4f46e5" : "#475569",
            borderColor: showGrid ? "rgba(199,210,254,0.5)" : "rgba(0,0,0,0.06)",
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
            background: zoom !== 1 ? "rgba(238,242,255,0.6)" : "rgba(255,255,255,0.6)",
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
