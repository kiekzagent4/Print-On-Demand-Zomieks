/* ------------------------------------------------------------------ *
 *  ToolBar — simplified top-toolbar control row.                       *
 *                                                                      *
 *  Primary row keeps ONLY the three controls a seller actually hits    *
 *  every few seconds while laying out a design:                        *
 *    • Undo / Redo                                                     *
 *    • Zoom indicator                                                  *
 *                                                                      *
 *  Everything else (delete, duplicate, group/ungroup, layer ordering,  *
 *  align, distribute, grid/ruler toggles, symbol/instance) hides       *
 *  behind a "⋯ More" dropdown. Matches the bottom-bar kebab pattern    *
 *  so the canvas chrome reads as calm instead of a tool palette.       *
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

const separatorStyle: React.CSSProperties = {
  width: 1,
  height: 18,
  background: "rgba(0,0,0,0.08)",
  margin: "0 2px",
};

/* ---- "More" menu item styles — full-width rows inside the popover ---- */
const menuRow: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  width: "100%",
  background: "transparent",
  border: "none",
  color: "#334155",
  padding: "8px 10px",
  borderRadius: 6,
  cursor: "pointer",
  fontSize: "0.82rem",
  fontWeight: 500,
  textAlign: "left",
  transition: "background 0.12s ease",
};

const menuRowDisabled: React.CSSProperties = {
  ...menuRow,
  opacity: 0.4,
  cursor: "default",
};

const menuSectionLabel: React.CSSProperties = {
  fontSize: "0.68rem",
  fontWeight: 700,
  color: "#94a3b8",
  textTransform: "uppercase",
  letterSpacing: "0.05em",
  padding: "8px 10px 4px",
};

const menuKbd: React.CSSProperties = {
  fontSize: "0.68rem",
  color: "#94a3b8",
  fontFamily: "ui-monospace, SFMono-Regular, monospace",
  marginLeft: 12,
};

/* Small helper — a button row that lives inside the kebab popover. */
function MenuItem({
  label,
  kbd,
  disabled,
  onClick,
  tone,
  active,
}: {
  label: string;
  kbd?: string;
  disabled?: boolean;
  onClick?: () => void;
  tone?: "danger" | "accent";
  active?: boolean;
}) {
  const style: React.CSSProperties = {
    ...(disabled ? menuRowDisabled : menuRow),
    color: disabled
      ? "#334155"
      : tone === "danger"
        ? "#dc2626"
        : tone === "accent" || active
          ? "#4f46e5"
          : "#334155",
    background: active ? "rgba(79,70,229,0.08)" : "transparent",
  };
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={style}
      onMouseEnter={(e) => {
        if (!disabled) (e.currentTarget as HTMLButtonElement).style.background = "rgba(0,0,0,0.04)";
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLButtonElement).style.background = active ? "rgba(79,70,229,0.08)" : "transparent";
      }}
    >
      <span>{label}</span>
      {kbd && <span style={menuKbd}>{kbd}</span>}
    </button>
  );
}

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
  /* Alignment buttons in the kebab are shown as a compact 6-cell grid —
     the six icons are recognisable enough that spelling them out as rows
     would bloat the menu. Distribute shares the row when available. */
  const alignItems: [AlignType, string, string][] = [
    ["left", "⫷", "Align Left"],
    ["centerH", "⫿", "Center H"],
    ["right", "⫸", "Align Right"],
    ["top", "⫠", "Align Top"],
    ["centerV", "⫟", "Center V"],
    ["bottom", "⫡", "Align Bottom"],
  ];

  return (
    <div
      style={{
        display: "flex",
        gap: 3,
        flexWrap: "nowrap",
        alignItems: "center",
      }}
    >
      {/* ---- Primary row: Undo / Redo / Zoom ---- */}
      <button type="button" onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)"
        style={canUndo ? btnBase : btnDisabled}>↩</button>
      <button type="button" onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)"
        style={canRedo ? btnBase : btnDisabled}>↪</button>

      {onResetZoom && (
        <button type="button" onClick={onResetZoom} title="Reset zoom (double-click)"
          style={{ ...btnBase, fontSize: "0.7rem", fontWeight: 700, color: zoom !== 1 ? "#4f46e5" : "#94a3b8", minWidth: 40 }}>
          {Math.round(zoom * 100)}%
        </button>
      )}

      <span style={separatorStyle} />

      {/* ---- "More" kebab — everything else lives here ---- */}
      <details
        style={{ position: "relative" }}
        onToggle={(e) => {
          /* Close the menu on any click outside so it doesn't linger
             over the canvas when the seller moves on. */
          const el = e.currentTarget as HTMLDetailsElement;
          if (!el.open) return;
          const closeOnOutside = (evt: MouseEvent) => {
            if (!el.contains(evt.target as Node)) {
              el.open = false;
              document.removeEventListener("mousedown", closeOnOutside);
            }
          };
          document.addEventListener("mousedown", closeOnOutside);
        }}
      >
        <summary
          title="More actions"
          style={{
            ...btnBase,
            listStyle: "none",
            userSelect: "none",
            fontSize: "1rem",
            lineHeight: 1,
          }}
        >
          ⋯
        </summary>

        <div
          role="menu"
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            right: 0,
            zIndex: 50,
            minWidth: 240,
            background: "#fff",
            border: "1px solid rgba(0,0,0,0.08)",
            borderRadius: 10,
            boxShadow: "0 12px 40px rgba(15,23,42,0.15)",
            padding: 6,
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          <div style={menuSectionLabel}>Selection</div>
          <MenuItem
            label="Delete"
            kbd="Del"
            tone="danger"
            disabled={!hasSelection}
            onClick={onDelete}
          />
          {onDuplicate && (
            <MenuItem
              label="Duplicate"
              kbd="Ctrl+D"
              disabled={!hasSelection}
              onClick={onDuplicate}
            />
          )}

          {(canGroup || canUngroup || onGroup || onUngroup) && (
            <>
              <div style={{ height: 1, background: "rgba(0,0,0,0.06)", margin: "4px 0" }} />
              <div style={menuSectionLabel}>Group</div>
              <MenuItem
                label="Group"
                kbd="Ctrl+G"
                disabled={!canGroup}
                onClick={onGroup}
                tone="accent"
              />
              <MenuItem
                label="Ungroup"
                kbd="Ctrl+Shift+G"
                disabled={!canUngroup}
                onClick={onUngroup}
              />
            </>
          )}

          {(canCreateSymbol || canAddInstance || onCreateSymbol || onAddInstance) && (
            <>
              <div style={{ height: 1, background: "rgba(0,0,0,0.06)", margin: "4px 0" }} />
              <div style={menuSectionLabel}>Symbols</div>
              <MenuItem
                label="Create symbol"
                disabled={!canCreateSymbol}
                onClick={onCreateSymbol}
                tone="accent"
              />
              <MenuItem
                label="Add instance"
                disabled={!canAddInstance}
                onClick={onAddInstance}
              />
            </>
          )}

          <div style={{ height: 1, background: "rgba(0,0,0,0.06)", margin: "4px 0" }} />
          <div style={menuSectionLabel}>Layer order</div>
          <MenuItem
            label="Bring forward"
            disabled={!hasSelection}
            onClick={onBringForward}
          />
          <MenuItem
            label="Send backward"
            disabled={!hasSelection}
            onClick={onSendBackward}
          />

          {onAlign && (
            <>
              <div style={{ height: 1, background: "rgba(0,0,0,0.06)", margin: "4px 0" }} />
              <div style={menuSectionLabel}>Align</div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(6, 1fr)",
                  gap: 4,
                  padding: "4px 10px 4px",
                }}
              >
                {alignItems.map(([type, icon, title]) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => onAlign(type)}
                    title={title}
                    disabled={!hasSelection}
                    style={hasSelection ? btnBase : btnDisabled}
                  >
                    {icon}
                  </button>
                ))}
              </div>
              {onDistribute && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 4,
                    padding: "0 10px 6px",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onDistribute("horizontal")}
                    title="Distribute Horizontally (3+ objects)"
                    disabled={!canDistribute}
                    style={canDistribute ? btnBase : btnDisabled}
                  >
                    ⫼ H
                  </button>
                  <button
                    type="button"
                    onClick={() => onDistribute("vertical")}
                    title="Distribute Vertically (3+ objects)"
                    disabled={!canDistribute}
                    style={canDistribute ? btnBase : btnDisabled}
                  >
                    ⫻ V
                  </button>
                </div>
              )}
            </>
          )}

          {(onToggleGrid || onToggleRulers) && (
            <>
              <div style={{ height: 1, background: "rgba(0,0,0,0.06)", margin: "4px 0" }} />
              <div style={menuSectionLabel}>Guides</div>
              {onToggleGrid && (
                <MenuItem
                  label={showGrid ? "Hide grid" : "Show grid"}
                  onClick={onToggleGrid}
                  active={!!showGrid}
                />
              )}
              {onToggleRulers && (
                <MenuItem
                  label={showRulers ? "Hide rulers" : "Show rulers"}
                  onClick={onToggleRulers}
                  active={!!showRulers}
                />
              )}
            </>
          )}
        </div>
      </details>
    </div>
  );
}
