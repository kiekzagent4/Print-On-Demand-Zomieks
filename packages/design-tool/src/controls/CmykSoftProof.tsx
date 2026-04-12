/* ------------------------------------------------------------------ *
 *  CmykSoftProof — Shield + Toggle for CMYK preview (#6)               *
 *                                                                      *
 *  Shield: wraps the canvas with `filter: url(#…)` pointing at an     *
 *  inline SVG color-matrix. Off-mode renders children unfiltered, so  *
 *  toggling has zero cost.                                            *
 *                                                                      *
 *  Toggle: a small on/off button. Stateless — host owns `enabled`.    *
 *                                                                      *
 *  For pixel-perfect parity with the export pipeline, hosts can wire  *
 *  the engine flag via useCmykSoftProofToggle instead of/in addition  *
 *  to this CSS shim.                                                  *
 * ------------------------------------------------------------------ */

import { memo, type ReactNode } from "react";
import {
  cmykSoftProofSvgMatrix,
  cmykSoftProofFilterId,
} from "../engine/cmykSoftProof";

/* ---- Shield: wraps the canvas with a CMYK CSS filter --------------- */

interface CmykSoftProofShieldProps {
  /** Whether the soft-proof filter is active. */
  enabled: boolean;
  /** A stable id scope when multiple shields exist on a page. Default "zomieks". */
  scope?: string;
  children: ReactNode;
}

export const CmykSoftProofShield = memo(function CmykSoftProofShield({
  enabled,
  scope = "zomieks",
  children,
}: CmykSoftProofShieldProps) {
  if (!enabled) return <>{children}</>;
  const filterId = cmykSoftProofFilterId(scope);
  return (
    <div style={{ position: "relative", filter: `url(#${filterId})` }}>
      <svg
        aria-hidden="true"
        width="0"
        height="0"
        style={{ position: "absolute", width: 0, height: 0, pointerEvents: "none" }}
      >
        <defs>
          <filter id={filterId}>
            <feColorMatrix type="matrix" values={cmykSoftProofSvgMatrix()} />
          </filter>
        </defs>
      </svg>
      {children}
    </div>
  );
});

/* ---- Toggle: small on/off button ----------------------------------- */

interface CmykSoftProofToggleProps {
  enabled: boolean;
  onChange: (next: boolean) => void;
  /** Optional label. Default "CMYK soft-proof". */
  label?: string;
}

export const CmykSoftProofToggle = memo(function CmykSoftProofToggle({
  enabled,
  onChange,
  label = "CMYK soft-proof",
}: CmykSoftProofToggleProps) {
  return (
    <button
      type="button"
      onClick={() => onChange(!enabled)}
      aria-pressed={enabled}
      title={enabled ? "Click to view in screen RGB" : "Preview how the design will look in CMYK print"}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        padding: "6px 12px",
        borderRadius: 8,
        border: "1px solid #d1d5db",
        background: enabled ? "#7b2cbf" : "#ffffff",
        color: enabled ? "#ffffff" : "#374151",
        fontSize: "0.78rem",
        fontWeight: 600,
        fontFamily: "Inter, system-ui, sans-serif",
        cursor: "pointer",
        transition: "background 0.15s, color 0.15s",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 18,
          height: 10,
          borderRadius: 999,
          background: enabled ? "#ffffff" : "#d1d5db",
          position: "relative",
          flexShrink: 0,
        }}
      >
        <span
          style={{
            position: "absolute",
            top: -2,
            left: enabled ? 8 : 0,
            width: 14,
            height: 14,
            borderRadius: "50%",
            background: enabled ? "#7b2cbf" : "#ffffff",
            border: "1px solid rgba(0,0,0,0.15)",
            transition: "left 0.15s",
            boxShadow: "0 1px 2px rgba(0,0,0,0.18)",
          }}
        />
      </span>
      {label}
    </button>
  );
});
