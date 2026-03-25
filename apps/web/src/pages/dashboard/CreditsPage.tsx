import { useState, useEffect, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { refreshAccessToken } from "../../context/AuthContext";
import { API_BASE } from "../../lib/api";

/* ------------------------------------------------------------------ */
/*  Types                                                               */
/* ------------------------------------------------------------------ */
type CreditPack = {
  id: string;
  name: string;
  credits: number;
  price_zar: number;
};

type AiModel = {
  id: string;
  label: string;
  provider: string;
  credits: number;
  quality: string;
  requiresPro?: boolean;
};

/* ------------------------------------------------------------------ */
/*  Static model info with descriptions                                 */
/* ------------------------------------------------------------------ */
const MODEL_DETAILS: Record<string, {
  icon: string;
  desc: string;
  bestFor: string;
  badge: string;
  gradient: string;
  format: string;
}> = {
  "gpt-image-mini": {
    icon: "\u26A1",
    desc: "Lightning-fast image generation. Get results in seconds with solid quality for quick iterations and testing ideas.",
    bestFor: "Quick drafts & rapid prototyping",
    badge: "Fast",
    gradient: "linear-gradient(135deg, #10b981, #34d399)",
    format: "PNG",
  },
  "gpt-image-1": {
    icon: "\u2B50",
    desc: "Reliable mid-range model with good detail and colour accuracy. A great everyday workhorse for most designs.",
    bestFor: "General purpose designs",
    badge: "Standard",
    gradient: "linear-gradient(135deg, #6366f1, #818cf8)",
    format: "PNG",
  },
  "gpt-image-1-hd": {
    icon: "\uD83D\uDC8E",
    desc: "High-definition output with fine textures, sharp edges and photorealistic detail. Premium quality for your best products.",
    bestFor: "Detailed illustrations & photorealism",
    badge: "HD",
    gradient: "linear-gradient(135deg, #3b82f6, #60a5fa)",
    format: "PNG",
  },
  "gpt-image-1.5": {
    icon: "\uD83D\uDE80",
    desc: "The latest and most capable model. Exceptional creativity, detail, and ability to follow complex prompts accurately.",
    bestFor: "Complex creative designs",
    badge: "Latest",
    gradient: "linear-gradient(135deg, #dc2626, #f87171)",
    format: "PNG",
  },
  "gemini-flash-image": {
    icon: "\uD83C\uDF1F",
    desc: "Google\u2019s fast model with excellent colour understanding and style consistency. Great balance of speed and quality.",
    bestFor: "Colourful, stylised artwork",
    badge: "Fast",
    gradient: "linear-gradient(135deg, #06b6d4, #22d3ee)",
    format: "PNG",
  },
  "gemini-pro-image": {
    icon: "\uD83C\uDFA8",
    desc: "Google\u2019s premium model with superior creative quality, photorealism, and the ability to render complex scenes.",
    bestFor: "Professional quality artwork",
    badge: "Best",
    gradient: "linear-gradient(135deg, #ec4899, #f472b6)",
    format: "PNG",
  },
  "claude-haiku-svg": {
    icon: "\u2702\uFE0F",
    desc: "Creates clean vector SVG art that scales infinitely. Perfect for logos, icons, and designs that need crisp edges at any size.",
    bestFor: "Logos, icons & vector art",
    badge: "Vector",
    gradient: "linear-gradient(135deg, #f59e0b, #fbbf24)",
    format: "SVG",
  },
  "claude-sonnet-svg": {
    icon: "\uD83C\uDFAD",
    desc: "Premium SVG generation with intricate detail and artistic flair. Complex vector illustrations with depth and style.",
    bestFor: "Detailed vector illustrations",
    badge: "Pro Vector",
    gradient: "linear-gradient(135deg, #8b5cf6, #a78bfa)",
    format: "SVG",
  },
};

/* ------------------------------------------------------------------ */
/*  Default packs fallback (matches API defaults)                       */
/* ------------------------------------------------------------------ */
const DEFAULT_PACKS: CreditPack[] = [
  { id: "starter", name: "Starter", credits: 50, price_zar: 99 },
  { id: "popular", name: "Popular", credits: 150, price_zar: 249 },
  { id: "pro", name: "Pro Pack", credits: 500, price_zar: 699 },
  { id: "mega", name: "Mega Pack", credits: 1000, price_zar: 1199 },
];

const PACK_EXTRAS: Record<string, { icon: string; tagline: string; color: string }> = {
  starter: { icon: "\uD83C\uDF31", tagline: "Perfect to get started", color: "#10b981" },
  popular: { icon: "\uD83D\uDD25", tagline: "Best value for creators", color: "#7c3aed" },
  pro: { icon: "\uD83D\uDC8E", tagline: "For serious designers", color: "#3b82f6" },
  mega: { icon: "\uD83D\uDE80", tagline: "Unlimited creativity", color: "#ec4899" },
};

/* ------------------------------------------------------------------ */
/*  Component                                                           */
/* ------------------------------------------------------------------ */
export function CreditsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const getToken = () => localStorage.getItem("zomieks_token") || "";
  const [packs, setPacks] = useState<CreditPack[]>(DEFAULT_PACKS);
  const [models, setModels] = useState<AiModel[]>([]);
  const [credits, setCredits] = useState({ balance: 0, free: 0 });
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [hoveredPack, setHoveredPack] = useState<string | null>(null);
  const [expandedModel, setExpandedModel] = useState<string | null>(null);
  const [debugInfo, setDebugInfo] = useState<string>("");

  const totalCredits = credits.balance + credits.free;

  /* ---------- Load data ---------- */
  const loadData = useCallback(async (tok?: string) => {
    const t = tok || getToken();
    if (!t) {
      setError("Not logged in. Please sign in to view your credits.");
      setLoaded(true);
      return;
    }
    const hdrs = { Authorization: `Bearer ${t}`, "Content-Type": "application/json" };
    try {
      const [modRes, crRes] = await Promise.all([
        fetch(`${API_BASE}/seller/ai/models`, { headers: hdrs }),
        fetch(`${API_BASE}/seller/ai/credits`, { headers: hdrs }),
      ]);

      // If either endpoint returns 403, try refreshing the token
      if ((modRes.status === 403 || crRes.status === 403) && !tok) {
        const newT = await refreshAccessToken();
        if (newT) return loadData(newT);
        // Refresh failed — session expired
        setError("Session expired. Please log out and log back in.");
        setLoaded(true);
        return;
      }

      if (modRes.ok) {
        const d = await modRes.json();
        if (d.models?.length) setModels(d.models);
        if (d.creditPacks?.length) {
          setPacks(d.creditPacks.map((p: Record<string, unknown>) => ({
            id: p.id as string,
            name: p.name as string,
            credits: p.credits as number,
            price_zar: (p.price_zar as number) || (p.priceZar as number) || 0,
          })));
        }
      }
      if (crRes.ok) {
        const d = await crRes.json();
        setDebugInfo(`API returned: balance=${d.balance}, free=${d.freeMonthlyBalance}, debug=${JSON.stringify(d._debug || {})}`);
        setCredits({ balance: Number(d.balance) || 0, free: Number(d.freeMonthlyBalance) || 0 });
      } else {
        const errBody = await crRes.text().catch(() => "");
        setDebugInfo(`Credits API status=${crRes.status}, body=${errBody.slice(0, 200)}`);
        if (!error) {
          setError(`Failed to load credits (status ${crRes.status}). Please refresh the page.`);
        }
      }
    } catch { /* network error — use defaults */ }
    setLoaded(true);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  // Handle return from Ozow payment — activate credits and refresh balance
  useEffect(() => {
    const isSuccess = searchParams.get("success");
    const isCancelled = searchParams.get("cancelled");
    const isError = searchParams.get("error");
    if (!isSuccess && !isCancelled && !isError) return;

    if (isSuccess) {
      const purchaseId = searchParams.get("purchaseId");
      if (purchaseId) {
        // Activate the purchase directly (Ozow sandbox may not send webhooks)
        setSuccessMsg("Payment successful! Activating your credits...");
        const t = getToken();
        fetch(`${API_BASE}/seller/ai/credits/activate`, {
          method: "POST",
          headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" },
          body: JSON.stringify({ purchaseId }),
        })
          .then((r) => r.json())
          .then((data) => {
            if (data.ok) {
              setSuccessMsg(`Credits added successfully! ${data.alreadyActivated ? "(Already activated)" : `+${data.creditsAdded} credits`}`);
              // Use balance from activation response directly, then also refresh
              if (typeof data.balance === "number") {
                setCredits((prev) => ({ ...prev, balance: data.balance }));
              }
              loadData();
            } else {
              setSuccessMsg("Payment received! Credits will appear shortly.");
              loadData();
            }
          })
          .catch(() => {
            setSuccessMsg("Payment received! Refreshing balance...");
            loadData();
          });
      } else {
        // No purchaseId in URL — fall back to polling for webhook
        setSuccessMsg("Payment successful! Your credits are being added...");
        let attempts = 0;
        const poll = setInterval(async () => {
          attempts++;
          await loadData();
          if (attempts >= 6) clearInterval(poll);
        }, 2000);
        setTimeout(() => clearInterval(poll), 13000);
      }
    } else if (isCancelled) {
      setError("Payment was cancelled. No credits were charged.");
    } else if (isError) {
      setError("Payment failed. Please try again or contact support.");
    }
    // Clean up URL params
    setSearchParams({}, { replace: true });
  }, []);

  /* ---------- Purchase ---------- */
  const handlePurchase = async (packId: string) => {
    setPurchasing(packId);
    setError("");
    try {
      const t = getToken();
      const res = await fetch(`${API_BASE}/seller/ai/credits/purchase`, {
        method: "POST",
        headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" },
        body: JSON.stringify({ packId }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Purchase failed"); return; }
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
        return;
      }
      if (data.newBalance !== undefined) {
        setCredits({ balance: data.newBalance, free: credits.free });
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPurchasing(null);
    }
  };

  return (
    <div style={{ maxWidth: 960, margin: "0 auto", padding: "0 20px 60px" }}>
      {/* CSS animations */}
      <style>{`
        @keyframes fadeUp { from { opacity: 0; transform: translateY(24px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes scaleIn { from { opacity: 0; transform: scale(0.92); } to { opacity: 1; transform: scale(1); } }
        @keyframes shimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
        @keyframes pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.05); } }
        @keyframes float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
        .credits-card:hover { transform: translateY(-4px) scale(1.02); box-shadow: 0 20px 40px rgba(124,58,237,0.18) !important; }
        .model-card:hover { transform: translateY(-2px); box-shadow: 0 8px 24px rgba(0,0,0,0.1) !important; }
      `}</style>

      {/* Back button + title */}
      <div style={{
        display: "flex", alignItems: "center", gap: 12, marginBottom: 8,
        animation: "fadeUp 0.4s ease-out",
      }}>
        <button
          type="button"
          onClick={() => navigate(-1)}
          style={{
            width: 36, height: 36, borderRadius: 10, border: "1px solid #e5e7eb",
            background: "#fff", cursor: "pointer", fontSize: "1rem",
            display: "flex", alignItems: "center", justifyContent: "center",
            transition: "all 0.15s",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = "#f5f3ff"; e.currentTarget.style.borderColor = "#7c3aed"; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "#fff"; e.currentTarget.style.borderColor = "#e5e7eb"; }}
        >
          \u2190
        </button>
        <div>
          <h1 style={{ fontSize: "1.5rem", fontWeight: 800, color: "#111827", margin: 0, lineHeight: 1.2 }}>
            AI Credits
          </h1>
          <p style={{ fontSize: "0.78rem", color: "#6b7280", margin: 0 }}>
            Power your designs with AI-generated artwork
          </p>
        </div>
      </div>

      {/* Current balance banner */}
      <div style={{
        background: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 50%, #a855f7 100%)",
        borderRadius: 20, padding: "24px 28px", color: "#fff",
        marginBottom: 32, position: "relative", overflow: "hidden",
        animation: "fadeUp 0.5s ease-out",
      }}>
        <div style={{
          position: "absolute", top: -40, right: -40, width: 160, height: 160,
          borderRadius: "50%", background: "rgba(255,255,255,0.08)",
        }} />
        <div style={{
          position: "absolute", bottom: -20, left: "30%", width: 100, height: 100,
          borderRadius: "50%", background: "rgba(255,255,255,0.05)",
        }} />
        <div style={{ position: "relative" }}>
          <div style={{ fontSize: "0.7rem", opacity: 0.8, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 4 }}>
            Your Balance
          </div>
          <div style={{ fontSize: "2.5rem", fontWeight: 900, lineHeight: 1 }}>
            {totalCredits}
            <span style={{ fontSize: "1rem", fontWeight: 500, opacity: 0.7, marginLeft: 8 }}>credits</span>
          </div>
          {credits.free > 0 && (
            <div style={{ fontSize: "0.75rem", opacity: 0.8, marginTop: 4 }}>
              Includes {credits.free} free monthly credits
            </div>
          )}
        </div>
      </div>

      {/* DEBUG — remove after fixing credits issue */}
      {debugInfo && (
        <div style={{
          padding: "8px 12px", borderRadius: 8, background: "#fef3c7",
          border: "1px solid #fcd34d", color: "#92400e", fontSize: "0.72rem",
          marginBottom: 16, fontFamily: "monospace", wordBreak: "break-all",
        }}>
          DEBUG: {debugInfo}
        </div>
      )}

      {/* Credit Packages Section */}
      <div style={{ marginBottom: 48, animation: "fadeUp 0.6s ease-out" }}>
        <h2 style={{ fontSize: "1.2rem", fontWeight: 800, color: "#111827", marginBottom: 4 }}>
          Choose a Package
        </h2>
        <p style={{ fontSize: "0.82rem", color: "#6b7280", marginBottom: 20 }}>
          Pay securely via Ozow (instant EFT). Credits are added immediately and never expire.
        </p>

        {successMsg && (
          <div style={{
            padding: "12px 16px", borderRadius: 12, background: "#f0fdf4",
            border: "1px solid #bbf7d0", color: "#16a34a", fontSize: "0.82rem",
            marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center",
          }}>
            {successMsg}
            <button type="button" onClick={() => setSuccessMsg("")} style={{
              border: "none", background: "none", color: "#16a34a", cursor: "pointer", fontWeight: 700,
            }}>
              &times;
            </button>
          </div>
        )}

        {error && (
          <div style={{
            padding: "12px 16px", borderRadius: 12, background: "#fef2f2",
            border: "1px solid #fecaca", color: "#dc2626", fontSize: "0.82rem",
            marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center",
          }}>
            {error}
            <button type="button" onClick={() => setError("")} style={{
              border: "none", background: "none", color: "#dc2626", cursor: "pointer", fontWeight: 700,
            }}>\u00D7</button>
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16 }}>
          {packs.map((pack, i) => {
            const isPopular = pack.id === "popular" || i === 1;
            const extra = PACK_EXTRAS[pack.id] || { icon: "\uD83D\uDCE6", tagline: "", color: "#6b7280" };
            const perCredit = pack.price_zar > 0 ? (pack.price_zar / pack.credits).toFixed(2) : "0";
            const isHovered = hoveredPack === pack.id;
            const isPurchasing = purchasing === pack.id;

            return (
              <div
                key={pack.id}
                className="credits-card"
                onMouseEnter={() => setHoveredPack(pack.id)}
                onMouseLeave={() => setHoveredPack(null)}
                style={{
                  position: "relative",
                  borderRadius: 20, padding: "24px 20px",
                  border: isPopular ? "2px solid #7c3aed" : "1px solid #e5e7eb",
                  background: isHovered
                    ? "linear-gradient(135deg, #faf5ff, #f5f3ff)"
                    : "#fff",
                  cursor: "pointer",
                  transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
                  boxShadow: isPopular
                    ? "0 8px 24px rgba(124,58,237,0.12)"
                    : "0 2px 8px rgba(0,0,0,0.04)",
                  animation: `scaleIn ${0.4 + i * 0.1}s ease-out`,
                  display: "flex", flexDirection: "column", alignItems: "center",
                  textAlign: "center",
                }}
              >
                {isPopular && (
                  <div style={{
                    position: "absolute", top: -12, left: "50%", transform: "translateX(-50%)",
                    background: "linear-gradient(135deg, #7c3aed, #a855f7)", color: "#fff",
                    fontSize: "0.65rem", fontWeight: 800, padding: "4px 14px", borderRadius: 20,
                    textTransform: "uppercase", letterSpacing: "0.06em",
                    boxShadow: "0 4px 12px rgba(124,58,237,0.3)",
                    animation: "pulse 2s ease-in-out infinite",
                    whiteSpace: "nowrap",
                  }}>
                    Most Popular
                  </div>
                )}

                <div style={{
                  fontSize: "2rem", marginBottom: 8, marginTop: isPopular ? 8 : 0,
                  animation: isHovered ? "float 1.5s ease-in-out infinite" : "none",
                }}>
                  {extra.icon}
                </div>
                <div style={{ fontWeight: 800, fontSize: "1.1rem", color: "#111827", marginBottom: 2 }}>
                  {pack.name}
                </div>
                <div style={{ fontSize: "0.72rem", color: "#6b7280", marginBottom: 12 }}>
                  {extra.tagline}
                </div>
                <div style={{
                  fontSize: "2rem", fontWeight: 900, color: extra.color, marginBottom: 2,
                }}>
                  {pack.credits}
                </div>
                <div style={{ fontSize: "0.72rem", color: "#6b7280", marginBottom: 16 }}>
                  credits
                </div>
                <div style={{
                  fontSize: "1.3rem", fontWeight: 800, color: "#111827", marginBottom: 2,
                }}>
                  R{pack.price_zar}
                </div>
                <div style={{ fontSize: "0.68rem", color: "#94a3b8", marginBottom: 16 }}>
                  R{perCredit} per credit
                </div>
                <button
                  type="button"
                  disabled={!!purchasing}
                  onClick={() => handlePurchase(pack.id)}
                  style={{
                    width: "100%", padding: "12px 20px", borderRadius: 12,
                    border: "none",
                    background: isPurchasing
                      ? "#d1d5db"
                      : isPopular
                        ? "linear-gradient(135deg, #4f46e5, #7c3aed)"
                        : "linear-gradient(135deg, #374151, #4b5563)",
                    color: "#fff", fontWeight: 700, fontSize: "0.85rem",
                    cursor: purchasing ? "wait" : "pointer",
                    transition: "all 0.2s",
                    boxShadow: isPopular ? "0 4px 16px rgba(124,58,237,0.3)" : "none",
                  }}
                >
                  {isPurchasing ? "Processing..." : "Buy Now"}
                </button>
              </div>
            );
          })}
        </div>

        <div style={{
          display: "flex", alignItems: "center", justifyContent: "center", gap: 20,
          marginTop: 20, color: "#94a3b8", fontSize: "0.72rem",
        }}>
          <span>\uD83D\uDD12 Secure payment via Ozow</span>
          <span>\u2022</span>
          <span>\u267E\uFE0F Credits never expire</span>
          <span>\u2022</span>
          <span>\u26A1 Instant activation</span>
        </div>
      </div>

      {/* AI Models Section */}
      <div style={{ animation: "fadeUp 0.7s ease-out" }}>
        <h2 style={{ fontSize: "1.2rem", fontWeight: 800, color: "#111827", marginBottom: 4 }}>
          AI Models
        </h2>
        <p style={{ fontSize: "0.82rem", color: "#6b7280", marginBottom: 20 }}>
          Each model has unique strengths. Pick the right tool for your design.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 12 }}>
          {(models.length > 0 ? models : Object.keys(MODEL_DETAILS).map(id => ({
            id, label: MODEL_DETAILS[id]?.badge || id, credits: 0, provider: "", quality: "",
            requiresPro: false as boolean | undefined,
          }))).map((model, i) => {
            const detail = MODEL_DETAILS[model.id] || {
              icon: "\uD83E\uDD16", desc: model.label, bestFor: "AI image generation",
              badge: model.quality, gradient: "linear-gradient(135deg, #6b7280, #9ca3af)", format: "PNG",
            };
            const isExpanded = expandedModel === model.id;

            return (
              <div
                key={model.id}
                className="model-card"
                onClick={() => setExpandedModel(isExpanded ? null : model.id)}
                style={{
                  borderRadius: 16, overflow: "hidden",
                  border: "1px solid #e5e7eb", background: "#fff",
                  cursor: "pointer",
                  transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
                  animation: `scaleIn ${0.4 + i * 0.05}s ease-out`,
                }}
              >
                {/* Header bar */}
                <div style={{
                  background: detail.gradient, padding: "14px 16px",
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: "1.2rem" }}>{detail.icon}</span>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: "0.85rem", color: "#fff" }}>
                        {model.label}
                      </div>
                      <div style={{ fontSize: "0.62rem", color: "rgba(255,255,255,0.8)" }}>
                        {detail.format} output
                      </div>
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    {model.credits > 0 && (
                      <span style={{
                        padding: "4px 10px", borderRadius: 10, fontSize: "0.72rem",
                        fontWeight: 800, background: "rgba(255,255,255,0.25)", color: "#fff",
                      }}>
                        {model.credits} cr
                      </span>
                    )}
                  </div>
                </div>

                {/* Body */}
                <div style={{ padding: "12px 16px" }}>
                  <div style={{
                    fontSize: "0.72rem", fontWeight: 600, color: "#7c3aed",
                    marginBottom: 4, display: "flex", alignItems: "center", gap: 4,
                  }}>
                    \u2728 Best for: {detail.bestFor}
                  </div>
                  <div style={{
                    fontSize: "0.75rem", color: "#374151", lineHeight: 1.5,
                    maxHeight: isExpanded ? 200 : 0, overflow: "hidden",
                    transition: "max-height 0.3s ease, opacity 0.3s ease, margin 0.3s ease",
                    opacity: isExpanded ? 1 : 0,
                    marginTop: isExpanded ? 8 : 0,
                  }}>
                    {detail.desc}
                  </div>
                  <div style={{
                    fontSize: "0.65rem", color: "#94a3b8", marginTop: 4,
                    transition: "opacity 0.2s",
                  }}>
                    {isExpanded ? "Click to collapse" : "Click to learn more"}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* How it works */}
      <div style={{
        marginTop: 48, padding: "28px 24px", borderRadius: 20,
        background: "linear-gradient(135deg, #f5f3ff, #ede9fe, #faf5ff)",
        border: "1px solid #e9e5ff",
        animation: "fadeUp 0.8s ease-out",
      }}>
        <h3 style={{ fontSize: "1rem", fontWeight: 800, color: "#4f46e5", marginBottom: 16, textAlign: "center" }}>
          How It Works
        </h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 20 }}>
          {[
            { step: "1", icon: "\uD83D\uDCB3", title: "Buy Credits", desc: "Choose a package and pay instantly via Ozow" },
            { step: "2", icon: "\uD83E\uDD16", title: "Pick a Model", desc: "Select the AI model that fits your style" },
            { step: "3", icon: "\u2728", title: "Generate", desc: "Describe your design and AI creates it" },
            { step: "4", icon: "\uD83D\uDC55", title: "Sell", desc: "Place designs on products and start selling" },
          ].map((s) => (
            <div key={s.step} style={{ textAlign: "center" }}>
              <div style={{
                width: 48, height: 48, borderRadius: "50%",
                background: "#fff", border: "2px solid #e9e5ff",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: "1.5rem", margin: "0 auto 8px",
                boxShadow: "0 4px 12px rgba(124,58,237,0.1)",
              }}>
                {s.icon}
              </div>
              <div style={{ fontWeight: 700, fontSize: "0.82rem", color: "#111827", marginBottom: 2 }}>
                {s.title}
              </div>
              <div style={{ fontSize: "0.72rem", color: "#6b7280", lineHeight: 1.4 }}>
                {s.desc}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
