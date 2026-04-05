/**
 * BundlePreview — Live composite preview using BundleCompositor.
 *
 * Shows the bundle layers composited together with:
 * - Color selector (from template's fabric palette)
 * - View toggle (front/back)
 * - Layer visibility toggles for debugging
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { API_BASE } from "../../lib/api";

interface BundleAsset {
  id: string;
  view_name: string;
  asset_type: string;
  r2_key: string;
}

interface Color {
  id: string;
  colorName: string;
  hexCode: string;
}

interface Props {
  templateId: string;
  assets: BundleAsset[];
  colors: Color[];
}

export function BundlePreview({ templateId, assets, colors }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [selectedView, setSelectedView] = useState<"front" | "back">("front");
  const [selectedColor, setSelectedColor] = useState(colors[0]?.hexCode || "#1A1A1A");
  const [showShadow, setShowShadow] = useState(true);
  const [showHighlight, setShowHighlight] = useState(true);
  const [showDisplacement, setShowDisplacement] = useState(true);
  const [loading, setLoading] = useState(false);

  const getAssetUrl = useCallback((viewName: string, assetType: string): string | null => {
    const asset = assets.find((a) => a.view_name === viewName && a.asset_type === assetType);
    return asset ? `${API_BASE}/bundle-assets/${asset.r2_key}` : null;
  }, [assets]);

  // Render composite preview
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const sourceUrl = getAssetUrl(selectedView, "source");
    if (!sourceUrl) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        canvas.width = 500;
        canvas.height = 600;
        ctx.fillStyle = "#f1f5f9";
        ctx.fillRect(0, 0, 500, 600);
        ctx.fillStyle = "#94a3b8";
        ctx.font = "14px Inter, system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`No ${selectedView} source image uploaded`, 250, 300);
      }
      return;
    }

    setLoading(true);

    // Load images and composite
    const loadAndComposite = async () => {
      try {
        const sourceImg = await loadImg(sourceUrl);
        canvas.width = sourceImg.width;
        canvas.height = sourceImg.height;
        const ctx = canvas.getContext("2d")!;

        // Step 1: Source
        ctx.drawImage(sourceImg, 0, 0);

        // Step 2: Color tint
        if (selectedColor) {
          ctx.globalCompositeOperation = "multiply";
          ctx.fillStyle = selectedColor;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.globalCompositeOperation = "destination-in";
          ctx.drawImage(sourceImg, 0, 0);
          ctx.globalCompositeOperation = "source-over";
        }

        // Step 3: Displacement
        if (showDisplacement) {
          const dispUrl = getAssetUrl(selectedView, "displacement");
          if (dispUrl) {
            const dispImg = await loadImg(dispUrl).catch(() => null);
            if (dispImg) {
              ctx.globalCompositeOperation = "multiply";
              ctx.globalAlpha = 0.3;
              ctx.drawImage(dispImg, 0, 0, canvas.width, canvas.height);
              ctx.globalCompositeOperation = "soft-light";
              ctx.globalAlpha = 0.2;
              ctx.drawImage(dispImg, 0, 0, canvas.width, canvas.height);
              ctx.globalCompositeOperation = "source-over";
              ctx.globalAlpha = 1;
            }
          }
        }

        // Step 4: Shadow
        if (showShadow) {
          const shadowUrl = getAssetUrl(selectedView, "shadow");
          if (shadowUrl) {
            const shadowImg = await loadImg(shadowUrl).catch(() => null);
            if (shadowImg) {
              ctx.globalCompositeOperation = "multiply";
              ctx.globalAlpha = 0.3;
              ctx.drawImage(shadowImg, 0, 0, canvas.width, canvas.height);
              ctx.globalCompositeOperation = "source-over";
              ctx.globalAlpha = 1;
            }
          }
        }

        // Step 5: Highlight
        if (showHighlight) {
          const highlightUrl = getAssetUrl(selectedView, "highlight");
          if (highlightUrl) {
            const highlightImg = await loadImg(highlightUrl).catch(() => null);
            if (highlightImg) {
              ctx.globalCompositeOperation = "screen";
              ctx.globalAlpha = 0.25;
              ctx.drawImage(highlightImg, 0, 0, canvas.width, canvas.height);
              ctx.globalCompositeOperation = "source-over";
              ctx.globalAlpha = 1;
            }
          }
        }

        // Step 6: Alpha mask
        const alphaUrl = getAssetUrl(selectedView, "alpha_mask");
        if (alphaUrl) {
          const alphaImg = await loadImg(alphaUrl).catch(() => null);
          if (alphaImg) {
            ctx.globalCompositeOperation = "destination-in";
            ctx.drawImage(alphaImg, 0, 0, canvas.width, canvas.height);
            ctx.globalCompositeOperation = "source-over";
          }
        }
      } catch (err) {
        console.warn("[BundlePreview] Render error:", err);
      } finally {
        setLoading(false);
      }
    };

    loadAndComposite();
  }, [selectedView, selectedColor, showShadow, showHighlight, showDisplacement, getAssetUrl]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* View toggle */}
      <div style={{ display: "flex", gap: 6 }}>
        {(["front", "back"] as const).map((view) => (
          <button
            key={view}
            type="button"
            onClick={() => setSelectedView(view)}
            style={{
              padding: "6px 16px", borderRadius: 8, fontSize: "0.8rem", fontWeight: 600,
              border: selectedView === view ? "2px solid #7b2cbf" : "1px solid #e5e7eb",
              background: selectedView === view ? "#f3e8ff" : "#fff",
              color: selectedView === view ? "#7b2cbf" : "#6b7280",
              cursor: "pointer", textTransform: "capitalize",
            }}
          >
            {view}
          </button>
        ))}
      </div>

      {/* Color selector */}
      {colors.length > 0 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {colors.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedColor(c.hexCode)}
              title={c.colorName}
              style={{
                width: 28, height: 28, borderRadius: "50%", background: c.hexCode,
                border: selectedColor === c.hexCode ? "3px solid #7b2cbf" : `2px solid ${c.hexCode === "#FFFFFF" ? "#d1d5db" : "rgba(0,0,0,0.1)"}`,
                cursor: "pointer", outline: selectedColor === c.hexCode ? "2px solid #d8b4fe" : "none",
                outlineOffset: 2,
              }}
            />
          ))}
        </div>
      )}

      {/* Layer toggles */}
      <div style={{ display: "flex", gap: 12, fontSize: "0.75rem", color: "#6b7280" }}>
        <label style={{ display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
          <input type="checkbox" checked={showShadow} onChange={(e) => setShowShadow(e.target.checked)} />
          Shadow
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
          <input type="checkbox" checked={showHighlight} onChange={(e) => setShowHighlight(e.target.checked)} />
          Highlight
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
          <input type="checkbox" checked={showDisplacement} onChange={(e) => setShowDisplacement(e.target.checked)} />
          Displacement
        </label>
      </div>

      {/* Canvas preview */}
      <div style={{ position: "relative", background: "#e5e7eb", borderRadius: 12, overflow: "hidden", maxWidth: 400 }}>
        {loading && (
          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(255,255,255,0.7)", zIndex: 1 }}>
            <div className="spinner" />
          </div>
        )}
        <canvas
          ref={canvasRef}
          style={{ width: "100%", height: "auto", display: "block" }}
        />
      </div>
    </div>
  );
}

function loadImg(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load: ${url}`));
    img.src = url;
  });
}
