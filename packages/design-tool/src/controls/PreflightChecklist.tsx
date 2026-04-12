/* ------------------------------------------------------------------ *
 *  Item 20: PreflightChecklist — live print-readiness sidebar          *
 *  Shows real-time validation results while designing, not just on     *
 *  export. Helps designers fix issues before they click "Finish".      *
 * ------------------------------------------------------------------ */

import { useState, useEffect, useCallback } from "react";
import type { ValidationResult } from "../engine/printValidation";

type PreflightChecklistProps = {
  results: ValidationResult[];
  score: number;
  onObjectClick?: (objectId: string) => void;
  collapsed?: boolean;
  onToggle?: () => void;
};

const severityIcon: Record<string, string> = {
  error: "!",
  warning: "!",
  info: "i",
};

const severityColor: Record<string, string> = {
  error: "#ef4444",
  warning: "#f59e0b",
  info: "#6366f1",
};

const severityBg: Record<string, string> = {
  error: "#fef2f2",
  warning: "#fffbeb",
  info: "#eef2ff",
};

export function PreflightChecklist({
  results,
  score,
  onObjectClick,
  collapsed = false,
  onToggle,
}: PreflightChecklistProps) {
  const errors = results.filter((r) => r.severity === "error");
  const warnings = results.filter((r) => r.severity === "warning");
  const infos = results.filter((r) => r.severity === "info");

  const scoreColor = score >= 80 ? "#16a34a" : score >= 50 ? "#f59e0b" : "#ef4444";
  const scoreLabel = score >= 80 ? "Print Ready" : score >= 50 ? "Needs Review" : "Not Ready";

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={onToggle}
        style={{
          position: "absolute", right: 8, bottom: 80, zIndex: 15,
          width: 36, height: 36, borderRadius: "50%",
          background: scoreColor, color: "#fff", border: "none",
          cursor: "pointer", fontWeight: 700, fontSize: "0.75rem",
          boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}
        title={`Print readiness: ${score}/100`}
      >
        {score}
      </button>
    );
  }

  return (
    <div style={{
      position: "absolute", right: 8, bottom: 80, zIndex: 15,
      width: 240, maxHeight: 320, overflow: "auto",
      background: "rgba(15,23,42,0.95)", backdropFilter: "blur(12px)",
      borderRadius: 12, padding: 12,
      boxShadow: "0 8px 24px rgba(0,0,0,0.3)",
      border: "1px solid rgba(255,255,255,0.08)",
      fontSize: "0.72rem", color: "#e2e8f0",
    }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <span style={{ fontWeight: 700, fontSize: "0.78rem" }}>Print Preflight</span>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{
            background: scoreColor, color: "#fff", padding: "2px 8px",
            borderRadius: 10, fontWeight: 700, fontSize: "0.68rem",
          }}>
            {score}/100
          </span>
          {onToggle && (
            <button type="button" onClick={onToggle}
              style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer", fontSize: "0.9rem", padding: 0 }}>
              _
            </button>
          )}
        </div>
      </div>

      {/* Status label */}
      <div style={{
        textAlign: "center", padding: "4px 0", marginBottom: 8,
        color: scoreColor, fontWeight: 700, fontSize: "0.7rem",
      }}>
        {scoreLabel}
      </div>

      {/* Results list */}
      {results.length === 0 ? (
        <div style={{ textAlign: "center", color: "#16a34a", padding: "8px 0" }}>
          All checks passed
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {[...errors, ...warnings, ...infos].map((r, i) => (
            <div
              key={`${r.code}-${r.objectId ?? ""}-${i}`}
              onClick={() => r.objectId && onObjectClick?.(r.objectId)}
              style={{
                background: severityBg[r.severity] + "15",
                border: `1px solid ${severityColor[r.severity]}30`,
                borderRadius: 8, padding: "6px 8px",
                cursor: r.objectId ? "pointer" : "default",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 2 }}>
                <span style={{
                  width: 16, height: 16, borderRadius: "50%",
                  background: severityColor[r.severity],
                  color: "#fff", fontSize: "0.6rem", fontWeight: 700,
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  {severityIcon[r.severity]}
                </span>
                <span style={{ fontWeight: 600, color: severityColor[r.severity], fontSize: "0.68rem" }}>
                  {r.code.replace(/_/g, " ")}
                </span>
              </div>
              <div style={{ color: "#cbd5e1", fontSize: "0.65rem", lineHeight: 1.3 }}>
                {r.message}
              </div>
              {r.suggestion && (
                <div style={{ color: "#94a3b8", fontSize: "0.6rem", marginTop: 2, fontStyle: "italic" }}>
                  {r.suggestion}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Summary */}
      <div style={{
        display: "flex", justifyContent: "center", gap: 12, marginTop: 8,
        paddingTop: 8, borderTop: "1px solid rgba(255,255,255,0.08)",
        fontSize: "0.65rem", color: "#94a3b8",
      }}>
        {errors.length > 0 && <span style={{ color: "#ef4444" }}>{errors.length} error{errors.length > 1 ? "s" : ""}</span>}
        {warnings.length > 0 && <span style={{ color: "#f59e0b" }}>{warnings.length} warning{warnings.length > 1 ? "s" : ""}</span>}
        {infos.length > 0 && <span style={{ color: "#6366f1" }}>{infos.length} info</span>}
        {results.length === 0 && <span style={{ color: "#16a34a" }}>0 issues</span>}
      </div>
    </div>
  );
}
