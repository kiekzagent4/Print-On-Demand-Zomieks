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

type AiTemplate = {
  name: string;
  prompt: string;
  style?: string;
  model?: string;
};

type AiTemplateCategory = {
  category: string;
  templates: AiTemplate[];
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
  /** Enhancement 2: When true, only SVG models are available (print-destined product). */
  printOnly?: boolean;
};

/* Model descriptions — print-ready models only */
const MODEL_INFO: Record<string, { desc: string; badge: string; color: string; icon: string }> = {
  // HD PNG models (require 2x upscale for full 300 DPI — auto-handled by enhance pipeline)
  "gpt-image-1-hd": { desc: "HD PNG (1536\u00d72048) \u2014 auto-enhanced to print quality.", badge: "HD Print", color: "#3b82f6", icon: "\uD83D\uDC8E" },
  "gpt-image-1.5": { desc: "Latest GPT (1536\u00d72048) \u2014 best AI creativity + print detail.", badge: "Latest HD", color: "#dc2626", icon: "\uD83D\uDE80" },
  // SVG vector models (native print resolution — no upscaling needed)
  "claude-haiku-svg": { desc: "Vector art \u2014 infinite resolution, always 300+ DPI. Best value for print.", badge: "Print Ready", color: "#16a34a", icon: "\u2705" },
  "claude-sonnet-svg": { desc: "Premium vector \u2014 complex detail at infinite resolution. Best overall print quality.", badge: "Print Pro", color: "#16a34a", icon: "\uD83C\uDFAF" },
};

/* Fallback models when API can't be reached — matches API defaults */
const FALLBACK_MODELS: AiModel[] = [
  { id: "gpt-image-mini", label: "Quick (Fast & Cheap)", provider: "openai", credits: 1, quality: "medium" },
  // Print-ready models only (removed: gpt-image-mini, gpt-image-1, gemini-flash, gemini-pro)
  { id: "claude-haiku-svg", label: "Vector Art — Print Ready", provider: "anthropic", credits: 1, quality: "svg" },
  { id: "claude-sonnet-svg", label: "Premium Vector — Best Print", provider: "anthropic", credits: 2, quality: "svg" },
  { id: "gpt-image-1-hd", label: "HD Quality (1536×2048)", provider: "openai", credits: 5, quality: "high" },
  { id: "gpt-image-1.5", label: "Latest GPT (1536×2048)", provider: "openai", credits: 7, quality: "high" },
];

export function AiGeneratePanel({ apiBase, authToken, onImageGenerated, onTokenRefresh, printOnly }: AiGeneratePanelProps) {
  // Enhancement 2: Filter to SVG-only models when printOnly is set
  const availableModels = printOnly
    ? FALLBACK_MODELS.filter((m) => m.quality === "svg")
    : FALLBACK_MODELS;
  const [models, setModels] = useState<AiModel[]>(availableModels);
  const [selectedModelId, setSelectedModelId] = useState(availableModels[0].id);
  const [prompt, setPrompt] = useState("");
  const [generating, setGenerating] = useState(false);
  const [credits, setCredits] = useState({ balance: 0, freeMonthlyBalance: 0 });
  const [error, setError] = useState("");
  const [showBuyCredits, setShowBuyCredits] = useState(false);
  const [showProModal, setShowProModal] = useState(false);
  const [creditPacks, setCreditPacks] = useState<CreditPack[]>([]);
  const [purchasing, setPurchasing] = useState(false);
  const [isPro, setIsPro] = useState(false);
  const [generatedItems, setGeneratedItems] = useState<GeneratedItem[]>([]);
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [selectedStyle, setSelectedStyle] = useState("");
  const [transparentBg, setTransparentBg] = useState(true);
  const [creditValueZar, setCreditValueZar] = useState(0);
  const [templateCategories, setTemplateCategories] = useState<AiTemplateCategory[]>([]);
  const [activeTemplateTab, setActiveTemplateTab] = useState(0);
  const galleryRef = useRef<HTMLDivElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);

  const isCookieAuth = authToken === "cookie-auth";
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (authToken && !isCookieAuth) headers["Authorization"] = `Bearer ${authToken}`;
  const fetchOpts = { headers, credentials: "include" as RequestCredentials };
  const totalCredits = credits.balance + credits.freeMonthlyBalance;
  const selectedModel = models.find((m) => m.id === selectedModelId);
  const [refreshingCredits, setRefreshingCredits] = useState(false);

  // Refresh only credits (lightweight, with 403 retry)
  const refreshCredits = useCallback(async () => {
    setRefreshingCredits(true);
    try {
      let res = await fetch(`${apiBase}/seller/ai/credits`, { ...fetchOpts });
      if (res.status === 403 && onTokenRefresh) {
        await onTokenRefresh();
        res = await fetch(`${apiBase}/seller/ai/credits`, { ...fetchOpts });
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
    try {
      const [modelsRes, creditsRes, historyRes, templatesRes] = await Promise.all([
        fetch(`${apiBase}/seller/ai/models`, { ...fetchOpts }),
        fetch(`${apiBase}/seller/ai/credits`, { ...fetchOpts }),
        fetch(`${apiBase}/seller/ai/history`, { ...fetchOpts }),
        fetch(`${apiBase}/seller/ai/templates`, { ...fetchOpts }).catch(() => null),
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
        let fetchedModels: AiModel[] = (mData.models || []);
        // Enhancement 2: filter to SVG only when printOnly
        if (printOnly) fetchedModels = fetchedModels.filter((m: AiModel) => m.quality === "svg");
        if (fetchedModels.length > 0) {
          setModels(fetchedModels);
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
        if (mData.creditValueZar !== undefined) setCreditValueZar(Number(mData.creditValueZar) || 0);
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
      // Load prompt templates
      if (templatesRes && templatesRes.ok) {
        try {
          const tData = await templatesRes.json();
          const cats: AiTemplateCategory[] = (tData.templates || []);
          if (cats.length > 0) setTemplateCategories(cats);
        } catch { /* ignore malformed templates */ }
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
        ...fetchOpts,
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

      // Convert base64 to blob URL for efficient rendering (avoids huge data URLs in DOM)
      let imageDataUrl: string;
      if (data.format === "svg") {
        // SVG image data is raw XML, needs base64 encoding for data URL
        try {
          imageDataUrl = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(data.image)))}`;
        } catch {
          // Fallback: use URL-encoded data URI
          imageDataUrl = `data:image/svg+xml,${encodeURIComponent(data.image)}`;
        }
      } else {
        try {
          const binaryStr = atob(data.image);
          const bytes = new Uint8Array(binaryStr.length);
          for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i);
          const blob = new Blob([bytes], { type: "image/png" });
          imageDataUrl = URL.createObjectURL(blob);
        } catch {
          imageDataUrl = `data:image/png;base64,${data.image}`;
        }
      }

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
          let url: string;
          if (img.format === "svg") {
            try {
              url = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(img.image)))}`;
            } catch {
              url = `data:image/svg+xml,${encodeURIComponent(img.image)}`;
            }
          } else {
            try {
              const bin = atob(img.image);
              const arr = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
              url = URL.createObjectURL(new Blob([arr], { type: "image/png" }));
            } catch {
              url = `data:image/png;base64,${img.image}`;
            }
          }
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
        ...fetchOpts,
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

  // Combine session items + history into one gallery list
  const allImages = [
    ...generatedItems.map((item) => ({
      key: `session-${item.id}`,
      dataUrl: item.dataUrl,
      prompt: item.prompt,
      label: item.model,
      isSession: true,
    })),
    ...historyItems.map((item) => ({
      key: `history-${item.id}`,
      dataUrl: item.imageUrl
        ? (item.imageUrl.startsWith("http") || item.imageUrl.startsWith("data:") ? item.imageUrl : `${apiBase}${item.imageUrl}`)
        : "",
      prompt: item.prompt,
      label: item.modelLabel,
      isSession: false,
    })),
  ].filter((img) => img.dataUrl);

  return (
    <div style={{
      display: "flex", flexDirection: "column", height: "100%",
      overflow: "hidden",
    }}>
      {/* ============ SCROLLABLE CONTENT ============ */}
      <div style={{
        flex: 1, overflowY: "auto", minHeight: 0,
        paddingBottom: 40,
      }}>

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

        {/* Buy credits panel */}
        {showBuyCredits && (
          <div style={{
            background: "#fff", borderRadius: 12, border: "1px solid #e5e7eb",
            padding: 12, marginBottom: 10,
            boxShadow: "0 4px 16px rgba(0,0,0,0.06)",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
              <span style={{ fontSize: "1rem" }}>💎</span>
              <div style={{ fontSize: "0.82rem", fontWeight: 800, color: "#111827" }}>Credit Packages</div>
            </div>
            <div style={{ fontSize: "0.68rem", color: "#6b7280", marginBottom: 10, lineHeight: 1.4 }}>
              Pay via Ozow (instant EFT). Credits added immediately.
            </div>
            <div style={{ display: "grid", gap: 6 }}>
              {creditPacks.map((pack, i) => {
                const isPopular = i === 1;
                const perCredit = pack.priceZar > 0 ? (pack.priceZar / pack.credits).toFixed(2) : "0";
                return (
                  <button
                    key={pack.id} type="button" disabled={purchasing}
                    onClick={() => handlePurchasePack(pack.id)}
                    style={{
                      position: "relative",
                      display: "flex", justifyContent: "space-between", alignItems: "center",
                      padding: "10px 14px", borderRadius: 10,
                      border: isPopular ? "2px solid #7c3aed" : "1px solid #e5e7eb",
                      background: isPopular ? "#faf5ff" : "#fff",
                      cursor: purchasing ? "wait" : "pointer", transition: "all 0.15s",
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = "#7c3aed"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = isPopular ? "#7c3aed" : "#e5e7eb"; }}
                  >
                    {isPopular && (
                      <span style={{
                        position: "absolute", top: -8, right: 10,
                        background: "linear-gradient(135deg, #7c3aed, #a855f7)", color: "#fff",
                        fontSize: "0.55rem", fontWeight: 800, padding: "2px 8px", borderRadius: 10,
                        textTransform: "uppercase",
                      }}>Most Popular</span>
                    )}
                    <div>
                      <div style={{ fontWeight: 700, fontSize: "0.82rem", color: "#111827" }}>{pack.name}</div>
                      <div style={{ fontSize: "0.62rem", color: "#6b7280" }}>{pack.credits} credits · R{perCredit}/credit</div>
                    </div>
                    <div style={{
                      fontWeight: 800, color: "#fff", fontSize: "0.82rem",
                      background: "linear-gradient(135deg, #4f46e5, #7c3aed)",
                      padding: "5px 12px", borderRadius: 8,
                    }}>R{pack.priceZar}</div>
                  </button>
                );
              })}
            </div>
            <button type="button" onClick={() => setShowBuyCredits(false)}
              style={{
                width: "100%", marginTop: 8, padding: "6px", borderRadius: 8,
                border: "1px solid #e5e7eb", background: "#fff",
                fontSize: "0.72rem", color: "#6b7280", cursor: "pointer",
              }}
            >Close</button>
          </div>
        )}

        {/* ============ MODELS — Always expanded ============ */}
        <div style={{
          fontSize: "0.66rem", fontWeight: 700, color: "#64748b",
          textTransform: "uppercase", letterSpacing: "0.05em",
          marginBottom: 6, padding: "0 2px",
        }}>
          Choose Model
        </div>
        {printOnly && (
          <div style={{
            background: "#ecfdf5", border: "1px solid #86efac", borderRadius: 8,
            padding: "6px 10px", marginBottom: 8, fontSize: "0.7rem", color: "#166534",
            fontWeight: 600, textAlign: "center",
          }}>
            Print mode: Only vector models shown (guaranteed 300+ DPI output)
          </div>
        )}
        <div style={{
          borderRadius: 10, border: "1px solid #e5e7eb",
          background: "#fff", overflow: "hidden", marginBottom: 10,
        }}>
          {models.map((model) => {
            const info = MODEL_INFO[model.id] || { desc: model.label, badge: model.quality, color: "#6b7280", icon: "\uD83E\uDD16" };
            const locked = model.requiresPro && !isPro && credits.balance <= 0;
            const isSelected = selectedModelId === model.id;
            return (
              <button
                key={model.id} type="button"
                onClick={() => { if (locked) { setShowProModal(true); } else { setSelectedModelId(model.id); } }}
                style={{
                  width: "100%", padding: "6px 10px",
                  border: "none", borderBottom: "1px solid #f3f4f6",
                  background: isSelected ? "#f5f3ff" : locked ? "#fafafa" : "#fff",
                  cursor: locked ? "not-allowed" : "pointer",
                  opacity: locked ? 0.5 : 1,
                  textAlign: "left", transition: "background 0.1s",
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  gap: 4,
                }}
                onMouseEnter={(e) => { if (!locked && !isSelected) e.currentTarget.style.background = "#fafafe"; }}
                onMouseLeave={(e) => { if (!locked && !isSelected) e.currentTarget.style.background = isSelected ? "#f5f3ff" : "#fff"; }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 0 }} title={locked ? "Requires Pro plan or purchased credits" : ""}>
                  <span style={{ fontSize: "0.75rem", flexShrink: 0 }}>{info.icon}</span>
                  {isSelected && <span style={{ color: "#7c3aed", fontSize: "0.55rem", flexShrink: 0 }}>{"\u25CF"}</span>}
                  <span style={{ fontWeight: 600, fontSize: "0.68rem", color: locked ? "#9ca3af" : "#111827", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {model.label}
                  </span>
                  <span style={{
                    padding: "0 4px", borderRadius: 3, fontSize: "0.5rem", fontWeight: 700,
                    background: info.color + "18", color: info.color, whiteSpace: "nowrap", flexShrink: 0,
                  }}>
                    {info.badge}
                  </span>
                  {locked && (
                    <span style={{
                      padding: "0 5px", borderRadius: 4, fontSize: "0.48rem", fontWeight: 800,
                      background: "#fef3c7", color: "#92400e", whiteSpace: "nowrap", flexShrink: 0,
                      letterSpacing: "0.03em", textTransform: "uppercase",
                    }}>
                      Pro
                    </span>
                  )}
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
              key={s.value} type="button"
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
            type="checkbox" checked={transparentBg}
            onChange={(e) => setTransparentBg(e.target.checked)}
            style={{ accentColor: "#7c3aed", width: 14, height: 14 }}
          />
          <span style={{ fontWeight: 500 }}>Transparent background</span>
          <span style={{ color: "#94a3b8", fontSize: "0.6rem" }}>(recommended for t-shirts)</span>
        </label>

        {/* ============ PROMPT TEMPLATES ============ */}
        {templateCategories.length > 0 && (
          <div style={{ marginBottom: 10 }}>
            <div style={{
              fontSize: "0.66rem", fontWeight: 700, color: "#64748b",
              textTransform: "uppercase", letterSpacing: "0.05em",
              marginBottom: 6, padding: "0 2px",
            }}>
              Templates
            </div>
            {/* Category tabs */}
            <div style={{ display: "flex", gap: 4, marginBottom: 6, overflowX: "auto" }}>
              {templateCategories.map((cat, idx) => (
                <button
                  key={cat.category}
                  type="button"
                  onClick={() => setActiveTemplateTab(idx)}
                  style={{
                    padding: "3px 10px", borderRadius: 12,
                    border: activeTemplateTab === idx ? "1.5px solid #7c3aed" : "1px solid #e5e7eb",
                    background: activeTemplateTab === idx ? "#f5f3ff" : "#fff",
                    fontSize: "0.64rem", fontWeight: activeTemplateTab === idx ? 700 : 500,
                    color: activeTemplateTab === idx ? "#7c3aed" : "#64748b",
                    cursor: "pointer", transition: "all 0.12s", whiteSpace: "nowrap",
                    flexShrink: 0,
                  }}
                >
                  {cat.category}
                </button>
              ))}
            </div>
            {/* Template pills — horizontal scroll */}
            <div style={{ display: "flex", gap: 4, overflowX: "auto", paddingBottom: 4 }}>
              {(templateCategories[activeTemplateTab]?.templates || []).map((tmpl) => (
                <button
                  key={tmpl.name}
                  type="button"
                  onClick={() => {
                    setPrompt(tmpl.prompt);
                    if (tmpl.style) setSelectedStyle(tmpl.style);
                    if (tmpl.model) {
                      const matchingModel = models.find((m) => m.id === tmpl.model);
                      if (matchingModel) setSelectedModelId(matchingModel.id);
                    }
                  }}
                  style={{
                    padding: "4px 10px", borderRadius: 10,
                    border: "1px solid #e5e7eb", background: "#fafafe",
                    fontSize: "0.62rem", fontWeight: 600, color: "#374151",
                    cursor: "pointer", transition: "all 0.12s", whiteSpace: "nowrap",
                    flexShrink: 0,
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = "#c4b5fd"; e.currentTarget.style.background = "#f5f3ff"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = "#e5e7eb"; e.currentTarget.style.background = "#fafafe"; }}
                  title={tmpl.prompt}
                >
                  {tmpl.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ============ PROMPT INPUT ============ */}
        <div style={{ display: "flex", gap: 6, alignItems: "flex-end", marginBottom: 4 }}>
          <textarea
            ref={promptRef}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value.slice(0, 1000))}
            onKeyDown={handleKeyDown}
            placeholder="Describe your t-shirt design..."
            rows={4}
            style={{
              flex: 1, padding: "10px 12px",
              borderRadius: 12, border: "1px solid #d1d5db",
              fontSize: "0.8rem", fontFamily: "inherit", resize: "none",
              outline: "none", transition: "border-color 0.2s",
              lineHeight: 1.4, minHeight: 80,
            }}
            onFocus={(e) => { e.target.style.borderColor = "#7c3aed"; }}
            onBlur={(e) => { e.target.style.borderColor = "#d1d5db"; }}
          />
          <button
            type="button" onClick={handleGenerate}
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
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
          <span style={{ fontSize: "0.6rem", color: "#94a3b8" }}>
            {prompt.length}/1000 · Shift+Enter for new line
          </span>
          {selectedModel && (
            <span style={{ fontSize: "0.6rem", color: "#7c3aed", fontWeight: 600 }}>
              Cost: {selectedModel.credits} credits{creditValueZar > 0 ? ` (~R${(selectedModel.credits * creditValueZar).toFixed(2)})` : ""}
            </span>
          )}
        </div>

        {/* Error */}
        {error && (
          <div style={{
            padding: "8px 12px", borderRadius: 8,
            background: "#fef2f2", border: "1px solid #fecaca",
            color: "#dc2626", fontSize: "0.72rem", marginBottom: 8,
          }}>
            {error}
            <button type="button" onClick={() => setError("")}
              style={{ float: "right", border: "none", background: "none", color: "#dc2626", cursor: "pointer", fontWeight: 700, fontSize: "0.8rem" }}>
              ×
            </button>
          </div>
        )}

        {/* Generating indicator */}
        {generating && (
          <div style={{
            padding: "14px", borderRadius: 12,
            background: "linear-gradient(135deg, #f5f3ff, #ede9fe)",
            border: "1px solid #e9e5ff", marginBottom: 8,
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

        {/* ============ YOUR GENERATED IMAGES ============ */}
        <div style={{
          borderTop: "1px solid #f1f5f9", paddingTop: 10,
        }}>
          <div style={{
            fontSize: "0.7rem", fontWeight: 700, color: "#374151",
            marginBottom: 8, padding: "0 2px",
          }}>
            Your Generated Images
          </div>

          {allImages.length === 0 && !generating && (
            <div style={{
              textAlign: "center", padding: "20px 12px", color: "#94a3b8",
              border: "1px dashed #e5e7eb", borderRadius: 10,
            }}>
              <div style={{ fontSize: "1.5rem", marginBottom: 6, opacity: 0.4 }}>🎨</div>
              <div style={{ fontSize: "0.72rem", color: "#9ca3af", lineHeight: 1.4 }}>
                Your AI-generated designs will appear here
              </div>
            </div>
          )}

          <div ref={galleryRef} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {allImages.map((item) => (
              <div
                key={item.key}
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
                  aspectRatio: "3/4", overflow: "hidden",
                  background: "repeating-conic-gradient(#e2e2e2 0% 25%, #f8f8f8 0% 50%) 50% / 10px 10px",
                }}>
                  <img
                    src={item.dataUrl}
                    alt={item.prompt}
                    loading="lazy"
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
                    <span>{item.label}</span>
                    <span style={{ color: "#10b981", fontWeight: 600, fontSize: "0.55rem" }}>+ Use</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* Spin animation keyframes */}
      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>

      {/* Pro upgrade modal */}
      {showProModal && (
        <div style={{
          position: "fixed", inset: 0, zIndex: 99999,
          background: "rgba(0,0,0,0.5)", backdropFilter: "blur(4px)",
          display: "flex", alignItems: "center", justifyContent: "center",
        }} onClick={() => setShowProModal(false)}>
          <div
            style={{
              background: "#fff", borderRadius: 16, padding: "28px 24px",
              maxWidth: 340, width: "90%", textAlign: "center",
              boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ fontSize: "2.5rem", marginBottom: 8 }}>&#x1F451;</div>
            <div style={{ fontSize: "1.1rem", fontWeight: 800, color: "#111827", marginBottom: 6 }}>
              Upgrade to Pro
            </div>
            <div style={{ fontSize: "0.82rem", color: "#6b7280", lineHeight: 1.5, marginBottom: 20 }}>
              This model is available on the <strong>Pro plan</strong>.
              Upgrade to unlock HD, latest AI models, and higher quality designs.
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <button
                type="button"
                onClick={() => {
                  setShowProModal(false);
                  try { window.location.href = "/dashboard/settings?tab=billing"; } catch { /* ignore */ }
                }}
                style={{
                  padding: "12px 20px", borderRadius: 10, border: "none",
                  background: "linear-gradient(135deg, #7c3aed, #a855f7)",
                  color: "#fff", fontSize: "0.88rem", fontWeight: 700,
                  cursor: "pointer", transition: "transform 0.15s",
                  boxShadow: "0 4px 14px rgba(124,58,237,0.4)",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = "scale(1.03)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = "scale(1)"; }}
              >
                Upgrade Plan
              </button>
              <button
                type="button"
                onClick={() => setShowProModal(false)}
                style={{
                  padding: "10px 20px", borderRadius: 10,
                  border: "1px solid #e5e7eb", background: "#fff",
                  color: "#6b7280", fontSize: "0.82rem", fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                Maybe Later
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
