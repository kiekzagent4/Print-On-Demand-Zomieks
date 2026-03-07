/* ------------------------------------------------------------------ *
 *  TextControls — add text, edit selected text properties             *
 *  Native Canvas 2D edition (no Fabric.js)                            *
 * ------------------------------------------------------------------ */

import type { DesignObject, TextObject } from "../engine/types";
import { DESIGN_FONT_OPTIONS } from "../fonts/googleFonts";

const BRAND_COLOR = "#7b2cbf";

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
    <div style={{ display: "grid", gap: 10 }}>
      <button
        type="button"
        onClick={onAddText}
        style={{
          background: "linear-gradient(135deg, #4f46e5, #6366f1)",
          color: "#fff",
          border: "none",
          borderRadius: 14,
          padding: "11px 16px",
          cursor: "pointer",
          fontWeight: 600,
          fontSize: "0.85rem",
          boxShadow: "0 4px 14px rgba(79,70,229,0.18)",
          transition: "all 0.25s ease",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
        }}
      >
        <span style={{ fontSize: "1rem" }}>✏️</span> Add Text
      </button>

      {textObj && (
        <div
          style={{
            display: "grid",
            gap: 8,
            padding: 14,
            background: "rgba(255,255,255,0.5)",
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
            borderRadius: 16,
            border: "1px solid rgba(255,255,255,0.4)",
            boxShadow: "inset 0 1px 0 rgba(255,255,255,0.5)",
          }}
        >
          <label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em" }}>
            Text content
          </label>
          <textarea
            rows={2}
            value={textObj.text ?? ""}
            onChange={(e) => update({ text: e.target.value })}
            style={{
              border: "1px solid rgba(0,0,0,0.06)",
              borderRadius: 12,
              padding: "10px 12px",
              fontSize: "0.85rem",
              resize: "vertical",
              fontFamily: "inherit",
              width: "100%",
              boxSizing: "border-box",
              background: "rgba(255,255,255,0.6)",
              backdropFilter: "blur(8px)",
              WebkitBackdropFilter: "blur(8px)",
              transition: "all 0.2s ease",
            }}
          />

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <div>
              <label style={{ fontSize: "0.7rem", fontWeight: 600, color: "#64748b" }}>Font</label>
              <select
                value={textObj.fontFamily ?? DESIGN_FONT_OPTIONS[0].cssValue}
                onChange={(e) => update({ fontFamily: e.target.value })}
                style={{
                  width: "100%",
                  border: "1px solid rgba(0,0,0,0.06)",
                  borderRadius: 10,
                  padding: "7px 9px",
                  fontSize: "0.8rem",
                  background: "rgba(255,255,255,0.6)",
                  boxSizing: "border-box",
                  cursor: "pointer",
                }}
              >
                {DESIGN_FONT_OPTIONS.map((font) => (
                  <option key={font.cssValue} value={font.cssValue} style={{ fontFamily: font.cssValue }}>
                    {font.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ fontSize: "0.7rem", fontWeight: 600, color: "#64748b" }}>
                Size — {textObj.fontSize ?? 24}px
              </label>
              <input
                type="range"
                min={12}
                max={72}
                value={textObj.fontSize ?? 24}
                onChange={(e) => update({ fontSize: Number(e.target.value) })}
                style={{ width: "100%", accentColor: BRAND_COLOR }}
              />
            </div>
          </div>

          {/* Colour + Bold + Italic row */}
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <label style={{ fontSize: "0.7rem", fontWeight: 600, color: "#64748b" }}>Colour</label>
            <input
              type="color"
              value={textObj.fill ?? "#1a1a1a"}
              onChange={(e) => update({ fill: e.target.value })}
              style={{
                width: 32,
                height: 28,
                padding: 0,
                border: "2px solid #e2e8f0",
                borderRadius: 6,
                cursor: "pointer",
              }}
            />
            <button
              type="button"
              onClick={() => update({ fontWeight: textObj.fontWeight === "bold" ? "normal" : "bold" })}
              style={{
                fontWeight: 800,
                background: textObj.fontWeight === "bold" ? "linear-gradient(135deg, #4f46e5, #6366f1)" : "rgba(255,255,255,0.5)",
                color: textObj.fontWeight === "bold" ? "#fff" : "#334155",
                border: textObj.fontWeight === "bold" ? "none" : "1px solid rgba(0,0,0,0.06)",
                borderRadius: 10,
                padding: "5px 12px",
                cursor: "pointer",
                fontSize: "0.85rem",
                transition: "all 0.2s ease",
                boxShadow: textObj.fontWeight === "bold" ? "0 2px 8px rgba(79,70,229,0.2)" : "none",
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
                background: textObj.fontStyle === "italic" ? "linear-gradient(135deg, #4f46e5, #6366f1)" : "rgba(255,255,255,0.5)",
                color: textObj.fontStyle === "italic" ? "#fff" : "#334155",
                border: textObj.fontStyle === "italic" ? "none" : "1px solid rgba(0,0,0,0.06)",
                borderRadius: 10,
                padding: "5px 12px",
                cursor: "pointer",
                fontSize: "0.85rem",
                transition: "all 0.2s ease",
                boxShadow: textObj.fontStyle === "italic" ? "0 2px 8px rgba(79,70,229,0.2)" : "none",
              }}
            >
              I
            </button>
          </div>

          {/* Text effects — Shadow */}
          <details style={{ fontSize: "0.78rem" }}>
            <summary style={{
              cursor: "pointer",
              color: "#475569",
              fontWeight: 600,
              userSelect: "none",
              padding: "4px 0",
              listStyleType: "none",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}>
              <span style={{ fontSize: "0.85rem" }}>✨</span> Text Effects
            </summary>
            <div style={{ display: "grid", gap: 8, marginTop: 8, padding: 12, background: "rgba(255,255,255,0.5)", borderRadius: 14, border: "1px solid rgba(255,255,255,0.4)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)" }}>
              {/* Shadow toggle */}
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "0.75rem", color: "#475569", cursor: "pointer" }}>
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
                  style={{ accentColor: BRAND_COLOR }}
                />
                Shadow
              </label>

              {textObj.shadow && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, fontSize: "0.72rem" }}>
                  <div>
                    <label style={{ color: "#94a3b8", fontWeight: 500 }}>Blur</label>
                    <input
                      type="range" min={0} max={20}
                      value={textObj.shadow.blur}
                      onChange={(e) => update({ shadow: { ...textObj.shadow!, blur: Number(e.target.value) } })}
                      style={{ width: "100%", accentColor: BRAND_COLOR }}
                    />
                  </div>
                  <div>
                    <label style={{ color: "#94a3b8", fontWeight: 500 }}>Colour</label>
                    <input
                      type="color"
                      value={textObj.shadow.color}
                      onChange={(e) => update({ shadow: { ...textObj.shadow!, color: e.target.value } })}
                      style={{ width: 28, height: 22, border: "2px solid #e2e8f0", borderRadius: 4, cursor: "pointer" }}
                    />
                  </div>
                </div>
              )}

              {/* Outline toggle */}
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "0.75rem", color: "#475569", cursor: "pointer" }}>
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
                  style={{ accentColor: BRAND_COLOR }}
                />
                Outline
              </label>

              {textObj.outline && (
                <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "0.72rem" }}>
                  <label style={{ color: "#94a3b8", fontWeight: 500 }}>Width</label>
                  <input
                    type="range" min={1} max={8}
                    value={textObj.outline.width}
                    onChange={(e) => update({ outline: { ...textObj.outline!, width: Number(e.target.value) } })}
                    style={{ width: 60, accentColor: BRAND_COLOR }}
                  />
                  <label style={{ color: "#94a3b8", fontWeight: 500 }}>Colour</label>
                  <input
                    type="color"
                    value={textObj.outline.color}
                    onChange={(e) => update({ outline: { ...textObj.outline!, color: e.target.value } })}
                    style={{ width: 28, height: 22, border: "2px solid #e2e8f0", borderRadius: 4, cursor: "pointer" }}
                  />
                </div>
              )}

              {/* Letter spacing */}
              <div style={{ fontSize: "0.72rem" }}>
                <label style={{ color: "#94a3b8", fontWeight: 500 }}>Letter Spacing — {textObj.letterSpacing}px</label>
                <input
                  type="range" min={-2} max={10} step={0.5}
                  value={textObj.letterSpacing}
                  onChange={(e) => update({ letterSpacing: Number(e.target.value) })}
                  style={{ width: "100%", accentColor: BRAND_COLOR }}
                />
              </div>
            </div>
          </details>

          <p style={{ fontSize: "0.7rem", color: "#94a3b8", margin: 0, fontStyle: "italic" }}>
            Double-click text on canvas to edit directly
          </p>
        </div>
      )}
    </div>
  );
}
