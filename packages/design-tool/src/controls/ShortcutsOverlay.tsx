/* ------------------------------------------------------------------ *
 *  F11: ShortcutsOverlay — keyboard shortcut cheat sheet              *
 * ------------------------------------------------------------------ */

type ShortcutsOverlayProps = {
  onClose: () => void;
};

const BRAND_COLOR = "#7b2cbf";

const SHORTCUT_GROUPS: { label: string; shortcuts: { keys: string; desc: string }[] }[] = [
  {
    label: "General",
    shortcuts: [
      { keys: "Ctrl+Z", desc: "Undo" },
      { keys: "Ctrl+Shift+Z", desc: "Redo" },
      { keys: "Ctrl+A", desc: "Select all" },
      { keys: "Ctrl+D", desc: "Duplicate" },
      { keys: "Ctrl+C", desc: "Copy" },
      { keys: "Ctrl+V", desc: "Paste" },
      { keys: "Ctrl+X", desc: "Cut" },
      { keys: "Del / Backspace", desc: "Delete" },
      { keys: "Escape", desc: "Deselect" },
    ],
  },
  {
    label: "Navigation",
    shortcuts: [
      { keys: "Tab", desc: "Select next object" },
      { keys: "Shift+Tab", desc: "Select previous object" },
      { keys: "+", desc: "Zoom in" },
      { keys: "-", desc: "Zoom out" },
      { keys: "0", desc: "Reset zoom" },
      { keys: "Space+Drag", desc: "Pan canvas" },
    ],
  },
  {
    label: "Object",
    shortcuts: [
      { keys: "Arrow keys", desc: "Nudge 1px" },
      { keys: "Shift+Arrows", desc: "Nudge 10px" },
      { keys: "[", desc: "Send backward" },
      { keys: "]", desc: "Bring forward" },
      { keys: "Ctrl+L", desc: "Toggle lock" },
      { keys: "?", desc: "Show shortcuts" },
    ],
  },
];

export function ShortcutsOverlay({ onClose }: ShortcutsOverlayProps) {
  return (
    <div
      style={{
        position: "fixed", inset: 0, zIndex: 1000,
        background: "rgba(0,0,0,0.5)", backdropFilter: "blur(8px)",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div role="dialog" aria-label="Keyboard shortcuts" style={{
        maxWidth: 520, width: "90vw", maxHeight: "80vh", overflowY: "auto",
        background: "#fff", borderRadius: 20, padding: 28,
        boxShadow: "0 24px 80px rgba(0,0,0,0.25)",
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
          <h2 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, color: "#1e293b" }}>Keyboard Shortcuts</h2>
          <button type="button" onClick={onClose}
            style={{ background: "none", border: "none", fontSize: "1.2rem", cursor: "pointer", color: "#94a3b8", padding: 4 }}>
            ×
          </button>
        </div>

        <div style={{ display: "grid", gap: 20 }}>
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.label}>
              <h3 style={{ fontSize: "0.72rem", fontWeight: 700, color: BRAND_COLOR, textTransform: "uppercase", letterSpacing: "0.06em", margin: "0 0 8px" }}>
                {group.label}
              </h3>
              <div style={{ display: "grid", gap: 4 }}>
                {group.shortcuts.map((s) => (
                  <div key={s.keys} style={{
                    display: "flex", alignItems: "center", justifyContent: "space-between",
                    padding: "6px 10px", borderRadius: 8,
                    background: "rgba(0,0,0,0.02)",
                  }}>
                    <span style={{ fontSize: "0.8rem", color: "#475569" }}>{s.desc}</span>
                    <kbd style={{
                      fontSize: "0.7rem", fontWeight: 600, color: "#1e293b",
                      background: "#fff", border: "1px solid rgba(0,0,0,0.1)",
                      borderRadius: 5, padding: "2px 8px", fontFamily: "inherit",
                      boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                    }}>
                      {s.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div style={{ marginTop: 16, textAlign: "center", fontSize: "0.72rem", color: "#94a3b8" }}>
          Press <kbd style={{ fontFamily: "inherit", background: "#f1f5f9", padding: "1px 5px", borderRadius: 3 }}>?</kbd> to toggle this overlay
        </div>
      </div>
    </div>
  );
}
