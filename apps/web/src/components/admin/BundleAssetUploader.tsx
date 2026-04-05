/**
 * BundleAssetUploader — Source upload + auto-generate workflow.
 *
 * Default flow:
 * 1. Upload source garment image (or generate via AI)
 * 2. Click "Generate Bundle" → client derives technical layers
 * 3. Review results
 * 4. Optionally override individual layers (advanced mode)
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

const VIEWS = ["front", "back"] as const;
const DERIVED_LAYERS = ["print_mask", "alpha_mask", "shadow", "highlight", "displacement"] as const;

export function BundleAssetUploader({ templateId, assets, onAssetChange }: Props) {
  const [uploading, setUploading] = useState<string | null>(null);
  const [generating, setGenerating] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [showOverrides, setShowOverrides] = useState(false);

  const getAsset = useCallback((viewName: string, assetType: string): BundleAsset | undefined => {
    return assets.find((a) => a.view_name === viewName && a.asset_type === assetType);
  }, [assets]);

  const handleUploadSource = useCallback(async (file: File, viewName: string) => {
    setUploading(viewName);
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("view_name", viewName);
      formData.append("asset_type", "source");
      const res = await authFetch(`${API_BASE}/admin/templates/${templateId}/bundle/assets`, { method: "POST", body: formData });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError((data as { error?: string }).error || "Upload failed");
        return;
      }
      onAssetChange();
    } catch { setError("Network error"); } finally { setUploading(null); }
  }, [templateId, onAssetChange]);

  const handleGenerateBundle = useCallback(async (viewName: string) => {
    setGenerating(viewName);
    setError("");
    try {
      // Step 1: Create generation job
      const jobRes = await authFetch(`${API_BASE}/admin/templates/${templateId}/bundle/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ viewName }),
      });
      const jobData = await jobRes.json() as { ok?: boolean; jobId?: string; sourceR2Key?: string; error?: string };
      if (!jobRes.ok || !jobData.jobId) {
        setError(jobData.error || "Failed to start generation.");
        return;
      }

      // Step 2: Load source image and derive layers client-side
      const sourceUrl = `${API_BASE}/bundle-assets/${jobData.sourceR2Key}`;
      const img = await loadImage(sourceUrl);
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

      // Derive alpha mask
      const alphaMask = deriveAlphaMask(imageData);
      await uploadDerivedLayer(templateId, jobData.jobId!, "alpha_mask", alphaMask);

      // Derive print mask
      const printMask = derivePrintMask(imageData);
      await uploadDerivedLayer(templateId, jobData.jobId!, "print_mask", printMask);

      // Derive shadow layer
      const shadow = deriveShadowLayer(imageData);
      await uploadDerivedLayer(templateId, jobData.jobId!, "shadow", shadow);

      // Derive highlight layer
      const highlight = deriveHighlightLayer(imageData);
      await uploadDerivedLayer(templateId, jobData.jobId!, "highlight", highlight);

      // Step 3: Mark job complete
      await authFetch(`${API_BASE}/admin/templates/${templateId}/bundle/generate/${jobData.jobId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      onAssetChange();
    } catch (err) {
      setError(`Generation failed: ${(err as Error).message}`);
    } finally {
      setGenerating(null);
    }
  }, [templateId, onAssetChange]);

  const handleOverrideUpload = useCallback(async (file: File, viewName: string, assetType: string) => {
    setUploading(`${viewName}-${assetType}`);
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("view_name", viewName);
      formData.append("asset_type", assetType);
      const res = await authFetch(`${API_BASE}/admin/templates/${templateId}/bundle/assets`, { method: "POST", body: formData });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError((data as { error?: string }).error || "Upload failed");
        return;
      }
      onAssetChange();
    } catch { setError("Network error"); } finally { setUploading(null); }
  }, [templateId, onAssetChange]);

  return (
    <div>
      {error && (
        <div style={{ background: "#fef2f2", border: "1px solid #fca5a5", borderRadius: 8, padding: "8px 12px", marginBottom: 16, color: "#dc2626", fontSize: "0.85rem" }}>
          {error}
        </div>
      )}

      {/* Primary flow: Source upload + Generate per view */}
      {VIEWS.map((viewName) => {
        const source = getAsset(viewName, "source");
        const sourceUrl = source ? `${API_BASE}/bundle-assets/${source.r2_key}` : null;
        const isUploading = uploading === viewName;
        const isGenerating = generating === viewName;
        const hasAllDerived = DERIVED_LAYERS.every((t) => getAsset(viewName, t));

        return (
          <div key={viewName} style={{
            marginBottom: 20, border: "1px solid #e2e8f0", borderRadius: 12, padding: 16,
            background: source ? "#fafffe" : "#fafafa",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h4 style={{ margin: 0, fontSize: "1rem", fontWeight: 700, textTransform: "capitalize" }}>
                {viewName} View
                {source && <span style={{ marginLeft: 8, fontSize: "0.7rem", color: "#10b981" }}>✓ Source uploaded</span>}
                {hasAllDerived && <span style={{ marginLeft: 8, fontSize: "0.7rem", color: "#7b2cbf" }}>✓ Bundle generated</span>}
              </h4>
            </div>

            <div style={{ display: "flex", gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
              {/* Source image */}
              <div style={{ textAlign: "center" }}>
                {sourceUrl ? (
                  <img src={sourceUrl} alt={`${viewName} source`} style={{ width: 120, height: 140, objectFit: "contain", borderRadius: 8, background: "#e5e7eb" }} crossOrigin="anonymous" />
                ) : (
                  <div style={{ width: 120, height: 140, borderRadius: 8, background: "#f1f5f9", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "2.5rem", opacity: 0.3 }}>
                    👕
                  </div>
                )}
                <label style={{
                  display: "inline-block", marginTop: 8, fontSize: "0.78rem", fontWeight: 600,
                  padding: "6px 14px", borderRadius: 8, cursor: "pointer",
                  background: source ? "#e0e7ff" : "#7b2cbf",
                  color: source ? "#4338ca" : "#fff",
                }}>
                  {isUploading ? "Uploading..." : source ? "Replace Source" : "Upload Source"}
                  <input type="file" accept="image/png" style={{ display: "none" }} disabled={isUploading}
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUploadSource(f, viewName); e.target.value = ""; }}
                  />
                </label>
              </div>

              {/* Generate bundle button */}
              {source && (
                <div style={{ display: "flex", flexDirection: "column", gap: 8, justifyContent: "center", minHeight: 140 }}>
                  <button
                    type="button"
                    onClick={() => handleGenerateBundle(viewName)}
                    disabled={isGenerating}
                    style={{
                      padding: "10px 20px", borderRadius: 10, fontSize: "0.9rem", fontWeight: 700,
                      border: "none", cursor: isGenerating ? "wait" : "pointer",
                      background: "linear-gradient(135deg, #7b2cbf, #6366f1)", color: "#fff",
                      opacity: isGenerating ? 0.7 : 1,
                    }}
                  >
                    {isGenerating ? "Generating layers..." : hasAllDerived ? "Regenerate Bundle" : "Generate Bundle"}
                  </button>
                  <div style={{ fontSize: "0.7rem", color: "#94a3b8", maxWidth: 200 }}>
                    Auto-derives: alpha mask, print mask, shadow, highlight from source image
                  </div>

                  {/* Derived layer status */}
                  <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                    {DERIVED_LAYERS.map((t) => {
                      const has = !!getAsset(viewName, t);
                      return (
                        <span key={t} style={{
                          fontSize: "0.6rem", padding: "2px 6px", borderRadius: 4,
                          background: has ? "#dcfce7" : "#f3f4f6",
                          color: has ? "#166534" : "#9ca3af",
                        }}>
                          {has ? "✓" : "✗"} {t.replace("_", " ")}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* Advanced: Manual layer overrides (collapsed by default) */}
      <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: 12, marginTop: 8 }}>
        <button type="button" onClick={() => setShowOverrides(!showOverrides)} style={{
          background: "none", border: "none", cursor: "pointer", fontSize: "0.8rem",
          color: "#64748b", fontWeight: 600, display: "flex", alignItems: "center", gap: 4,
        }}>
          <span style={{ transform: showOverrides ? "rotate(90deg)" : "rotate(0)", transition: "0.2s" }}>▶</span>
          Advanced: Override Individual Layers
        </button>

        {showOverrides && (
          <div style={{ marginTop: 12 }}>
            <p style={{ fontSize: "0.75rem", color: "#94a3b8", marginBottom: 12 }}>
              Override auto-generated layers with custom assets. Only use this if the auto-derived layers need manual correction.
            </p>
            {VIEWS.map((viewName) => (
              <div key={viewName} style={{ marginBottom: 16 }}>
                <div style={{ fontSize: "0.8rem", fontWeight: 600, textTransform: "capitalize", marginBottom: 6 }}>{viewName}</div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {DERIVED_LAYERS.map((assetType) => {
                    const asset = getAsset(viewName, assetType);
                    return (
                      <label key={assetType} style={{
                        fontSize: "0.7rem", padding: "4px 10px", borderRadius: 6, cursor: "pointer",
                        background: asset ? "#e0e7ff" : "#f8fafc", border: "1px solid #e2e8f0",
                        color: asset ? "#4338ca" : "#6b7280",
                      }}>
                        {uploading === `${viewName}-${assetType}` ? "..." : asset ? `✓ ${assetType.replace("_", " ")}` : assetType.replace("_", " ")}
                        <input type="file" accept="image/png" style={{ display: "none" }}
                          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleOverrideUpload(f, viewName, assetType); e.target.value = ""; }}
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Client-side image derivation helpers                               */
/* ------------------------------------------------------------------ */

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image"));
    img.src = url;
  });
}

async function uploadDerivedLayer(templateId: string, jobId: string, assetType: string, canvas: HTMLCanvasElement): Promise<void> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => b ? resolve(b) : reject(new Error("Canvas to blob failed")), "image/png", 1.0);
  });
  const formData = new FormData();
  formData.append("file", blob, `${assetType}.png`);
  formData.append("asset_type", assetType);
  await authFetch(`${API_BASE}/admin/templates/${templateId}/bundle/generate/${jobId}/upload-derived`, { method: "POST", body: formData });
}

/** Derive alpha mask: white garment silhouette on black background */
function deriveAlphaMask(imageData: ImageData): HTMLCanvasElement {
  const { width, height, data } = imageData;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const output = ctx.createImageData(width, height);
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    const val = alpha > 20 ? 255 : 0;
    output.data[i] = val;
    output.data[i + 1] = val;
    output.data[i + 2] = val;
    output.data[i + 3] = 255;
  }
  ctx.putImageData(output, 0, 0);
  return canvas;
}

/** Derive print mask: conservative torso region in white on black */
function derivePrintMask(imageData: ImageData): HTMLCanvasElement {
  const { width, height, data } = imageData;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  // Find garment bounds
  let minX = width, maxX = 0, minY = height, maxY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 30) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Inset for print area (exclude sleeves, collar, hem)
  const gw = maxX - minX;
  const gh = maxY - minY;
  const px = minX + Math.round(gw * 0.18);
  const py = minY + Math.round(gh * 0.12);
  const pw = Math.round(gw * 0.64);
  const ph = Math.round(gh * 0.70);

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#ffffff";
  // Rounded rectangle for smoother edges
  const r = Math.round(pw * 0.05);
  ctx.beginPath();
  ctx.moveTo(px + r, py);
  ctx.lineTo(px + pw - r, py);
  ctx.quadraticCurveTo(px + pw, py, px + pw, py + r);
  ctx.lineTo(px + pw, py + ph - r);
  ctx.quadraticCurveTo(px + pw, py + ph, px + pw - r, py + ph);
  ctx.lineTo(px + r, py + ph);
  ctx.quadraticCurveTo(px, py + ph, px, py + ph - r);
  ctx.lineTo(px, py + r);
  ctx.quadraticCurveTo(px, py, px + r, py);
  ctx.fill();

  return canvas;
}

/** Derive shadow layer: extract darker wrinkle areas */
function deriveShadowLayer(imageData: ImageData): HTMLCanvasElement {
  const { width, height, data } = imageData;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const output = ctx.createImageData(width, height);

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
    if (a < 20) { output.data[i + 3] = 0; continue; }
    const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
    // Shadow = darker areas below midpoint
    const shadowAlpha = lum < 0.5 ? Math.round((0.5 - lum) * 2 * 80) : 0;
    output.data[i] = 0;
    output.data[i + 1] = 0;
    output.data[i + 2] = 0;
    output.data[i + 3] = shadowAlpha;
  }
  ctx.putImageData(output, 0, 0);
  return canvas;
}

/** Derive highlight layer: extract brighter fold areas */
function deriveHighlightLayer(imageData: ImageData): HTMLCanvasElement {
  const { width, height, data } = imageData;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const output = ctx.createImageData(width, height);

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
    if (a < 20) { output.data[i + 3] = 0; continue; }
    const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
    // Highlight = brighter areas above midpoint
    const highlightAlpha = lum > 0.6 ? Math.round((lum - 0.6) * 2.5 * 80) : 0;
    output.data[i] = 255;
    output.data[i + 1] = 255;
    output.data[i + 2] = 255;
    output.data[i + 3] = highlightAlpha;
  }
  ctx.putImageData(output, 0, 0);
  return canvas;
}
