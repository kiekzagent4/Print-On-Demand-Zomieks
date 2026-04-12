/* ------------------------------------------------------------------ *
 *  SwatchesPanel — Global named-color library (#27)                    *
 *                                                                      *
 *  Wraps the proGrade.ts swatch store (loadGlobalColors / saveGlobalColor *
 *  / deleteGlobalColor / createGlobalColor) and exposes:               *
 *    - Save current color as a named swatch                            *
 *    - Recolor / rename / delete existing swatches                     *
 *    - Apply a swatch via the onApply callback                         *
 *                                                                      *
 *  Auto-propagation across linked design objects is intentionally NOT  *
 *  done here — the host app receives the swatch hex via onApply and    *
 *  is responsible for applying it. Phase 2 will hook into the engine   *
 *  render loop so renaming/recoloring a swatch updates linked objects. *
 * ------------------------------------------------------------------ */

import { useEffect, useState, useCallback } from "react";
import {
  loadGlobalColors,
  saveGlobalColor,
  deleteGlobalColor,
  createGlobalColor,
  type GlobalColor,
} from "../engine/proGrade";

interface SwatchesPanelProps {
  /** The color currently active in the host app (used as default for a new swatch). */
  currentColor?: string;
  /** Called when the user clicks a swatch to apply it. */
  onApply: (hex: string) => void;
}

const HEX_RE = /^#?[0-9a-fA-F]{6}$/;

function normalizeHex(input: string): string | null {
  const trimmed = input.trim();
  if (!HEX_RE.test(trimmed)) return null;
  return (trimmed.startsWith("#") ? trimmed : `#${trimmed}`).toUpperCase();
}

function isLightHex(hex: string): boolean {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 180;
}

export function SwatchesPanel({ currentColor, onApply }: SwatchesPanelProps) {
  const [swatches, setSwatches] = useState<GlobalColor[]>([]);
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editHex, setEditHex] = useState("");

  useEffect(() => {
    setSwatches(loadGlobalColors());
  }, []);

  const refresh = useCallback(() => {
    setSwatches(loadGlobalColors());
  }, []);

  const handleAdd = useCallback(() => {
    const name = newName.trim();
    if (!name) return;
    const hex = normalizeHex(currentColor ?? "#000000") ?? "#000000";
    saveGlobalColor(createGlobalColor(name, hex));
    setNewName("");
    refresh();
  }, [newName, currentColor, refresh]);

  const startEditing = (sw: GlobalColor) => {
    setEditingId(sw.id);
    setEditName(sw.name);
    setEditHex(sw.hex);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditName("");
    setEditHex("");
  };

  const commitEdit = () => {
    if (!editingId) return;
    const target = swatches.find((s) => s.id === editingId);
    if (!target) return;
    const nextHex = normalizeHex(editHex) ?? target.hex;
    const nextName = editName.trim() || target.name;
    saveGlobalColor({ ...target, name: nextName, hex: nextHex });
    cancelEditing();
    refresh();
  };

  const handleDelete = (id: string) => {
    deleteGlobalColor(id);
    if (editingId === id) cancelEditing();
    refresh();
  };

  return (
    <div style={{ padding: "12px 14px", fontFamily: "Inter, system-ui, sans-serif", color: "#1a1a1a" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <h4 style={{ margin: 0, fontSize: "0.95rem", fontWeight: 700 }}>Global swatches</h4>
        <span style={{ fontSize: "0.72rem", color: "#6b7280" }}>{swatches.length}</span>
      </div>

      {/* Add new swatch */}
      <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
        <div
          aria-label="Color preview"
          title={currentColor || "No active color"}
          style={{
            width: 32, height: 32, borderRadius: 6,
            background: currentColor || "#ffffff",
            border: "1px solid #d1d5db",
            flexShrink: 0,
          }}
        />
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") handleAdd(); }}
          placeholder="Swatch name"
          aria-label="New swatch name"
          style={{
            flex: 1, padding: "6px 8px", fontSize: "0.85rem",
            border: "1px solid #d1d5db", borderRadius: 6,
            background: "#fff", color: "#1a1a1a",
          }}
        />
        <button
          type="button"
          onClick={handleAdd}
          disabled={!newName.trim()}
          style={{
            padding: "0 12px", borderRadius: 6, border: "none",
            background: newName.trim() ? "#7b2cbf" : "#e5e7eb",
            color: newName.trim() ? "#fff" : "#9ca3af",
            fontSize: "0.82rem", fontWeight: 600,
            cursor: newName.trim() ? "pointer" : "not-allowed",
          }}
        >
          Save
        </button>
      </div>

      {/* Swatch list */}
      {swatches.length === 0 ? (
        <p style={{ fontSize: "0.78rem", color: "#9ca3af", margin: "12px 0", textAlign: "center" }}>
          No swatches yet. Save the current color above to start your library.
        </p>
      ) : (
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 4 }}>
          {swatches.map((sw) => {
            const isEditing = editingId === sw.id;
            return (
              <li
                key={sw.id}
                style={{
                  display: "flex", alignItems: "center", gap: 8,
                  padding: 6, borderRadius: 6,
                  background: isEditing ? "#f3f4f6" : "transparent",
                }}
              >
                <button
                  type="button"
                  onClick={() => onApply(sw.hex)}
                  aria-label={`Apply ${sw.name}`}
                  title={`Apply ${sw.name} (${sw.hex})`}
                  style={{
                    width: 28, height: 28, borderRadius: 6,
                    background: sw.hex, border: "1px solid rgba(0,0,0,0.15)",
                    cursor: "pointer", flexShrink: 0,
                    boxShadow: isLightHex(sw.hex) ? "inset 0 0 0 1px rgba(0,0,0,0.08)" : "none",
                  }}
                />
                {isEditing ? (
                  <>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      aria-label="Swatch name"
                      style={{ flex: 1, padding: "4px 6px", fontSize: "0.82rem", border: "1px solid #d1d5db", borderRadius: 4 }}
                    />
                    <input
                      type="text"
                      value={editHex}
                      onChange={(e) => setEditHex(e.target.value)}
                      aria-label="Swatch hex"
                      placeholder="#RRGGBB"
                      style={{ width: 86, padding: "4px 6px", fontSize: "0.78rem", fontFamily: "monospace", border: "1px solid #d1d5db", borderRadius: 4 }}
                    />
                    <button
                      type="button"
                      onClick={commitEdit}
                      style={{ padding: "4px 8px", fontSize: "0.75rem", borderRadius: 4, border: "none", background: "#7b2cbf", color: "#fff", cursor: "pointer" }}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={cancelEditing}
                      style={{ padding: "4px 8px", fontSize: "0.75rem", borderRadius: 4, border: "none", background: "transparent", color: "#6b7280", cursor: "pointer" }}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{
                        fontSize: "0.85rem", fontWeight: 600,
                        whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                      }}>
                        {sw.name}
                      </div>
                      <div style={{ fontSize: "0.7rem", color: "#6b7280", fontFamily: "monospace" }}>
                        {sw.hex}
                        {sw.linkedObjects.length > 0 && (
                          <span style={{ marginLeft: 8 }}>· {sw.linkedObjects.length} use{sw.linkedObjects.length === 1 ? "" : "s"}</span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => startEditing(sw)}
                      aria-label={`Edit ${sw.name}`}
                      style={{ padding: "4px 8px", fontSize: "0.75rem", borderRadius: 4, border: "1px solid #d1d5db", background: "#fff", color: "#374151", cursor: "pointer" }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(sw.id)}
                      aria-label={`Delete ${sw.name}`}
                      style={{ padding: "4px 8px", fontSize: "0.75rem", borderRadius: 4, border: "none", background: "transparent", color: "#ef4444", cursor: "pointer" }}
                    >
                      Delete
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
