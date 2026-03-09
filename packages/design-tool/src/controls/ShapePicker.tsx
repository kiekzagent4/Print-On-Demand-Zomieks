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
          gridTemplateColumns: "repeat(3, 1fr)",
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
