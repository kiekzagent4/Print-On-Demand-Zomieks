/* ------------------------------------------------------------------ *
 *  HslColorPicker — HSL sliders with live preview and hex conversion   *
 * ------------------------------------------------------------------ */

import { useState, useEffect, useCallback } from "react";

const BRAND_COLOR = "#7b2cbf";

type HslColorPickerProps = {
  color: string; // hex string
  onChange: (hex: string) => void;
};

/* ---- Conversion helpers ---- */

function hexToHsl(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      case b: h = ((r - g) / d + 4) / 6; break;
    }
  }

  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

function hslToHex(h: number, s: number, l: number): string {
  const sn = s / 100;
  const ln = l / 100;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = ln - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

export function HslColorPicker({ color, onChange }: HslColorPickerProps) {
  const [expanded, setExpanded] = useState(false);
  const [hsl, setHsl] = useState<[number, number, number]>(() => hexToHsl(color));

  // Sync from external color changes
  useEffect(() => {
    const newHsl = hexToHsl(color);
    // Only update if the hex actually changed (avoid feedback loops)
    if (hslToHex(hsl[0], hsl[1], hsl[2]) !== color) {
      setHsl(newHsl);
    }
  }, [color]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateHsl = useCallback(
    (index: number, value: number) => {
      setHsl((prev) => {
        const next: [number, number, number] = [...prev];
        next[index] = value;
        onChange(hslToHex(next[0], next[1], next[2]));
        return next;
      });
    },
    [onChange],
  );

  const sliders = [
    { label: "H", value: hsl[0], min: 0, max: 360, unit: "°" },
    { label: "S", value: hsl[1], min: 0, max: 100, unit: "%" },
    { label: "L", value: hsl[2], min: 0, max: 100, unit: "%" },
  ];

  return (
    <details
      open={expanded}
      onToggle={(e) => setExpanded((e.target as HTMLDetailsElement).open)}
      style={{ fontSize: "0.78rem" }}
    >
      <summary
        style={{
          cursor: "pointer",
          color: "#475569",
          fontWeight: 600,
          userSelect: "none",
          padding: "4px 0",
          listStyleType: "none",
          display: "flex",
          alignItems: "center",
          gap: 6,
        }}
      >
        <span style={{ fontSize: "0.85rem" }}>&#127912;</span> HSL Controls
      </summary>
      <div
        style={{
          display: "grid",
          gap: 8,
          marginTop: 8,
          padding: 12,
          background: "rgba(255,255,255,0.5)",
          borderRadius: 14,
          border: "1px solid rgba(255,255,255,0.4)",
          backdropFilter: "blur(8px)",
          WebkitBackdropFilter: "blur(8px)",
        }}
      >
        {/* Live preview swatch */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              background: hslToHex(hsl[0], hsl[1], hsl[2]),
              border: "2px solid #e2e8f0",
              flexShrink: 0,
            }}
          />
          <span style={{ fontSize: "0.72rem", color: "#64748b", fontWeight: 600, fontFamily: "monospace" }}>
            hsl({hsl[0]}, {hsl[1]}%, {hsl[2]}%) = {hslToHex(hsl[0], hsl[1], hsl[2])}
          </span>
        </div>

        {sliders.map((slider, i) => (
          <div key={slider.label} style={{ fontSize: "0.72rem" }}>
            <label style={{ color: "#94a3b8", fontWeight: 500 }}>
              {slider.label} — {slider.value}{slider.unit}
            </label>
            <input
              type="range"
              min={slider.min}
              max={slider.max}
              step={1}
              value={slider.value}
              onChange={(e) => updateHsl(i, Number(e.target.value))}
              style={{
                width: "100%",
                accentColor: BRAND_COLOR,
                background: i === 0
                  ? "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)"
                  : undefined,
              }}
            />
          </div>
        ))}
      </div>
    </details>
  );
}
