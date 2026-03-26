/* ------------------------------------------------------------------ *
 *  MobileQuickActions — Floating action bar for selected objects       *
 *  Shows undo/redo/delete/duplicate/layer controls on mobile           *
 * ------------------------------------------------------------------ */

interface MobileQuickActionsProps {
  hasSelection: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  isMobile: boolean;
}

export function MobileQuickActions({
  hasSelection,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onDelete,
  onDuplicate,
  onBringForward,
  onSendBackward,
  isMobile,
}: MobileQuickActionsProps) {
  if (!isMobile) return null;

  const btnStyle = (disabled?: boolean): React.CSSProperties => ({
    display: "flex", alignItems: "center", justifyContent: "center",
    width: 44, height: 44, borderRadius: 12,
    border: "none", cursor: disabled ? "default" : "pointer",
    background: disabled ? "rgba(0,0,0,0.03)" : "rgba(255,255,255,0.95)",
    color: disabled ? "#d1d5db" : "#374151",
    fontSize: "1.1rem",
    boxShadow: disabled ? "none" : "0 2px 8px rgba(0,0,0,0.08)",
    WebkitTapHighlightColor: "transparent" as string,
    transition: "all 0.15s",
  });

  return (
    <div style={{
      position: "fixed",
      bottom: hasSelection ? 72 : 72,
      left: "50%", transform: "translateX(-50%)",
      display: "flex", alignItems: "center", gap: 6,
      padding: "6px 10px",
      background: "rgba(255,255,255,0.92)",
      backdropFilter: "blur(16px)",
      WebkitBackdropFilter: "blur(16px)",
      borderRadius: 16,
      boxShadow: "0 4px 24px rgba(0,0,0,0.12), 0 1px 4px rgba(0,0,0,0.06)",
      zIndex: 98,
    }}>
      {/* Undo */}
      <button type="button" onClick={onUndo} disabled={!canUndo} style={btnStyle(!canUndo)} title="Undo">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 7v6h6" /><path d="M3 13a9 9 0 0 1 3-6.36A9 9 0 0 1 21 12" />
        </svg>
      </button>

      {/* Redo */}
      <button type="button" onClick={onRedo} disabled={!canRedo} style={btnStyle(!canRedo)} title="Redo">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 7v6h-6" /><path d="M21 13a9 9 0 0 0-3-6.36A9 9 0 0 0 3 12" />
        </svg>
      </button>

      {/* Divider */}
      <div style={{ width: 1, height: 28, background: "rgba(0,0,0,0.1)" }} />

      {/* Selection-dependent actions */}
      {hasSelection && (
        <>
          {/* Duplicate */}
          <button type="button" onClick={onDuplicate} style={btnStyle()} title="Duplicate">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
          </button>

          {/* Bring Forward */}
          <button type="button" onClick={onBringForward} style={btnStyle()} title="Bring Forward">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="18 15 12 9 6 15" />
            </svg>
          </button>

          {/* Send Backward */}
          <button type="button" onClick={onSendBackward} style={btnStyle()} title="Send Backward">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          {/* Delete */}
          <button type="button" onClick={onDelete} style={{ ...btnStyle(), color: "#ef4444" }} title="Delete">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            </svg>
          </button>
        </>
      )}
    </div>
  );
}
