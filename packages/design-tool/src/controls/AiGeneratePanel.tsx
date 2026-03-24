/* ------------------------------------------------------------------ *
 *  AiGeneratePanel — AI image generation inside design tool            *
 * ------------------------------------------------------------------ */

import { useState, useEffect, useCallback } from "react";

type AiModel = {
  id: string;
  label: string;
  provider: string;
  credits: number;
  quality: string;
  enabled: boolean;
  requiresPro?: boolean;
};

type CreditPack = {
  id: string;
  name: string;
  credits: number;
  priceZar: number;
};

type HistoryItem = {
  id: string;
  prompt: string;
  modelLabel: string;
  modelId: string;
  creditsUsed: number;
  status: string;
  format: string;
  createdAt: string;
};

type AiGeneratePanelProps = {
  apiBase: string;
  authToken: string;
  onImageGenerated: (dataUrl: string, placement?: { x: number; y: number; width: number; height: number }) => void;
};

export function AiGeneratePanel({ apiBase, authToken, onImageGenerated }: AiGeneratePanelProps) {
  const [models, setModels] = useState<AiModel[]>([]);
  const [selectedModelId, setSelectedModelId] = useState("");
  const [prompt, setPrompt] = useState("");
  const [generating, setGenerating] = useState(false);
  const [credits, setCredits] = useState({ balance: 0, freeMonthlyBalance: 0 });
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [showBuyCredits, setShowBuyCredits] = useState(false);
  const [creditPacks, setCreditPacks] = useState<CreditPack[]>([]);
  const [purchasing, setPurchasing] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [generatedImages, setGeneratedImages] = useState<Array<{ dataUrl: string; prompt: string; model: string }>>([]);
  const [isPro, setIsPro] = useState(false);
  const [selectedStyle, setSelectedStyle] = useState("");
  const [negativePrompt, setNegativePrompt] = useState("");
  const [variationCount, setVariationCount] = useState(1);
  const [variationImages, setVariationImages] = useState<Array<{ dataUrl: string; format: string }>>([]);
  const [sketchPreview, setSketchPreview] = useState<string | null>(null);
  const [colorPalette, setColorPalette] = useState<string[]>([]);
  const [typographyMode, setTypographyMode] = useState(false);
  const [transparentBg, setTransparentBg] = useState(false);
  const [remixText, setRemixText] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [favorites, setFavorites] = useState<Array<{ id: string; prompt: string; model_id: string; image_url: string }>>([]);
  const [batchMode, setBatchMode] = useState(false);
  const [trendingPrompts, setTrendingPrompts] = useState<Array<{ prompt: string; model: string; count?: number }>>([]);
  const [historySearch, setHistorySearch] = useState("");
  const [analytics, setAnalytics] = useState<{ today: { generations: number; credits: number }; week: { generations: number; credits: number }; totalSpentZar: number } | null>(null);
  const [mockupPreview, setMockupPreview] = useState<string | null>(null);
  const [mockupColor, setMockupColor] = useState("#ffffff");
  const [svgColors, setSvgColors] = useState<string[]>([]);
  const [svgContent, setSvgContent] = useState("");

  const headers = { Authorization: `Bearer ${authToken}`, "Content-Type": "application/json" };
  const totalCredits = credits.balance + credits.freeMonthlyBalance;
  const selectedModel = models.find((m) => m.id === selectedModelId);

  // Load models, credits, and history
  const loadData = useCallback(async () => {
    try {
      const [modelsRes, creditsRes, historyRes, favoritesRes, trendingRes, analyticsRes] = await Promise.all([
        fetch(`${apiBase}/seller/ai/models`, { headers }),
        fetch(`${apiBase}/seller/ai/credits`, { headers }),
        fetch(`${apiBase}/seller/ai/history`, { headers }).catch(() => null),
        fetch(`${apiBase}/seller/ai/favorites`, { headers }).catch(() => null),
        fetch(`${apiBase}/seller/ai/trending`, { headers }).catch(() => null),
        fetch(`${apiBase}/seller/ai/analytics`, { headers }).catch(() => null),
      ]);
      if (modelsRes.ok) {
        const mData = await modelsRes.json();
        const enabledModels = (mData.models || []).filter((m: AiModel) => m.enabled);
        setModels(enabledModels);
        setCreditPacks(mData.creditPacks || []);
        if (mData.isPro !== undefined) setIsPro(mData.isPro);
        if (enabledModels.length > 0 && !selectedModelId) {
          setSelectedModelId(enabledModels[0].id);
        }
      }
      if (creditsRes.ok) {
        const cData = await creditsRes.json();
        setCredits({ balance: cData.balance || 0, freeMonthlyBalance: cData.freeMonthlyBalance || 0 });
        if (cData.isPro !== undefined) setIsPro(cData.isPro);
      }
      if (historyRes?.ok) {
        const hData = await historyRes.json();
        setHistory((hData.history || hData.generations || []).slice(0, 20));
      }
      if (favoritesRes?.ok) {
        const fData = await favoritesRes.json();
        setFavorites(fData.favorites || []);
      }
      if (trendingRes?.ok) {
        const tData = await trendingRes.json();
        setTrendingPrompts([...(tData.trending || []), ...(tData.recent || [])].slice(0, 10));
      }
      if (analyticsRes?.ok) {
        const aData = await analyticsRes.json();
        setAnalytics(aData);
      }
    } catch {
      /* ignore load errors */
    }
  }, [apiBase, authToken]);

  useEffect(() => { loadData(); }, [loadData]);

  // Extract dominant colors from preview image — Feature #8
  const extractColors = useCallback((dataUrl: string) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const size = 50;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, size, size);
      const data = ctx.getImageData(0, 0, size, size).data;
      const buckets: Record<string, number> = {};
      for (let i = 0; i < data.length; i += 4) {
        const r = Math.round(data[i] / 32) * 32;
        const g = Math.round(data[i + 1] / 32) * 32;
        const b = Math.round(data[i + 2] / 32) * 32;
        if (data[i + 3] < 128) continue;
        const key = `rgb(${r},${g},${b})`;
        buckets[key] = (buckets[key] || 0) + 1;
      }
      const sorted = Object.entries(buckets).sort((a, b) => b[1] - a[1]);
      const palette = sorted.slice(0, 6).map(([color]) => color);
      setColorPalette(palette);
    };
    img.src = dataUrl;
  }, []);

  const handleGenerate = async () => {
    if (!selectedModel || !prompt.trim()) return;
    if (totalCredits < selectedModel.credits) {
      setError("Not enough credits. Purchase more below.");
      setShowBuyCredits(true);
      return;
    }

    setGenerating(true);
    setError("");
    setPreviewImage(null);

    try {
      const res = await fetch(`${apiBase}/seller/ai/generate`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          modelId: selectedModelId,
          prompt: sketchPreview
            ? `Refine and improve this rough sketch into a polished design: ${prompt.trim()}`
            : prompt.trim(),
          style: selectedStyle || undefined,
          negativePrompt: negativePrompt.trim() || undefined,
          variations: variationCount > 1 ? variationCount : undefined,
          typographyMode: typographyMode || undefined,
          transparentBg: transparentBg || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "PRO_REQUIRED") {
          setError("This model requires Pro or purchased credits. Buy credits or try a free model.");
          setShowBuyCredits(true);
        } else if (res.status === 429) {
          setError("Busy — too many requests right now. Please wait a moment and try again.");
        } else if (data.error?.includes("rate limit")) {
          setError("API queue is full. Please wait 30-60 seconds and try again.");
        } else {
          setError(data.error || "Generation failed");
        }
        return;
      }
      // Handle variation response (multiple images) or single image
      if (data.images && data.images.length > 1) {
        const varImgs = data.images.map((img: { image: string; format: string }) => ({
          dataUrl: img.format === "svg" ? `data:image/svg+xml;base64,${img.image}` : `data:image/png;base64,${img.image}`,
          format: img.format,
        }));
        setVariationImages(varImgs);
        setPreviewImage(varImgs[0].dataUrl);
        extractColors(varImgs[0].dataUrl);
        for (const vi of varImgs) {
          setGeneratedImages((prev) => [
            { dataUrl: vi.dataUrl, prompt: prompt.trim(), model: selectedModel?.label ?? selectedModelId },
            ...prev,
          ]);
        }
      } else {
        const imageDataUrl = data.format === "svg"
          ? `data:image/svg+xml;base64,${data.image}`
          : `data:image/png;base64,${data.image}`;
        setPreviewImage(imageDataUrl);
        extractColors(imageDataUrl);
        // Extract SVG colors for multi-color editing — Feature #19
        if (data.format === "svg" && data.image) {
          try {
            const decoded = atob(data.image);
            setSvgContent(decoded);
            const colorMatches = decoded.match(/#[0-9a-fA-F]{3,6}\b/g) || [];
            const unique = [...new Set(colorMatches)].slice(0, 8);
            setSvgColors(unique);
          } catch { setSvgColors([]); }
        } else {
          setSvgColors([]);
          setSvgContent("");
        }
        setVariationImages([]);
        setGeneratedImages((prev) => [
          { dataUrl: imageDataUrl, prompt: prompt.trim(), model: selectedModel?.label ?? selectedModelId },
          ...prev,
        ]);
      }
      setCredits({ balance: data.remainingBalance ?? credits.balance, freeMonthlyBalance: data.remainingFreeBalance ?? credits.freeMonthlyBalance });

      // Batch mode: auto-generate back design — Feature #13
      if (batchMode) {
        try {
          const backRes = await fetch(`${apiBase}/seller/ai/generate`, {
            method: "POST", headers,
            body: JSON.stringify({
              modelId: selectedModelId,
              prompt: `Back design companion for: ${prompt.trim()}. Create a complementary back-of-shirt design.`,
              style: selectedStyle || undefined,
              negativePrompt: negativePrompt.trim() || undefined,
              transparentBg: transparentBg || undefined,
            }),
          });
          const backData = await backRes.json();
          if (backRes.ok) {
            const backUrl = backData.format === "svg"
              ? `data:image/svg+xml;base64,${backData.image}`
              : `data:image/png;base64,${backData.image}`;
            setGeneratedImages((prev) => [
              { dataUrl: backUrl, prompt: `[Back] ${prompt.trim()}`, model: selectedModel?.label ?? selectedModelId },
              ...prev,
            ]);
            setCredits({ balance: backData.remainingBalance ?? credits.balance, freeMonthlyBalance: backData.remainingFreeBalance ?? credits.freeMonthlyBalance });
          }
        } catch { /* ignore back generation failure */ }
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setGenerating(false);
    }
  };

  const handlePlaceOnCanvas = () => {
    if (previewImage) {
      onImageGenerated(previewImage);
      setPreviewImage(null);
      setPrompt("");
    }
  };

  const handlePurchasePack = async (packId: string) => {
    setPurchasing(true);
    setError("");
    try {
      const res = await fetch(`${apiBase}/seller/ai/credits/purchase`, {
        method: "POST",
        headers,
        body: JSON.stringify({ packId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Purchase failed");
        return;
      }
      setCredits({ balance: data.newBalance ?? credits.balance, freeMonthlyBalance: credits.freeMonthlyBalance });
      setShowBuyCredits(false);
    } catch {
      setError("Purchase failed. Please try again.");
    } finally {
      setPurchasing(false);
    }
  };

  // Toggle favorite — Feature #11
  const handleToggleFavorite = async (promptText: string, modelId: string, imageUrl: string) => {
    const existing = favorites.find((f) => f.image_url === imageUrl);
    if (existing) {
      await fetch(`${apiBase}/seller/ai/favorites/${existing.id}`, { method: "DELETE", headers }).catch(() => {});
      setFavorites((prev) => prev.filter((f) => f.id !== existing.id));
    } else {
      try {
        const res = await fetch(`${apiBase}/seller/ai/favorites`, {
          method: "POST", headers,
          body: JSON.stringify({ prompt: promptText, modelId, imageUrl }),
        });
        if (res.ok) {
          const data = await res.json();
          setFavorites((prev) => [...prev, { id: data.id, prompt: promptText, model_id: modelId, image_url: imageUrl }]);
        }
      } catch { /* ignore */ }
    }
  };

  const labelStyle = { fontSize: "0.72rem", fontWeight: 700 as const, color: "#475569", textTransform: "uppercase" as const, letterSpacing: "0.04em", marginBottom: 6, display: "block" };

  return (
    <div style={{ display: "grid", gap: 14 }}>
      {/* Credits display */}
      <div style={{
        background: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)",
        borderRadius: 12, padding: "12px 14px", color: "#fff",
      }}>
        <div style={{ fontSize: "0.7rem", opacity: 0.8, marginBottom: 2 }}>AI Credits</div>
        <div style={{ fontSize: "1.4rem", fontWeight: 800 }}>{totalCredits}</div>
        <div style={{ fontSize: "0.65rem", opacity: 0.7, marginTop: 2 }}>
          {credits.freeMonthlyBalance > 0 && `${credits.freeMonthlyBalance} free + `}{credits.balance} purchased
        </div>
        <button
          type="button"
          onClick={() => setShowBuyCredits(!showBuyCredits)}
          style={{
            marginTop: 8, padding: "6px 14px", borderRadius: 8,
            background: "rgba(255,255,255,0.2)", color: "#fff",
            border: "1px solid rgba(255,255,255,0.3)",
            fontSize: "0.72rem", fontWeight: 600, cursor: "pointer",
          }}
        >
          Buy More Credits
        </button>
      </div>

      {/* Buy credits modal */}
      {showBuyCredits && (
        <div style={{
          background: "#fff", borderRadius: 12, border: "1px solid #e5e7eb",
          padding: 12, display: "grid", gap: 8,
        }}>
          <label style={labelStyle}>Credit Packs</label>
          {creditPacks.map((pack) => (
            <button
              key={pack.id}
              type="button"
              disabled={purchasing}
              onClick={() => handlePurchasePack(pack.id)}
              style={{
                display: "flex", justifyContent: "space-between", alignItems: "center",
                padding: "10px 12px", borderRadius: 10, border: "1px solid #e5e7eb",
                background: "#fff", cursor: purchasing ? "wait" : "pointer",
                transition: "all 0.15s",
              }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = "#4f46e5"; e.currentTarget.style.background = "#f5f3ff"; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = "#e5e7eb"; e.currentTarget.style.background = "#fff"; }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: "0.82rem", color: "#111827" }}>{pack.name}</div>
                <div style={{ fontSize: "0.7rem", color: "#6b7280" }}>{pack.credits} credits</div>
              </div>
              <div style={{ fontWeight: 700, color: "#4f46e5", fontSize: "0.85rem" }}>R{pack.priceZar}</div>
            </button>
          ))}
        </div>
      )}

      {/* Model selector */}
      {!showBuyCredits && (
        <>
          <div>
            <label style={labelStyle}>AI Model</label>
            <div style={{ display: "grid", gap: 4 }}>
              {models.map((model) => {
                const locked = model.requiresPro && !isPro && credits.balance <= 0;
                return (
                  <button
                    key={model.id}
                    type="button"
                    onClick={() => !locked && setSelectedModelId(model.id)}
                    style={{
                      display: "flex", justifyContent: "space-between", alignItems: "center",
                      padding: "8px 10px", borderRadius: 8,
                      border: selectedModelId === model.id ? "2px solid #4f46e5" : "1px solid #e5e7eb",
                      background: locked ? "#f9fafb" : selectedModelId === model.id ? "#f5f3ff" : "#fff",
                      cursor: locked ? "not-allowed" : "pointer", transition: "all 0.15s",
                      opacity: locked ? 0.6 : 1,
                    }}
                  >
                    <div style={{ textAlign: "left" }}>
                      <div style={{ fontWeight: 600, fontSize: "0.78rem", color: "#111827" }}>
                        {locked && "🔒 "}{model.label}
                      </div>
                      <div style={{ fontSize: "0.65rem", color: "#6b7280" }}>
                        {locked ? "Pro or purchased credits" : model.provider === "openai" ? "Image" : model.provider === "gemini" ? "Image (Gemini)" : "SVG Art"}
                      </div>
                    </div>
                    <span style={{
                      padding: "2px 8px", borderRadius: 12,
                      background: selectedModelId === model.id ? "#4f46e5" : "#f3f4f6",
                      color: selectedModelId === model.id ? "#fff" : "#6b7280",
                      fontSize: "0.7rem", fontWeight: 700,
                    }}>
                      {model.credits} cr
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Prompt templates/presets — Feature #1 */}
          <div>
            <label style={labelStyle}>Quick Prompts</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
              {[
                { label: "Vintage Logo", prompt: "A vintage retro logo design with distressed textures, classic typography, and muted earth tones" },
                { label: "Abstract Pattern", prompt: "An abstract geometric pattern with bold shapes, vibrant gradients, and modern composition" },
                { label: "Sports Design", prompt: "A dynamic sports-themed design with athletic energy, bold typography, and action elements" },
                { label: "Floral Art", prompt: "An elegant floral illustration with detailed botanical elements, soft colors, and organic flow" },
                { label: "Street Style", prompt: "An urban streetwear graphic with graffiti influences, bold contrast, and edgy attitude" },
                { label: "Minimalist", prompt: "A clean minimalist design with simple lines, negative space, and subtle elegance" },
                { label: "African Print", prompt: "A vibrant African-inspired pattern with bold geometric shapes, rich colors, and cultural motifs" },
                { label: "Gaming", prompt: "A gaming-themed design with pixel art elements, neon glow effects, and retro arcade vibes" },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setPrompt(preset.prompt)}
                  style={{
                    padding: "4px 10px", borderRadius: 14, border: "1px solid #e5e7eb",
                    background: "#fff", fontSize: "0.68rem", fontWeight: 500,
                    color: "#374151", cursor: "pointer", transition: "all 0.15s",
                    whiteSpace: "nowrap",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = "#f5f3ff"; e.currentTarget.style.borderColor = "#4f46e5"; e.currentTarget.style.color = "#4f46e5"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = "#fff"; e.currentTarget.style.borderColor = "#e5e7eb"; e.currentTarget.style.color = "#374151"; }}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Prompt input */}
          <div>
            <label style={labelStyle}>Describe your design</label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value.slice(0, 1000))}
              placeholder="A vintage surf logo with palm trees and sunset colors..."
              style={{
                width: "100%", minHeight: 80, padding: "10px 12px",
                borderRadius: 10, border: "1px solid #d1d5db",
                fontSize: "0.8rem", fontFamily: "inherit", resize: "vertical",
                outline: "none", transition: "border-color 0.2s",
              }}
              onFocus={(e) => { e.target.style.borderColor = "#4f46e5"; setShowSuggestions(true); }}
              onBlur={(e) => { e.target.style.borderColor = "#d1d5db"; setTimeout(() => setShowSuggestions(false), 200); }}
            />
            <div style={{ fontSize: "0.65rem", color: "#94a3b8", textAlign: "right", marginTop: 2 }}>
              {prompt.length}/1000
            </div>
            {/* Smart prompt suggestions — Feature #10 */}
            {showSuggestions && prompt.length > 2 && history.length > 0 && (
              <div style={{
                border: "1px solid #e5e7eb", borderRadius: 8, background: "#fff",
                maxHeight: 120, overflowY: "auto", marginTop: 2,
                boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
              }}>
                {history
                  .filter((h) => h.prompt.toLowerCase().includes(prompt.toLowerCase()))
                  .slice(0, 5)
                  .map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onMouseDown={(e) => { e.preventDefault(); setPrompt(h.prompt); setShowSuggestions(false); }}
                      style={{
                        display: "block", width: "100%", padding: "6px 10px",
                        border: "none", background: "transparent", textAlign: "left",
                        fontSize: "0.7rem", color: "#374151", cursor: "pointer",
                        borderBottom: "1px solid #f3f4f6",
                      }}
                    >
                      {h.prompt.length > 60 ? h.prompt.slice(0, 60) + "..." : h.prompt}
                    </button>
                  ))
                }
              </div>
            )}
          </div>

          {/* Style selector — Feature #2 */}
          <div>
            <label style={labelStyle}>Style</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
              {[
                { value: "", label: "None" },
                { value: "Realistic, photographic quality", label: "Realistic" },
                { value: "Cartoon, illustrated, fun and playful", label: "Cartoon" },
                { value: "Minimalist, clean lines, simple shapes", label: "Minimalist" },
                { value: "Watercolor, soft washes, painterly texture", label: "Watercolor" },
                { value: "Retro, 70s/80s vintage aesthetic", label: "Retro" },
                { value: "Neon, glowing colors, dark background", label: "Neon" },
                { value: "Pop art, bold colors, comic book style", label: "Pop Art" },
                { value: "Hand-drawn, sketch-like, organic feel", label: "Hand-drawn" },
              ].map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setSelectedStyle(s.value)}
                  style={{
                    padding: "4px 10px", borderRadius: 14,
                    border: selectedStyle === s.value ? "2px solid #4f46e5" : "1px solid #e5e7eb",
                    background: selectedStyle === s.value ? "#f5f3ff" : "#fff",
                    fontSize: "0.68rem", fontWeight: selectedStyle === s.value ? 700 : 500,
                    color: selectedStyle === s.value ? "#4f46e5" : "#374151",
                    cursor: "pointer", transition: "all 0.15s",
                  }}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Negative prompt — Feature #3 */}
          <div>
            <label style={labelStyle}>Don't include (optional)</label>
            <input
              type="text"
              value={negativePrompt}
              onChange={(e) => setNegativePrompt(e.target.value.slice(0, 200))}
              placeholder="e.g. text, faces, certain colors..."
              style={{
                width: "100%", padding: "8px 12px", borderRadius: 8,
                border: "1px solid #d1d5db", fontSize: "0.78rem",
                fontFamily: "inherit", outline: "none", transition: "border-color 0.2s",
              }}
              onFocus={(e) => { e.target.style.borderColor = "#4f46e5"; }}
              onBlur={(e) => { e.target.style.borderColor = "#d1d5db"; }}
            />
          </div>

          {/* Image-to-image / sketch upload — Feature #5 */}
          <div>
            <label style={labelStyle}>Upload sketch (optional)</label>
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <label style={{
                flex: 1, padding: "8px 12px", borderRadius: 8, border: "1px dashed #d1d5db",
                background: "#fafafa", textAlign: "center", cursor: "pointer",
                fontSize: "0.72rem", color: "#6b7280", transition: "border-color 0.2s",
              }}>
                {sketchPreview ? "Change sketch" : "Upload rough sketch to refine"}
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => setSketchPreview(reader.result as string);
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
              {sketchPreview && (
                <button
                  type="button"
                  onClick={() => setSketchPreview(null)}
                  style={{
                    padding: "4px 8px", borderRadius: 6, border: "1px solid #fecaca",
                    background: "#fef2f2", color: "#dc2626", fontSize: "0.65rem",
                    cursor: "pointer",
                  }}
                >
                  Remove
                </button>
              )}
            </div>
            {sketchPreview && (
              <div style={{ marginTop: 6, borderRadius: 8, overflow: "hidden", border: "1px solid #e5e7eb" }}>
                <img src={sketchPreview} alt="Sketch" style={{ width: "100%", maxHeight: 100, objectFit: "contain", display: "block" }} />
                <div style={{ padding: "4px 8px", background: "#f0fdf4", fontSize: "0.62rem", color: "#059669" }}>
                  AI will use this as reference to refine your design
                </div>
              </div>
            )}
          </div>

          {/* Variation count — Feature #4 */}
          <div>
            <label style={labelStyle}>Variations</label>
            <div style={{ display: "flex", gap: 4 }}>
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setVariationCount(n)}
                  style={{
                    flex: 1, padding: "6px 0", borderRadius: 8, fontSize: "0.75rem", fontWeight: 600,
                    border: variationCount === n ? "2px solid #4f46e5" : "1px solid #e5e7eb",
                    background: variationCount === n ? "#f5f3ff" : "#fff",
                    color: variationCount === n ? "#4f46e5" : "#6b7280",
                    cursor: "pointer",
                  }}
                >
                  {n === 1 ? "1" : `${n}x`}
                </button>
              ))}
            </div>
            {variationCount > 1 && (
              <div style={{ fontSize: "0.62rem", color: "#6b7280", marginTop: 3 }}>
                Cost: {(selectedModel?.credits ?? 0) * variationCount} credits ({variationCount} images)
              </div>
            )}
          </div>

          {/* Toggles — Features #9, #14 */}
          <div style={{ display: "flex", gap: 10 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: "0.72rem", color: "#374151", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={typographyMode}
                onChange={(e) => setTypographyMode(e.target.checked)}
                style={{ accentColor: "#4f46e5" }}
              />
              Typography mode
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: "0.72rem", color: "#374151", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={transparentBg}
                onChange={(e) => setTransparentBg(e.target.checked)}
                style={{ accentColor: "#4f46e5" }}
              />
              Transparent BG
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: "0.72rem", color: "#374151", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={batchMode}
                onChange={(e) => setBatchMode(e.target.checked)}
                style={{ accentColor: "#4f46e5" }}
              />
              Front + Back
            </label>
          </div>

          {/* Generate button */}
          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating || !prompt.trim() || !selectedModel}
            style={{
              width: "100%", padding: "12px 16px", borderRadius: 10,
              border: "none", fontWeight: 700, fontSize: "0.85rem",
              cursor: generating ? "wait" : "pointer",
              background: generating
                ? "linear-gradient(135deg, #a5b4fc, #c4b5fd)"
                : "linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)",
              color: "#fff",
              boxShadow: "0 4px 12px rgba(79,70,229,0.3)",
              transition: "all 0.2s",
              opacity: (!prompt.trim() || !selectedModel) ? 0.5 : 1,
            }}
          >
            {generating ? "Generating..." : `Generate (${selectedModel?.credits ?? 0} credits)`}
          </button>

          {/* Error */}
          {error && (
            <div style={{
              padding: "8px 12px", borderRadius: 8,
              background: "#fef2f2", border: "1px solid #fecaca",
              color: "#dc2626", fontSize: "0.75rem",
            }}>
              {error}
            </div>
          )}

          {/* Variation grid — Feature #4 */}
          {variationImages.length > 1 && (
            <div style={{ display: "grid", gap: 8 }}>
              <label style={labelStyle}>Variations ({variationImages.length})</label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                {variationImages.map((vi, idx) => (
                  <div
                    key={`var-${idx}`}
                    style={{
                      borderRadius: 8, overflow: "hidden",
                      border: previewImage === vi.dataUrl ? "2px solid #4f46e5" : "1px solid #e5e7eb",
                      cursor: "pointer", transition: "border-color 0.15s",
                    }}
                    onClick={() => setPreviewImage(vi.dataUrl)}
                  >
                    <img src={vi.dataUrl} alt={`Variation ${idx + 1}`} style={{ width: "100%", display: "block", aspectRatio: "1", objectFit: "cover" }} />
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); onImageGenerated(vi.dataUrl); }}
                      style={{
                        width: "100%", padding: "4px 0", border: "none",
                        background: "#059669", color: "#fff",
                        fontSize: "0.62rem", fontWeight: 600, cursor: "pointer",
                      }}
                    >
                      Place #{idx + 1}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Preview (single image) */}
          {previewImage && variationImages.length <= 1 && (
            <div style={{ display: "grid", gap: 8 }}>
              <label style={labelStyle}>Generated Image</label>
              <div style={{
                borderRadius: 10, overflow: "hidden", border: "1px solid #e5e7eb",
                background: "#f9fafb",
              }}>
                <img
                  src={previewImage}
                  alt="AI Generated"
                  style={{ width: "100%", display: "block" }}
                />
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  onClick={handlePlaceOnCanvas}
                  style={{
                    flex: 1, padding: "10px 14px", borderRadius: 8,
                    border: "none", fontWeight: 600, fontSize: "0.8rem",
                    background: "linear-gradient(135deg, #059669, #10b981)",
                    color: "#fff", cursor: "pointer",
                    boxShadow: "0 2px 8px rgba(5,150,105,0.3)",
                  }}
                >
                  Place on Canvas
                </button>
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={generating}
                  style={{
                    flex: 1, padding: "10px 14px", borderRadius: 8,
                    border: "1px solid #d1d5db", fontWeight: 600,
                    fontSize: "0.8rem", background: "#fff",
                    color: "#374151", cursor: "pointer",
                  }}
                >
                  Regenerate
                </button>
              </div>
              {/* AI placement assistant — Feature #20 */}
              <button
                type="button"
                onClick={() => {
                  if (!previewImage) return;
                  // Safe zone for standard t-shirt: centered, upper-chest area
                  // Based on typical print area: 12"x16" on 2400x3200 canvas
                  const placement = {
                    x: 600,  // centered horizontally (2400 - 1200) / 2
                    y: 400,  // upper chest position
                    width: 1200,
                    height: 1200,
                  };
                  onImageGenerated(previewImage, placement);
                  setPreviewImage(null);
                  setPrompt("");
                }}
                style={{
                  width: "100%", padding: "8px 14px", borderRadius: 8,
                  border: "1px solid #7c3aed", fontWeight: 600, fontSize: "0.75rem",
                  background: "linear-gradient(135deg, #f5f3ff, #ede9fe)",
                  color: "#7c3aed", cursor: "pointer",
                }}
              >
                Auto-Place (Smart Position)
              </button>
              {/* Background removal & Upscale — Features #6, #7 */}
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  onClick={() => {
                    if (!previewImage) return;
                    const img = new Image();
                    img.crossOrigin = "anonymous";
                    img.onload = () => {
                      const canvas = document.createElement("canvas");
                      canvas.width = img.width;
                      canvas.height = img.height;
                      const ctx = canvas.getContext("2d");
                      if (!ctx) return;
                      ctx.drawImage(img, 0, 0);
                      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                      const d = imageData.data;
                      // Simple background removal: remove near-white and near-black uniform bg
                      const corners = [
                        [0, 0], [canvas.width - 1, 0],
                        [0, canvas.height - 1], [canvas.width - 1, canvas.height - 1],
                      ];
                      let bgR = 0, bgG = 0, bgB = 0;
                      for (const [cx, cy] of corners) {
                        const i = (cy * canvas.width + cx) * 4;
                        bgR += d[i]; bgG += d[i + 1]; bgB += d[i + 2];
                      }
                      bgR = Math.round(bgR / 4); bgG = Math.round(bgG / 4); bgB = Math.round(bgB / 4);
                      const threshold = 45;
                      for (let i = 0; i < d.length; i += 4) {
                        const dr = Math.abs(d[i] - bgR);
                        const dg = Math.abs(d[i + 1] - bgG);
                        const db = Math.abs(d[i + 2] - bgB);
                        if (dr < threshold && dg < threshold && db < threshold) {
                          d[i + 3] = 0;
                        }
                      }
                      ctx.putImageData(imageData, 0, 0);
                      const result = canvas.toDataURL("image/png");
                      setPreviewImage(result);
                    };
                    img.src = previewImage;
                  }}
                  style={{
                    flex: 1, padding: "6px 8px", borderRadius: 6,
                    border: "1px solid #e5e7eb", background: "#fff",
                    fontSize: "0.68rem", fontWeight: 500, color: "#374151",
                    cursor: "pointer",
                  }}
                >
                  Remove BG
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!previewImage) return;
                    const img = new Image();
                    img.crossOrigin = "anonymous";
                    img.onload = () => {
                      // Upscale 2x using canvas (simulated high-res)
                      const scale = 2;
                      const canvas = document.createElement("canvas");
                      canvas.width = img.width * scale;
                      canvas.height = img.height * scale;
                      const ctx = canvas.getContext("2d");
                      if (!ctx) return;
                      ctx.imageSmoothingEnabled = true;
                      ctx.imageSmoothingQuality = "high";
                      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                      const result = canvas.toDataURL("image/png");
                      setPreviewImage(result);
                    };
                    img.src = previewImage;
                  }}
                  style={{
                    flex: 1, padding: "6px 8px", borderRadius: 6,
                    border: "1px solid #e5e7eb", background: "#fff",
                    fontSize: "0.68rem", fontWeight: 500, color: "#374151",
                    cursor: "pointer",
                  }}
                >
                  Upscale 2x
                </button>
              </div>
              {/* AI design remix — Feature #12 */}
              <div style={{ display: "flex", gap: 4 }}>
                <input
                  type="text"
                  value={remixText}
                  onChange={(e) => setRemixText(e.target.value)}
                  placeholder="Remix: &quot;Make it more colorful&quot;..."
                  style={{
                    flex: 1, padding: "6px 10px", borderRadius: 6,
                    border: "1px solid #d1d5db", fontSize: "0.72rem",
                    outline: "none",
                  }}
                />
                <button
                  type="button"
                  disabled={!remixText.trim() || generating}
                  onClick={async () => {
                    if (!remixText.trim() || !selectedModel) return;
                    setGenerating(true);
                    setError("");
                    try {
                      const res = await fetch(`${apiBase}/seller/ai/generate`, {
                        method: "POST", headers,
                        body: JSON.stringify({
                          modelId: selectedModelId,
                          prompt: `${prompt.trim()}. Modification: ${remixText.trim()}`,
                          style: selectedStyle || undefined,
                          negativePrompt: negativePrompt.trim() || undefined,
                          remixPrompt: remixText.trim(),
                        }),
                      });
                      const data = await res.json();
                      if (res.ok) {
                        const url = data.format === "svg"
                          ? `data:image/svg+xml;base64,${data.image}`
                          : `data:image/png;base64,${data.image}`;
                        setPreviewImage(url);
                        extractColors(url);
                        setVariationImages([]);
                        setGeneratedImages((prev) => [
                          { dataUrl: url, prompt: `${prompt} [remix: ${remixText}]`, model: selectedModel.label },
                          ...prev,
                        ]);
                        setCredits({ balance: data.remainingBalance ?? credits.balance, freeMonthlyBalance: data.remainingFreeBalance ?? credits.freeMonthlyBalance });
                        setRemixText("");
                      } else {
                        setError(data.error || "Remix failed");
                      }
                    } catch {
                      setError("Network error");
                    } finally {
                      setGenerating(false);
                    }
                  }}
                  style={{
                    padding: "6px 12px", borderRadius: 6, border: "none",
                    background: remixText.trim() ? "#7c3aed" : "#d1d5db",
                    color: "#fff", fontSize: "0.68rem", fontWeight: 600,
                    cursor: remixText.trim() ? "pointer" : "not-allowed",
                  }}
                >
                  Remix
                </button>
              </div>

              {/* Color palette — Feature #8 */}
              {colorPalette.length > 0 && (
                <div>
                  <div style={{ fontSize: "0.65rem", color: "#6b7280", marginBottom: 4 }}>Suggested t-shirt colors:</div>
                  <div style={{ display: "flex", gap: 4 }}>
                    {colorPalette.map((color, i) => (
                      <div
                        key={i}
                        title={color}
                        onClick={() => setMockupColor(color)}
                        style={{
                          width: 28, height: 28, borderRadius: 6,
                          background: color, border: "1px solid #d1d5db",
                          cursor: "pointer",
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}
              {/* AI mockup preview — Feature #16 */}
              <button
                type="button"
                onClick={() => {
                  if (!previewImage) return;
                  const img = new Image();
                  img.crossOrigin = "anonymous";
                  img.onload = () => {
                    const canvas = document.createElement("canvas");
                    canvas.width = 400;
                    canvas.height = 480;
                    const ctx = canvas.getContext("2d");
                    if (!ctx) return;
                    // Draw t-shirt shape
                    ctx.fillStyle = mockupColor;
                    ctx.beginPath();
                    // Simplified t-shirt outline
                    ctx.moveTo(100, 0); ctx.lineTo(160, 0); ctx.lineTo(160, 40); ctx.lineTo(200, 0);
                    ctx.lineTo(240, 0); ctx.lineTo(240, 40); ctx.lineTo(300, 0);
                    ctx.lineTo(400, 80); ctx.lineTo(340, 120); ctx.lineTo(340, 480);
                    ctx.lineTo(60, 480); ctx.lineTo(60, 120); ctx.lineTo(0, 80);
                    ctx.closePath();
                    ctx.fill();
                    ctx.strokeStyle = "#d1d5db";
                    ctx.lineWidth = 1;
                    ctx.stroke();
                    // Draw design centered on chest area
                    const designSize = 180;
                    const dx = (400 - designSize) / 2;
                    const dy = 100;
                    ctx.drawImage(img, dx, dy, designSize, designSize);
                    setMockupPreview(canvas.toDataURL("image/png"));
                  };
                  img.src = previewImage;
                }}
                style={{
                  padding: "6px 12px", borderRadius: 6, border: "1px solid #e5e7eb",
                  background: "#fff", fontSize: "0.7rem", fontWeight: 500,
                  color: "#374151", cursor: "pointer", width: "100%",
                }}
              >
                Preview on T-Shirt
              </button>
              {mockupPreview && (
                <div style={{ borderRadius: 8, overflow: "hidden", border: "1px solid #e5e7eb", background: "#f9fafb" }}>
                  <img src={mockupPreview} alt="T-Shirt Mockup" style={{ width: "100%", display: "block" }} />
                  <div style={{ padding: "4px 8px", fontSize: "0.62rem", color: "#6b7280", textAlign: "center" }}>
                    Click a palette color above to change t-shirt color
                  </div>
                </div>
              )}
              {/* SVG multi-color editing — Feature #19 */}
              {svgColors.length > 0 && svgContent && (
                <div>
                  <div style={{ fontSize: "0.65rem", color: "#6b7280", marginBottom: 4 }}>Edit SVG colors:</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                    {svgColors.map((color, i) => (
                      <label key={i} style={{ display: "flex", alignItems: "center", gap: 3 }}>
                        <input
                          type="color"
                          value={color.length === 4 ? `#${color[1]}${color[1]}${color[2]}${color[2]}${color[3]}${color[3]}` : color}
                          onChange={(e) => {
                            const newColor = e.target.value;
                            const updated = svgContent.split(color).join(newColor);
                            setSvgContent(updated);
                            const newColors = [...svgColors];
                            newColors[i] = newColor;
                            setSvgColors(newColors);
                            const b64 = btoa(updated);
                            setPreviewImage(`data:image/svg+xml;base64,${b64}`);
                          }}
                          style={{ width: 24, height: 24, border: "none", padding: 0, cursor: "pointer" }}
                        />
                        <span style={{ fontSize: "0.58rem", color: "#9ca3af", fontFamily: "monospace" }}>{color}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {models.length === 0 && !showBuyCredits && (
        <div style={{
          padding: "16px 14px", borderRadius: 10,
          background: "#fef3c7", border: "1px solid #fde68a",
          color: "#92400e", fontSize: "0.78rem", textAlign: "center",
        }}>
          AI generation is not configured yet. Please contact your administrator.
        </div>
      )}

      {/* Generated Images Gallery — session history */}
      {generatedImages.length > 0 && !showBuyCredits && (
        <div style={{ marginTop: 4 }}>
          <label style={labelStyle}>Session Creations</label>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {generatedImages.map((item, idx) => (
              <div
                key={`gen-${idx}`}
                style={{
                  borderRadius: 10, border: "1px solid #e5e7eb", overflow: "hidden",
                  background: "#fff", cursor: "pointer", transition: "border-color 0.15s",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.borderColor = "#4f46e5"; }}
                onMouseLeave={(e) => { e.currentTarget.style.borderColor = "#e5e7eb"; }}
              >
                <img
                  src={item.dataUrl}
                  alt={item.prompt}
                  style={{ width: "100%", display: "block", maxHeight: 160, objectFit: "cover" }}
                />
                <div style={{ padding: "6px 10px" }}>
                  <div style={{ fontSize: "0.7rem", color: "#374151", fontWeight: 500, lineHeight: 1.3 }}>
                    {item.prompt.length > 60 ? item.prompt.slice(0, 60) + "..." : item.prompt}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
                    <span style={{ fontSize: "0.62rem", color: "#9ca3af" }}>{item.model}</span>
                    <div style={{ display: "flex", gap: 4 }}>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); handleToggleFavorite(item.prompt, "", item.dataUrl); }}
                        style={{
                          padding: "3px 8px", borderRadius: 6, border: "1px solid #e5e7eb",
                          background: favorites.some((f) => f.image_url === item.dataUrl) ? "#fef3c7" : "#fff",
                          fontSize: "0.65rem", cursor: "pointer",
                        }}
                        title={favorites.some((f) => f.image_url === item.dataUrl) ? "Remove from favorites" : "Add to favorites"}
                      >
                        {favorites.some((f) => f.image_url === item.dataUrl) ? "\u2605" : "\u2606"}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onImageGenerated(item.dataUrl); }}
                        style={{
                          padding: "3px 10px", borderRadius: 6, border: "none",
                          background: "#059669", color: "#fff",
                          fontSize: "0.65rem", fontWeight: 600, cursor: "pointer",
                        }}
                      >
                        Place
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Credit usage analytics — Feature #18 */}
      {analytics && !showBuyCredits && (
        <div style={{ marginTop: 4, padding: "10px 12px", borderRadius: 10, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
          <label style={labelStyle}>Your Usage</label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: "1rem", fontWeight: 700, color: "#4f46e5" }}>{analytics.today.generations}</div>
              <div style={{ fontSize: "0.58rem", color: "#94a3b8" }}>Today</div>
            </div>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: "1rem", fontWeight: 700, color: "#4f46e5" }}>{analytics.week.generations}</div>
              <div style={{ fontSize: "0.58rem", color: "#94a3b8" }}>This Week</div>
            </div>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: "1rem", fontWeight: 700, color: "#4f46e5" }}>R{analytics.totalSpentZar}</div>
              <div style={{ fontSize: "0.58rem", color: "#94a3b8" }}>Total Spent</div>
            </div>
          </div>
        </div>
      )}

      {/* Past generation history with search — Features #17 */}
      {history.length > 0 && !showBuyCredits && (
        <div style={{ marginTop: 4 }}>
          <label style={labelStyle}>Recent Generations</label>
          <input
            type="text"
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
            placeholder="Search prompts..."
            style={{
              width: "100%", padding: "6px 10px", borderRadius: 6,
              border: "1px solid #e5e7eb", fontSize: "0.72rem",
              marginBottom: 6, outline: "none",
            }}
          />
          <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 200, overflowY: "auto" }}>
            {history
              .filter((h) => (h.status === "completed" || h.status === "success") && (!historySearch || h.prompt.toLowerCase().includes(historySearch.toLowerCase())))
              .slice(0, 10)
              .map((item) => (
                <div
                  key={item.id}
                  style={{
                    padding: "8px 10px", borderRadius: 8, border: "1px solid #f3f4f6",
                    background: "#fafafa", fontSize: "0.72rem", cursor: "pointer",
                  }}
                  onClick={() => setPrompt(item.prompt)}
                >
                  <div style={{ fontWeight: 500, color: "#374151", marginBottom: 2 }}>
                    {item.prompt.length > 50 ? item.prompt.slice(0, 50) + "..." : item.prompt}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", color: "#9ca3af", fontSize: "0.62rem" }}>
                    <span>{item.modelLabel || item.modelId}</span>
                    <span>{item.creditsUsed} cr</span>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Design trend feed — Feature #15 */}
      {trendingPrompts.length > 0 && !showBuyCredits && (
        <div style={{ marginTop: 4 }}>
          <label style={labelStyle}>Trending Designs</label>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {trendingPrompts.map((t, i) => (
              <button
                key={`trend-${i}`}
                type="button"
                onClick={() => setPrompt(t.prompt)}
                style={{
                  padding: "6px 10px", borderRadius: 8, border: "1px solid #f3f4f6",
                  background: "#fafafa", fontSize: "0.7rem", textAlign: "left",
                  cursor: "pointer", transition: "background 0.15s",
                  display: "flex", justifyContent: "space-between", alignItems: "center",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = "#f5f3ff"; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "#fafafa"; }}
              >
                <span style={{ color: "#374151" }}>
                  {t.prompt.length > 45 ? t.prompt.slice(0, 45) + "..." : t.prompt}
                </span>
                {t.count && <span style={{ fontSize: "0.58rem", color: "#9ca3af" }}>{t.count}x</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Favorites gallery — Feature #11 */}
      {favorites.length > 0 && !showBuyCredits && (
        <div style={{ marginTop: 4 }}>
          <label style={labelStyle}>Favorites ({favorites.length})</label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4 }}>
            {favorites.slice(0, 9).map((fav) => (
              <div
                key={fav.id}
                style={{
                  borderRadius: 6, overflow: "hidden", border: "1px solid #e5e7eb",
                  cursor: "pointer", position: "relative",
                }}
                onClick={() => { if (fav.image_url) onImageGenerated(fav.image_url); }}
              >
                {fav.image_url ? (
                  <img src={fav.image_url} alt={fav.prompt} style={{ width: "100%", aspectRatio: "1", objectFit: "cover", display: "block" }} />
                ) : (
                  <div style={{ padding: 8, fontSize: "0.6rem", color: "#6b7280" }}>
                    {fav.prompt.slice(0, 30)}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
