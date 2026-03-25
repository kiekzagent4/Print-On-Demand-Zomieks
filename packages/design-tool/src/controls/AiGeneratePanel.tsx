/* ------------------------------------------------------------------ *
 *  AiGeneratePanel — Chat-style AI design generation panel              *
 *  Top: credits + model picker                                          *
 *  Middle: chat prompt input                                            *
 *  Bottom: infinite scroll gallery of generated designs                 *
 * ------------------------------------------------------------------ */

import { useState, useEffect, useCallback, useRef } from "react";

type AiModel = {
  id: string;
  label: string;
  provider: string;
  credits: number;
  quality: string;
  requiresPro?: boolean;
};

type CreditPack = {
  id: string;
  name: string;
  credits: number;
  priceZar: number;
  price_zar?: number;
};

type GeneratedItem = {
  id: string;
  dataUrl: string;
  prompt: string;
  model: string;
  timestamp: number;
};

type HistoryItem = {
  id: string;
  prompt: string;
  modelLabel: string;
  format: string;
  imageUrl: string | null;
  createdAt: string;
};

type AiGeneratePanelProps = {
  apiBase: string;
  authToken: string;
  onImageGenerated: (dataUrl: string, placement?: { x: number; y: number; width: number; height: number }) => void;
  /** Called when auth token is expired (403). Should refresh and return new token, or null. */
  onTokenRefresh?: () => Promise<string | null>;
};

/* Model descriptions for the selector cards */
const MODEL_INFO: Record<string, { desc: string; badge: string; color: string; icon: string }> = {
  "gpt-image-mini": { desc: "Fast PNG images. Best for quick iterations.", badge: "Fast", color: "#10b981", icon: "\u26A1" },
  "gpt-image-full": { desc: "Highest quality PNG with fine detail.", badge: "HD", color: "#3b82f6", icon: "\uD83D\uDC8E" },
  "gpt-image-1-hd": { desc: "HD quality PNG with fine detail.", badge: "HD", color: "#3b82f6", icon: "\uD83D\uDC8E" },
  "claude-haiku-svg": { desc: "Clean SVG vector art. Scalable logos & icons.", badge: "Vector", color: "#f59e0b", icon: "\u2702\uFE0F" },
  "claude-sonnet-svg": { desc: "Premium SVG with complex detail.", badge: "Pro Vector", color: "#8b5cf6", icon: "\uD83C\uDFAD" },
  "gemini-flash-image": { desc: "Google Gemini fast. Great speed & quality.", badge: "Fast", color: "#06b6d4", icon: "\uD83C\uDF1F" },
  "gemini-pro-image": { desc: "Google Gemini Pro \u2014 highest creative quality.", badge: "Best", color: "#ec4899", icon: "\uD83C\uDFA8" },
  "gpt-image-1": { desc: "Standard PNG with good detail.", badge: "Standard", color: "#6366f1", icon: "\u2B50" },
  "gpt-image-1.5": { desc: "Latest GPT \u2014 best detail & creativity.", badge: "Latest", color: "#dc2626", icon: "\uD83D\uDE80" },
};

/* Fallback models when API can't be reached — matches API defaults */
const FALLBACK_MODELS: AiModel[] = [
  { id: "gpt-image-mini", label: "Quick (Fast & Cheap)", provider: "openai", credits: 1, quality: "medium" },
  { id: "gpt-image-1", label: "Standard", provider: "openai", credits: 3, quality: "medium" },
  { id: "gpt-image-1-hd", label: "HD (Best Quality)", provider: "openai", credits: 5, quality: "high" },
  { id: "gpt-image-1.5", label: "Latest (GPT 1.5)", provider: "openai", credits: 7, quality: "high" },
  { id: "gemini-flash-image", label: "Gemini Flash (Fast)", provider: "gemini", credits: 1, quality: "medium" },
  { id: "gemini-pro-image", label: "Gemini Pro (Best)", provider: "gemini", credits: 4, quality: "high" },
  { id: "claude-haiku-svg", label: "Claude Haiku (SVG Art)", provider: "anthropic", credits: 1, quality: "svg" },
  { id: "claude-sonnet-svg", label: "Claude Sonnet (SVG Art)", provider: "anthropic", credits: 2, quality: "svg" },
];

export function AiGeneratePanel({ apiBase, authToken, onImageGenerated, onTokenRefresh }: AiGeneratePanelProps) {
  const [models, setModels] = useState<AiModel[]>(FALLBACK_MODELS);
  const [selectedModelId, setSelectedModelId] = useState(FALLBACK_MODELS[0].id);
  const [prompt, setPrompt] = useState("");
  const [generating, setGenerating] = useState(false);
  const [credits, setCredits] = useState({ balance: 0, freeMonthlyBalance: 0 });
  const [error, setError] = useState("");
  const [showModelPicker, setShowModelPicker] = useState(false);
  const [showBuyCredits, setShowBuyCredits] = useState(false);
  const [creditPacks, setCreditPacks] = useState<CreditPack[]>([]);
  const [purchasing, setPurchasing] = useState(false);
  const [isPro, setIsPro] = useState(false);
  const [generatedItems, setGeneratedItems] = useState<GeneratedItem[]>([]);
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [selectedStyle, setSelectedStyle] = useState("");
  const [transparentBg, setTransparentBg] = useState(true);
  const galleryRef = useRef<HTMLDivElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);

  const headers = { Authorization: `Bearer ${authToken}`, "Content-Type": "application/json" };
  const totalCredits = credits.balance + credits.freeMonthlyBalance;
  const selectedModel = models.find((m) => m.id === selectedModelId);
  const [refreshingCredits, setRefreshingCredits] = useState(false);

  // Refresh only credits (lightweight, with 403 retry)
  const refreshCredits = useCallback(async () => {
    setRefreshingCredits(true);
    try {
      let token = authToken;
      let res = await fetch(`${apiBase}/seller/ai/credits`, {
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      });
      if (res.status === 403 && onTokenRefresh) {
        const newToken = await onTokenRefresh();
        if (newToken) {
          token = newToken;
          res = await fetch(`${apiBase}/seller/ai/credits`, {
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          });
        }
      }
      if (res.ok) {
        const cData = await res.json();
        setCredits({ balance: Number(cData.balance) || 0, freeMonthlyBalance: Number(cData.freeMonthlyBalance) || 0 });
        if (cData.isPro !== undefined) setIsPro(cData.isPro);
      }
    } catch { /* ignore */ } finally {
      setRefreshingCredits(false);
    }
  }, [apiBase, authToken, onTokenRefresh]);

  // Load data — fetches models & credits, retries with refreshed token on 403
  const loadData = useCallback(async (token?: string) => {
    const currentToken = token || authToken;
    if (!currentToken) {
      setError("Not authenticated. Please log in again.");
      return;
    }
    const hdrs = { Authorization: `Bearer ${currentToken}`, "Content-Type": "application/json" };
    try {
      const [modelsRes, creditsRes, historyRes] = await Promise.all([
        fetch(`${apiBase}/seller/ai/models`, { headers: hdrs }),
        fetch(`${apiBase}/seller/ai/credits`, { headers: hdrs }),
        fetch(`${apiBase}/seller/ai/history`, { headers: hdrs }),
      ]);

      // If 403 and we have a refresh callback, try to refresh token and retry once
      if ((modelsRes.status === 403 || creditsRes.status === 403) && !token && onTokenRefresh) {
        const newToken = await onTokenRefresh();
        if (newToken) {
          return loadData(newToken);
        }
        setError("Session expired. Please sign out and sign back in.");
        return;
      }

      if (modelsRes.ok) {
        const mData = await modelsRes.json();
        const availableModels: AiModel[] = (mData.models || []);
        if (availableModels.length > 0) {
          setModels(availableModels);
          if (!selectedModelId || selectedModelId === FALLBACK_MODELS[0].id) {
            setSelectedModelId(availableModels[0].id);
          }
        }
        const rawPacks = mData.creditPacks || [];
        if (rawPacks.length > 0) {
          setCreditPacks(rawPacks.map((p: Record<string, unknown>) => ({
            id: p.id as string,
            name: p.name as string,
            credits: p.credits as number,
            priceZar: (p.priceZar as number) || (p.price_zar as number) || 0,
          })));
        }
        if (mData.isPro !== undefined) setIsPro(mData.isPro);
      } else {
        console.error("[AI] models fetch status:", modelsRes.status);
        // Keep fallback models — don't clear them
      }
      if (creditsRes.ok) {
        const cData = await creditsRes.json();
        setCredits({ balance: Number(cData.balance) || 0, freeMonthlyBalance: Number(cData.freeMonthlyBalance) || 0 });
        if (cData.isPro !== undefined) setIsPro(cData.isPro);
      } else {
        console.error("[AI] credits error:", creditsRes.status);
      }
      if (historyRes.ok) {
        const hData = await historyRes.json();
        const items: HistoryItem[] = (hData.history || [])
          .filter((h: Record<string, unknown>) => h.status === "success" && h.imageUrl)
          .map((h: Record<string, unknown>) => ({
            id: h.id as string,
            prompt: h.prompt as string,
            modelLabel: h.modelLabel as string,
            format: h.format as string,
            imageUrl: h.imageUrl as string,
            createdAt: h.createdAt as string,
          }));
        setHistoryItems(items);
        setHistoryLoaded(true);
      }
    } catch (err) {
      console.error("[AI] loadData failed:", err);
      setError("Failed to load AI configuration. Please refresh the page.");
    }
  }, [apiBase, authToken, onTokenRefresh]);

  useEffect(() => { loadData(); }, [loadData]);

  // Auto-refresh credits every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      refreshCredits();
    }, 30000);
    return () => clearInterval(interval);
  }, [refreshCredits]);

  const handleGenerate = async () => {
    if (!selectedModel || !prompt.trim()) return;
    if (totalCredits < selectedModel.credits) {
      setError("Not enough credits");
      setShowBuyCredits(true);
      return;
    }

    setGenerating(true);
    setError("");

    try {
      const res = await fetch(`${apiBase}/seller/ai/generate`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          modelId: selectedModelId,
          prompt: prompt.trim(),
          style: selectedStyle || undefined,
          transparentBg: transparentBg || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "PRO_REQUIRED") {
          setError("This model requires Pro or purchased credits.");
          setShowBuyCredits(true);
        } else if (res.status === 429) {
          setError("Too many requests. Wait a moment and try again.");
        } else {
          setError(data.error || "Generation failed");
        }
        return;
      }

      const imageDataUrl = data.format === "svg"
        ? `data:image/svg+xml;base64,${data.image}`
        : `data:image/png;base64,${data.image}`;

      const newItem: GeneratedItem = {
        id: crypto.randomUUID(),
        dataUrl: imageDataUrl,
        prompt: prompt.trim(),
        model: selectedModel.label,
        timestamp: Date.now(),
      };
      setGeneratedItems((prev) => [newItem, ...prev]);
      setCredits({
        balance: data.remainingBalance ?? credits.balance,
        freeMonthlyBalance: data.remainingFreeBalance ?? credits.freeMonthlyBalance,
      });

      // Handle multiple images
      if (data.images && data.images.length > 1) {
        for (const img of data.images.slice(1)) {
          const url = img.format === "svg"
            ? `data:image/svg+xml;base64,${img.image}`
            : `data:image/png;base64,${img.image}`;
          setGeneratedItems((prev) => [{
            id: crypto.randomUUID(),
            dataUrl: url,
            prompt: prompt.trim(),
            model: selectedModel.label,
            timestamp: Date.now(),
          }, ...prev]);
        }
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setGenerating(false);
    }
  };

  const handlePlaceOnCanvas = (dataUrl: string) => {
    // Place in safe zone: centered, A4-ratio area (1:1.414) on the chest
    const placement = { x: 640, y: 300, width: 1200, height: 1697 };
    onImageGenerated(dataUrl, placement);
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
      // Handle Ozow form_post redirect
      if (data.method === "form_post" && data.action && data.fields) {
        const form = document.createElement("form");
        form.method = "POST";
        form.action = data.action;
        form.target = "_blank";
        for (const [key, val] of Object.entries(data.fields)) {
          const input = document.createElement("input");
          input.type = "hidden";
          input.name = key;
          input.value = String(val);
          form.appendChild(input);
        }
        document.body.appendChild(form);
        form.submit();
        document.body.removeChild(form);
        setShowBuyCredits(false);
        return;
      }
      // Dev mode: credits added immediately
      if (data.newBalance !== undefined) {
        setCredits({ balance: data.newBalance, freeMonthlyBalance: credits.freeMonthlyBalance });
      }
      setShowBuyCredits(false);
      loadData(); // refresh credits
    } catch {
      setError("Purchase failed. Please try again.");
    } finally {
      setPurchasing(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleGenerate();
    }
  };

  const modelInfo = selectedModel ? (MODEL_INFO[selectedModel.id] || { desc: selectedModel.label, badge: selectedModel.quality, color: "#6b7280", icon: "\uD83E\uDD16" }) : null;

  return (
    <div style={{
      display: "flex", flexDirection: "column", height: "100%",
      gap: 0, overflow: "hidden",
    }}>
      {/* ============ HEADER: Credits + Model ============ */}
      <div style={{ flexShrink: 0, padding: "0 0 8px" }}>

        {/* Credit bar */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          background: "linear-gradient(135deg, #4f46e5, #7c3aed)",
          borderRadius: 12, padding: "10px 14px", color: "#fff",
          marginBottom: 10,
        }}>
          <div>
            <div style={{ fontSize: "0.62rem", opacity: 0.8, letterSpacing: "0.05em", textTransform: "uppercase" }}>Credits</div>
            <div style={{ fontSize: "1.3rem", fontWeight: 800, lineHeight: 1.1, display: "flex", alignItems: "center", gap: 4 }}>
              {totalCredits}
              <span style={{ fontSize: "0.6rem", fontWeight: 400, opacity: 0.7, marginLeft: 4 }}>
                {credits.freeMonthlyBalance > 0 ? `(${credits.freeMonthlyBalance} free)` : ""}
              </span>
              <button
                type="button"
                onClick={refreshCredits}
                disabled={refreshingCredits}
                title="Refresh credits"
                style={{
                  background: "none", border: "none", cursor: refreshingCredits ? "wait" : "pointer",
                  fontSize: "0.85rem", padding: "2px 4px", opacity: refreshingCredits ? 0.4 : 0.7,
                  color: "#fff", lineHeight: 1,
                  transition: "opacity 0.15s",
                  animation: refreshingCredits ? "spin 1s linear infinite" : "none",
                }}
                onMouseEnter={(e) => { if (!refreshingCredits) e.currentTarget.style.opacity = "1"; }}
                onMouseLeave={(e) => { if (!refreshingCredits) e.currentTarget.style.opacity = "0.7"; }}
              >
                &#x21bb;
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              // Navigate to the credits page
              try { window.location.href = "/dashboard/credits"; } catch { /* ignore */ }
            }}
            style={{
              padding: "8px 18px", borderRadius: 8,
              background: "#fff", color: "#7c3aed",
              border: "2px solid #fff",
              fontSize: "0.75rem", fontWeight: 800, cursor: "pointer",
              letterSpacing: "0.02em",
              boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
              transition: "all 0.15s",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = "#f5f3ff"; e.currentTarget.style.transform = "scale(1.05)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "#fff"; e.currentTarget.style.transform = "scale(1)"; }}
          >
            Top Up
          </button>
        </div>

        {/* Buy credits panel — pricing packages */}
        {showBuyCredits && (
          <div style={{
            background: "#fff", borderRadius: 12, border: "1px solid #e5e7eb",
            padding: 12, marginBottom: 10,
            boxShadow: "0 4px 16px rgba(0,0,0,0.06)",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
              <span style={{ fontSize: "1rem" }}>💎</span>
              <div style={{ fontSize: "0.82rem", fontWeight: 800, color: "#111827" }}>
                Credit Packages
              </div>
            </div>
            <div style={{ fontSize: "0.68rem", color: "#6b7280", marginBottom: 10, lineHeight: 1.4 }}>
              Pay via Ozow (instant EFT). Credits added immediately.
            </div>
            <div style={{ display: "grid", gap: 6 }}>
              {creditPacks.length === 0 && (
                <div style={{ padding: "12px 0", textAlign: "center", color: "#9ca3af", fontSize: "0.75rem" }}>
                  Loading credit packs...
                </div>
              )}
              {creditPacks.map((pack, i) => {
                const isPopular = i === 1;
                const perCredit = pack.priceZar > 0 ? (pack.priceZar / pack.credits).toFixed(2) : "0";
                return (
                  <button
                    key={pack.id}
                    type="button"
                    disabled={purchasing}
                    onClick={() => handlePurchasePack(pack.id)}
                    style={{
                      position: "relative",
                      display: "flex", justifyContent: "space-between", alignItems: "center",
                      padding: "10px 14px", borderRadius: 10,
                      border: isPopular ? "2px solid #7c3aed" : "1px solid #e5e7eb",
                      background: isPopular ? "#faf5ff" : "#fff",
                      cursor: purchasing ? "wait" : "pointer", transition: "all 0.15s",
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = "#7c3aed"; e.currentTarget.style.background = "#f5f3ff"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = isPopular ? "#7c3aed" : "#e5e7eb"; e.currentTarget.style.background = isPopular ? "#faf5ff" : "#fff"; }}
                  >
                    {isPopular && (
                      <span style={{
                        position: "absolute", top: -8, right: 10,
                        background: "linear-gradient(135deg, #7c3aed, #a855f7)", color: "#fff",
                        fontSize: "0.55rem", fontWeight: 800, padding: "2px 8px", borderRadius: 10,
                        textTransform: "uppercase", letterSpacing: "0.05em",
                      }}>Most Popular</span>
                    )}
                    <div>
                      <div style={{ fontWeight: 700, fontSize: "0.82rem", color: "#111827" }}>{pack.name}</div>
                      <div style={{ fontSize: "0.62rem", color: "#6b7280" }}>
                        {pack.credits} credits · R{perCredit}/credit
                      </div>
                    </div>
                    <div style={{
                      fontWeight: 800, color: "#fff", fontSize: "0.82rem",
                      background: "linear-gradient(135deg, #4f46e5, #7c3aed)",
                      padding: "5px 12px", borderRadius: 8,
                    }}>
                      R{pack.priceZar}
                    </div>
                  </button>
                );
              })}
            </div>
            <div style={{ fontSize: "0.6rem", color: "#94a3b8", textAlign: "center", marginTop: 8, lineHeight: 1.4 }}>
              Secure payment via Ozow · Credits never expire
            </div>
            <button
              type="button"
              onClick={() => setShowBuyCredits(false)}
              style={{
                width: "100%", marginTop: 6, padding: "6px", borderRadius: 8,
                border: "1px solid #e5e7eb", background: "#fff",
                fontSize: "0.72rem", color: "#6b7280", cursor: "pointer",
              }}
            >
              Close
            </button>
          </div>
        )}

        {/* Model selector button */}
        <button
          type="button"
          onClick={() => { setShowModelPicker(!showModelPicker); setShowBuyCredits(false); }}
          style={{
            width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
            padding: "8px 12px", borderRadius: 10,
            border: showModelPicker ? "2px solid #7c3aed" : "1px solid #e2e8f0",
            background: "#fff", cursor: "pointer", transition: "all 0.15s",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {modelInfo && (
              <>
                <span style={{ fontSize: "0.9rem" }}>{modelInfo.icon}</span>
                <span style={{
                  padding: "2px 8px", borderRadius: 6, fontSize: "0.62rem", fontWeight: 700,
                  background: modelInfo.color + "18", color: modelInfo.color,
                }}>
                  {modelInfo.badge}
                </span>
              </>
            )}
            <span style={{ fontSize: "0.78rem", fontWeight: 600, color: "#111827" }}>
              {selectedModel?.label || "Select Model"}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{
              padding: "2px 8px", borderRadius: 10, fontSize: "0.68rem", fontWeight: 700,
              background: "#f5f3ff", color: "#7c3aed",
            }}>
              {selectedModel?.credits ?? 0} cr
            </span>
            <span style={{ fontSize: "0.7rem", color: "#94a3b8", transform: showModelPicker ? "rotate(180deg)" : "none", transition: "transform 0.2s" }}>
              ▼
            </span>
          </div>
        </button>

        {/* Model picker dropdown — compact, scrollable */}
        {showModelPicker && (
          <div style={{
            marginTop: 4, borderRadius: 10, border: "1px solid #e5e7eb",
            background: "#fff", overflowY: "auto", maxHeight: 260,
            boxShadow: "0 8px 24px rgba(0,0,0,0.08)",
          }}>
            {models.map((model) => {
              const info = MODEL_INFO[model.id] || { desc: model.label, badge: model.quality, color: "#6b7280", icon: "\uD83E\uDD16" };
              const locked = model.requiresPro && !isPro && credits.balance <= 0;
              const isSelected = selectedModelId === model.id;
              return (
                <button
                  key={model.id}
                  type="button"
                  onClick={() => {
                    if (!locked) {
                      setSelectedModelId(model.id);
                      setShowModelPicker(false);
                    }
                  }}
                  style={{
                    width: "100%", padding: "5px 10px",
                    border: "none", borderBottom: "1px solid #f3f4f6",
                    background: isSelected ? "#f5f3ff" : locked ? "#fafafa" : "#fff",
                    cursor: locked ? "not-allowed" : "pointer",
                    opacity: locked ? 0.5 : 1,
                    textAlign: "left", transition: "background 0.1s",
                    display: "flex", alignItems: "center", justifyContent: "space-between",
                    gap: 4,
                  }}
                  onMouseEnter={(e) => { if (!locked && !isSelected) e.currentTarget.style.background = "#fafafe"; }}
                  onMouseLeave={(e) => { if (!locked && !isSelected) e.currentTarget.style.background = "#fff"; }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 0 }}>
                    <span style={{ fontSize: "0.75rem", flexShrink: 0 }}>{info.icon}</span>
                    {isSelected && <span style={{ color: "#7c3aed", fontSize: "0.55rem", flexShrink: 0 }}>{"\u25CF"}</span>}
                    {locked && <span style={{ fontSize: "0.6rem", flexShrink: 0 }}>{"\uD83D\uDD12"}</span>}
                    <span style={{ fontWeight: 600, fontSize: "0.68rem", color: "#111827", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {model.label}
                    </span>
                    <span style={{
                      padding: "0 4px", borderRadius: 3, fontSize: "0.5rem", fontWeight: 700,
                      background: info.color + "18", color: info.color, whiteSpace: "nowrap", flexShrink: 0,
                    }}>
                      {info.badge}
                    </span>
                  </div>
                  <span style={{
                    padding: "1px 6px", borderRadius: 8, fontSize: "0.6rem", fontWeight: 700,
                    background: isSelected ? "#7c3aed" : "#f3f4f6",
                    color: isSelected ? "#fff" : "#374151",
                    whiteSpace: "nowrap", flexShrink: 0,
                  }}>
                    {model.credits} cr
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ============ CHAT INPUT ============ */}
      <div style={{
        flexShrink: 0, padding: "8px 0",
        borderTop: "1px solid #f1f5f9",
        borderBottom: "1px solid #f1f5f9",
      }}>
        {/* Quick style chips */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 8 }}>
          {[
            { value: "", label: "Any Style" },
            { value: "Minimalist, clean lines", label: "Minimal" },
            { value: "Retro, 70s/80s vintage", label: "Retro" },
            { value: "Watercolor, painterly", label: "Watercolor" },
            { value: "Bold street style, graffiti", label: "Street" },
            { value: "African inspired, vibrant", label: "African" },
            { value: "Pop art, comic book", label: "Pop Art" },
            { value: "Neon glow, dark bg", label: "Neon" },
          ].map((s) => (
            <button
              key={s.value}
              type="button"
              onClick={() => setSelectedStyle(s.value)}
              style={{
                padding: "3px 8px", borderRadius: 12,
                border: selectedStyle === s.value ? "1.5px solid #7c3aed" : "1px solid #e5e7eb",
                background: selectedStyle === s.value ? "#f5f3ff" : "#fff",
                fontSize: "0.64rem", fontWeight: selectedStyle === s.value ? 700 : 500,
                color: selectedStyle === s.value ? "#7c3aed" : "#64748b",
                cursor: "pointer", transition: "all 0.12s", whiteSpace: "nowrap",
              }}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* Transparent bg toggle */}
        <label style={{
          display: "flex", alignItems: "center", gap: 6, fontSize: "0.68rem",
          color: "#475569", cursor: "pointer", marginBottom: 8,
        }}>
          <input
            type="checkbox"
            checked={transparentBg}
            onChange={(e) => setTransparentBg(e.target.checked)}
            style={{ accentColor: "#7c3aed", width: 14, height: 14 }}
          />
          <span style={{ fontWeight: 500 }}>Transparent background</span>
          <span style={{ color: "#94a3b8", fontSize: "0.6rem" }}>(recommended for t-shirts)</span>
        </label>

        {/* Prompt textarea + send button */}
        <div style={{
          display: "flex", gap: 6, alignItems: "flex-end",
        }}>
          <textarea
            ref={promptRef}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value.slice(0, 1000))}
            onKeyDown={handleKeyDown}
            placeholder="Describe your t-shirt design..."
            rows={2}
            style={{
              flex: 1, padding: "10px 12px",
              borderRadius: 12, border: "1px solid #d1d5db",
              fontSize: "0.8rem", fontFamily: "inherit", resize: "none",
              outline: "none", transition: "border-color 0.2s",
              lineHeight: 1.4,
            }}
            onFocus={(e) => { e.target.style.borderColor = "#7c3aed"; }}
            onBlur={(e) => { e.target.style.borderColor = "#d1d5db"; }}
          />
          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating || !prompt.trim() || !selectedModel}
            style={{
              width: 44, height: 44, borderRadius: 12, border: "none",
              background: generating
                ? "linear-gradient(135deg, #a5b4fc, #c4b5fd)"
                : "linear-gradient(135deg, #4f46e5, #7c3aed)",
              color: "#fff", cursor: generating ? "wait" : "pointer",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: "1.1rem", flexShrink: 0,
              boxShadow: "0 2px 8px rgba(79,70,229,0.3)",
              opacity: (!prompt.trim() || !selectedModel) ? 0.5 : 1,
              transition: "all 0.15s",
            }}
          >
            {generating ? (
              <span style={{ display: "inline-block", animation: "spin 1s linear infinite", fontSize: "0.9rem" }}>◌</span>
            ) : "→"}
          </button>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 3 }}>
          <span style={{ fontSize: "0.6rem", color: "#94a3b8" }}>
            {prompt.length}/1000 · Shift+Enter for new line
          </span>
          {selectedModel && (
            <span style={{ fontSize: "0.6rem", color: "#7c3aed", fontWeight: 600 }}>
              Cost: {selectedModel.credits} credits
            </span>
          )}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div style={{
          padding: "8px 12px", borderRadius: 8, flexShrink: 0,
          background: "#fef2f2", border: "1px solid #fecaca",
          color: "#dc2626", fontSize: "0.72rem", marginTop: 6,
        }}>
          {error}
          <button
            type="button"
            onClick={() => setError("")}
            style={{
              float: "right", border: "none", background: "none",
              color: "#dc2626", cursor: "pointer", fontWeight: 700, fontSize: "0.8rem",
            }}
          >
            ×
          </button>
        </div>
      )}

      {/* Generating indicator */}
      {generating && (
        <div style={{
          padding: "14px", borderRadius: 12, flexShrink: 0,
          background: "linear-gradient(135deg, #f5f3ff, #ede9fe)",
          border: "1px solid #e9e5ff", marginTop: 6,
          textAlign: "center",
        }}>
          <div style={{ fontSize: "1.5rem", marginBottom: 4 }}>
            <span style={{ display: "inline-block", animation: "spin 2s linear infinite" }}>✨</span>
          </div>
          <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "#4f46e5" }}>Creating your design...</div>
          <div style={{ fontSize: "0.65rem", color: "#7c3aed", marginTop: 2 }}>
            Using {selectedModel?.label} · This may take 10-30 seconds
          </div>
        </div>
      )}

      {/* ============ GALLERY: Session designs + persistent history ============ */}
      <div
        ref={galleryRef}
        style={{
          flex: 1, overflowY: "auto", marginTop: 8,
          paddingBottom: 20,
          minHeight: 0,
        }}
      >
        {/* Session-generated items (current session, full quality) */}
        {generatedItems.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <div style={{
              fontSize: "0.68rem", fontWeight: 700, color: "#64748b",
              textTransform: "uppercase", letterSpacing: "0.05em",
              marginBottom: 8, padding: "0 2px",
            }}>
              Just created
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {generatedItems.map((item) => (
                <div
                  key={item.id}
                  style={{
                    borderRadius: 10, overflow: "hidden",
                    border: "1px solid #e5e7eb", background: "#fff",
                    cursor: "pointer", transition: "all 0.2s",
                    boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
                  }}
                  onClick={() => handlePlaceOnCanvas(item.dataUrl)}
                  onMouseEnter={(e) => { e.currentTarget.style.boxShadow = "0 4px 12px rgba(124,58,237,0.15)"; e.currentTarget.style.borderColor = "#c4b5fd"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.boxShadow = "0 1px 4px rgba(0,0,0,0.04)"; e.currentTarget.style.borderColor = "#e5e7eb"; }}
                >
                  <div style={{
                    aspectRatio: "1", overflow: "hidden",
                    background: "repeating-conic-gradient(#f0f0f0 0% 25%, #fff 0% 50%) 50% / 12px 12px",
                  }}>
                    <img
                      src={item.dataUrl}
                      alt={item.prompt}
                      style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
                    />
                  </div>
                  <div style={{ padding: "6px 8px" }}>
                    <div style={{
                      fontSize: "0.62rem", color: "#374151", lineHeight: 1.3,
                      display: "-webkit-box", WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical" as const, overflow: "hidden",
                    }}>
                      {item.prompt}
                    </div>
                    <div style={{
                      fontSize: "0.55rem", color: "#94a3b8", marginTop: 2,
                      display: "flex", justifyContent: "space-between", alignItems: "center",
                    }}>
                      <span>{item.model}</span>
                      <span style={{
                        color: "#10b981", fontWeight: 600, fontSize: "0.55rem",
                      }}>+ Use</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Persistent history from server (past sessions) */}
        {historyLoaded && historyItems.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <div style={{
              fontSize: "0.68rem", fontWeight: 700, color: "#64748b",
              textTransform: "uppercase", letterSpacing: "0.05em",
              marginBottom: 8, padding: "0 2px",
            }}>
              My designs
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {historyItems.map((item) => (
                <div
                  key={item.id}
                  style={{
                    borderRadius: 10, overflow: "hidden",
                    border: "1px solid #e5e7eb", background: "#fff",
                    cursor: "pointer", transition: "all 0.2s",
                    boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
                  }}
                  onClick={() => item.imageUrl && handlePlaceOnCanvas(item.imageUrl)}
                  onMouseEnter={(e) => { e.currentTarget.style.boxShadow = "0 4px 12px rgba(124,58,237,0.15)"; e.currentTarget.style.borderColor = "#c4b5fd"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.boxShadow = "0 1px 4px rgba(0,0,0,0.04)"; e.currentTarget.style.borderColor = "#e5e7eb"; }}
                >
                  <div style={{
                    aspectRatio: "1", overflow: "hidden",
                    background: "repeating-conic-gradient(#f0f0f0 0% 25%, #fff 0% 50%) 50% / 12px 12px",
                  }}>
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.prompt}
                        loading="lazy"
                        style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
                      />
                    ) : (
                      <div style={{
                        width: "100%", height: "100%", display: "flex",
                        alignItems: "center", justifyContent: "center",
                        color: "#d1d5db", fontSize: "1.5rem",
                      }}>
                        🎨
                      </div>
                    )}
                  </div>
                  <div style={{ padding: "6px 8px" }}>
                    <div style={{
                      fontSize: "0.62rem", color: "#374151", lineHeight: 1.3,
                      display: "-webkit-box", WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical" as const, overflow: "hidden",
                    }}>
                      {item.prompt}
                    </div>
                    <div style={{
                      fontSize: "0.55rem", color: "#94a3b8", marginTop: 2,
                      display: "flex", justifyContent: "space-between", alignItems: "center",
                    }}>
                      <span>{item.modelLabel}</span>
                      <span style={{
                        color: "#10b981", fontWeight: 600, fontSize: "0.55rem",
                      }}>+ Use</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Empty state — shown only when no session items AND no history */}
        {generatedItems.length === 0 && historyItems.length === 0 && !generating && (
          <div style={{
            textAlign: "center", padding: "30px 16px", color: "#94a3b8",
          }}>
            <div style={{ fontSize: "2.5rem", marginBottom: 8, opacity: 0.5 }}>🎨</div>
            <div style={{ fontSize: "0.82rem", fontWeight: 600, color: "#64748b", marginBottom: 4 }}>
              No designs yet
            </div>
            <div style={{ fontSize: "0.7rem", lineHeight: 1.5, maxWidth: 220, margin: "0 auto" }}>
              Describe your t-shirt design above and hit send. AI will create print-ready artwork optimized for A4 print area.
            </div>

            {/* Quick start prompts */}
            <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 6, textAlign: "left" }}>
              <div style={{ fontSize: "0.66rem", fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                Try these
              </div>
              {[
                "Vintage surf logo with palm trees and sunset colors",
                "Abstract geometric pattern with vibrant gradients",
                "Elegant African-inspired pattern with bold shapes",
                "Minimalist mountain landscape with clean lines",
                "Street style graffiti art with bold typography",
              ].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => { setPrompt(p); promptRef.current?.focus(); }}
                  style={{
                    padding: "8px 12px", borderRadius: 10,
                    border: "1px solid #e5e7eb", background: "#fff",
                    fontSize: "0.72rem", color: "#374151", textAlign: "left",
                    cursor: "pointer", transition: "all 0.15s", lineHeight: 1.3,
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = "#7c3aed"; e.currentTarget.style.background = "#faf5ff"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = "#e5e7eb"; e.currentTarget.style.background = "#fff"; }}
                >
                  "{p}"
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Spin animation keyframes */}
      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>

      {/* No models warning — should never show now with fallbacks */}
      {models.length === 0 && (
        <div style={{
          padding: "16px 14px", borderRadius: 10,
          background: "#fef3c7", border: "1px solid #fde68a",
          color: "#92400e", fontSize: "0.78rem", textAlign: "center",
        }}>
          AI generation is loading... If this persists, try refreshing.
        </div>
      )}
    </div>
  );
}
