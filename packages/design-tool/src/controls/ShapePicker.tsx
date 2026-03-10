/* ------------------------------------------------------------------ *
 *  ShapePicker — Grid of shape options for adding shapes to canvas     *
 * ------------------------------------------------------------------ */

import type { ShapeType } from "../engine/types";

type ShapeOption = {
  type: ShapeType;
  label: string;
  /** SVG path/element preview rendered inside the picker button */
  preview: string;
};

const SHAPE_OPTIONS: ShapeOption[] = [
  {
    type: "rectangle",
    label: "Rectangle",
    preview: `<rect x="4" y="6" width="24" height="20" rx="2" fill="currentColor" />`,
  },
  {
    type: "circle",
    label: "Circle",
    preview: `<ellipse cx="16" cy="16" rx="12" ry="12" fill="currentColor" />`,
  },
  {
    type: "triangle",
    label: "Triangle",
    preview: `<polygon points="16,4 28,28 4,28" fill="currentColor" />`,
  },
  {
    type: "diamond",
    label: "Diamond",
    preview: `<polygon points="16,3 29,16 16,29 3,16" fill="currentColor" />`,
  },
  {
    type: "star",
    label: "Star",
    preview: `<polygon points="16,3 19.5,12 29,12 21.5,18 24,28 16,22 8,28 10.5,18 3,12 12.5,12" fill="currentColor" />`,
  },
  {
    type: "hexagon",
    label: "Hexagon",
    preview: `<polygon points="16,3 27.5,9.5 27.5,22.5 16,29 4.5,22.5 4.5,9.5" fill="currentColor" />`,
  },
  {
    type: "heart",
    label: "Heart",
    preview: `<path d="M16,28 C6,20 2,14 2,9 A6,6,0,0,1,16,9 A6,6,0,0,1,30,9 C30,14 26,20 16,28Z" fill="currentColor" />`,
  },
  {
    type: "badge",
    label: "Badge",
    preview: `<rect x="4" y="4" width="24" height="24" rx="4" fill="currentColor" />`,
  },
  {
    type: "pentagon",
    label: "Pentagon",
    preview: `<polygon points="16,3 28.5,12 24,27 8,27 3.5,12" fill="currentColor" />`,
  },
  {
    type: "octagon",
    label: "Octagon",
    preview: `<polygon points="10,3 22,3 29,10 29,22 22,29 10,29 3,22 3,10" fill="currentColor" />`,
  },
  {
    type: "cross",
    label: "Cross",
    preview: `<path d="M11,4 L21,4 L21,11 L28,11 L28,21 L21,21 L21,28 L11,28 L11,21 L4,21 L4,11 L11,11 Z" fill="currentColor" />`,
  },
  {
    type: "crescent",
    label: "Crescent",
    preview: `<path d="M18,4 A12,12,0,1,0,18,28 A9,9,0,1,1,18,4Z" fill="currentColor" />`,
  },
  {
    type: "lightning",
    label: "Lightning",
    preview: `<polygon points="14,2 24,2 17,13 24,13 8,30 13,17 6,17" fill="currentColor" />`,
  },
  {
    type: "cloud",
    label: "Cloud",
    preview: `<path d="M8,22 C2,22 2,15 8,15 C8,9 15,7 18,12 C18,8 26,8 25,14 C29,14 29,22 24,22 Z" fill="currentColor" />`,
  },
  {
    type: "speech-bubble",
    label: "Speech",
    preview: `<path d="M6,6 h20 a3,3,0,0,1,3,3 v10 a3,3,0,0,1,-3,3 h-12 l-4,5 l1,-5 h-5 a3,3,0,0,1,-3,-3 v-10 a3,3,0,0,1,3,-3Z" fill="currentColor" />`,
  },
  {
    type: "ribbon",
    label: "Ribbon",
    preview: `<path d="M3,10 L29,10 L29,22 L16,18 L3,22 Z" fill="currentColor" />`,
  },
  {
    type: "burst",
    label: "Burst",
    preview: `<polygon points="16,2 18.5,10.5 27,6 21.5,13.5 30,16 21.5,18.5 27,26 18.5,21.5 16,30 13.5,21.5 5,26 10.5,18.5 2,16 10.5,13.5 5,6 13.5,10.5" fill="currentColor" />`,
  },
  {
    type: "spiral",
    label: "Spiral",
    preview: `<path d="M16,16 C16,13 20,11 22,14 C24,17 20,21 16,20 C11,19 9,14 12,10 C15,6 23,7 25,13 C27,19 22,26 16,25" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />`,
  },
  {
    type: "line",
    label: "Line",
    preview: `<line x1="4" y1="16" x2="28" y2="16" stroke="currentColor" stroke-width="3" stroke-linecap="round" />`,
  },
  {
    type: "arrow",
    label: "Arrow",
    preview: `<line x1="4" y1="16" x2="24" y2="16" stroke="currentColor" stroke-width="3" stroke-linecap="round" /><polygon points="28,16 22,12 22,20" fill="currentColor" />`,
  },
];

type ShapePickerProps = {
  onAddShape: (shapeType: ShapeType) => void;
};

export function ShapePicker({ onAddShape }: ShapePickerProps) {
  return (
    <div style={{ padding: "8px 0" }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 8,
        }}
      >
        {SHAPE_OPTIONS.map((shape) => (
          <button
            key={shape.type}
            onClick={() => onAddShape(shape.type)}
            title={shape.label}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 4,
              padding: "10px 4px 6px",
              border: "1px solid #e5e7eb",
              borderRadius: 8,
              background: "#fff",
              cursor: "pointer",
              transition: "all 0.15s",
              color: "#6b7280",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = "#4f46e5";
              e.currentTarget.style.color = "#4f46e5";
              e.currentTarget.style.background = "#f5f3ff";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = "#e5e7eb";
              e.currentTarget.style.color = "#6b7280";
              e.currentTarget.style.background = "#fff";
            }}
          >
            <svg
              width="32"
              height="32"
              viewBox="0 0 32 32"
              dangerouslySetInnerHTML={{ __html: shape.preview }}
            />
            <span style={{ fontSize: 11, fontWeight: 500 }}>
              {shape.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
