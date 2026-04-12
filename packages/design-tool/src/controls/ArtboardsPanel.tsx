/* ------------------------------------------------------------------ *
 *  ArtboardsPanel — multi-page artboard strip + add/export (#19)       *
 *                                                                      *
 *  Stateless companion to useArtboards. Renders a vertical card strip *
 *  (one row per artboard) with thumbnail preview, dimensions, inline  *
 *  rename, reorder ↑/↓, duplicate, remove. Header has a "+ Add"      *
 *  template menu and an "Export all as PDF" button.                  *
 *                                                                      *
 *  The export button takes a host callback (renderArtboardToBlob) so  *
 *  this panel never touches the canvas directly.                      *
 * ------------------------------------------------------------------ */

import { memo, useState, useCallback } from "react";
import {
  ARTBOARD_TEMPLATES,
  type Artboard,
  type ArtboardTemplate,
  type MoveDirection,
} from "../engine/artboards";
import { useDragReorder } from "../hooks/useDragReorder";

interface ArtboardsPanelProps {
  artboards: Artboard[];
  activeId: string | null;
  setActive: (id: string) => void;
  rename: (id: string, nextName: string) => void;
  remove: (id: string) => void;
  move: (id: string, direction: MoveDirection) => void;
  /** Optional — when supplied, rows become draggable for reorder. */
  moveByIndex?: (fromIndex: number, toIndex: number) => void;
  duplicate: (id: string) => void;
  addFromTemplate: (template: ArtboardTemplate) => Artboard;
  /**
   * Optional export callback. When provided the panel renders an "Export PDF"
   * button. The host runs renderArtboardToBlob per artboard and downloads
   * the resulting blob.
   */
  onExportPdf?: () => void;
  /** True while a host-driven export is in flight. */
  exporting?: boolean;
}

export const ArtboardsPanel = memo(function ArtboardsPanel({
  artboards,
  activeId,
  setActive,
  rename,
  remove,
  move,
  moveByIndex,
  duplicate,
  addFromTemplate,
  onExportPdf,
  exporting = false,
}: ArtboardsPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState<string>("");
  const [showTemplates, setShowTemplates] = useState(false);

  // Display order = stack order, so the display index maps 1:1 to the
  // artboard index — no remap needed before forwarding to moveByIndex.
  const drag = useDragReorder({
    count: artboards.length,
    onMove: (from, to) => moveByIndex?.(from, to),
  });

  const startRename = useCallback((artboard: Artboard) => {
    setEditingId(artboard.id);
    setEditName(artboard.name);
  }, []);

  const commitRename = useCallback(() => {
    if (!editingId) return;
    rename(editingId, editName);
    setEditingId(null);
  }, [editingId, editName, rename]);

  const cancelRename = useCallback(() => {
    setEditingId(null);
    setEditName("");
  }, []);

  const handleAddTemplate = useCallback((template: ArtboardTemplate) => {
    addFromTemplate(template);
    setShowTemplates(false);
  }, [addFromTemplate]);

  return (
    <div style={panelStyle}>
      <div style={headerStyle}>
        <h4 style={titleStyle}>Artboards</h4>
        <span style={countStyle}>{artboards.length} page{artboards.length === 1 ? "" : "s"}</span>
      </div>

      {/* Add (template menu) + Export controls */}
      <div style={actionRowStyle}>
        <div style={{ position: "relative", flex: 1 }}>
          <button
            type="button"
            onClick={() => setShowTemplates((s) => !s)}
            aria-haspopup="menu"
            aria-expanded={showTemplates}
            style={addButtonStyle}
          >
            + Add artboard
          </button>
          {showTemplates && (
            <ul role="menu" style={templateMenuStyle}>
              {ARTBOARD_TEMPLATES.map((t) => (
                <li key={t.id} role="none">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleAddTemplate(t)}
                    style={templateItemStyle}
                  >
                    <span style={{ flex: 1 }}>{t.label}</span>
                    <span style={dimStyle}>{t.width}×{t.height}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {onExportPdf && (
          <button
            type="button"
            onClick={onExportPdf}
            disabled={artboards.length === 0 || exporting}
            aria-busy={exporting}
            style={{
              ...exportButtonStyle,
              opacity: artboards.length === 0 || exporting ? 0.5 : 1,
              cursor: artboards.length === 0 || exporting ? "not-allowed" : "pointer",
            }}
          >
            {exporting ? "Exporting…" : "Export PDF"}
          </button>
        )}
      </div>

      {/* Artboard strip */}
      {artboards.length === 0 ? (
        <p style={emptyStyle}>No artboards yet. Add one above to start.</p>
      ) : (
        <ul style={listStyle}>
          {artboards.map((artboard, idx) => {
            const isActive = artboard.id === activeId;
            const isEditing = artboard.id === editingId;
            const atTop = idx === 0;
            const atBottom = idx === artboards.length - 1;
            const isDragging = drag.draggingIndex === idx;
            const isDropTarget = drag.overIndex === idx
              && drag.draggingIndex >= 0
              && drag.draggingIndex !== idx;
            const draggable = !!moveByIndex && !isEditing;
            return (
              <li
                key={artboard.id}
                draggable={draggable}
                onDragStart={draggable ? drag.onDragStart(idx) : undefined}
                onDragOver={draggable ? drag.onDragOver(idx) : undefined}
                onDrop={draggable ? drag.onDrop(idx) : undefined}
                onDragEnd={draggable ? drag.onDragEnd : undefined}
                style={{
                  ...rowStyle,
                  background: isActive ? "#ede9fe" : "#f9fafb",
                  border: `1px solid ${isActive ? "#c4b5fd" : "#e5e7eb"}`,
                  opacity: isDragging ? 0.4 : 1,
                  ...(isDropTarget && drag.draggingIndex > idx ? { borderTop: "2px solid #7b2cbf" } : {}),
                  ...(isDropTarget && drag.draggingIndex < idx ? { borderBottom: "2px solid #7b2cbf" } : {}),
                  cursor: draggable ? "grab" : isEditing ? "text" : "pointer",
                }}
                onClick={() => !isEditing && setActive(artboard.id)}
              >
                {/* Thumbnail */}
                <div style={thumbStyle}>
                  {artboard.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={artboard.thumbnail} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
                  ) : (
                    <span style={thumbPlaceholderStyle}>{idx + 1}</span>
                  )}
                </div>

                {/* Name + dims */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  {isEditing ? (
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onBlur={commitRename}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") commitRename();
                        else if (e.key === "Escape") cancelRename();
                      }}
                      onClick={(e) => e.stopPropagation()}
                      autoFocus
                      aria-label="Artboard name"
                      style={renameInputStyle}
                    />
                  ) : (
                    <button
                      type="button"
                      onDoubleClick={(e) => { e.stopPropagation(); startRename(artboard); }}
                      onClick={(e) => e.stopPropagation()}
                      style={nameStyle}
                      title="Double-click to rename"
                    >
                      {artboard.name}
                    </button>
                  )}
                  <div style={dimRowStyle}>
                    {artboard.width} × {artboard.height} px
                  </div>
                </div>

                {/* Action group */}
                <div style={actionGroupStyle} onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => move(artboard.id, "up")}
                    disabled={atTop}
                    aria-label="Move artboard up"
                    style={miniIconButtonStyle(atTop)}
                  >↑</button>
                  <button
                    type="button"
                    onClick={() => move(artboard.id, "down")}
                    disabled={atBottom}
                    aria-label="Move artboard down"
                    style={miniIconButtonStyle(atBottom)}
                  >↓</button>
                  <button
                    type="button"
                    onClick={() => duplicate(artboard.id)}
                    aria-label="Duplicate artboard"
                    title="Duplicate"
                    style={miniIconButtonStyle(false)}
                  >⧉</button>
                  <button
                    type="button"
                    onClick={() => remove(artboard.id)}
                    aria-label="Remove artboard"
                    title="Remove"
                    style={{ ...miniIconButtonStyle(false), color: "#ef4444" }}
                  >×</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
});

/* ---- Styles ------------------------------------------------------- */

const panelStyle: React.CSSProperties = {
  padding: "12px 14px",
  fontFamily: "Inter, system-ui, sans-serif",
  color: "#1a1a1a",
  display: "flex", flexDirection: "column", gap: 8,
};
const headerStyle: React.CSSProperties = {
  display: "flex", justifyContent: "space-between", alignItems: "center",
};
const titleStyle: React.CSSProperties = { margin: 0, fontSize: "0.95rem", fontWeight: 700 };
const countStyle: React.CSSProperties = { fontSize: "0.72rem", color: "#6b7280" };
const actionRowStyle: React.CSSProperties = {
  display: "flex", gap: 6, alignItems: "stretch",
};
const addButtonStyle: React.CSSProperties = {
  width: "100%", padding: "8px 12px", borderRadius: 6,
  border: "1px dashed #c4b5fd", background: "#faf5ff",
  color: "#5b21b6", fontSize: "0.82rem", fontWeight: 600, cursor: "pointer",
};
const exportButtonStyle: React.CSSProperties = {
  padding: "8px 12px", borderRadius: 6, border: "none",
  background: "#7b2cbf", color: "#fff",
  fontSize: "0.82rem", fontWeight: 600,
  whiteSpace: "nowrap",
};
const templateMenuStyle: React.CSSProperties = {
  position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0,
  margin: 0, padding: 4,
  listStyle: "none",
  background: "#fff",
  border: "1px solid #d1d5db", borderRadius: 6,
  boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
  zIndex: 10,
  display: "flex", flexDirection: "column", gap: 2,
};
const templateItemStyle: React.CSSProperties = {
  display: "flex", alignItems: "center", gap: 8,
  width: "100%", padding: "6px 8px",
  border: "none", background: "transparent",
  color: "#374151", fontSize: "0.82rem",
  cursor: "pointer", textAlign: "left", borderRadius: 4,
};
const dimStyle: React.CSSProperties = {
  fontSize: "0.7rem", color: "#9ca3af",
  fontFamily: "monospace",
};
const emptyStyle: React.CSSProperties = {
  fontSize: "0.78rem", color: "#9ca3af",
  margin: "12px 0", textAlign: "center",
};
const listStyle: React.CSSProperties = {
  listStyle: "none", padding: 0, margin: 0,
  display: "flex", flexDirection: "column", gap: 4,
};
const rowStyle: React.CSSProperties = {
  display: "flex", alignItems: "center", gap: 8,
  padding: 6, borderRadius: 6,
  cursor: "pointer",
};
const thumbStyle: React.CSSProperties = {
  width: 36, height: 36,
  borderRadius: 4,
  background: "#fff",
  border: "1px solid #e5e7eb",
  display: "flex", alignItems: "center", justifyContent: "center",
  flexShrink: 0,
  overflow: "hidden",
};
const thumbPlaceholderStyle: React.CSSProperties = {
  fontSize: "0.85rem", fontWeight: 700, color: "#9ca3af",
};
const nameStyle: React.CSSProperties = {
  display: "block", width: "100%",
  padding: 0, border: "none", background: "transparent",
  color: "#1a1a1a", fontSize: "0.85rem", fontWeight: 600,
  textAlign: "left", cursor: "text",
  whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
};
const renameInputStyle: React.CSSProperties = {
  width: "100%", padding: "2px 4px", fontSize: "0.85rem",
  border: "1px solid #c4b5fd", borderRadius: 3,
  background: "#fff", color: "#1a1a1a",
};
const dimRowStyle: React.CSSProperties = {
  fontSize: "0.68rem", color: "#9ca3af", fontFamily: "monospace",
  fontVariantNumeric: "tabular-nums",
};
const actionGroupStyle: React.CSSProperties = {
  display: "flex", gap: 2, flexShrink: 0,
};
const miniIconButtonStyle = (disabled: boolean): React.CSSProperties => ({
  width: 22, height: 22, padding: 0, borderRadius: 4,
  border: "1px solid #d1d5db",
  background: disabled ? "#f3f4f6" : "#fff",
  color: disabled ? "#d1d5db" : "#374151",
  fontSize: "0.85rem",
  cursor: disabled ? "not-allowed" : "pointer",
});
