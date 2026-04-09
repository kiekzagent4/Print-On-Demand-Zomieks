/* ------------------------------------------------------------------ *
 *  LayersPanel — Draggable layer reordering for design objects        *
 * ------------------------------------------------------------------ */

import { useState, useRef, useEffect, useCallback } from "react";
import type { DesignObject, TextObject, ImageObject, ShapeObject } from "../engine/types";

type LayersPanelProps = {
  objects: DesignObject[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onReorder: (id: string, direction: "up" | "down" | "top" | "bottom") => void;
  onToggleVisibility: (id: string) => void;
  onToggleLock: (id: string) => void;
  onDelete: (id: string) => void;
  onUpdate?: (id: string, props: Partial<DesignObject>) => void;
  /** Callback to select all objects in a group (by clicking group header). */
  onSelectGroup?: (groupId: string) => void;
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

/* ---- Layer color constants --------------------------------------- */

const LAYER_COLORS = ["red", "blue", "green", "yellow", "purple"] as const;
type LayerColor = typeof LAYER_COLORS[number];

const COLOR_MAP: Record<LayerColor, string> = {
  red: "#ef4444",
  blue: "#3b82f6",
  green: "#22c55e",
  yellow: "#eab308",
  purple: "#a855f7",
};

const GRAY_DOT = "#d1d5db";

/* ---- Type filter types ------------------------------------------ */

type TypeFilter = "text" | "image" | "shape";

/* ---- Helper: get default layer name ----------------------------- */

function getDefaultName(obj: DesignObject): string {
  if (obj.type === "text") {
    const t = obj as TextObject;
    const preview = t.text.length > 18 ? t.text.slice(0, 18) + "..." : t.text;
    return `T "${preview}"`;
  }
  if (obj.type === "shape") {
    const s = obj as ShapeObject;
    return `${s.shapeType}`;
  }
  return "Image";
}

function getLabel(obj: DesignObject): string {
  if (obj.layerName) return obj.layerName;
  return getDefaultName(obj);
}

/* ---- Inline rename input ---------------------------------------- */

function InlineRename({
  value,
  onSave,
  onCancel,
}: {
  value: string;
  onSave: (name: string) => void;
  onCancel: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const [draft, setDraft] = useState(value);

  const commit = () => {
    const trimmed = draft.trim();
    onSave(trimmed);
  };

  return (
    <input
      ref={inputRef}
      type="text"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") { commit(); }
        if (e.key === "Escape") { onCancel(); }
      }}
      onBlur={commit}
      onClick={(e) => e.stopPropagation()}
      style={{
        flex: 1,
        fontSize: "0.78rem",
        fontWeight: 600,
        color: "#1e293b",
        border: "1px solid #7b2cbf",
        borderRadius: 4,
        padding: "1px 4px",
        outline: "none",
        background: "#fff",
        minWidth: 0,
      }}
    />
  );
}

export function LayersPanel({
  objects,
  selectedId,
  onSelect,
  onReorder,
  onToggleVisibility,
  onToggleLock,
  onDelete,
  onUpdate,
  onSelectGroup,
}: LayersPanelProps) {
  // Sort by zIndex descending (top layer first)
  const sorted = [...objects].sort((a, b) => b.zIndex - a.zIndex);

  // F13: Layer renaming state
  const [editingId, setEditingId] = useState<string | null>(null);

  // F11: Drag-to-reorder state
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dropIdx, setDropIdx] = useState<number | null>(null);

  // F15: Search & filter state
  const [search, setSearch] = useState("");
  const [typeFilters, setTypeFilters] = useState<Set<TypeFilter>>(new Set());

  // Layer groups: collapsed state
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());

  const toggleGroupCollapse = useCallback((groupId: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  }, []);

  const toggleTypeFilter = (t: TypeFilter) => {
    setTypeFilters((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });
  };

  // F15: Apply search and type filters
  const filtered = sorted.filter((obj) => {
    // Type filter
    if (typeFilters.size > 0 && !typeFilters.has(obj.type)) return false;
    // Search filter
    if (search.trim()) {
      const label = getLabel(obj).toLowerCase();
      if (!label.includes(search.trim().toLowerCase())) return false;
    }
    return true;
  });

  // F11: Drag-to-reorder handlers (must be after filtered is defined)
  const handleDragStart = useCallback((e: React.DragEvent, idx: number) => {
    setDragIdx(idx);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(idx));
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent, idx: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDropIdx(idx);
  }, []);

  const handleDragLeave = useCallback(() => {
    setDropIdx(null);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent, targetIdx: number) => {
    e.preventDefault();
    setDropIdx(null);
    if (dragIdx === null || dragIdx === targetIdx || !onUpdate) {
      setDragIdx(null);
      return;
    }
    // Reorder: move item from dragIdx to targetIdx in the filtered (display) list
    const reordered = [...filtered];
    const [moved] = reordered.splice(dragIdx, 1);
    reordered.splice(targetIdx, 0, moved);
    // Reassign zIndex values: first item in display list gets highest zIndex
    const maxZ = reordered.length;
    reordered.forEach((obj, i) => {
      const newZ = maxZ - i;
      if (obj.zIndex !== newZ) {
        onUpdate(obj.id, { zIndex: newZ } as Partial<DesignObject>);
      }
    });
    setDragIdx(null);
  }, [dragIdx, filtered, onUpdate]);

  const handleDragEnd = useCallback(() => {
    setDragIdx(null);
    setDropIdx(null);
  }, []);

  // F14: Cycle through layer colors
  const cycleColor = (obj: DesignObject) => {
    if (!onUpdate) return;
    const current = obj.layerColor ?? null;
    const order: Array<LayerColor | null> = [null, "red", "blue", "green", "yellow", "purple"];
    const idx = order.indexOf(current);
    const next = order[(idx + 1) % order.length];
    onUpdate(obj.id, { layerColor: next } as Partial<DesignObject>);
  };

  return (
    <div role="list" aria-label="Design layers" style={{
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

      {/* F15: Search input */}
      <input
        type="text"
        placeholder="Search layers..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        style={{
          width: "100%",
          padding: "5px 8px",
          fontSize: "0.72rem",
          border: "1px solid rgba(0,0,0,0.08)",
          borderRadius: 8,
          background: "#fff",
          color: "#1e293b",
          outline: "none",
          boxSizing: "border-box",
        }}
        onFocus={(e) => { e.currentTarget.style.borderColor = "#7b2cbf"; }}
        onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.08)"; }}
      />

      {/* F15: Type filter buttons */}
      <div style={{ display: "flex", gap: 4, padding: "0 2px" }}>
        {([
          { key: "text" as TypeFilter, label: "T" },
          { key: "image" as TypeFilter, label: "Img" },
          { key: "shape" as TypeFilter, label: "Shape" },
        ]).map((f) => {
          const active = typeFilters.has(f.key);
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => toggleTypeFilter(f.key)}
              style={{
                padding: "3px 8px",
                borderRadius: 6,
                border: "1px solid rgba(0,0,0,0.06)",
                background: active ? "#7b2cbf" : "#f1f5f9",
                color: active ? "#fff" : "#64748b",
                cursor: "pointer",
                fontSize: "0.65rem",
                fontWeight: 600,
                transition: "all 0.15s ease",
              }}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div style={{
          fontSize: "0.78rem",
          color: "#94a3b8",
          padding: "14px 6px",
          textAlign: "center",
          background: "rgba(255,255,255,0.3)",
          borderRadius: 12,
          border: "1px dashed rgba(0,0,0,0.08)",
        }}>
          {objects.length === 0 ? "No layers yet — add text or images" : "No matching layers"}
        </div>
      )}

      {(() => {
        // Build render items: group headers + individual layers (with indentation for grouped items)
        const renderedGroupHeaders = new Set<string>();
        const items: React.ReactNode[] = [];

        for (let idx = 0; idx < filtered.length; idx++) {
          const obj = filtered[idx];
          const groupId = obj.groupId;
          const inGroup = !!groupId;
          const isCollapsed = groupId ? collapsedGroups.has(groupId) : false;

          // If this object belongs to a group and we haven't rendered the header yet, render it
          if (groupId && !renderedGroupHeaders.has(groupId)) {
            renderedGroupHeaders.add(groupId);
            const groupMembers = filtered.filter((o) => o.groupId === groupId);
            const anySelected = groupMembers.some((o) => o.id === selectedId);

            items.push(
              <div
                key={`group-header-${groupId}`}
                onClick={() => onSelectGroup?.(groupId)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "5px 9px",
                  borderRadius: 10,
                  background: anySelected ? "rgba(124,58,237,0.08)" : "rgba(0,0,0,0.02)",
                  border: anySelected ? "1px solid rgba(124,58,237,0.2)" : "1px solid rgba(0,0,0,0.04)",
                  cursor: "pointer",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  color: "#7c3aed",
                  transition: "all 0.15s ease",
                  userSelect: "none",
                }}
              >
                {/* Collapse toggle */}
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); toggleGroupCollapse(groupId); }}
                  style={{
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    padding: "0 2px",
                    display: "flex",
                    alignItems: "center",
                    color: "#7c3aed",
                    fontSize: "0.7rem",
                    transition: "transform 0.15s ease",
                    transform: isCollapsed ? "rotate(-90deg)" : "rotate(0deg)",
                  }}
                  title={isCollapsed ? "Expand group" : "Collapse group"}
                  aria-label={isCollapsed ? "Expand group" : "Collapse group"}
                >
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M6 9l6 6 6-6"/>
                  </svg>
                </button>
                {/* Folder icon */}
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/>
                </svg>
                <span style={{ flex: 1 }}>Group</span>
                <span style={{
                  background: "rgba(124,58,237,0.1)",
                  padding: "1px 7px",
                  borderRadius: 8,
                  fontSize: "0.65rem",
                  fontWeight: 600,
                  color: "#7c3aed",
                }}>
                  {groupMembers.length}
                </span>
              </div>,
            );
          }

          // Skip rendering grouped children if collapsed
          if (groupId && isCollapsed) continue;

          const isSelected = obj.id === selectedId;
          const isEditing = editingId === obj.id;
          const dotColor = obj.layerColor ? COLOR_MAP[obj.layerColor] : GRAY_DOT;
          const isDragging = dragIdx === idx;
          const isDropTarget = dropIdx === idx;

          items.push(
            <div
              key={obj.id}
              role="listitem"
              draggable
              onDragStart={(e) => handleDragStart(e, idx)}
              onDragOver={(e) => handleDragOver(e, idx)}
              onDragLeave={handleDragLeave}
              onDrop={(e) => handleDrop(e, idx)}
              onDragEnd={handleDragEnd}
              onClick={() => onSelect(obj.id)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "7px 9px",
                paddingLeft: inGroup ? 25 : 9,
                borderRadius: 12,
                background: isSelected ? "rgba(238,238,255,0.5)" : "transparent",
                border: isSelected ? "1px solid rgba(199,210,254,0.4)" : "1px solid transparent",
                cursor: "pointer",
                fontSize: "0.78rem",
                transition: "all 0.2s ease",
                opacity: isDragging ? 0.5 : 1,
                borderTop: isDropTarget && dragIdx !== null && dragIdx > idx ? "2px solid #3b82f6" : undefined,
                borderBottom: isDropTarget && dragIdx !== null && dragIdx < idx ? "2px solid #3b82f6" : undefined,
                position: "relative",
              }}
            >
              {/* F11: Drag handle */}
              <span
                style={{
                  cursor: "grab",
                  display: "flex",
                  alignItems: "center",
                  color: "#94a3b8",
                  fontSize: "0.7rem",
                  flexShrink: 0,
                  userSelect: "none",
                  padding: "0 2px",
                }}
                title="Drag to reorder"
                aria-label="Drag handle"
              >
                <svg width="10" height="14" viewBox="0 0 10 14" fill="currentColor">
                  <circle cx="3" cy="2" r="1.2"/><circle cx="7" cy="2" r="1.2"/>
                  <circle cx="3" cy="5.5" r="1.2"/><circle cx="7" cy="5.5" r="1.2"/>
                  <circle cx="3" cy="9" r="1.2"/><circle cx="7" cy="9" r="1.2"/>
                  <circle cx="3" cy="12.5" r="1.2" opacity="0.5"/><circle cx="7" cy="12.5" r="1.2" opacity="0.5"/>
                </svg>
              </span>
              {/* Visibility toggle */}
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onToggleVisibility(obj.id); }}
                style={{ ...layerBtn, opacity: obj.visible ? 0.8 : 0.3 }}
                title={obj.visible ? "Hide" : "Show"}
                aria-label={obj.visible ? "Hide" : "Show"}
              >
                {obj.visible ? (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                ) : (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                )}
              </button>

              {/* Lock toggle */}
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onToggleLock(obj.id); }}
                style={{ ...layerBtn, opacity: obj.locked ? 0.9 : 0.3 }}
                title={obj.locked ? "Unlock" : "Lock"}
                aria-label={obj.locked ? "Unlock" : "Lock"}
              >
                {obj.locked ? (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>
                ) : (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 019.9-1"/></svg>
                )}
              </button>

              {/* F14: Layer color dot */}
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); cycleColor(obj); }}
                title="Cycle layer color"
                aria-label="Cycle layer color"
                style={{
                  width: 8,
                  height: 8,
                  minWidth: 8,
                  borderRadius: "50%",
                  background: dotColor,
                  border: "none",
                  cursor: "pointer",
                  padding: 0,
                  flexShrink: 0,
                }}
              />

              {/* #15: Symbol badge — diamond icon for symbols, M for master, I for instance */}
              {obj.symbolId && (
                <span
                  title={obj.isSymbolMaster ? "Symbol Master" : "Symbol Instance"}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 16,
                    height: 16,
                    minWidth: 16,
                    borderRadius: 3,
                    background: obj.isSymbolMaster ? "rgba(124,58,237,0.15)" : "rgba(59,130,246,0.12)",
                    color: obj.isSymbolMaster ? "#7c3aed" : "#3b82f6",
                    fontSize: "0.55rem",
                    fontWeight: 800,
                    lineHeight: 1,
                    flexShrink: 0,
                  }}
                >
                  {obj.isSymbolMaster ? "M" : "I"}
                </span>
              )}

              {/* F13: Layer name (double-click to rename) */}
              {isEditing ? (
                <InlineRename
                  value={obj.layerName || getDefaultName(obj)}
                  onSave={(name) => {
                    setEditingId(null);
                    if (onUpdate) {
                      // If name matches default or is empty, clear layerName
                      const defaultName = getDefaultName(obj);
                      if (!name || name === defaultName) {
                        onUpdate(obj.id, { layerName: undefined } as Partial<DesignObject>);
                      } else {
                        onUpdate(obj.id, { layerName: name } as Partial<DesignObject>);
                      }
                    }
                  }}
                  onCancel={() => setEditingId(null)}
                />
              ) : (
                <span
                  onDoubleClick={(e) => { e.stopPropagation(); setEditingId(obj.id); }}
                  style={{
                    flex: 1,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    color: obj.visible ? (obj.locked ? "#94a3b8" : "#1e293b") : "#94a3b8",
                    fontWeight: isSelected ? 600 : 400,
                    fontStyle: obj.locked ? "italic" : "normal",
                    cursor: "text",
                    userSelect: "none",
                  }}
                  title="Double-click to rename"
                >
                  {getLabel(obj)}
                </span>
              )}

              {/* Reorder buttons */}
              <button type="button" onClick={(e) => { e.stopPropagation(); onReorder(obj.id, "up"); }}
                style={layerBtn} title="Move up" aria-label="Move up"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="18 15 12 9 6 15"/></svg></button>
              <button type="button" onClick={(e) => { e.stopPropagation(); onReorder(obj.id, "down"); }}
                style={layerBtn} title="Move down" aria-label="Move down"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="6 9 12 15 18 9"/></svg></button>

              {/* Delete */}
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onDelete(obj.id); }}
                style={{ ...layerBtn, color: "#ef4444" }}
                title="Delete layer"
                aria-label="Delete layer"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
              </button>
            </div>,
          );
        }

        return items;
      })()}
    </div>
  );
}
