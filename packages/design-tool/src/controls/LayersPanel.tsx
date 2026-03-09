/* ------------------------------------------------------------------ *
 *  LayersPanel — Draggable layer reordering for design objects        *
 * ------------------------------------------------------------------ */

import type { DesignObject, TextObject, ImageObject, ShapeObject } from "../engine/types";

type LayersPanelProps = {
  objects: DesignObject[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onReorder: (id: string, direction: "up" | "down" | "top" | "bottom") => void;
  onToggleVisibility: (id: string) => void;
  onToggleLock: (id: string) => void;
  onDelete: (id: string) => void;
};

const layerBtn: React.CSSProperties = {
  background: "none",
  border: "none",
  cursor: "pointer",
  padding: "3px 5px",
  fontSize: "0.75rem",
  opacity: 0.5,
  lineHeight: 1,
  borderRadius: 4,
  transition: "all 0.15s ease",
};

function getLabel(obj: DesignObject): string {
  if (obj.type === "text") {
    const t = obj as TextObject;
    const preview = t.text.length > 18 ? t.text.slice(0, 18) + "..." : t.text;
    return `T "${preview}"`;
  }
  if (obj.type === "shape") {
    const s = obj as ShapeObject;
    return `◆ ${s.shapeType}`;
  }
  return "Image";
}

export function LayersPanel({
  objects,
  selectedId,
  onSelect,
  onReorder,
  onToggleVisibility,
  onToggleLock,
  onDelete,
}: LayersPanelProps) {
  // Sort by zIndex descending (top layer first)
  const sorted = [...objects].sort((a, b) => b.zIndex - a.zIndex);

  return (
    <div style={{
      display: "grid",
      gap: 3,
      background: "rgba(255,255,255,0.5)",
      backdropFilter: "blur(24px) saturate(1.4)",
      WebkitBackdropFilter: "blur(24px) saturate(1.4)",
      border: "1px solid rgba(255,255,255,0.45)",
      borderRadius: 16,
      padding: 12,
      maxHeight: 280,
      overflowY: "auto",
      boxShadow: "0 2px 8px rgba(0,0,0,0.03)",
    }}>
      <div style={{
        fontSize: "0.72rem",
        fontWeight: 700,
        color: "#64748b",
        textTransform: "uppercase",
        letterSpacing: "0.06em",
        padding: "4px 6px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
      }}>
        <span>Layers</span>
        <span style={{
          background: "rgba(255,255,255,0.5)",
          padding: "2px 9px",
          borderRadius: 12,
          fontSize: "0.7rem",
          fontWeight: 600,
          color: "#94a3b8",
          border: "1px solid rgba(0,0,0,0.04)",
        }}>
          {objects.length}
        </span>
      </div>

      {sorted.length === 0 && (
        <div style={{
          fontSize: "0.78rem",
          color: "#94a3b8",
          padding: "14px 6px",
          textAlign: "center",
          background: "rgba(255,255,255,0.3)",
          borderRadius: 12,
          border: "1px dashed rgba(0,0,0,0.08)",
        }}>
          No layers yet — add text or images
        </div>
      )}

      {sorted.map((obj) => {
        const isSelected = obj.id === selectedId;
        return (
          <div
            key={obj.id}
            onClick={() => onSelect(obj.id)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "7px 9px",
              borderRadius: 12,
              background: isSelected ? "rgba(238,238,255,0.5)" : "transparent",
              border: isSelected ? "1px solid rgba(199,210,254,0.4)" : "1px solid transparent",
              cursor: "pointer",
              fontSize: "0.78rem",
              transition: "all 0.2s ease",
            }}
          >
            {/* Visibility toggle */}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onToggleVisibility(obj.id); }}
              style={{ ...layerBtn, opacity: obj.visible ? 0.8 : 0.3 }}
              title={obj.visible ? "Hide" : "Show"}
            >
              {obj.visible ? "O" : "-"}
            </button>

            {/* Lock toggle */}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onToggleLock(obj.id); }}
              style={{ ...layerBtn, opacity: obj.locked ? 0.9 : 0.3 }}
              title={obj.locked ? "Unlock" : "Lock"}
            >
              {obj.locked ? "L" : "U"}
            </button>

            {/* Layer name */}
            <span style={{
              flex: 1,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              color: obj.visible ? (obj.locked ? "#94a3b8" : "#1e293b") : "#94a3b8",
              fontWeight: isSelected ? 600 : 400,
              fontStyle: obj.locked ? "italic" : "normal",
            }}>
              {getLabel(obj)}
            </span>

            {/* Reorder buttons */}
            <button type="button" onClick={(e) => { e.stopPropagation(); onReorder(obj.id, "up"); }}
              style={layerBtn} title="Move up">↑</button>
            <button type="button" onClick={(e) => { e.stopPropagation(); onReorder(obj.id, "down"); }}
              style={layerBtn} title="Move down">↓</button>

            {/* Delete */}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onDelete(obj.id); }}
              style={{ ...layerBtn, color: "#ef4444" }}
              title="Delete layer"
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}
