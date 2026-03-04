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
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <span style={{ fontSize: "0.82rem", fontWeight: 600, color: "#3b434c", letterSpacing: "0.03em", textTransform: "uppercase" }}>
        Shirt Colour
      </span>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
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
                gap: 3,
                padding: "4px 6px",
                borderRadius: 10,
                border: active ? "2px solid #7b2cbf" : "2px solid transparent",
                background: active ? "#f5edff" : "transparent",
                cursor: "pointer",
                outline: "none",
                transition: "border 0.15s, background 0.15s",
                minWidth: 42,
              }}
              aria-label={c.name}
              aria-pressed={active}
            >
              <span
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: "50%",
                  background: c.hex,
                  display: "block",
                  border: isLight ? "1px solid #d1d5db" : "1px solid rgba(0,0,0,0.08)",
                  boxShadow: active ? "0 0 0 2px rgba(123,44,191,0.2)" : "none",
                }}
              />
              <span style={{
                fontSize: "0.65rem",
                fontWeight: active ? 700 : 500,
                color: active ? "#7b2cbf" : "#64748b",
                whiteSpace: "nowrap",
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
