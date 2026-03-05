/* ------------------------------------------------------------------ *
 *  LayersPanel — Draggable layer reordering for design objects        *
 * ------------------------------------------------------------------ */

import type { DesignObject, TextObject, ImageObject } from "../engine/types";

type LayersPanelProps = {
  objects: DesignObject[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onReorder: (id: string, direction: "up" | "down" | "top" | "bottom") => void;
  onToggleVisibility: (id: string) => void;
  onDelete: (id: string) => void;
};

const layerBtn: React.CSSProperties = {
  background: "none",
  border: "none",
  cursor: "pointer",
  padding: "2px 4px",
  fontSize: "0.75rem",
  opacity: 0.6,
  lineHeight: 1,
};

function getLabel(obj: DesignObject): string {
  if (obj.type === "text") {
    const t = obj as TextObject;
    const preview = t.text.length > 18 ? t.text.slice(0, 18) + "…" : t.text;
    return `T "${preview}"`;
  }
  return "🖼 Image";
}

export function LayersPanel({
  objects,
  selectedId,
  onSelect,
  onReorder,
  onToggleVisibility,
  onDelete,
}: LayersPanelProps) {
  // Sort by zIndex descending (top layer first)
  const sorted = [...objects].sort((a, b) => b.zIndex - a.zIndex);

  return (
    <div style={{
      display: "grid",
      gap: 2,
      background: "#fff",
      border: "1px solid #e2e8f0",
      borderRadius: 10,
      padding: 8,
      maxHeight: 260,
      overflowY: "auto",
    }}>
      <div style={{
        fontSize: "0.72rem",
        fontWeight: 700,
        color: "#64748b",
        textTransform: "uppercase",
        letterSpacing: "0.05em",
        padding: "2px 4px",
      }}>
        Layers ({objects.length})
      </div>

      {sorted.length === 0 && (
        <div style={{ fontSize: "0.75rem", color: "#94a3b8", padding: "8px 4px", textAlign: "center" }}>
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
              padding: "5px 6px",
              borderRadius: 6,
              background: isSelected ? "#eef2ff" : "transparent",
              border: isSelected ? "1px solid #c7d2fe" : "1px solid transparent",
              cursor: "pointer",
              fontSize: "0.78rem",
              transition: "background 0.1s",
            }}
          >
            {/* Visibility toggle */}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onToggleVisibility(obj.id); }}
              style={{ ...layerBtn, opacity: obj.visible ? 0.8 : 0.3 }}
              title={obj.visible ? "Hide" : "Show"}
            >
              {obj.visible ? "👁" : "👁‍🗨"}
            </button>

            {/* Layer name */}
            <span style={{
              flex: 1,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              color: obj.visible ? "#1e293b" : "#94a3b8",
              fontWeight: isSelected ? 600 : 400,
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
