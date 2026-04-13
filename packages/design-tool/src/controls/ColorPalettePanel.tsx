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
  const [feedback, setFeedback] = useState("");
  const [colorInput, setColorInput] = useState("");

  useEffect(() => {
    const loaded = loadUserPalettes();
    setPalettes(loaded);
    if (loaded.length > 0 && !activePaletteId) setActivePaletteId(loaded[0].id);
  }, [activePaletteId]);

  const activePalette = palettes.find((p) => p.id === activePaletteId);

  const showFeedback = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(""), 2000);
  };

  const createNew = () => {
    if (!newPaletteName.trim()) {
      showFeedback("Enter a palette name first");
      return;
    }
    const p = createPalette(newPaletteName.trim());
    saveUserPalette(p);
    setPalettes(loadUserPalettes());
    setActivePaletteId(p.id);
    setNewPaletteName("");
    showFeedback(`Created "${p.name}"`);
  };

  const addColor = useCallback((hex?: string) => {
    const colorToAdd = hex || colorInput.trim() || currentColor;
    if (!activePalette || !colorToAdd) {
      showFeedback("Select a palette first");
      return;
    }
    if (activePalette.colors.includes(colorToAdd)) {
      showFeedback(`${colorToAdd} already in palette`);
      return;
    }
    if (activePalette.colors.length >= 64) {
      showFeedback("Palette full (max 64)");
      return;
    }
    const updated = { ...activePalette, colors: [...activePalette.colors, colorToAdd] };
    saveUserPalette(updated);
    setPalettes(loadUserPalettes());
    setColorInput("");
    showFeedback(`Added ${colorToAdd}`);
  }, [activePalette, currentColor, colorInput]);

  const removeColor = (hex: string) => {
    if (!activePalette) return;
    const updated = { ...activePalette, colors: activePalette.colors.filter((c) => c !== hex) };
    saveUserPalette(updated);
    setPalettes(loadUserPalettes());
    showFeedback(`Removed ${hex}`);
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
        showFeedback(`Imported "${imported.name}"`);
      }
    };
    reader.readAsText(file);
  };

  const deleteCurrent = () => {
    if (!activePalette) return;
    deleteUserPalette(activePalette.id);
    const remaining = loadUserPalettes();
    setPalettes(remaining);
    setActivePaletteId(remaining[0]?.id ?? null);
    showFeedback("Palette deleted");
  };

  return (
    <div style={{ padding: 8, fontSize: "0.72rem" }}>
      {/* Feedback toast */}
      {feedback && (
        <div style={{
          padding: "5px 10px", borderRadius: 6, marginBottom: 8, fontSize: "0.68rem",
          background: "rgba(123,44,191,0.15)", color: "#c084fc", textAlign: "center", fontWeight: 600,
        }}>
          {feedback}
        </div>
      )}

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
          <button type="button" className="btn-danger" onClick={deleteCurrent}
            style={{ fontSize: "0.7rem", padding: "4px 8px", borderRadius: 6, border: "none", background: "#ef4444", color: "#fff", cursor: "pointer" }}
            title="Delete this palette">Del</button>
        )}
      </div>

      {/* Create new palette */}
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
        <button type="button" className="btn-success" onClick={createNew}
          style={{ fontSize: "0.7rem", padding: "4px 10px", borderRadius: 6, border: "none", background: "#16a34a", color: "#fff", cursor: "pointer" }}>
          Create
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
                  className="btn-ghost"
                  onClick={() => onColorSelect(hex)}
                  title={`${hex} — click to use`}
                  style={{
                    width: "100%", aspectRatio: "1", background: hex,
                    border: currentColor === hex ? "2px solid #fff" : "1px solid rgba(255,255,255,0.15)",
                    borderRadius: 4, cursor: "pointer", padding: 0,
                  }}
                />
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => removeColor(hex)}
                  title={`Remove ${hex}`}
                  style={{
                    position: "absolute", top: -4, right: -4, width: 14, height: 14,
                    borderRadius: "50%", border: "none", background: "#ef4444",
                    color: "#fff", fontSize: "0.5rem", cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    padding: 0, lineHeight: 1,
                  }}
                >
                  x
                </button>
              </div>
            ))}
          </div>

          {activePalette.colors.length === 0 && (
            <div style={{ color: "#94a3b8", fontSize: "0.66rem", textAlign: "center", padding: "8px 0", marginBottom: 8 }}>
              No colors yet. Add one below.
            </div>
          )}

          {/* Add color input */}
          <div style={{ display: "flex", gap: 4, marginBottom: 8 }}>
            <input
              type="text"
              placeholder={currentColor || "#000000"}
              value={colorInput}
              onChange={(e) => setColorInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") addColor(); }}
              style={{
                flex: 1, fontSize: "0.7rem", padding: "4px 6px",
                borderRadius: 6, border: "1px solid rgba(255,255,255,0.1)",
                background: "rgba(255,255,255,0.05)", color: "#e2e8f0",
              }}
            />
            <button type="button" className="btn-primary" onClick={() => addColor()}
              style={{
                fontSize: "0.68rem", padding: "4px 10px", borderRadius: 6,
                border: "none", background: "#7b2cbf", color: "#fff", cursor: "pointer",
              }}>
              + Add
            </button>
          </div>

          {/* Export/Import */}
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            <button type="button" className="btn-outline" onClick={exportPalette}
              style={{ fontSize: "0.68rem", padding: "4px 8px", borderRadius: 6, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.05)", color: "#cbd5e1", cursor: "pointer" }}>
              Export
            </button>
            <label className="btn-outline" style={{ fontSize: "0.68rem", padding: "4px 8px", borderRadius: 6, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.05)", color: "#cbd5e1", cursor: "pointer" }}>
              Import
              <input type="file" accept="application/json" onChange={importPalette} style={{ display: "none" }} />
            </label>
          </div>

          <div style={{ fontSize: "0.6rem", color: "#94a3b8", marginTop: 6, textAlign: "center" }}>
            {activePalette.colors.length}/64 colors
          </div>
        </>
      )}

      {!activePalette && (
        <div style={{ color: "#94a3b8", fontSize: "0.7rem", textAlign: "center", padding: "16px 0" }}>
          Create a palette above to start saving colors.
        </div>
      )}
    </div>
  );
}
