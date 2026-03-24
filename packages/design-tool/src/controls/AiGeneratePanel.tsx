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
  onImageGenerated: (dataUrl: string) => void;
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

  const headers = { Authorization: `Bearer ${authToken}`, "Content-Type": "application/json" };
  const totalCredits = credits.balance + credits.freeMonthlyBalance;
  const selectedModel = models.find((m) => m.id === selectedModelId);

  // Load models, credits, and history
  const loadData = useCallback(async () => {
    try {
      const [modelsRes, creditsRes, historyRes] = await Promise.all([
        fetch(`${apiBase}/seller/ai/models`, { headers }),
        fetch(`${apiBase}/seller/ai/credits`, { headers }),
        fetch(`${apiBase}/seller/ai/history`, { headers }).catch(() => null),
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
    } catch {
      /* ignore load errors */
    }
  }, [apiBase, authToken]);

  useEffect(() => { loadData(); }, [loadData]);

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
        body: JSON.stringify({ modelId: selectedModelId, prompt: prompt.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "PRO_REQUIRED") {
          setError("This model requires Pro or purchased credits. Buy credits or try a free model.");
          setShowBuyCredits(true);
        } else {
          setError(data.error || "Generation failed");
        }
        return;
      }
      const imageDataUrl = data.format === "svg"
        ? `data:image/svg+xml;base64,${data.image}`
        : `data:image/png;base64,${data.image}`;
      setPreviewImage(imageDataUrl);
      setGeneratedImages((prev) => [
        { dataUrl: imageDataUrl, prompt: prompt.trim(), model: selectedModel?.label ?? selectedModelId },
        ...prev,
      ]);
      setCredits({ balance: data.remainingBalance ?? credits.balance, freeMonthlyBalance: data.remainingFreeBalance ?? credits.freeMonthlyBalance });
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
                        {locked ? "Pro or purchased credits" : model.provider === "openai" ? "Image" : "SVG Art"}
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
              onFocus={(e) => { e.target.style.borderColor = "#4f46e5"; }}
              onBlur={(e) => { e.target.style.borderColor = "#d1d5db"; }}
            />
            <div style={{ fontSize: "0.65rem", color: "#94a3b8", textAlign: "right", marginTop: 2 }}>
              {prompt.length}/1000
            </div>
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

          {/* Preview */}
          {previewImage && (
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
            ))}
          </div>
        </div>
      )}

      {/* Past generation history from API */}
      {history.length > 0 && !showBuyCredits && generatedImages.length === 0 && (
        <div style={{ marginTop: 4 }}>
          <label style={labelStyle}>Recent Generations</label>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {history.filter((h) => h.status === "completed" || h.status === "success").slice(0, 10).map((item) => (
              <div
                key={item.id}
                style={{
                  padding: "8px 10px", borderRadius: 8, border: "1px solid #f3f4f6",
                  background: "#fafafa", fontSize: "0.72rem",
                }}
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
    </div>
  );
}
