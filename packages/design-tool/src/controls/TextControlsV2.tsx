/* ------------------------------------------------------------------ *
 *  TextControls — add text, edit selected text properties             *
 *  Native Canvas 2D edition (no Fabric.js)                            *
 * ------------------------------------------------------------------ */

import type { DesignObject, TextObject } from "../engine/types";

const FONT_FAMILIES = [
  "Inter, system-ui, sans-serif",
  "Georgia, serif",
  "Courier New, monospace",
  "Arial Black, sans-serif",
  "Comic Sans MS, cursive",
  "Impact, sans-serif",
  "Verdana, sans-serif",
  "Trebuchet MS, sans-serif",
];

const FONT_LABELS: Record<string, string> = {
  "Inter, system-ui, sans-serif": "Inter",
  "Georgia, serif": "Georgia",
  "Courier New, monospace": "Courier",
  "Arial Black, sans-serif": "Arial Black",
  "Comic Sans MS, cursive": "Comic Sans",
  "Impact, sans-serif": "Impact",
  "Verdana, sans-serif": "Verdana",
  "Trebuchet MS, sans-serif": "Trebuchet",
};

type TextControlsProps = {
  selectedObject: DesignObject | null;
  onAddText: () => void;
  onModified: () => void;
  onUpdateText: (id: string, props: Partial<Omit<TextObject, "id" | "type">>) => void;
};

export function TextControls({
  selectedObject,
  onAddText,
  onModified,
  onUpdateText,
}: TextControlsProps) {
  const isText = selectedObject?.type === "text";
  const textObj = isText ? (selectedObject as TextObject) : null;

  const update = (props: Partial<Omit<TextObject, "id" | "type">>) => {
    if (!textObj) return;
    onUpdateText(textObj.id, props);
    onModified();
  };

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <button
        type="button"
        onClick={onAddText}
        style={{
          background: "#4f46e5",
          color: "#fff",
          border: "none",
          borderRadius: 8,
          padding: "8px 16px",
          cursor: "pointer",
          fontWeight: 600,
          fontSize: "0.85rem",
        }}
      >
        + Add Text
      </button>

      {textObj && (
        <div
          style={{
            display: "grid",
            gap: 6,
            padding: 10,
            background: "#f8fafc",
            borderRadius: 10,
            border: "1px solid #e2e8f0",
          }}
        >
          <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "#64748b" }}>
            Text content
          </label>
          <textarea
            rows={2}
            value={textObj.text ?? ""}
            onChange={(e) => update({ text: e.target.value })}
            style={{
              border: "1px solid #d0d7f4",
              borderRadius: 8,
              padding: "6px 8px",
              fontSize: "0.85rem",
              resize: "vertical",
              fontFamily: "inherit",
              width: "100%",
              boxSizing: "border-box",
            }}
          />

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            <div>
              <label style={{ fontSize: "0.72rem", color: "#64748b" }}>Font</label>
              <select
                value={textObj.fontFamily ?? FONT_FAMILIES[0]}
                onChange={(e) => update({ fontFamily: e.target.value })}
                style={{
                  width: "100%",
                  border: "1px solid #d0d7f4",
                  borderRadius: 8,
                  padding: "5px 6px",
                  fontSize: "0.8rem",
                  background: "#fff",
                  boxSizing: "border-box",
                }}
              >
                {FONT_FAMILIES.map((f) => (
                  <option key={f} value={f}>
                    {FONT_LABELS[f] ?? f}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ fontSize: "0.72rem", color: "#64748b" }}>Size</label>
              <input
                type="range"
                min={12}
                max={72}
                value={textObj.fontSize ?? 24}
                onChange={(e) => update({ fontSize: Number(e.target.value) })}
                style={{ width: "100%" }}
              />
              <span style={{ fontSize: "0.72rem", color: "#94a3b8" }}>
                {textObj.fontSize ?? 24}px
              </span>
            </div>
          </div>

          {/* Colour + Bold + Italic row */}
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <label style={{ fontSize: "0.72rem", color: "#64748b" }}>Colour</label>
            <input
              type="color"
              value={textObj.fill ?? "#1a1a1a"}
              onChange={(e) => update({ fill: e.target.value })}
              style={{ width: 32, height: 28, padding: 0, border: "none", cursor: "pointer" }}
            />
            <button
              type="button"
              onClick={() => update({ fontWeight: textObj.fontWeight === "bold" ? "normal" : "bold" })}
              style={{
                fontWeight: 800,
                background: textObj.fontWeight === "bold" ? "#4f46e5" : "#e2e8f0",
                color: textObj.fontWeight === "bold" ? "#fff" : "#334155",
                border: "none",
                borderRadius: 6,
                padding: "4px 10px",
                cursor: "pointer",
                fontSize: "0.85rem",
              }}
            >
              B
            </button>
            <button
              type="button"
              onClick={() => update({ fontStyle: textObj.fontStyle === "italic" ? "normal" : "italic" })}
              style={{
                fontStyle: "italic",
                fontWeight: 600,
                background: textObj.fontStyle === "italic" ? "#4f46e5" : "#e2e8f0",
                color: textObj.fontStyle === "italic" ? "#fff" : "#334155",
                border: "none",
                borderRadius: 6,
                padding: "4px 10px",
                cursor: "pointer",
                fontSize: "0.85rem",
              }}
            >
              I
            </button>
          </div>

          {/* Text effects — Shadow */}
          <details style={{ fontSize: "0.78rem" }}>
            <summary style={{ cursor: "pointer", color: "#64748b", fontWeight: 600, userSelect: "none" }}>
              Text Effects
            </summary>
            <div style={{ display: "grid", gap: 6, marginTop: 6, padding: 6, background: "#fff", borderRadius: 8, border: "1px solid #e2e8f0" }}>
              {/* Shadow toggle */}
              <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: "0.75rem", color: "#64748b" }}>
                <input
                  type="checkbox"
                  checked={!!textObj.shadow}
                  onChange={(e) =>
                    update({
                      shadow: e.target.checked
                        ? { offsetX: 2, offsetY: 2, blur: 4, color: "rgba(0,0,0,0.3)" }
                        : null,
                    })
                  }
                />
                Shadow
              </label>

              {textObj.shadow && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, fontSize: "0.72rem" }}>
                  <div>
                    <label style={{ color: "#94a3b8" }}>Blur</label>
                    <input
                      type="range" min={0} max={20}
                      value={textObj.shadow.blur}
                      onChange={(e) => update({ shadow: { ...textObj.shadow!, blur: Number(e.target.value) } })}
                      style={{ width: "100%" }}
                    />
                  </div>
                  <div>
                    <label style={{ color: "#94a3b8" }}>Colour</label>
                    <input
                      type="color"
                      value={textObj.shadow.color}
                      onChange={(e) => update({ shadow: { ...textObj.shadow!, color: e.target.value } })}
                      style={{ width: 28, height: 22, border: "none", cursor: "pointer" }}
                    />
                  </div>
                </div>
              )}

              {/* Outline toggle */}
              <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: "0.75rem", color: "#64748b" }}>
                <input
                  type="checkbox"
                  checked={!!textObj.outline}
                  onChange={(e) =>
                    update({
                      outline: e.target.checked
                        ? { width: 2, color: "#000000" }
                        : null,
                    })
                  }
                />
                Outline
              </label>

              {textObj.outline && (
                <div style={{ display: "flex", gap: 6, alignItems: "center", fontSize: "0.72rem" }}>
                  <label style={{ color: "#94a3b8" }}>Width</label>
                  <input
                    type="range" min={1} max={8}
                    value={textObj.outline.width}
                    onChange={(e) => update({ outline: { ...textObj.outline!, width: Number(e.target.value) } })}
                    style={{ width: 60 }}
                  />
                  <label style={{ color: "#94a3b8" }}>Colour</label>
                  <input
                    type="color"
                    value={textObj.outline.color}
                    onChange={(e) => update({ outline: { ...textObj.outline!, color: e.target.value } })}
                    style={{ width: 28, height: 22, border: "none", cursor: "pointer" }}
                  />
                </div>
              )}

              {/* Letter spacing */}
              <div style={{ fontSize: "0.72rem" }}>
                <label style={{ color: "#94a3b8" }}>Letter Spacing</label>
                <input
                  type="range" min={-2} max={10} step={0.5}
                  value={textObj.letterSpacing}
                  onChange={(e) => update({ letterSpacing: Number(e.target.value) })}
                  style={{ width: "100%" }}
                />
                <span style={{ color: "#94a3b8" }}>{textObj.letterSpacing}px</span>
              </div>
            </div>
          </details>

          <p style={{ fontSize: "0.7rem", color: "#94a3b8", margin: 0 }}>
            Double-click text on canvas to edit directly
          </p>
        </div>
      )}
    </div>
  );
}
