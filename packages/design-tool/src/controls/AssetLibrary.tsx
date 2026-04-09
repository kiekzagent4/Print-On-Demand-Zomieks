/* ------------------------------------------------------------------ *
 *  #17: AssetLibrary — Save/load design templates from localStorage   *
 * ------------------------------------------------------------------ */

import { useState, useEffect, useCallback, useRef } from "react";
import type { DesignState, SerializedObject } from "../engine/types";

const STORAGE_KEY = "zomieks_design_templates";
const BRAND_COLOR = "#7b2cbf";

interface SavedTemplate {
  id: string;
  name: string;
  thumbnail: string;
  state: DesignState;
  createdAt: string;
}

type AssetLibraryProps = {
  /** Get current design state for saving. */
  getCurrentState: () => DesignState | null;
  /** Load a template into the editor. */
  onLoadTemplate: (state: DesignState) => void;
  /** Generate a thumbnail from current canvas. */
  generateThumbnail?: () => Promise<string>;
};

/** Pre-built starter templates. */
const STARTER_TEMPLATES: SavedTemplate[] = [
  {
    id: "starter-text",
    name: "Simple Text",
    thumbnail: "",
    createdAt: "2024-01-01T00:00:00Z",
    state: {
      objects: [
        {
          type: "text", id: "st1", x: 250, y: 260, width: 200, height: 40,
          scaleX: 1.5, scaleY: 1.5, rotation: 0, zIndex: 1,
          text: "YOUR TEXT HERE", fontFamily: "Inter, system-ui, sans-serif",
          fontSize: 28, fill: "#1a1a1a", fontWeight: "bold", fontStyle: "normal",
          letterSpacing: 2, textAlign: "center", shadow: null, outline: null,
          arcRadius: 0, opacity: 1,
        } as SerializedObject,
      ],
      tshirtColor: "#FFFFFF",
      sellableColors: ["#FFFFFF", "#1A1A1A"],
      previewColor: "#FFFFFF",
    },
  },
  {
    id: "starter-badge",
    name: "Logo Badge",
    thumbnail: "",
    createdAt: "2024-01-01T00:00:00Z",
    state: {
      objects: [
        {
          type: "shape", id: "sb1", x: 250, y: 260, width: 120, height: 120,
          scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1,
          shapeType: "circle", fill: "#4f46e5", stroke: "#312e81",
          strokeWidth: 3, cornerRadius: 0, points: 5, arrowHead: "none",
          opacity: 1,
        } as SerializedObject,
        {
          type: "text", id: "sb2", x: 250, y: 260, width: 100, height: 24,
          scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2,
          text: "BRAND", fontFamily: "Inter, system-ui, sans-serif",
          fontSize: 20, fill: "#ffffff", fontWeight: "bold", fontStyle: "normal",
          letterSpacing: 4, textAlign: "center", shadow: null, outline: null,
          arcRadius: 0, opacity: 1,
        } as SerializedObject,
      ],
      tshirtColor: "#1A1A1A",
      sellableColors: ["#1A1A1A", "#FFFFFF"],
      previewColor: "#1A1A1A",
    },
  },
  {
    id: "starter-photo",
    name: "Photo Tee",
    thumbnail: "",
    createdAt: "2024-01-01T00:00:00Z",
    state: {
      objects: [
        {
          type: "shape", id: "sp1", x: 250, y: 240, width: 160, height: 160,
          scaleX: 1, scaleY: 1, rotation: 0, zIndex: 1,
          shapeType: "rectangle", fill: "#f1f5f9", stroke: "#94a3b8",
          strokeWidth: 2, cornerRadius: 8, points: 5, arrowHead: "none",
          opacity: 1,
        } as SerializedObject,
        {
          type: "text", id: "sp2", x: 250, y: 240, width: 140, height: 20,
          scaleX: 1, scaleY: 1, rotation: 0, zIndex: 2,
          text: "Drop your photo here", fontFamily: "Inter, system-ui, sans-serif",
          fontSize: 12, fill: "#94a3b8", fontWeight: "normal", fontStyle: "italic",
          letterSpacing: 0, textAlign: "center", shadow: null, outline: null,
          arcRadius: 0, opacity: 1,
        } as SerializedObject,
        {
          type: "text", id: "sp3", x: 250, y: 350, width: 180, height: 24,
          scaleX: 1, scaleY: 1, rotation: 0, zIndex: 3,
          text: "CAPTION TEXT", fontFamily: "Inter, system-ui, sans-serif",
          fontSize: 16, fill: "#1e293b", fontWeight: "bold", fontStyle: "normal",
          letterSpacing: 1, textAlign: "center", shadow: null, outline: null,
          arcRadius: 0, opacity: 1,
        } as SerializedObject,
      ],
      tshirtColor: "#FFFFFF",
      sellableColors: ["#FFFFFF"],
      previewColor: "#FFFFFF",
    },
  },
];

function loadTemplates(): SavedTemplate[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return [];
}

function saveTemplates(templates: SavedTemplate[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(templates));
  } catch { /* storage full */ }
}

export function AssetLibrary({
  getCurrentState,
  onLoadTemplate,
  generateThumbnail,
}: AssetLibraryProps) {
  const [templates, setTemplates] = useState<SavedTemplate[]>([]);
  const [saveName, setSaveName] = useState("");
  const [saving, setSaving] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTemplates(loadTemplates());
  }, []);

  const handleSave = useCallback(async () => {
    const state = getCurrentState();
    if (!state) return;
    setSaving(true);
    try {
      let thumbnail = "";
      if (generateThumbnail) {
        try { thumbnail = await generateThumbnail(); } catch { /* fallback to no thumbnail */ }
      }
      const template: SavedTemplate = {
        id: Math.random().toString(36).slice(2, 10),
        name: saveName.trim() || `Design ${templates.length + 1}`,
        thumbnail,
        state,
        createdAt: new Date().toISOString(),
      };
      const updated = [template, ...templates];
      setTemplates(updated);
      saveTemplates(updated);
      setSaveName("");
    } finally {
      setSaving(false);
    }
  }, [getCurrentState, generateThumbnail, saveName, templates]);

  const handleDelete = useCallback((id: string) => {
    const updated = templates.filter((t) => t.id !== id);
    setTemplates(updated);
    saveTemplates(updated);
  }, [templates]);

  const allTemplates = [...STARTER_TEMPLATES, ...templates];

  const btnStyle: React.CSSProperties = {
    padding: "5px 10px", borderRadius: 8,
    border: "1px solid rgba(0,0,0,0.06)", background: "#fff",
    cursor: "pointer", fontSize: "0.72rem", fontWeight: 600,
    color: "#475569", transition: "all 0.15s",
  };

  return (
    <div style={{ display: "grid", gap: 12 }}>
      {/* Save section */}
      <div style={{ display: "grid", gap: 6 }}>
        <label style={{ fontSize: "0.68rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.05em" }}>
          Save Current Design
        </label>
        <div style={{ display: "flex", gap: 6 }}>
          <input
            ref={nameInputRef}
            type="text"
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder="Template name..."
            style={{
              flex: 1, padding: "6px 10px", fontSize: "0.78rem",
              border: "1px solid rgba(0,0,0,0.08)", borderRadius: 8,
              background: "#fff", color: "#1e293b", outline: "none",
            }}
            onKeyDown={(e) => { if (e.key === "Enter") handleSave(); }}
          />
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            style={{
              ...btnStyle,
              background: `linear-gradient(135deg, ${BRAND_COLOR}, #c084fc)`,
              color: "#fff", border: "none",
              opacity: saving ? 0.6 : 1,
            }}
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>

      <hr style={{ border: "none", borderTop: "1px solid rgba(0,0,0,0.06)", margin: "2px 0" }} />

      {/* Template grid */}
      <div style={{ display: "grid", gap: 6 }}>
        <label style={{ fontSize: "0.68rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.05em" }}>
          Templates ({allTemplates.length})
        </label>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {allTemplates.map((template) => {
            const isStarter = template.id.startsWith("starter-");
            return (
              <div
                key={template.id}
                style={{
                  borderRadius: 10, border: "1px solid rgba(0,0,0,0.06)",
                  background: "#fff", overflow: "hidden",
                  cursor: "pointer", transition: "all 0.15s",
                  boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
                }}
                onClick={() => onLoadTemplate(template.state)}
                onMouseEnter={(e) => { e.currentTarget.style.boxShadow = "0 4px 12px rgba(0,0,0,0.1)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.boxShadow = "0 1px 4px rgba(0,0,0,0.04)"; }}
              >
                {/* Thumbnail or color preview */}
                <div style={{
                  height: 80, background: template.thumbnail
                    ? `url(${template.thumbnail}) center/cover`
                    : `linear-gradient(135deg, ${template.state.tshirtColor || "#f1f5f9"}, ${template.state.tshirtColor || "#e2e8f0"})`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: "2rem",
                }}>
                  {!template.thumbnail && (isStarter ? "✨" : "🎨")}
                </div>
                <div style={{ padding: "8px 10px" }}>
                  <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "#1e293b", marginBottom: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {template.name}
                    {isStarter && <span style={{ fontSize: "0.6rem", color: BRAND_COLOR, marginLeft: 4, fontWeight: 500 }}>Starter</span>}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: "0.6rem", color: "#94a3b8" }}>
                      {template.state.objects.length} objects
                    </span>
                    {!isStarter && (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); handleDelete(template.id); }}
                        style={{
                          background: "none", border: "none", cursor: "pointer",
                          color: "#ef4444", fontSize: "0.65rem", padding: "2px 4px",
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
