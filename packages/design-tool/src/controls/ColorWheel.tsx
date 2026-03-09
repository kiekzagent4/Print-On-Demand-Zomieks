/* ------------------------------------------------------------------ *
 *  ColorWheel — HSL color picker with eyedropper & recent colors      *
 * ------------------------------------------------------------------ */

import { useCallback, useEffect, useRef, useState } from "react";

const BRAND_COLOR = "#7b2cbf";
const WHEEL_SIZE = 180;
const RING_WIDTH = 20;
const LS_KEY = "zomieks-recent-colors";
const MAX_RECENT = 12;

type ColorWheelProps = {
  value: string;
  onChange: (color: string) => void;
};

/* ---- Color math helpers ------------------------------------------- */

function hslToHex(h: number, s: number, l: number): string {
  s /= 100;
  l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function hexToHsl(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, Math.round(l * 100)];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

function getComplementary(h: number): number { return (h + 180) % 360; }
function getAnalogous(h: number): [number, number] { return [(h + 30) % 360, (h + 330) % 360]; }
function getTriadic(h: number): [number, number] { return [(h + 120) % 360, (h + 240) % 360]; }

/* ---- Recent colors (localStorage) -------------------------------- */

function loadRecent(): string[] {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return JSON.parse(raw) as string[];
  } catch { /* noop */ }
  return [];
}

function saveRecent(colors: string[]): void {
  try { localStorage.setItem(LS_KEY, JSON.stringify(colors.slice(0, MAX_RECENT))); } catch { /* noop */ }
}

/* ------------------------------------------------------------------ */

export function ColorWheel({ value, onChange }: ColorWheelProps) {
  const normalizedValue = value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#000000";
  const [hsl, setHsl] = useState<[number, number, number]>(() => hexToHsl(normalizedValue));
  const [hexInput, setHexInput] = useState(normalizedValue);
  const [recentColors, setRecentColors] = useState<string[]>(loadRecent);
  const wheelRef = useRef<HTMLCanvasElement>(null);
  const dragging = useRef(false);

  /* Sync external value */
  useEffect(() => {
    if (value && /^#[0-9a-fA-F]{6}$/.test(value)) {
      setHsl(hexToHsl(value));
      setHexInput(value);
    }
  }, [value]);

  /* Draw hue ring */
  useEffect(() => {
    const canvas = wheelRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const cx = WHEEL_SIZE / 2, cy = WHEEL_SIZE / 2;
    const outerR = WHEEL_SIZE / 2 - 2, innerR = outerR - RING_WIDTH;
    ctx.clearRect(0, 0, WHEEL_SIZE, WHEEL_SIZE);
    for (let deg = 0; deg < 360; deg++) {
      const rad = (deg * Math.PI) / 180;
      const radNext = ((deg + 1.5) * Math.PI) / 180;
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, rad, radNext);
      ctx.arc(cx, cy, innerR, radNext, rad, true);
      ctx.closePath();
      ctx.fillStyle = `hsl(${deg}, 100%, 50%)`;
      ctx.fill();
    }
    // Hue indicator
    const hueRad = (hsl[0] * Math.PI) / 180;
    const midR = (outerR + innerR) / 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(hueRad) * midR, cy + Math.sin(hueRad) * midR, RING_WIDTH / 2 + 1, 0, Math.PI * 2);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.stroke();
  }, [hsl[0]]);

  const handleWheelPointer = useCallback((e: React.PointerEvent) => {
    const rect = wheelRef.current!.getBoundingClientRect();
    const cx = rect.width / 2, cy = rect.height / 2;
    const x = e.clientX - rect.left - cx, y = e.clientY - rect.top - cy;
    const dist = Math.sqrt(x * x + y * y);
    const outerR = WHEEL_SIZE / 2 - 2, innerR = outerR - RING_WIDTH;
    if (dist >= innerR && dist <= outerR) {
      let deg = Math.round((Math.atan2(y, x) * 180) / Math.PI);
      if (deg < 0) deg += 360;
      const newHsl: [number, number, number] = [deg, hsl[1], hsl[2]];
      setHsl(newHsl);
      const hex = hslToHex(newHsl[0], newHsl[1], newHsl[2]);
      setHexInput(hex);
      onChange(hex);
    }
  }, [hsl, onChange]);

  const commitColor = useCallback((hex: string) => {
    onChange(hex);
    setRecentColors((prev) => {
      const next = [hex, ...prev.filter((c) => c !== hex)].slice(0, MAX_RECENT);
      saveRecent(next);
      return next;
    });
  }, [onChange]);

  const updateSL = useCallback((s: number, l: number) => {
    const newHsl: [number, number, number] = [hsl[0], s, l];
    setHsl(newHsl);
    const hex = hslToHex(newHsl[0], s, l);
    setHexInput(hex);
    onChange(hex);
  }, [hsl, onChange]);

  /* Eyedropper */
  const handleEyedropper = useCallback(async () => {
    if (typeof window === "undefined") return;
    if (!("EyeDropper" in window)) return;
    try {
      // @ts-expect-error EyeDropper is not in TS lib yet
      const dropper = new window.EyeDropper();
      const result = await dropper.open();
      const hex = result.sRGBHex as string;
      setHsl(hexToHsl(hex));
      setHexInput(hex);
      commitColor(hex);
    } catch { /* user cancelled */ }
  }, [commitColor]);

  /* Harmony colors */
  const [h, s, l] = hsl;
  const complementary = hslToHex(getComplementary(h), s, l);
  const [a1, a2] = getAnalogous(h);
  const analogous1 = hslToHex(a1, s, l);
  const analogous2 = hslToHex(a2, s, l);
  const [t1, t2] = getTriadic(h);
  const triadic1 = hslToHex(t1, s, l);
  const triadic2 = hslToHex(t2, s, l);

  const sliderStyle: React.CSSProperties = { width: "100%", accentColor: BRAND_COLOR, margin: "2px 0" };
  const labelStyle: React.CSSProperties = { fontSize: "0.6rem", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.05em" };
  const swatchStyle = (color: string): React.CSSProperties => ({
    width: 22, height: 22, borderRadius: 4, border: "1px solid rgba(0,0,0,0.1)",
    background: color, cursor: "pointer", flexShrink: 0,
  });

  return (
    <div style={{ display: "grid", gap: 8 }}>
      {/* Hue Wheel */}
      <canvas
        ref={wheelRef}
        width={WHEEL_SIZE}
        height={WHEEL_SIZE}
        style={{ width: WHEEL_SIZE, height: WHEEL_SIZE, cursor: "crosshair", margin: "0 auto" }}
        onPointerDown={(e) => { dragging.current = true; (e.target as HTMLElement).setPointerCapture(e.pointerId); handleWheelPointer(e); }}
        onPointerMove={(e) => { if (dragging.current) handleWheelPointer(e); }}
        onPointerUp={() => { dragging.current = false; commitColor(hslToHex(hsl[0], hsl[1], hsl[2])); }}
      />

      {/* Saturation & Lightness sliders */}
      <div>
        <label style={labelStyle}>Saturation — {s}%</label>
        <input type="range" min={0} max={100} value={s}
          onChange={(e) => updateSL(Number(e.target.value), l)}
          onPointerUp={() => commitColor(hslToHex(h, s, l))}
          style={sliderStyle} />
      </div>
      <div>
        <label style={labelStyle}>Lightness — {l}%</label>
        <input type="range" min={0} max={100} value={l}
          onChange={(e) => updateSL(s, Number(e.target.value))}
          onPointerUp={() => commitColor(hslToHex(h, s, l))}
          style={sliderStyle} />
      </div>

      {/* Hex input + eyedropper */}
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <div style={{ ...swatchStyle(hexInput), width: 30, height: 30, borderRadius: 6 }} />
        <input
          type="text"
          value={hexInput}
          onChange={(e) => {
            setHexInput(e.target.value);
            if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) {
              setHsl(hexToHsl(e.target.value));
              onChange(e.target.value);
            }
          }}
          onBlur={() => { if (/^#[0-9a-fA-F]{6}$/.test(hexInput)) commitColor(hexInput); }}
          style={{
            flex: 1, padding: "5px 8px", fontSize: "0.78rem", fontWeight: 600,
            fontFamily: "monospace", border: "1px solid rgba(0,0,0,0.08)",
            borderRadius: 6, background: "#fff", color: "#1e293b", outline: "none",
          }}
        />
        {"EyeDropper" in (typeof window !== "undefined" ? window : {}) && (
          <button type="button" onClick={handleEyedropper} title="Eyedropper"
            style={{
              padding: "5px 8px", borderRadius: 6, border: "1px solid rgba(0,0,0,0.08)",
              background: "#fff", cursor: "pointer", fontSize: "0.85rem",
            }}>
            💧
          </button>
        )}
      </div>

      {/* Color Harmony */}
      <details style={{ marginTop: 2 }}>
        <summary style={{ ...labelStyle, cursor: "pointer", userSelect: "none" }}>Color Harmony</summary>
        <div style={{ display: "grid", gap: 4, marginTop: 6 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: "0.6rem", color: "#64748b", width: 75 }}>Complementary</span>
            <div style={swatchStyle(complementary)} onClick={() => { setHsl(hexToHsl(complementary)); setHexInput(complementary); commitColor(complementary); }} />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: "0.6rem", color: "#64748b", width: 75 }}>Analogous</span>
            <div style={swatchStyle(analogous1)} onClick={() => { setHsl(hexToHsl(analogous1)); setHexInput(analogous1); commitColor(analogous1); }} />
            <div style={swatchStyle(analogous2)} onClick={() => { setHsl(hexToHsl(analogous2)); setHexInput(analogous2); commitColor(analogous2); }} />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: "0.6rem", color: "#64748b", width: 75 }}>Triadic</span>
            <div style={swatchStyle(triadic1)} onClick={() => { setHsl(hexToHsl(triadic1)); setHexInput(triadic1); commitColor(triadic1); }} />
            <div style={swatchStyle(triadic2)} onClick={() => { setHsl(hexToHsl(triadic2)); setHexInput(triadic2); commitColor(triadic2); }} />
          </div>
        </div>
      </details>

      {/* Recent Colors */}
      {recentColors.length > 0 && (
        <div>
          <label style={labelStyle}>Recent Colors</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4 }}>
            {recentColors.map((c) => (
              <div key={c} style={swatchStyle(c)}
                onClick={() => { setHsl(hexToHsl(c)); setHexInput(c); onChange(c); }}
                title={c}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
