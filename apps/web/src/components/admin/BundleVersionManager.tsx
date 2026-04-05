/**
 * BundleVersionManager — Version history + publish controls.
 *
 * Shows current version, publish readiness, publish button,
 * and version history with timestamps.
 */

import { useState, useCallback } from "react";
import { API_BASE, authFetch } from "../../lib/api";

interface ViewCompleteness {
  viewName: string;
  hasSource: boolean;
  hasPrintMask: boolean;
  hasAlphaMask: boolean;
  hasShadow: boolean;
  hasHighlight: boolean;
  hasDisplacement: boolean;
  isComplete: boolean;
}

interface Completeness {
  templateId: string;
  views: Record<string, ViewCompleteness>;
  isPublishReady: boolean;
  missingRequired: string[];
  missingOptional: string[];
}

interface Version {
  id: string;
  version: number;
  status: string;
  notes?: string;
  created_by?: string;
  created_at: string;
  published_at: string;
}

interface Props {
  templateId: string;
  currentVersion: number;
  publishedAt: string | null;
  completeness: Completeness;
  versions: Version[];
  onPublish: () => void;
}

export function BundleVersionManager({ templateId, currentVersion, publishedAt, completeness, versions, onPublish }: Props) {
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState("");
  const [publishSuccess, setPublishSuccess] = useState("");

  const handlePublish = useCallback(async () => {
    if (!completeness.isPublishReady) return;

    setPublishing(true);
    setPublishError("");
    setPublishSuccess("");

    try {
      const res = await authFetch(`${API_BASE}/admin/templates/${templateId}/bundle/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      const data = await res.json() as { ok?: boolean; version?: number; error?: string };
      if (!res.ok || !data.ok) {
        setPublishError(data.error || "Publish failed");
        return;
      }

      setPublishSuccess(`Version ${data.version} published successfully!`);
      onPublish();
    } catch {
      setPublishError("Network error during publish");
    } finally {
      setPublishing(false);
    }
  }, [templateId, completeness.isPublishReady, onPublish]);

  const readinessColor = completeness.isPublishReady ? "#10b981" : "#f59e0b";
  const readinessLabel = completeness.isPublishReady ? "Ready to Publish" : "Not Ready";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Current version status */}
      <div style={{
        display: "flex", alignItems: "center", gap: 12, padding: "12px 16px",
        background: "#f8fafc", borderRadius: 10, border: "1px solid #e2e8f0",
      }}>
        <div style={{ fontSize: "2rem", fontWeight: 800, color: "#7b2cbf" }}>v{currentVersion}</div>
        <div>
          <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "#1e293b" }}>Current Version</div>
          <div style={{ fontSize: "0.75rem", color: "#64748b" }}>
            {publishedAt ? `Published ${new Date(publishedAt).toLocaleDateString("en-ZA")}` : "Not yet published"}
          </div>
        </div>
        <div style={{
          marginLeft: "auto", padding: "4px 10px", borderRadius: 20,
          fontSize: "0.7rem", fontWeight: 700, textTransform: "uppercase",
          background: `${readinessColor}15`, color: readinessColor, border: `1px solid ${readinessColor}30`,
        }}>
          {readinessLabel}
        </div>
      </div>

      {/* Completeness details */}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {completeness.missingRequired.length > 0 && (
          <div style={{ fontSize: "0.8rem", color: "#dc2626" }}>
            <strong>Missing (required):</strong> {completeness.missingRequired.join(", ")}
          </div>
        )}
        {completeness.missingOptional.length > 0 && (
          <div style={{ fontSize: "0.8rem", color: "#f59e0b" }}>
            <strong>Missing (optional):</strong> {completeness.missingOptional.join(", ")}
          </div>
        )}

        {/* Per-view status */}
        {Object.entries(completeness.views).map(([viewName, vc]) => (
          <div key={viewName} style={{ display: "flex", gap: 8, fontSize: "0.75rem", alignItems: "center" }}>
            <span style={{ fontWeight: 600, textTransform: "capitalize", minWidth: 50 }}>{viewName}:</span>
            {[
              { key: "Source", has: vc.hasSource, required: true },
              { key: "Print Mask", has: vc.hasPrintMask, required: true },
              { key: "Alpha", has: vc.hasAlphaMask, required: false },
              { key: "Shadow", has: vc.hasShadow, required: false },
              { key: "Highlight", has: vc.hasHighlight, required: false },
              { key: "Displacement", has: vc.hasDisplacement, required: false },
            ].map(({ key, has, required }) => (
              <span key={key} style={{
                padding: "1px 6px", borderRadius: 4, fontSize: "0.65rem",
                background: has ? "#dcfce7" : required ? "#fee2e2" : "#f3f4f6",
                color: has ? "#166534" : required ? "#991b1b" : "#6b7280",
              }}>
                {has ? "✓" : "✗"} {key}
              </span>
            ))}
          </div>
        ))}
      </div>

      {/* Publish button */}
      <div>
        {publishError && (
          <div style={{ background: "#fef2f2", border: "1px solid #fca5a5", borderRadius: 8, padding: "8px 12px", marginBottom: 8, color: "#dc2626", fontSize: "0.82rem" }}>
            {publishError}
          </div>
        )}
        {publishSuccess && (
          <div style={{ background: "#f0fdf4", border: "1px solid #86efac", borderRadius: 8, padding: "8px 12px", marginBottom: 8, color: "#166534", fontSize: "0.82rem" }}>
            {publishSuccess}
          </div>
        )}

        <button
          type="button"
          onClick={handlePublish}
          disabled={!completeness.isPublishReady || publishing}
          style={{
            padding: "10px 24px", borderRadius: 10, fontSize: "0.9rem", fontWeight: 700,
            border: "none", cursor: completeness.isPublishReady ? "pointer" : "not-allowed",
            background: completeness.isPublishReady ? "linear-gradient(135deg, #7b2cbf, #6366f1)" : "#d1d5db",
            color: completeness.isPublishReady ? "#fff" : "#9ca3af",
            opacity: publishing ? 0.7 : 1,
          }}
        >
          {publishing ? "Publishing..." : `Publish as v${currentVersion + 1}`}
        </button>
      </div>

      {/* Version history */}
      {versions.length > 0 && (
        <div>
          <h4 style={{ margin: "0 0 8px", fontSize: "0.9rem", fontWeight: 600, color: "#1e293b" }}>Version History</h4>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {versions.map((v) => (
              <div key={v.id} style={{
                display: "flex", alignItems: "center", gap: 10,
                padding: "8px 12px", background: "#f8fafc", borderRadius: 8,
                border: "1px solid #e2e8f0", fontSize: "0.8rem",
              }}>
                <span style={{ fontWeight: 700, color: "#7b2cbf" }}>v{v.version}</span>
                <span style={{ color: "#64748b" }}>
                  {new Date(v.published_at).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                </span>
                <span style={{
                  marginLeft: "auto", padding: "2px 8px", borderRadius: 4,
                  fontSize: "0.65rem", fontWeight: 600, textTransform: "uppercase",
                  background: v.status === "published" ? "#dcfce7" : "#f3f4f6",
                  color: v.status === "published" ? "#166534" : "#6b7280",
                }}>
                  {v.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
