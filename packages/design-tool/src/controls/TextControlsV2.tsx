/* ------------------------------------------------------------------ *
 *  TextControls — add text, edit selected text properties             *
 *  Native Canvas 2D edition (no Fabric.js)                            *
 * ------------------------------------------------------------------ */

import { useState } from "react";
import type { DesignObject, TextObject, WarpType } from "../engine/types";
import { DESIGN_FONT_OPTIONS } from "../fonts/googleFonts";
import { useColorHistory } from "../hooks/useColorHistory";
import { HslColorPicker } from "./HslColorPicker";

import { BRAND_COLOR } from "../tokens";
const FONT_CATEGORIES = ["all", "sans", "serif", "display", "handwriting", "mono"] as const;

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
  const { colors: colorHistory, addColor } = useColorHistory();

  const update = (props: Partial<Omit<TextObject, "id" | "type">>) => {
    if (!textObj) return;
    onUpdateText(textObj.id, props);
    onModified();
  };

  return (
    <div style={{ display: "grid", gap: 10 }}>
      <button
        type="button"
        aria-label="Add text"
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

          {/* Font picker with search + category filter */}
          <FontPicker
            value={textObj.fontFamily ?? DESIGN_FONT_OPTIONS[0].cssValue}
            onChange={(v) => update({ fontFamily: v })}
          />

          <div>
            <label style={{ fontSize: "0.7rem", fontWeight: 600, color: "#64748b" }}>
              Size — {textObj.fontSize ?? 24}px
            </label>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="range"
                min={8}
                max={120}
                value={textObj.fontSize ?? 24}
                onChange={(e) => update({ fontSize: Number(e.target.value) })}
                style={{ flex: 1, accentColor: BRAND_COLOR }}
              />
              <input
                type="number"
                min={8}
                max={200}
                value={textObj.fontSize ?? 24}
                onChange={(e) => { const v = Number(e.target.value); if (v >= 8 && v <= 200) update({ fontSize: v }); }}
                style={{ width: 50, padding: "4px 6px", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 6, fontSize: "0.75rem", textAlign: "center" }}
              />
            </div>
          </div>

          {/* Colour + Bold + Italic row */}
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <label style={{ fontSize: "0.7rem", fontWeight: 600, color: "#64748b" }}>Colour</label>
            <input
              type="color"
              value={textObj.fill ?? "#1a1a1a"}
              onChange={(e) => { update({ fill: e.target.value }); addColor(e.target.value); }}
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
              aria-label="Bold"
              aria-pressed={textObj.fontWeight === "bold"}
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
              aria-label="Italic"
              aria-pressed={textObj.fontStyle === "italic"}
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
            <button
              type="button"
              onClick={() => {
                const cur = textObj.textDecoration ?? "none";
                const hasU = cur === "underline" || cur === "underline-strikethrough";
                const hasS = cur === "strikethrough" || cur === "underline-strikethrough";
                if (hasU) update({ textDecoration: hasS ? "strikethrough" : "none" });
                else update({ textDecoration: hasS ? "underline-strikethrough" : "underline" });
              }}
              style={{
                fontWeight: 600,
                textDecoration: "underline",
                background: (textObj.textDecoration === "underline" || textObj.textDecoration === "underline-strikethrough") ? "linear-gradient(135deg, #4f46e5, #6366f1)" : "rgba(255,255,255,0.5)",
                color: (textObj.textDecoration === "underline" || textObj.textDecoration === "underline-strikethrough") ? "#fff" : "#334155",
                border: (textObj.textDecoration === "underline" || textObj.textDecoration === "underline-strikethrough") ? "none" : "1px solid rgba(0,0,0,0.06)",
                borderRadius: 10,
                padding: "5px 12px",
                cursor: "pointer",
                fontSize: "0.85rem",
                transition: "all 0.2s ease",
              }}
            >
              U
            </button>
            <button
              type="button"
              onClick={() => {
                const cur = textObj.textDecoration ?? "none";
                const hasU = cur === "underline" || cur === "underline-strikethrough";
                const hasS = cur === "strikethrough" || cur === "underline-strikethrough";
                if (hasS) update({ textDecoration: hasU ? "underline" : "none" });
                else update({ textDecoration: hasU ? "underline-strikethrough" : "strikethrough" });
              }}
              style={{
                fontWeight: 600,
                textDecoration: "line-through",
                background: (textObj.textDecoration === "strikethrough" || textObj.textDecoration === "underline-strikethrough") ? "linear-gradient(135deg, #4f46e5, #6366f1)" : "rgba(255,255,255,0.5)",
                color: (textObj.textDecoration === "strikethrough" || textObj.textDecoration === "underline-strikethrough") ? "#fff" : "#334155",
                border: (textObj.textDecoration === "strikethrough" || textObj.textDecoration === "underline-strikethrough") ? "none" : "1px solid rgba(0,0,0,0.06)",
                borderRadius: 10,
                padding: "5px 12px",
                cursor: "pointer",
                fontSize: "0.85rem",
                transition: "all 0.2s ease",
              }}
            >
              S
            </button>
          </div>

          {/* F8: Text Transform toggles */}
          <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
            <label style={{ fontSize: "0.7rem", fontWeight: 600, color: "#64748b", marginRight: 2 }}>Transform</label>
            {([
              { value: "uppercase" as const, label: "AA" },
              { value: "lowercase" as const, label: "aa" },
              { value: "capitalize" as const, label: "Aa" },
            ] as const).map((t) => {
              const active = (textObj.textTransform ?? "none") === t.value;
              return (
                <button key={t.value} type="button"
                  aria-label={`Text transform ${t.value}`}
                  aria-pressed={active}
                  onClick={() => update({ textTransform: active ? "none" : t.value })}
                  style={{
                    fontWeight: 700,
                    background: active ? "linear-gradient(135deg, #4f46e5, #6366f1)" : "rgba(255,255,255,0.5)",
                    color: active ? "#fff" : "#334155",
                    border: active ? "none" : "1px solid rgba(0,0,0,0.06)",
                    borderRadius: 10,
                    padding: "5px 10px",
                    cursor: "pointer",
                    fontSize: "0.78rem",
                    transition: "all 0.2s ease",
                    boxShadow: active ? "0 2px 8px rgba(79,70,229,0.2)" : "none",
                  }}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* #2: Recent Color Swatches */}
          {colorHistory.length > 0 && (
            <div style={{ display: "flex", gap: 3, flexWrap: "wrap", alignItems: "center" }}>
              <label style={{ fontSize: "0.6rem", fontWeight: 600, color: "#94a3b8", marginRight: 2, width: "100%" }}>Recent Colors</label>
              {colorHistory.map((c, i) => (
                <button
                  key={`${c}-${i}`}
                  type="button"
                  title={c}
                  onClick={() => { update({ fill: c }); }}
                  style={{
                    width: 16,
                    height: 16,
                    borderRadius: 4,
                    border: textObj.fill === c ? `2px solid ${BRAND_COLOR}` : "1px solid rgba(0,0,0,0.1)",
                    background: c,
                    cursor: "pointer",
                    padding: 0,
                    flexShrink: 0,
                  }}
                />
              ))}
            </div>
          )}

          {/* #3: HSL Color Picker */}
          <HslColorPicker
            color={textObj.fill ?? "#1a1a1a"}
            onChange={(hex) => { update({ fill: hex }); addColor(hex); }}
          />

          {/* #18: List type toggles (bullet / numbered) */}
          <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
            <label style={{ fontSize: "0.7rem", fontWeight: 600, color: "#64748b", marginRight: 2 }}>List</label>
            {([
              { value: "bullet" as const, label: "\u2022 List" },
              { value: "numbered" as const, label: "1. List" },
            ]).map((lt) => {
              const active = (textObj.listType ?? "none") === lt.value;
              return (
                <button key={lt.value} type="button"
                  aria-label={`List type ${lt.value}`}
                  aria-pressed={active}
                  onClick={() => update({ listType: active ? "none" : lt.value })}
                  style={{
                    fontWeight: 700,
                    background: active ? "linear-gradient(135deg, #4f46e5, #6366f1)" : "rgba(255,255,255,0.5)",
                    color: active ? "#fff" : "#334155",
                    border: active ? "none" : "1px solid rgba(0,0,0,0.06)",
                    borderRadius: 10,
                    padding: "5px 10px",
                    cursor: "pointer",
                    fontSize: "0.72rem",
                    transition: "all 0.2s ease",
                    boxShadow: active ? "0 2px 8px rgba(79,70,229,0.2)" : "none",
                  }}
                >
                  {lt.label}
                </button>
              );
            })}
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
                <div style={{ display: "grid", gap: 6, fontSize: "0.72rem" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                    <div>
                      <label style={{ color: "#94a3b8", fontWeight: 500 }}>Offset X — {textObj.shadow.offsetX}</label>
                      <input
                        type="range" min={-20} max={20} step={1}
                        value={textObj.shadow.offsetX}
                        onChange={(e) => update({ shadow: { ...textObj.shadow!, offsetX: Number(e.target.value) } })}
                        style={{ width: "100%", accentColor: BRAND_COLOR }}
                      />
                    </div>
                    <div>
                      <label style={{ color: "#94a3b8", fontWeight: 500 }}>Offset Y — {textObj.shadow.offsetY}</label>
                      <input
                        type="range" min={-20} max={20} step={1}
                        value={textObj.shadow.offsetY}
                        onChange={(e) => update({ shadow: { ...textObj.shadow!, offsetY: Number(e.target.value) } })}
                        style={{ width: "100%", accentColor: BRAND_COLOR }}
                      />
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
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

              {/* F6: Line Height */}
              <div style={{ fontSize: "0.72rem" }}>
                <label style={{ color: "#94a3b8", fontWeight: 500 }}>Line Height — {(textObj.lineHeight ?? 1.25).toFixed(2)}</label>
                <input
                  type="range" min={0.8} max={3.0} step={0.05}
                  value={textObj.lineHeight ?? 1.25}
                  onChange={(e) => update({ lineHeight: Number(e.target.value) })}
                  style={{ width: "100%", accentColor: BRAND_COLOR }}
                />
              </div>
            </div>
          </details>

          {/* #12: Text Path */}
          <details style={{ fontSize: "0.78rem" }}>
            <summary style={{
              cursor: "pointer", color: "#475569", fontWeight: 600,
              userSelect: "none", padding: "4px 0", listStyleType: "none",
              display: "flex", alignItems: "center", gap: 6,
            }}>
              <span style={{ fontSize: "0.85rem" }}>&#10548;</span> Text Path
            </summary>
            <div style={{ display: "grid", gap: 8, marginTop: 8, padding: 12, background: "rgba(255,255,255,0.5)", borderRadius: 14, border: "1px solid rgba(255,255,255,0.4)" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 4 }}>
                {(["none", "circle", "wave", "custom"] as const).map((pt) => (
                  <button key={pt} type="button"
                    onClick={() => {
                      const updates: Partial<TextObject> = { pathType: pt };
                      // When switching to a path type, clear conflicting warp settings
                      if (pt !== "none") {
                        updates.warpType = "none";
                      }
                      // Set sensible defaults
                      if (pt === "circle" && !textObj.pathAmplitude) {
                        updates.pathAmplitude = 150;
                      }
                      if (pt === "wave") {
                        if (!textObj.pathAmplitude) updates.pathAmplitude = 20;
                        if (!textObj.pathFrequency) updates.pathFrequency = 2;
                      }
                      update(updates);
                    }}
                    style={{
                      padding: "5px 4px", borderRadius: 6,
                      border: `1px solid ${(textObj.pathType ?? "none") === pt ? BRAND_COLOR : "rgba(0,0,0,0.06)"}`,
                      background: (textObj.pathType ?? "none") === pt ? "rgba(123,44,191,0.08)" : "#fff",
                      cursor: "pointer", fontSize: "0.65rem", fontWeight: 600,
                      color: (textObj.pathType ?? "none") === pt ? BRAND_COLOR : "#64748b",
                      textTransform: "capitalize",
                    }}>
                    {pt}
                  </button>
                ))}
              </div>

              {/* Circle: radius slider */}
              {textObj.pathType === "circle" && (
                <div>
                  <label style={{ fontSize: "0.65rem", color: "#94a3b8", fontWeight: 500 }}>
                    Radius — {textObj.pathAmplitude ?? 150}px
                  </label>
                  <input type="range" min={50} max={500} step={5}
                    value={textObj.pathAmplitude ?? 150}
                    onChange={(e) => update({ pathAmplitude: Number(e.target.value) })}
                    style={{ width: "100%", accentColor: BRAND_COLOR }}
                  />
                </div>
              )}

              {/* Wave: amplitude + frequency sliders */}
              {textObj.pathType === "wave" && (
                <>
                  <div>
                    <label style={{ fontSize: "0.65rem", color: "#94a3b8", fontWeight: 500 }}>
                      Amplitude — {textObj.pathAmplitude ?? 20}px
                    </label>
                    <input type="range" min={5} max={50} step={1}
                      value={textObj.pathAmplitude ?? 20}
                      onChange={(e) => update({ pathAmplitude: Number(e.target.value) })}
                      style={{ width: "100%", accentColor: BRAND_COLOR }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: "0.65rem", color: "#94a3b8", fontWeight: 500 }}>
                      Frequency — {textObj.pathFrequency ?? 2} cycles
                    </label>
                    <input type="range" min={1} max={5} step={0.5}
                      value={textObj.pathFrequency ?? 2}
                      onChange={(e) => update({ pathFrequency: Number(e.target.value) })}
                      style={{ width: "100%", accentColor: BRAND_COLOR }}
                    />
                  </div>
                </>
              )}

              {/* Custom: SVG path text input */}
              {textObj.pathType === "custom" && (
                <div>
                  <label style={{ fontSize: "0.65rem", color: "#94a3b8", fontWeight: 500 }}>
                    SVG Path (M, L, C commands)
                  </label>
                  <input
                    type="text"
                    placeholder="M 0 50 C 50 0, 150 100, 200 50"
                    value={textObj.customPath ?? ""}
                    onChange={(e) => update({ customPath: e.target.value })}
                    style={{
                      width: "100%", padding: "6px 8px", fontSize: "0.72rem",
                      border: "1px solid rgba(0,0,0,0.08)", borderRadius: 8,
                      background: "rgba(255,255,255,0.6)", boxSizing: "border-box",
                      fontFamily: "monospace",
                    }}
                  />
                  <p style={{ fontSize: "0.6rem", color: "#94a3b8", margin: "4px 0 0", fontStyle: "italic" }}>
                    Supports M (move), L (line), C (cubic bezier) commands
                  </p>
                </div>
              )}
            </div>
          </details>

          {/* F7: Text Background */}
          <details style={{ fontSize: "0.78rem" }}>
            <summary style={{
              cursor: "pointer", color: "#475569", fontWeight: 600,
              userSelect: "none", padding: "4px 0", listStyleType: "none",
              display: "flex", alignItems: "center", gap: 6,
            }}>
              <span style={{ fontSize: "0.85rem" }}>&#9632;</span> Text Background
            </summary>
            <div style={{ display: "grid", gap: 8, marginTop: 8, padding: 12, background: "rgba(255,255,255,0.5)", borderRadius: 14, border: "1px solid rgba(255,255,255,0.4)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)" }}>
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "0.75rem", color: "#475569", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={!!textObj.textBackground}
                  onChange={(e) =>
                    update({
                      textBackground: e.target.checked
                        ? { color: "rgba(0,0,0,0.5)", padding: 8, borderRadius: 4 }
                        : null,
                    })
                  }
                  style={{ accentColor: BRAND_COLOR }}
                />
                Enable Background
              </label>

              {textObj.textBackground && (
                <div style={{ display: "grid", gap: 6, fontSize: "0.72rem" }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <label style={{ color: "#94a3b8", fontWeight: 500 }}>Colour</label>
                    <input
                      type="color"
                      value={textObj.textBackground.color}
                      onChange={(e) => update({ textBackground: { ...textObj.textBackground!, color: e.target.value } })}
                      style={{ width: 28, height: 22, border: "2px solid #e2e8f0", borderRadius: 4, cursor: "pointer" }}
                    />
                  </div>
                  <div>
                    <label style={{ color: "#94a3b8", fontWeight: 500 }}>Padding — {textObj.textBackground.padding}px</label>
                    <input
                      type="range" min={0} max={20} step={1}
                      value={textObj.textBackground.padding}
                      onChange={(e) => update({ textBackground: { ...textObj.textBackground!, padding: Number(e.target.value) } })}
                      style={{ width: "100%", accentColor: BRAND_COLOR }}
                    />
                  </div>
                </div>
              )}
            </div>
          </details>

          {/* F5: Text Warp */}
          <details style={{ fontSize: "0.78rem" }}>
            <summary style={{
              cursor: "pointer", color: "#475569", fontWeight: 600,
              userSelect: "none", padding: "4px 0", listStyleType: "none",
              display: "flex", alignItems: "center", gap: 6,
            }}>
              <span style={{ fontSize: "0.85rem" }}>〰️</span> Text Warp
            </summary>
            <div style={{ display: "grid", gap: 8, marginTop: 8, padding: 12, background: "rgba(255,255,255,0.5)", borderRadius: 14, border: "1px solid rgba(255,255,255,0.4)" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 4 }}>
                {(["none", "wave", "flag", "inflate", "bridge", "valley"] as WarpType[]).map((wt) => (
                  <button key={wt} type="button"
                    onClick={() => update({ warpType: wt, arcRadius: wt === "none" ? textObj.arcRadius : 0 })}
                    style={{
                      padding: "5px 4px", borderRadius: 6, border: `1px solid ${(textObj.warpType ?? "none") === wt ? BRAND_COLOR : "rgba(0,0,0,0.06)"}`,
                      background: (textObj.warpType ?? "none") === wt ? "rgba(123,44,191,0.08)" : "#fff",
                      cursor: "pointer", fontSize: "0.65rem", fontWeight: 600,
                      color: (textObj.warpType ?? "none") === wt ? BRAND_COLOR : "#64748b",
                      textTransform: "capitalize",
                    }}>
                    {wt}
                  </button>
                ))}
              </div>
              {textObj.warpType && textObj.warpType !== "none" && (
                <div>
                  <label style={{ fontSize: "0.65rem", color: "#94a3b8", fontWeight: 500 }}>
                    Intensity — {textObj.warpIntensity ?? 50}%
                  </label>
                  <input type="range" min={10} max={100} step={5}
                    value={textObj.warpIntensity ?? 50}
                    onChange={(e) => update({ warpIntensity: Number(e.target.value) })}
                    style={{ width: "100%", accentColor: BRAND_COLOR }}
                  />
                </div>
              )}
            </div>
          </details>

          {/* F6: Text Presets */}
          <details style={{ fontSize: "0.78rem" }}>
            <summary style={{
              cursor: "pointer", color: "#475569", fontWeight: 600,
              userSelect: "none", padding: "4px 0", listStyleType: "none",
              display: "flex", alignItems: "center", gap: 6,
            }}>
              <span style={{ fontSize: "0.85rem" }}>📐</span> Text Presets
            </summary>
            <div style={{ display: "grid", gap: 4, marginTop: 8 }}>
              {[
                { label: "Heading", fontSize: 48, fontWeight: "bold" as const },
                { label: "Subheading", fontSize: 32, fontWeight: "bold" as const },
                { label: "Body", fontSize: 18, fontWeight: "normal" as const },
                { label: "Caption", fontSize: 14, fontWeight: "normal" as const },
              ].map((preset) => (
                <button key={preset.label} type="button"
                  onClick={() => update({ fontSize: preset.fontSize, fontWeight: preset.fontWeight })}
                  style={{
                    padding: "6px 10px", borderRadius: 8, border: "1px solid rgba(0,0,0,0.06)",
                    background: "#fff", cursor: "pointer", textAlign: "left",
                    fontSize: "0.72rem", color: "#475569", fontWeight: 500,
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(123,44,191,0.04)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = "#fff"; }}
                >
                  <span style={{ fontWeight: 700 }}>{preset.label}</span>
                  <span style={{ color: "#94a3b8", marginLeft: 8 }}>{preset.fontSize}px {preset.fontWeight}</span>
                </button>
              ))}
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

/* ---- FontPicker — searchable font selector with categories ---- */

function FontPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<typeof FONT_CATEGORIES[number]>("all");

  const filtered = DESIGN_FONT_OPTIONS.filter((f) => {
    if (category !== "all" && f.category !== category) return false;
    if (search && !f.label.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div style={{ display: "grid", gap: 6 }}>
      <label style={{ fontSize: "0.7rem", fontWeight: 600, color: "#64748b" }}>Font</label>
      <input
        type="text"
        placeholder="Search fonts..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        style={{
          width: "100%", padding: "6px 10px", fontSize: "0.78rem",
          border: "1px solid rgba(0,0,0,0.08)", borderRadius: 8,
          background: "rgba(255,255,255,0.6)", boxSizing: "border-box",
          outline: "none",
        }}
        onFocus={(e) => { e.currentTarget.style.borderColor = BRAND_COLOR; }}
        onBlur={(e) => { e.currentTarget.style.borderColor = "rgba(0,0,0,0.08)"; }}
      />
      {/* Category tabs */}
      <div style={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
        {FONT_CATEGORIES.map((cat) => (
          <button key={cat} type="button" onClick={() => setCategory(cat)}
            style={{
              padding: "3px 8px", borderRadius: 6, border: "none",
              background: category === cat ? BRAND_COLOR : "rgba(0,0,0,0.04)",
              color: category === cat ? "#fff" : "#64748b",
              fontSize: "0.65rem", fontWeight: 600, cursor: "pointer",
              textTransform: "capitalize",
            }}>
            {cat}
          </button>
        ))}
      </div>
      {/* Font list */}
      <div style={{
        maxHeight: 160, overflowY: "auto", borderRadius: 8,
        border: "1px solid rgba(0,0,0,0.06)", background: "#fff",
      }}>
        {filtered.map((font) => (
          <button key={font.cssValue} type="button"
            onClick={() => onChange(font.cssValue)}
            style={{
              display: "block", width: "100%", textAlign: "left",
              padding: "6px 10px", border: "none", cursor: "pointer",
              fontFamily: font.cssValue, fontSize: "0.82rem",
              background: value === font.cssValue ? "rgba(123,44,191,0.08)" : "transparent",
              color: value === font.cssValue ? BRAND_COLOR : "#1e293b",
              fontWeight: value === font.cssValue ? 700 : 400,
              borderBottom: "1px solid rgba(0,0,0,0.03)",
            }}
            onMouseEnter={(e) => { if (value !== font.cssValue) e.currentTarget.style.background = "rgba(0,0,0,0.02)"; }}
            onMouseLeave={(e) => { if (value !== font.cssValue) e.currentTarget.style.background = "transparent"; }}
          >
            {font.label}
          </button>
        ))}
        {filtered.length === 0 && (
          <div style={{ padding: "12px 10px", fontSize: "0.75rem", color: "#94a3b8", textAlign: "center" }}>
            No fonts match
          </div>
        )}
      </div>
    </div>
  );
}
