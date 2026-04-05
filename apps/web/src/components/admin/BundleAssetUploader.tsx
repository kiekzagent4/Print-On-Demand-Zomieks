/**
 * BundleAssetUploader — Grid of upload zones for bundle layer assets.
 *
 * Shows one upload zone per layer type per view (front/back).
 * Required layers (source, print_mask) show "Required" badge.
 * Optional layers (alpha_mask, shadow, highlight, displacement) show "Optional".
 */

import { useState, useCallback } from "react";
import { API_BASE, authFetch } from "../../lib/api";

interface BundleAsset {
  id: string;
  view_name: string;
  asset_type: string;
  r2_key: string;
  file_size?: number;
  created_at: string;
}

interface Props {
  templateId: string;
  assets: BundleAsset[];
  onAssetChange: () => void;
}

const LAYER_TYPES = [
  { type: "source", label: "Source Garment", required: true, description: "Blank garment PNG with transparent background" },
  { type: "print_mask", label: "Print Mask", required: true, description: "White printable area on black background" },
  { type: "alpha_mask", label: "Alpha Mask", required: false, description: "Garment silhouette for background removal" },
  { type: "shadow", label: "Shadow Layer", required: false, description: "Dark areas for depth/wrinkle shadows" },
  { type: "highlight", label: "Highlight Layer", required: false, description: "Bright areas for fold highlights" },
  { type: "displacement", label: "Displacement Map", required: false, description: "Grayscale wrinkle/fold texture" },
] as const;

const VIEWS = ["front", "back"] as const;

export function BundleAssetUploader({ templateId, assets, onAssetChange }: Props) {
  const [uploading, setUploading] = useState<string | null>(null);
  const [error, setError] = useState("");

  const getAsset = useCallback((viewName: string, assetType: string): BundleAsset | undefined => {
    return assets.find((a) => a.view_name === viewName && a.asset_type === assetType);
  }, [assets]);

  const handleUpload = useCallback(async (file: File, viewName: string, assetType: string) => {
    const key = `${viewName}-${assetType}`;
    setUploading(key);
    setError("");

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("view_name", viewName);
      formData.append("asset_type", assetType);

      const res = await authFetch(`${API_BASE}/admin/templates/${templateId}/bundle/assets`, {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({ error: "Upload failed" }));
        setError((data as { error?: string }).error || "Upload failed");
        return;
      }

      onAssetChange();
    } catch {
      setError("Network error during upload");
    } finally {
      setUploading(null);
    }
  }, [templateId, onAssetChange]);

  const handleDelete = useCallback(async (assetId: string) => {
    try {
      const res = await authFetch(`${API_BASE}/admin/templates/${templateId}/bundle/assets/${assetId}`, {
        method: "DELETE",
      });
      if (res.ok) onAssetChange();
    } catch { /* ignore */ }
  }, [templateId, onAssetChange]);

  return (
    <div>
      {error && (
        <div style={{ background: "#fef2f2", border: "1px solid #fca5a5", borderRadius: 8, padding: "8px 12px", marginBottom: 16, color: "#dc2626", fontSize: "0.85rem" }}>
          {error}
        </div>
      )}

      {VIEWS.map((viewName) => (
        <div key={viewName} style={{ marginBottom: 24 }}>
          <h4 style={{ margin: "0 0 12px", fontSize: "1rem", fontWeight: 700, textTransform: "capitalize", color: "#1e293b" }}>
            {viewName} View
          </h4>

          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
            gap: 12,
          }}>
            {LAYER_TYPES.map(({ type, label, required, description }) => {
              const asset = getAsset(viewName, type);
              const isUploading = uploading === `${viewName}-${type}`;
              const assetUrl = asset ? `${API_BASE}/bundle-assets/${asset.r2_key}` : null;

              return (
                <div
                  key={type}
                  style={{
                    border: asset ? "2px solid #10b981" : required ? "2px dashed #f59e0b" : "2px dashed #d1d5db",
                    borderRadius: 12,
                    padding: 12,
                    textAlign: "center",
                    background: asset ? "#f0fdf4" : "#fafafa",
                    position: "relative",
                    minHeight: 160,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  {/* Badge */}
                  <div style={{
                    position: "absolute", top: 6, right: 6,
                    fontSize: "0.6rem", fontWeight: 700, textTransform: "uppercase",
                    padding: "2px 6px", borderRadius: 4,
                    background: required ? "#fef3c7" : "#f3f4f6",
                    color: required ? "#92400e" : "#6b7280",
                  }}>
                    {required ? "Required" : "Optional"}
                  </div>

                  {/* Thumbnail */}
                  {asset && assetUrl && (
                    <img
                      src={assetUrl}
                      alt={label}
                      style={{ width: 64, height: 64, objectFit: "contain", borderRadius: 6, background: "#e5e7eb" }}
                      crossOrigin="anonymous"
                    />
                  )}

                  {!asset && (
                    <div style={{ fontSize: "2rem", opacity: 0.3 }}>
                      {type === "source" ? "👕" : type === "shadow" ? "🌑" : type === "highlight" ? "☀️" : "🖼️"}
                    </div>
                  )}

                  <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "#374151" }}>{label}</div>
                  <div style={{ fontSize: "0.65rem", color: "#9ca3af", lineHeight: 1.3 }}>{description}</div>

                  {/* Upload / Replace / Delete buttons */}
                  <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
                    <label style={{
                      fontSize: "0.7rem", fontWeight: 600, cursor: "pointer",
                      padding: "4px 10px", borderRadius: 6,
                      background: asset ? "#e0e7ff" : "#7b2cbf",
                      color: asset ? "#4338ca" : "#fff",
                    }}>
                      {isUploading ? "..." : asset ? "Replace" : "Upload"}
                      <input
                        type="file"
                        accept="image/png,image/jpeg"
                        style={{ display: "none" }}
                        disabled={isUploading}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleUpload(file, viewName, type);
                          e.target.value = "";
                        }}
                      />
                    </label>

                    {asset && (
                      <button
                        type="button"
                        onClick={() => handleDelete(asset.id)}
                        style={{
                          fontSize: "0.7rem", fontWeight: 600, cursor: "pointer",
                          padding: "4px 8px", borderRadius: 6,
                          background: "#fee2e2", color: "#dc2626", border: "none",
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </div>

                  {/* File size */}
                  {asset?.file_size && (
                    <div style={{ fontSize: "0.6rem", color: "#9ca3af" }}>
                      {(asset.file_size / 1024).toFixed(0)} KB
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
