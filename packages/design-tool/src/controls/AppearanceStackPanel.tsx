/* ------------------------------------------------------------------ *
 *  AppearanceStackPanel — multi-fill / multi-stroke editor (#26)       *
 *                                                                      *
 *  Stateless panel — host owns the stack via useAppearanceStack and    *
 *  passes { stack, addFill, addStroke, remove, move, duplicate,        *
 *  toggleVisible, update } in. Mirrors the host-integration pattern    *
 *  used across Phase 1 / 2.                                            *
 *                                                                      *
 *  Display order: top of UI list = top of paint order (last array      *
 *  index). Reversed for display so the visual matches Photoshop /      *
 *  Illustrator.                                                        *
 *                                                                      *
 *  Reorder: ↑ / ↓ / ⤒ / ⤓ buttons (drag-handle UX is a follow-up).    *
 * ------------------------------------------------------------------ */

import { memo, useMemo } from "react";
import {
  APPEARANCE_BLEND_MODES,
  type AppearanceBlendMode,
  type AppearanceStackLayer,
  type MoveDirection,
} from "../engine/appearanceStack";
import { useDragReorder } from "../hooks/useDragReorder";

interface AppearanceStackPanelProps {
  stack: AppearanceStackLayer[];
  addFill: (value: string) => void;
  addStroke: (value: string, width: number) => void;
  remove: (id: string) => void;
  move: (id: string, direction: MoveDirection) => void;
  /** Optional — when supplied, rows become draggable for reorder. */
  moveByIndex?: (fromIndex: number, toIndex: number) => void;
  duplicate: (id: string) => void;
  toggleVisible: (id: string) => void;
  update: (
    id: string,
    patch: Partial<{ value: string; opacity: number; blendMode?: AppearanceBlendMode; width: number }>,
  ) => void;
  /** Default colour for the "+ fill" / "+ stroke" buttons. */
  defaultColor?: string;
  /** Default stroke width used when adding a new stroke. Default 2. */
  defaultStrokeWidth?: number;
}

export const AppearanceStackPanel = memo(function AppearanceStackPanel({
  stack,
  addFill,
  addStroke,
  remove,
  move,
  moveByIndex,
  duplicate,
  toggleVisible,
  update,
  defaultColor = "#7B2CBF",
  defaultStrokeWidth = 2,
}: AppearanceStackPanelProps) {
  // Top of UI = top of paint order = last array index.
  const displayed = useMemo(() => stack.slice().reverse(), [stack]);
  const fillCount = stack.filter((l) => l.type === "fill").length;
  const strokeCount = stack.length - fillCount;

  // Drag-reorder works in DISPLAY space. Convert each display-index pair
  // back to stack-index pairs before forwarding to moveByIndex (which
  // operates on the raw stack array, where 0 = bottom of paint order).
  const drag = useDragReorder({
    count: displayed.length,
    onMove: (fromDisplayIdx, toDisplayIdx) => {
      if (!moveByIndex) return;
      const fromStackIdx = stack.length - 1 - fromDisplayIdx;
      const toStackIdx = stack.length - 1 - toDisplayIdx;
      moveByIndex(fromStackIdx, toStackIdx);
    },
  });

  return (
    <div style={panelStyle}>
      <div style={headerStyle}>
        <h4 style={titleStyle}>Appearance</h4>
        <span style={countStyle}>
          {fillCount} fill{fillCount === 1 ? "" : "s"} · {strokeCount} stroke{strokeCount === 1 ? "" : "s"}
        </span>
      </div>

      {displayed.length === 0 ? (
        <p style={emptyStyle}>No layers. Add a fill or stroke to start.</p>
      ) : (
        <ul style={listStyle}>
          {displayed.map((layer, displayIdx) => {
            // Map back to stack index for "is at top/bottom?" checks.
            const stackIdx = stack.length - 1 - displayIdx;
            const atTop = stackIdx === stack.length - 1;
            const atBottom = stackIdx === 0;
            const isDragging = drag.draggingIndex === displayIdx;
            const isDropTarget = drag.overIndex === displayIdx
              && drag.draggingIndex >= 0
              && drag.draggingIndex !== displayIdx;
            const draggable = !!moveByIndex;
            return (
              <li
                key={layer.id}
                draggable={draggable}
                onDragStart={draggable ? drag.onDragStart(displayIdx) : undefined}
                onDragOver={draggable ? drag.onDragOver(displayIdx) : undefined}
                onDrop={draggable ? drag.onDrop(displayIdx) : undefined}
                onDragEnd={draggable ? drag.onDragEnd : undefined}
                style={{
                  ...rowStyle,
                  opacity: isDragging ? 0.4 : 1,
                  ...(isDropTarget && drag.draggingIndex > displayIdx ? { borderTop: "2px solid #7b2cbf" } : {}),
                  ...(isDropTarget && drag.draggingIndex < displayIdx ? { borderBottom: "2px solid #7b2cbf" } : {}),
                  cursor: draggable ? "grab" : undefined,
                }}>
                {/* Visibility toggle */}
                <button
                  type="button"
                  onClick={() => toggleVisible(layer.id)}
                  aria-label={layer.visible ? "Hide layer" : "Show layer"}
                  aria-pressed={layer.visible}
                  title={layer.visible ? "Visible · click to hide" : "Hidden · click to show"}
                  style={iconButtonStyle}
                >
                  {layer.visible ? "●" : "○"}
                </button>

                {/* Type badge */}
                <span style={{
                  ...badgeStyle,
                  background: layer.type === "fill" ? "#ede9fe" : "#dbeafe",
                  color: layer.type === "fill" ? "#5b21b6" : "#1d4ed8",
                }}>
                  {layer.type === "fill" ? "Fill" : "Stroke"}
                </span>

                {/* Colour picker */}
                <input
                  type="color"
                  value={normalizeForColorInput(layer.value)}
                  onChange={(e) => update(layer.id, { value: e.target.value.toUpperCase() })}
                  aria-label={`${layer.type} colour`}
                  style={colorInputStyle}
                />

                {/* Stroke width (stroke layers only) */}
                {layer.type === "stroke" && (
                  <label style={fieldStyle}>
                    <span style={fieldLabelStyle}>w</span>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={layer.width}
                      onChange={(e) =>
                        update(layer.id, { width: parseFloat(e.target.value) || 0 })
                      }
                      aria-label="Stroke width (px)"
                      style={numberInputStyle}
                    />
                  </label>
                )}

                {/* Opacity */}
                <label style={fieldStyle}>
                  <span style={fieldLabelStyle}>α</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={layer.opacity}
                    onChange={(e) =>
                      update(layer.id, { opacity: parseFloat(e.target.value) })
                    }
                    aria-label="Opacity"
                    style={{ width: 60 }}
                  />
                </label>

                {/* Blend mode */}
                <select
                  value={layer.blendMode ?? "source-over"}
                  onChange={(e) =>
                    update(layer.id, { blendMode: e.target.value as AppearanceBlendMode })
                  }
                  aria-label="Blend mode"
                  style={selectStyle}
                >
                  {APPEARANCE_BLEND_MODES.map((m) => (
                    <option key={m} value={m}>{m === "source-over" ? "normal" : m}</option>
                  ))}
                </select>

                {/* Reorder + dup + remove */}
                <div style={actionGroupStyle}>
                  <button
                    type="button"
                    onClick={() => move(layer.id, "up")}
                    disabled={atTop}
                    aria-label="Move layer up"
                    style={miniIconButtonStyle(atTop)}
                  >↑</button>
                  <button
                    type="button"
                    onClick={() => move(layer.id, "down")}
                    disabled={atBottom}
                    aria-label="Move layer down"
                    style={miniIconButtonStyle(atBottom)}
                  >↓</button>
                  <button
                    type="button"
                    onClick={() => duplicate(layer.id)}
                    aria-label="Duplicate layer"
                    title="Duplicate"
                    style={miniIconButtonStyle(false)}
                  >⧉</button>
                  <button
                    type="button"
                    onClick={() => remove(layer.id)}
                    aria-label="Remove layer"
                    title="Remove"
                    style={{ ...miniIconButtonStyle(false), color: "#ef4444" }}
                  >×</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Add buttons */}
      <div style={addRowStyle}>
        <button
          type="button"
          onClick={() => addFill(defaultColor)}
          style={addButtonStyle}
          aria-label="Add fill layer"
        >
          + Fill
        </button>
        <button
          type="button"
          onClick={() => addStroke(defaultColor, defaultStrokeWidth)}
          style={{ ...addButtonStyle, background: "#dbeafe", color: "#1d4ed8" }}
          aria-label="Add stroke layer"
        >
          + Stroke
        </button>
      </div>
    </div>
  );
});

/** Best-effort parse for the native colour input (which only accepts #RRGGBB). */
function normalizeForColorInput(value: string): string {
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  // Gradients / patterns / rgba — fall back to black so the picker stays usable.
  return "#000000";
}

/* ---- Styles ------------------------------------------------------- */

const panelStyle: React.CSSProperties = {
  padding: "12px 14px",
  fontFamily: "Inter, system-ui, sans-serif",
  color: "#1a1a1a",
  display: "flex",
  flexDirection: "column",
  gap: 8,
};
const headerStyle: React.CSSProperties = {
  display: "flex", justifyContent: "space-between", alignItems: "center",
};
const titleStyle: React.CSSProperties = { margin: 0, fontSize: "0.95rem", fontWeight: 700 };
const countStyle: React.CSSProperties = { fontSize: "0.72rem", color: "#6b7280" };
const emptyStyle: React.CSSProperties = {
  fontSize: "0.78rem", color: "#9ca3af",
  margin: "12px 0", textAlign: "center",
};
const listStyle: React.CSSProperties = {
  listStyle: "none", padding: 0, margin: 0,
  display: "flex", flexDirection: "column", gap: 4,
};
const rowStyle: React.CSSProperties = {
  display: "flex", alignItems: "center", gap: 6,
  padding: 6, borderRadius: 6,
  background: "#f9fafb", border: "1px solid #e5e7eb",
};
const iconButtonStyle: React.CSSProperties = {
  width: 22, height: 22, padding: 0, borderRadius: 4,
  border: "1px solid #d1d5db", background: "#fff",
  fontSize: "0.85rem", cursor: "pointer", flexShrink: 0,
};
const badgeStyle: React.CSSProperties = {
  fontSize: "0.65rem", fontWeight: 700,
  padding: "2px 6px", borderRadius: 4, flexShrink: 0,
};
const colorInputStyle: React.CSSProperties = {
  width: 26, height: 26, padding: 0,
  border: "1px solid #d1d5db", borderRadius: 4,
  flexShrink: 0,
};
const fieldStyle: React.CSSProperties = {
  display: "flex", alignItems: "center", gap: 3,
};
const fieldLabelStyle: React.CSSProperties = {
  fontSize: "0.7rem", color: "#6b7280", fontWeight: 600,
};
const numberInputStyle: React.CSSProperties = {
  width: 44, padding: "2px 4px", fontSize: "0.78rem",
  border: "1px solid #d1d5db", borderRadius: 4,
};
const selectStyle: React.CSSProperties = {
  fontSize: "0.7rem", padding: "2px 4px",
  border: "1px solid #d1d5db", borderRadius: 4,
  background: "#fff", maxWidth: 90,
};
const actionGroupStyle: React.CSSProperties = {
  display: "flex", gap: 2, marginLeft: "auto", flexShrink: 0,
};
const miniIconButtonStyle = (disabled: boolean): React.CSSProperties => ({
  width: 22, height: 22, padding: 0, borderRadius: 4,
  border: "1px solid #d1d5db",
  background: disabled ? "#f3f4f6" : "#fff",
  color: disabled ? "#d1d5db" : "#374151",
  fontSize: "0.85rem",
  cursor: disabled ? "not-allowed" : "pointer",
});
const addRowStyle: React.CSSProperties = {
  display: "flex", gap: 6, marginTop: 4,
};
const addButtonStyle: React.CSSProperties = {
  flex: 1, padding: "6px 12px", borderRadius: 6,
  border: "none", background: "#ede9fe", color: "#5b21b6",
  fontSize: "0.82rem", fontWeight: 600, cursor: "pointer",
};
