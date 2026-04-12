/* ------------------------------------------------------------------ *
 *  ColorBlindProof — CVD soft-proof picker + canvas shield (#7)        *
 *                                                                      *
 *  Shield wraps the canvas in a <div> with `filter: url(#…)` pointing  *
 *  at an inline SVG color-matrix filter. Off-mode renders children     *
 *  unfiltered, so toggling has zero cost.                              *
 *                                                                      *
 *  Picker is a small segmented control. Both pieces are stateless —    *
 *  the host owns the active mode and may persist it however it likes.  *
 * ------------------------------------------------------------------ */

import { memo, type ReactNode } from "react";
import {
  cvdSvgMatrix,
  cvdFilterId,
  CVD_LABELS,
  CVD_TYPES,
  type CVDType,
} from "../engine/colorBlindFilter";

/* ---- Shield: wraps the canvas with a CVD CSS filter ---------------- */

interface ColorBlindProofShieldProps {
  /** Active CVD type, or null/undefined for "off" (no filter). */
  type: CVDType | null | undefined;
  /** A stable id scope when multiple shields exist on a page. Default "zomieks". */
  scope?: string;
  children: ReactNode;
}

export const ColorBlindProofShield = memo(function ColorBlindProofShield({
  type,
  scope = "zomieks",
  children,
}: ColorBlindProofShieldProps) {
  // No-op fast path: render children directly + no filter overhead.
  if (!type) return <>{children}</>;

  const filterId = cvdFilterId(type, scope);

  return (
    <div style={{ position: "relative", filter: `url(#${filterId})` }}>
      {/* Inline SVG defs supplying the color-matrix filter. Width/height 0 so
          the SVG itself contributes no layout. */}
      <svg
        aria-hidden="true"
        width="0"
        height="0"
        style={{ position: "absolute", width: 0, height: 0, pointerEvents: "none" }}
      >
        <defs>
          {CVD_TYPES.map((t) => (
            <filter key={t} id={cvdFilterId(t, scope)}>
              <feColorMatrix type="matrix" values={cvdSvgMatrix(t)} />
            </filter>
          ))}
        </defs>
      </svg>
      {children}
    </div>
  );
});

/* ---- Picker: segmented control to choose a mode (or off) ----------- */

interface ColorBlindProofPickerProps {
  value: CVDType | null;
  onChange: (next: CVDType | null) => void;
  /** Optional label shown above the segments. Default "Color-blind proof". */
  label?: string;
}

export const ColorBlindProofPicker = memo(function ColorBlindProofPicker({
  value,
  onChange,
  label = "Color-blind proof",
}: ColorBlindProofPickerProps) {
  const segments: { id: CVDType | null; label: string }[] = [
    { id: null, label: "Off" },
    ...CVD_TYPES.map((t) => ({ id: t, label: CVD_LABELS[t] })),
  ];

  return (
    <div
      role="group"
      aria-label={label}
      style={{
        padding: "8px 10px",
        fontFamily: "Inter, system-ui, sans-serif",
        color: "#1a1a1a",
      }}
    >
      <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "#4b5563", marginBottom: 6 }}>
        {label}
      </div>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 4,
          background: "#f3f4f6",
          padding: 3,
          borderRadius: 8,
        }}
      >
        {segments.map((seg) => {
          const active = value === seg.id;
          return (
            <button
              key={seg.id ?? "off"}
              type="button"
              onClick={() => onChange(seg.id)}
              aria-pressed={active}
              title={seg.label}
              style={{
                flex: "1 1 auto",
                minWidth: 0,
                padding: "5px 10px",
                borderRadius: 6,
                border: "none",
                background: active ? "#7b2cbf" : "transparent",
                color: active ? "#ffffff" : "#374151",
                fontSize: "0.74rem",
                fontWeight: 600,
                cursor: "pointer",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                transition: "background 0.15s, color 0.15s",
              }}
            >
              {seg.label}
            </button>
          );
        })}
      </div>
    </div>
  );
});
