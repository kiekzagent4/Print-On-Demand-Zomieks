/* ------------------------------------------------------------------ *
 *  ColorPicker — expanded shirt colour selector (12 colours)          *
 * ------------------------------------------------------------------ */

import { TSHIRT_COLORS } from "../templates/tshirt";

type ColorPickerProps = {
  selectedColor: string;
  onColorChange: (hex: string) => void;
};

export function ColorPicker({ selectedColor, onColorChange }: ColorPickerProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <span style={{
        fontSize: "0.75rem",
        fontWeight: 700,
        color: "#475569",
        letterSpacing: "0.06em",
        textTransform: "uppercase",
        display: "flex",
        alignItems: "center",
        gap: 6,
      }}>
        <span style={{ fontSize: "1rem" }}>🎨</span> Shirt Colour
      </span>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {TSHIRT_COLORS.map((c) => {
          const active = c.hex === selectedColor;
          const isLight = c.hex === "#FFFFFF" || c.hex === "#D4C5A9" || c.hex === "#9CAF88" || c.hex === "#E8A0BF";
          return (
            <button
              key={c.hex}
              type="button"
              title={c.name}
              onClick={() => onColorChange(c.hex)}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 4,
                padding: "6px 7px",
                borderRadius: 14,
                border: active ? "2px solid #7b2cbf" : "2px solid transparent",
                background: active ? "rgba(123,44,191,0.06)" : "transparent",
                cursor: "pointer",
                outline: "none",
                transition: "all 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
                minWidth: 44,
                transform: active ? "scale(1.08)" : "scale(1)",
              }}
              aria-label={c.name}
              aria-pressed={active}
            >
              <span
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: "50%",
                  background: c.hex,
                  display: "block",
                  border: isLight ? "1.5px solid #d1d5db" : "1.5px solid rgba(0,0,0,0.06)",
                  boxShadow: active
                    ? "0 0 0 3px rgba(123,44,191,0.15), 0 2px 6px rgba(0,0,0,0.08)"
                    : "0 1px 4px rgba(0,0,0,0.06)",
                  transition: "all 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
                }}
              />
              <span style={{
                fontSize: "0.62rem",
                fontWeight: active ? 700 : 500,
                color: active ? "#7b2cbf" : "#64748b",
                whiteSpace: "nowrap",
                transition: "color 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
              }}>
                {c.name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
