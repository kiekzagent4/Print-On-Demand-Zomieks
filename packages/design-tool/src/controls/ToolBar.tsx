/* ------------------------------------------------------------------ *
 *  ToolBar — delete, undo/redo, layer ordering, rotation lock         *
 * ------------------------------------------------------------------ */

type ToolBarProps = {
  hasSelection: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onDelete: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onBringForward: () => void;
  onSendBackward: () => void;
};

const btnBase: React.CSSProperties = {
  background: "#f1f5f9",
  color: "#334155",
  border: "1px solid #e2e8f0",
  borderRadius: 8,
  padding: "6px 12px",
  cursor: "pointer",
  fontWeight: 600,
  fontSize: "0.78rem",
  transition: "background 0.15s",
};

const btnDisabled: React.CSSProperties = {
  ...btnBase,
  opacity: 0.4,
  cursor: "default",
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
}: ToolBarProps) {
  return (
    <div
      style={{
        display: "flex",
        gap: 6,
        flexWrap: "wrap",
        alignItems: "center",
        padding: "6px 0",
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

      <span style={{ width: 1, height: 20, background: "#e2e8f0" }} />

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

      {hasSelection && (
        <span style={{ fontSize: "0.7rem", color: "#94a3b8", marginLeft: 4 }}>
          Drag corners to resize · Rotate handle to rotate
        </span>
      )}
    </div>
  );
}
