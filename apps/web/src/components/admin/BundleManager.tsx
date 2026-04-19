/**
 * BundleManager — Main bundle management panel for admin templates.
 *
 * Combines BundleAssetUploader, BundlePreview, and BundleVersionManager
 * into a single cohesive admin workflow.
 */

import { useState, useEffect, useCallback } from "react";
import { API_BASE, authFetch } from "../../lib/api";
import { BundleAssetUploader } from "./BundleAssetUploader";
import { BundlePreview } from "./BundlePreview";
import { BundleVersionManager } from "./BundleVersionManager";

interface Color {
  id: string;
  colorName: string;
  hexCode: string;
}

interface Props {
  templateId: string;
  colors: Color[];
}

export function BundleManager({ templateId, colors }: Props) {
  const [bundleData, setBundleData] = useState<any>(null);
  const [versions, setVersions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"upload" | "preview" | "versions">("upload");

  const loadBundle = useCallback(async () => {
    try {
      const [bundleRes, versionsRes] = await Promise.all([
        authFetch(`${API_BASE}/admin/templates/${templateId}/bundle`),
        authFetch(`${API_BASE}/admin/templates/${templateId}/bundle/versions`),
      ]);

      if (bundleRes.ok) {
        setBundleData(await bundleRes.json());
      }
      if (versionsRes.ok) {
        const vData = await versionsRes.json();
        setVersions(vData.versions || []);
      }
    } catch {
      console.warn("[BundleManager] Failed to load bundle data");
    } finally {
      setLoading(false);
    }
  }, [templateId]);

  useEffect(() => { loadBundle(); }, [loadBundle]);

  if (loading) {
    return (
      <div style={{ padding: 24, textAlign: "center", color: "#94a3b8" }}>
        <div className="spinner" style={{ margin: "0 auto 12px" }} />
        Loading bundle data...
      </div>
    );
  }

  const assets = bundleData?.assets || [];
  const completeness = bundleData?.completeness || { views: {}, isPublishReady: false, missingRequired: [], missingOptional: [] };
  const currentVersion = bundleData?.template?.currentVersion || 0;
  const publishedAt = bundleData?.template?.publishedAt || null;

  const tabs = [
    { key: "upload" as const, label: "Source & Generate", icon: "🖼️" },
    { key: "preview" as const, label: "Preview", icon: "👁" },
    { key: "versions" as const, label: "Versions", icon: "📋" },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
        <span style={{ fontSize: "1.2rem" }}>🎨</span>
        <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, color: "#1e293b" }}>Mockup Bundle</h3>
        {currentVersion > 0 && (
          <span style={{
            padding: "2px 8px", borderRadius: 12, fontSize: "0.7rem", fontWeight: 700,
            background: "#dcfce7", color: "#166534",
          }}>
            v{currentVersion}
          </span>
        )}
        {/* Pre-populated link into the AI mockup wizard. Opens in the same tab
            and seeds ?template=<id> so the wizard skips the "which template?"
            prompt. Safe to ignore if admins prefer manual uploads. */}
        <a
          href={`/admin/ai-mockup-wizard?template=${encodeURIComponent(templateId)}`}
          style={{
            marginLeft: "auto", padding: "6px 12px", borderRadius: 10,
            background: "linear-gradient(135deg, #7b2cbf, #a855f7)",
            color: "#fff", fontSize: "0.78rem", fontWeight: 700,
            textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6,
          }}
        >
          ✨ Generate with AI
        </a>
      </div>

      {/* Tab bar */}
      <div style={{ display: "flex", gap: 4, borderBottom: "2px solid #e2e8f0", paddingBottom: 0 }}>
        {tabs.map(({ key, label, icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            style={{
              padding: "8px 16px", borderRadius: "8px 8px 0 0", fontSize: "0.82rem", fontWeight: 600,
              border: "none", cursor: "pointer",
              background: activeTab === key ? "#7b2cbf" : "transparent",
              color: activeTab === key ? "#fff" : "#64748b",
              borderBottom: activeTab === key ? "2px solid #7b2cbf" : "2px solid transparent",
              marginBottom: -2,
            }}
          >
            {icon} {label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === "upload" && (
        <BundleAssetUploader
          templateId={templateId}
          assets={assets}
          onAssetChange={loadBundle}
        />
      )}

      {activeTab === "preview" && (
        <BundlePreview
          templateId={templateId}
          assets={assets}
          colors={colors}
        />
      )}

      {activeTab === "versions" && (
        <BundleVersionManager
          templateId={templateId}
          currentVersion={currentVersion}
          publishedAt={publishedAt}
          completeness={completeness}
          versions={versions}
          onPublish={loadBundle}
        />
      )}
    </div>
  );
}
