/* ------------------------------------------------------------------ *
 *  ColorPalettePanel — Save/load/share user color palettes             *
 *  Item 12: User palette management                                    *
 * ------------------------------------------------------------------ */

import { useState, useEffect, useCallback } from "react";
import {
  loadUserPalettes, saveUserPalette, deleteUserPalette,
  createPalette, exportPaletteJson, importPaletteJson,
  type ColorPalette,
} from "../engine/proTools";

interface ColorPalettePanelProps {
  currentColor?: string;
  onColorSelect: (hex: string) => void;
}

export function ColorPalettePanel({ currentColor, onColorSelect }: ColorPalettePanelProps) {
  const [palettes, setPalettes] = useState<ColorPalette[]>([]);
  const [activePaletteId, setActivePaletteId] = useState<string | null>(null);
  const [newPaletteName, setNewPaletteName] = useState("");

  useEffect(() => {
    const loaded = loadUserPalettes();
    setPalettes(loaded);
    if (loaded.length > 0 && !activePaletteId) setActivePaletteId(loaded[0].id);
  }, [activePaletteId]);

  const activePalette = palettes.find((p) => p.id === activePaletteId);

  const createNew = () => {
    if (!newPaletteName.trim()) return;
    const p = createPalette(newPaletteName.trim());
    saveUserPalette(p);
    setPalettes(loadUserPalettes());
    setActivePaletteId(p.id);
    setNewPaletteName("");
  };

  const addColor = useCallback(() => {
    if (!activePalette || !currentColor) return;
    if (activePalette.colors.includes(currentColor)) return;
    if (activePalette.colors.length >= 64) return;
    const updated = { ...activePalette, colors: [...activePalette.colors, currentColor] };
    saveUserPalette(updated);
    setPalettes(loadUserPalettes());
  }, [activePalette, currentColor]);

  const removeColor = (hex: string) => {
    if (!activePalette) return;
    const updated = { ...activePalette, colors: activePalette.colors.filter((c) => c !== hex) };
    saveUserPalette(updated);
    setPalettes(loadUserPalettes());
  };

  const exportPalette = () => {
    if (!activePalette) return;
    const json = exportPaletteJson(activePalette);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activePalette.name.replace(/\s+/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importPalette = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const imported = importPaletteJson(String(ev.target?.result || ""));
      if (imported) {
        saveUserPalette(imported);
        setPalettes(loadUserPalettes());
        setActivePaletteId(imported.id);
      }
    };
    reader.readAsText(file);
  };

  const deleteCurrent = () => {
    if (!activePalette) return;
    if (!confirm(`Delete palette "${activePalette.name}"?`)) return;
    deleteUserPalette(activePalette.id);
    const remaining = loadUserPalettes();
    setPalettes(remaining);
    setActivePaletteId(remaining[0]?.id ?? null);
  };

  return (
    <div style={{ padding: 8, fontSize: "0.72rem" }}>
      {/* Palette selector */}
      <div style={{ display: "flex", gap: 4, marginBottom: 8 }}>
        <select
          value={activePaletteId || ""}
          onChange={(e) => setActivePaletteId(e.target.value)}
          style={{
            flex: 1, fontSize: "0.72rem", padding: "4px 6px",
            borderRadius: 6, border: "1px solid rgba(255,255,255,0.1)",
            background: "rgba(255,255,255,0.05)", color: "#e2e8f0",
          }}
        >
          <option value="">— No palette —</option>
          {palettes.map((p) => (
            <option key={p.id} value={p.id}>{p.name} ({p.colors.length})</option>
          ))}
        </select>
        {activePalette && (
          <button type="button" onClick={deleteCurrent}
            style={{ fontSize: "0.7rem", padding: "4px 8px", borderRadius: 6, border: "none", background: "#ef4444", color: "#fff", cursor: "pointer" }}
            title="Delete palette">✕</button>
        )}
      </div>

      {/* Create new */}
      <div style={{ display: "flex", gap: 4, marginBottom: 8 }}>
        <input
          type="text"
          placeholder="New palette name..."
          value={newPaletteName}
          onChange={(e) => setNewPaletteName(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") createNew(); }}
          style={{
            flex: 1, fontSize: "0.7rem", padding: "4px 6px",
            borderRadius: 6, border: "1px solid rgba(255,255,255,0.1)",
            background: "rgba(255,255,255,0.05)", color: "#e2e8f0",
          }}
        />
        <button type="button" onClick={createNew}
          style={{ fontSize: "0.7rem", padding: "4px 8px", borderRadius: 6, border: "none", background: "#16a34a", color: "#fff", cursor: "pointer" }}>
          +
        </button>
      </div>

      {/* Color swatches */}
      {activePalette && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gap: 2, marginBottom: 8 }}>
            {activePalette.colors.map((hex) => (
              <div key={hex} style={{ position: "relative" }}>
                <button
                  type="button"
                  onClick={() => onColorSelect(hex)}
                  onContextMenu={(e) => { e.preventDefault(); removeColor(hex); }}
                  title={`${hex} — right-click to remove`}
                  style={{
                    width: "100%", aspectRatio: "1", background: hex,
                    border: currentColor === hex ? "2px solid #fff" : "1px solid rgba(255,255,255,0.15)",
                    borderRadius: 4, cursor: "pointer", padding: 0,
                  }}
                />
              </div>
            ))}
            {activePalette.colors.length === 0 && (
              <div style={{ gridColumn: "span 8", color: "#94a3b8", fontSize: "0.66rem", textAlign: "center", padding: "8px 0" }}>
                Palette empty. Select a color and click + Add.
              </div>
            )}
          </div>

          {/* Actions */}
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            <button type="button" onClick={addColor}
              disabled={!currentColor || activePalette.colors.includes(currentColor || "")}
              style={{
                flex: 1, fontSize: "0.68rem", padding: "4px 8px", borderRadius: 6,
                border: "none",
                background: currentColor && !activePalette.colors.includes(currentColor) ? "#7b2cbf" : "#475569",
                color: "#fff",
                cursor: currentColor && !activePalette.colors.includes(currentColor) ? "pointer" : "not-allowed",
              }}>
              + Add {currentColor || ""}
            </button>
            <button type="button" onClick={exportPalette}
              style={{ fontSize: "0.68rem", padding: "4px 8px", borderRadius: 6, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.05)", color: "#cbd5e1", cursor: "pointer" }}>
              Export
            </button>
            <label style={{ fontSize: "0.68rem", padding: "4px 8px", borderRadius: 6, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.05)", color: "#cbd5e1", cursor: "pointer" }}>
              Import
              <input type="file" accept="application/json" onChange={importPalette} style={{ display: "none" }} />
            </label>
          </div>

          <div style={{ fontSize: "0.6rem", color: "#94a3b8", marginTop: 6, textAlign: "center" }}>
            {activePalette.colors.length}/64 colors · right-click swatch to remove
          </div>
        </>
      )}
    </div>
  );
}
